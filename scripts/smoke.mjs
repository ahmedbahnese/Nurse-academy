#!/usr/bin/env node
/**
 * Smoke test — Nurse Academy (batch 3).
 *
 * Usage: `pnpm smoke` (or `node scripts/smoke.mjs` from the repo root).
 * Exit code 0 = pass, non-zero = fail. Plain Node, no dependencies.
 *
 * Steps:
 *   1. typecheck — `./node_modules/.bin/tsc --noEmit`
 *   2. build     — `./node_modules/.bin/next build`
 *   3. route check — every expected batch-3 route must exist as a page.
 *
 * ROUTE-CHECK METHOD: scanning the `app` tree for `page.tsx` files
 * (chosen over parsing `next build` stdout). Rationale: the build's printed route table
 * is presentation output whose format varies between Next versions, while
 * the file tree IS the route table in the App Router — one `page.tsx`
 * per route, deterministically. The build in step 2 still runs, so a
 * broken build fails the smoke even if every file exists; the scan then
 * additionally pins the exact route list, including dynamic segments
 * (`[slug]`, `[id]`, `[assignmentId]`), which the build table also prints
 * but in a form that is awkward to parse reliably.
 *
 * Route derivation: `app/foo/[bar]/page.tsx` → `/foo/[bar]`;
 * `app/page.tsx` → `/`. Route-group segments `(...)`, parallel-route
 * slots `@...` and private folders `_...` are skipped if ever added.
 *
 * NOTE: this script reads the working tree as it is when it runs. During
 * a multi-worker batch, a route owned by another worker may not exist
 * yet — a missing route then means "not landed yet", not "broken".
 */

import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(REPO_ROOT, "node_modules", ".bin");

/** Every route the batch-3 scope requires to exist. */
const EXPECTED_ROUTES = [
  "/",
  "/about",
  "/contact",
  "/help",
  "/faq",
  "/privacy",
  "/terms",
  "/module-disabled",
  "/dashboard/instructor/courses/[id]/assignments/new",
  "/dashboard/notifications",
  "/dashboard/messages",
  "/cms/[slug]",
  "/admin/cms",
  "/admin/media",
  "/admin/opportunities",
  "/courses/[slug]/assignments/[assignmentId]",
];

const failures = [];

function step(name, command, args) {
  console.log(`\n[smoke] ${name}: ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    stdio: "inherit",
    shell: false,
  });
  if (result.error) {
    failures.push(`${name}: could not start (${result.error.message})`);
    return false;
  }
  if (result.status !== 0) {
    failures.push(`${name}: exited with code ${result.status}`);
    return false;
  }
  console.log(`[smoke] ${name}: OK`);
  return true;
}

/** Recursively collect every page.tsx route under `app`. */
function collectRoutes(dir, prefix) {
  const routes = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      // Skip route groups, parallel slots and private folders.
      if (entry.startsWith("(") || entry.startsWith("@") || entry.startsWith("_")) continue;
      routes.push(...collectRoutes(full, `${prefix}/${entry}`));
    } else if (entry === "page.tsx") {
      routes.push(prefix === "" ? "/" : prefix);
    }
  }
  return routes;
}

step("typecheck", path.join(BIN, "tsc"), ["--noEmit"]);
step("build", path.join(BIN, "next"), ["build"]);

console.log("\n[smoke] route check: scanning app/**/page.tsx");
const found = collectRoutes(path.join(REPO_ROOT, "app"), "");
const missing = EXPECTED_ROUTES.filter((route) => !found.includes(route));
console.log(`[smoke] found ${found.length} page routes`);
if (missing.length > 0) {
  failures.push(`route check: missing ${missing.length} route(s): ${missing.join(", ")}`);
  console.log(`[smoke] MISSING: ${missing.join(", ")}`);
} else {
  console.log("[smoke] route check: all expected routes present");
}

if (failures.length > 0) {
  console.error(`\n[smoke] FAIL (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log("\n[smoke] PASS: typecheck + build + all expected routes present");
