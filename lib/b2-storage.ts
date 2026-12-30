import { createHash, createHmac } from "node:crypto";

/**
 * Backblaze B2 (S3-compatible API) storage layer — Batch 31 part B.
 *
 * SERVER-ONLY: this module reads B2_APPLICATION_KEY from the environment.
 * Never import it from a client component; the key must never reach the
 * browser bundle. No new dependencies: AWS Signature Version 4 signing is
 * implemented here with node:crypto, transport is global fetch.
 *
 * Configuration (all server-side env, see .env.example):
 *   B2_KEY_ID            application key id (bucket-restricted key)
 *   B2_APPLICATION_KEY   application key secret
 *   B2_BUCKET            private bucket name
 *   B2_ENDPOINT          e.g. s3.eu-central-003.backblazeb2.com
 *                        (scheme optional; https is assumed)
 *   B2_REGION            e.g. eu-central-003 (derived from the endpoint
 *                        when omitted)
 *   B2_MEDIA_ENABLED     "1" switches media delivery + direct uploads to
 *                        B2. Leave unset until scripts/migrate-media-to-b2.mjs
 *                        has copied + verified every object: while enabled,
 *                        delivery presigns B2 URLs for the SAME storage_path
 *                        values Supabase uses, with no per-request HEAD
 *                        check (that extra round-trip is exactly the media
 *                        latency Batch 26 removed). Unset = Supabase, the
 *                        current production behaviour, byte for byte.
 *
 * Objects are addressed virtual-hosted style: https://<bucket>.<endpoint>/<path>
 * which B2's S3 API supports. The bucket must stay PRIVATE — every read is
 * a short-lived presigned URL issued only after the route's existing
 * authorization gates pass.
 */

export type B2Config = {
  keyId: string;
  applicationKey: string;
  bucket: string;
  /** Host only, no scheme, e.g. "s3.eu-central-003.backblazeb2.com". */
  endpoint: string;
  region: string;
};

type Env = Record<string, string | undefined>;

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

/** Parse B2 config from env; null when anything required is missing. */
export function getB2Config(env: Env = process.env): B2Config | null {
  const keyId = clean(env.B2_KEY_ID);
  const applicationKey = clean(env.B2_APPLICATION_KEY);
  const bucket = clean(env.B2_BUCKET);
  const endpoint = clean(env.B2_ENDPOINT)
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  if (!keyId || !applicationKey || !bucket || !endpoint) return null;
  // Region: explicit env wins; otherwise derive from s3.<region>.backblazeb2.com.
  let region = clean(env.B2_REGION);
  if (!region) {
    const match = /^s3\.([a-z0-9-]+)\.backblazeb2\.com$/i.exec(endpoint);
    region = match ? match[1] : "";
  }
  if (!region) return null;
  return { keyId, applicationKey, bucket, endpoint, region };
}

export function isB2Configured(env: Env = process.env): boolean {
  return getB2Config(env) !== null;
}

/**
 * The delivery/upload switch. Configured alone is NOT enough — Ahmed flips
 * B2_MEDIA_ENABLED=1 only after the migration script verifies the copy, so
 * presigned B2 URLs are never handed out for objects that are not there.
 */
export function isB2MediaEnabled(env: Env = process.env): boolean {
  const flag = clean(env.B2_MEDIA_ENABLED).toLowerCase();
  return (flag === "1" || flag === "true") && isB2Configured(env);
}

// ---------------------------------------------------------------- SigV4 ---

const SERVICE = "s3";
const ALGORITHM = "AWS4-HMAC-SHA256";
const MAX_PRESIGN_SECONDS = 7 * 24 * 60 * 60; // SigV4 hard limit

function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

/** RFC 3986 encoding as SigV4 requires (encodeURIComponent leaves !'()*). */
export function uriEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Canonical URI: each path segment encoded, slashes preserved. */
export function canonicalUri(path: string): string {
  return `/${path.split("/").map(uriEncode).join("/")}`;
}

/**
 * Object keys mirror the existing Supabase storage_path scheme
 * (course/<uuid>/<file>, media/<uuid>-<file>). Reject anything that could
 * escape the bucket namespace before it is ever signed.
 */
