import { getB2Config, headObject, isB2MediaEnabled, listObjects, putObject } from "@/lib/b2-storage";
import type { SourceObject, TargetObject } from "@/lib/media-migration";

/**
 * Batch 32 — server adapters for the admin media-migration endpoint.
 *
 * SERVER-ONLY. Reads B2_* plus SUPABASE_SERVICE_ROLE_KEY from the
 * environment. The service-role key is required because the private
 * `course-resources` bucket's RLS policies only expose objects referenced
 * by lesson_resources/media_assets to a signed-in admin — unreferenced
 * objects (e.g. checklist images) would be silently missed. The key is
 * used only inside the admin-gated route, is never returned in any
 * response, and must never be prefixed NEXT_PUBLIC_ or logged.
 *
 * Nothing here deletes or modifies the Supabase source bucket.
 */

export const SOURCE_BUCKET = "course-resources";

type Env = Record<string, string | undefined>;

export type MigrationConfigStatus = {
  b2Configured: boolean;
  b2MediaEnabled: boolean;
  bucket: string | null;
  region: string | null;
  sourceConfigured: boolean;
  /** Env var NAMES still missing (never values). */
  missing: string[];
};

export function migrationConfigStatus(env: Env = process.env): MigrationConfigStatus {
  const b2 = getB2Config(env);
  const missing: string[] = [];
  if (!b2) {
    for (const name of ["B2_KEY_ID", "B2_APPLICATION_KEY", "B2_BUCKET", "B2_ENDPOINT"]) {
      if (!(env[name] ?? "").trim()) missing.push(name);
    }
    if (missing.length === 0) missing.push("B2_REGION");
  }
  const sourceConfigured = Boolean((env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim());
  if (!sourceConfigured) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  return {
    b2Configured: b2 !== null,
    b2MediaEnabled: isB2MediaEnabled(env),
    bucket: b2?.bucket ?? null,
    region: b2?.region ?? null,
    sourceConfigured,
    missing,
  };
}

function supabaseSource(env: Env): { url: string; headers: Record<string, string> } {
  const url = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !serviceKey) throw new Error("source-not-configured");
  return { url, headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } };
}

/** Recursively list every object in the source bucket (Storage REST). */
export async function listSourceObjects(env: Env = process.env): Promise<SourceObject[]> {
  const { url, headers } = supabaseSource(env);
  const found: SourceObject[] = [];
  async function walk(dir: string): Promise<void> {
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const res = await fetch(`${url}/storage/v1/object/list/${SOURCE_BUCKET}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: dir, limit: pageSize, offset, sortBy: { column: "name", order: "asc" } }),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Supabase list failed: HTTP ${res.status}`);
      const rows = (await res.json()) as {
        id: string | null;
        name: string;
        metadata?: { size?: number; mimetype?: string } | null;
      }[];
      for (const row of rows) {
        const path = dir ? `${dir}/${row.name}` : row.name;
        if (row.id === null) {
          await walk(path);
        } else {
          found.push({
            path,
            size: typeof row.metadata?.size === "number" ? row.metadata.size : null,
            mimeType: row.metadata?.mimetype ?? "application/octet-stream",
          });
        }
      }
      if (rows.length < pageSize) break;
    }
  }
  await walk("");
  return found;
}

export async function downloadSourceObject(path: string, env: Env = process.env): Promise<Uint8Array> {
  const { url, headers } = supabaseSource(env);
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${url}/storage/v1/object/${SOURCE_BUCKET}/${encoded}`, { headers, cache: "no-store" });
  if (!res.ok) throw new Error(`Supabase download failed: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function listTargetObjects(env: Env = process.env): Promise<TargetObject[]> {
  return listObjects("", env);
}

export async function putTargetObject(
  path: string,
  bytes: Uint8Array,
  mimeType: string,
  env: Env = process.env
): Promise<void> {
  return putObject(path, bytes, mimeType, env);
}

export async function targetObjectSize(path: string, env: Env = process.env): Promise<number | null> {
  const head = await headObject(path, env);
  return head.exists ? head.size : null;
}
