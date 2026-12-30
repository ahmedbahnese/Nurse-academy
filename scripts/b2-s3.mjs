// Shared Backblaze B2 (S3-compatible) helpers for the Node ops scripts
// (migrate-media-to-b2.mjs, backup-to-b2.mjs). The app uses the TypeScript
// twin in lib/b2-storage.ts; scripts cannot import TS, so the SigV4 signing
// is duplicated here in plain ESM. Keep the two in sync.
//
// Env only — never hard-code secrets:
//   B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET,
//   B2_ENDPOINT (e.g. s3.eu-central-003.backblazeb2.com), B2_REGION
import { createHash, createHmac } from "node:crypto";

export function b2ConfigFromEnv(env = process.env) {
  const clean = (v) => (v ?? "").trim();
  const keyId = clean(env.B2_KEY_ID);
  const applicationKey = clean(env.B2_APPLICATION_KEY);
  const bucket = clean(env.B2_BUCKET);
  const endpoint = clean(env.B2_ENDPOINT).replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  let region = clean(env.B2_REGION);
  if (!region) region = /^s3\.([a-z0-9-]+)\.backblazeb2\.com$/i.exec(endpoint)?.[1] ?? "";
  const missing = [
    ["B2_KEY_ID", keyId],
    ["B2_APPLICATION_KEY", applicationKey],
    ["B2_BUCKET", bucket],
    ["B2_ENDPOINT", endpoint],
    ["B2_REGION (or a s3.<region>.backblazeb2.com endpoint)", region],
  ].filter(([, v]) => !v).map(([name]) => name);
  if (missing.length) throw new Error(`Missing B2 env: ${missing.join(", ")}`);
  return { keyId, applicationKey, bucket, endpoint, region };
}

const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data, "utf8").digest();
export const uriEncode = (v) =>
  encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const canonicalUri = (path) => `/${path.split("/").map(uriEncode).join("/")}`;

function signingKey(applicationKey, dateStamp, region) {
  return hmac(hmac(hmac(hmac(`AWS4${applicationKey}`, dateStamp), region), "s3"), "aws4_request");
}

/** Header-signed S3 request against the virtual-hosted bucket endpoint. */
export async function b2Fetch(config, method, path, { query = {}, body, contentType } = {}) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.bucket}.${config.endpoint}`;
  const payloadHash = sha256Hex(body ?? new Uint8Array(0));
  const headers = { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const names = Object.keys(headers).sort();
  const canonicalQuery = Object.keys(query).sort().map((n) => `${uriEncode(n)}=${uriEncode(query[n])}`).join("&");
  const canonicalRequest = [
    method,
    canonicalUri(path),
    canonicalQuery,
    names.map((n) => `${n}:${headers[n].trim()}\n`).join(""),
    names.join(";"),
    payloadHash,
  ].join("\n");
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const signature = createHmac("sha256", signingKey(config.applicationKey, dateStamp, config.region))
    .update(stringToSign, "utf8")
    .digest("hex");
  const url = `https://${host}${canonicalUri(path)}${canonicalQuery ? `?${canonicalQuery}` : ""}`;
  return fetch(url, {
    method,
    headers: {
      ...headers,
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.keyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`,
    },
    body,
  });
}

/** HEAD → { exists, size } (404 is not an error). */
export async function b2Head(config, path) {
  const res = await b2Fetch(config, "HEAD", path);
  if (res.status === 404) return { exists: false, size: null };
  if (!res.ok) throw new Error(`B2 HEAD ${path}: HTTP ${res.status}`);
  const len = res.headers.get("content-length");
  return { exists: true, size: len === null ? null : Number(len) };
}

export async function b2Put(config, path, body, contentType) {
  const res = await b2Fetch(config, "PUT", path, { body, contentType });
  if (!res.ok) throw new Error(`B2 PUT ${path}: HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
}

export async function b2Delete(config, path) {
  const res = await b2Fetch(config, "DELETE", path);
  if (!res.ok && res.status !== 404) throw new Error(`B2 DELETE ${path}: HTTP ${res.status}`);
}

const xmlUnescape = (v) =>
  v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** ListObjectsV2 with pagination → [{ key, size }]. */
export async function b2List(config, prefix = "") {
  const objects = [];
  let token;
  do {
    const query = { "list-type": "2", prefix };
    if (token) query["continuation-token"] = token;
    const res = await b2Fetch(config, "GET", "", { query });
    if (!res.ok) throw new Error(`B2 LIST prefix=${JSON.stringify(prefix)}: HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
    const xml = await res.text();
    for (const block of xml.match(/<Contents>[\s\S]*?<\/Contents>/g) ?? []) {
      const key = /<Key>([\s\S]*?)<\/Key>/.exec(block)?.[1];
      const size = /<Size>(\d+)<\/Size>/.exec(block)?.[1];
      if (key !== undefined) objects.push({ key: xmlUnescape(key), size: Number(size ?? 0) });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
      ? xmlUnescape(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1] ?? "") || undefined
      : undefined;
  } while (token);
  return objects;
}