export function assertValidObjectPath(path: string): void {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    throw new Error(`Invalid B2 object path: ${JSON.stringify(path)}`);
  }
  if (path.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new Error(`Invalid B2 object path: ${JSON.stringify(path)}`);
  }
}

function amzDates(now: Date): { amzDate: string; dateStamp: string } {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function signingKey(applicationKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmac(`AWS4${applicationKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, SERVICE);
  return hmac(kService, "aws4_request");
}

function signature(
  config: B2Config,
  method: string,
  path: string,
  canonicalQuery: string,
  headers: Record<string, string>,
  payloadHash: string,
  now: Date
): { signature: string; signedHeaders: string; amzDate: string; dateStamp: string } {
  const { amzDate, dateStamp } = amzDates(now);
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((name) => `${name}:${headers[name].trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [method, canonicalUri(path), canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${dateStamp}/${config.region}/${SERVICE}/aws4_request`;
  const stringToSign = [ALGORITHM, amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const sig = createHmac("sha256", signingKey(config.applicationKey, dateStamp, config.region))
    .update(stringToSign, "utf8")
    .digest("hex");
  return { signature: sig, signedHeaders, amzDate, dateStamp };
}

function hostFor(config: B2Config): string {
  return `${config.bucket}.${config.endpoint}`;
}

export type PresignOptions = {
  /** Seconds until expiry, clamped to [1, 604800]. Default 300. */
  expiresInSeconds?: number;
  /** Bound into the signature for PUT so the client cannot swap MIME type. */
  contentType?: string;
  /** Injectable clock for tests. */
  now?: Date;
};

/**
 * Presigned URL for one object. Pure/local — no network, no HEAD — so media
 * routes can presign speculatively in parallel with their auth gates and
 * only RETURN the URL after every gate passes, exactly like the current
 * Supabase createSignedUrl flow.
 */
export function presignUrl(config: B2Config, method: "GET" | "PUT", path: string, options: PresignOptions = {}): string {
  assertValidObjectPath(path);
  const now = options.now ?? new Date();
  const { amzDate, dateStamp } = amzDates(now);
  const expires = Math.min(MAX_PRESIGN_SECONDS, Math.max(1, Math.floor(options.expiresInSeconds ?? 300)));
  const headers: Record<string, string> = { host: hostFor(config) };
  if (method === "PUT" && options.contentType) headers["content-type"] = options.contentType;
  const signedHeaders = Object.keys(headers).sort().join(";");
  const query: Record<string, string> = {
    "X-Amz-Algorithm": ALGORITHM,
    "X-Amz-Credential": `${config.keyId}/${dateStamp}/${config.region}/${SERVICE}/aws4_request`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((name) => `${uriEncode(name)}=${uriEncode(query[name])}`)
    .join("&");
  const { signature: sig } = signature(config, method, path, canonicalQuery, headers, "UNSIGNED-PAYLOAD", now);
  return `https://${hostFor(config)}${canonicalUri(path)}?${canonicalQuery}&X-Amz-Signature=${sig}`;
}

function requireConfig(env: Env): B2Config {
  const config = getB2Config(env);
  if (!config) throw new Error("B2 is not configured (B2_KEY_ID/B2_APPLICATION_KEY/B2_BUCKET/B2_ENDPOINT/B2_REGION).");
  return config;
}

/** Presigned GET for delivery routes. Throws when B2 is not configured. */
export function presignGetUrl(path: string, expiresInSeconds = 300, env: Env = process.env): string {
  return presignUrl(requireConfig(env), "GET", path, { expiresInSeconds });
}

/** Presigned PUT for direct-to-B2 browser uploads (content-type bound). */
export function presignPutUrl(path: string, contentType: string, expiresInSeconds = 3600, env: Env = process.env): string {
  return presignUrl(requireConfig(env), "PUT", path, { expiresInSeconds, contentType });
}

// ------------------------------------------------------- signed requests ---

async function signedFetch(
  config: B2Config,
  method: string,
  path: string,
  options: { query?: Record<string, string>; body?: Uint8Array; contentType?: string } = {}
): Promise<Response> {
  const now = new Date();
  const { amzDate, dateStamp } = amzDates(now);
  const payloadHash = sha256Hex(options.body ?? new Uint8Array(0));
  const headers: Record<string, string> = {
    host: hostFor(config),
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (options.contentType) headers["content-type"] = options.contentType;
  const query = options.query ?? {};
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((name) => `${uriEncode(name)}=${uriEncode(query[name])}`)
    .join("&");
  const { signature: sig, signedHeaders } = signature(config, method, path, canonicalQuery, headers, payloadHash, now);
  const scope = `${dateStamp}/${config.region}/${SERVICE}/aws4_request`;
  const url = `https://${hostFor(config)}${canonicalUri(path)}${canonicalQuery ? `?${canonicalQuery}` : ""}`;
  return fetch(url, {
    method,
    headers: {
      ...headers,
      Authorization: `${ALGORITHM} Credential=${config.keyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`,
    },
    body: options.body ? Buffer.from(options.body) : undefined,
    cache: "no-store",
  });
}

export type B2HeadResult = { exists: boolean; size: number | null; contentType: string | null; etag: string | null };

/** HEAD one object. 404 → exists:false; any other failure throws. */
export async function headObject(path: string, env: Env = process.env): Promise<B2HeadResult> {
  assertValidObjectPath(path);
  const response = await signedFetch(requireConfig(env), "HEAD", path);
  if (response.status === 404) return { exists: false, size: null, contentType: null, etag: null };
  if (!response.ok) throw new Error(`B2 HEAD ${path} failed: HTTP ${response.status}`);
  const length = response.headers.get("content-length");
  return {
    exists: true,
    size: length === null ? null : Number(length),
    contentType: response.headers.get("content-type"),
    etag: response.headers.get("etag"),
  };
}

/** PUT one object (server-side; browser uploads use presignPutUrl). */
export async function putObject(path: string, body: Uint8Array, contentType: string, env: Env = process.env): Promise<void> {
  assertValidObjectPath(path);
  const response = await signedFetch(requireConfig(env), "PUT", path, { body, contentType });
  if (!response.ok) throw new Error(`B2 PUT ${path} failed: HTTP ${response.status} ${await response.text().catch(() => "")}`.trim());
}

/** DELETE one object. Used for upload cleanup / backup pruning only. */
export async function deleteObject(path: string, env: Env = process.env): Promise<void> {
  assertValidObjectPath(path);
  const response = await signedFetch(requireConfig(env), "DELETE", path);
  if (!response.ok && response.status !== 404) throw new Error(`B2 DELETE ${path} failed: HTTP ${response.status}`);
}

export type B2ListedObject = { key: string; size: number };

function xmlUnescape(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** List every object under a prefix (ListObjectsV2, paginated). */
export async function listObjects(prefix = "", env: Env = process.env): Promise<B2ListedObject[]> {
  const config = requireConfig(env);
  const objects: B2ListedObject[] = [];
  let continuationToken: string | undefined;
  do {
    const query: Record<string, string> = { "list-type": "2", prefix };
    if (continuationToken) query["continuation-token"] = continuationToken;
    // Bucket-level request: empty path canonicalises to "/".
    const response = await signedFetch(config, "GET", "", { query });
    if (!response.ok) throw new Error(`B2 LIST prefix=${JSON.stringify(prefix)} failed: HTTP ${response.status}`);
    const xml = await response.text();
    for (const block of xml.match(/<Contents>[\s\S]*?<\/Contents>/g) ?? []) {
      const key = /<Key>([\s\S]*?)<\/Key>/.exec(block)?.[1];
      const size = /<Size>(\d+)<\/Size>/.exec(block)?.[1];
      if (key !== undefined) objects.push({ key: xmlUnescape(key), size: Number(size ?? 0) });
    }
    continuationToken = /<IsTruncated>true<\/IsTruncated>/.test(xml)
      ? xmlUnescape(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1] ?? "") || undefined
      : undefined;
  } while (continuationToken);
  return objects;
}
