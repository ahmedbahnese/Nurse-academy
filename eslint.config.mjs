/**
 * ESLint flat config — Nurse Academy (Next.js 15.5.29 + React 19 + TypeScript 5.9).
 *
 * Version pairing (Batch 33 alignment, 2026-12-31):
 * - `eslint` ^9.39.5 — NOT eslint 10 (bundled plugins' peer ranges end
 *   at eslint ^9).
 * - `eslint-config-next` ^15.5.29 — aligned with `next` 15.5.29
 *   (previously ^16.4.6, the Next 16 line). The 15.5 config is legacy
 *   eslintrc format, so it is loaded through @eslint/eslintrc FlatCompat
 *   (added as a direct devDependency in the same change; pnpm-lock.yaml
 *   regenerated with pnpm 11.25.0, the repo's packageManager).
 * - `typescript-eslint` ^8.74.0 — installed as a direct devDependency,
 *   but NOT spread in separately: `next/typescript` already enables
 *   @typescript-eslint/recommended. Spreading it again would only
 *   duplicate those rules.
 *
 * Scope: only the two recommended sets above. No stylistic / formatting
 * rules are enabled — this config must never reformat the repo. Run with
 * `pnpm lint` (or `./node_modules/.bin/eslint .`).
 */

import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const config = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // Global ignores: build output, dependencies, generated types, and
    // binary assets (fonts / images) must never be linted.
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "next-env.d.ts",
      "tsconfig.tsbuildinfo",
      "public/**",
      "supabase/**",
    ],
  },
  {
    // Tests and the smoke script are plain Node, not React components:
    // the Next.js rules (e.g. @next/next/no-html-link-for-pages) do not
    // apply, and `console` is the intended output channel there.
    files: ["tests/**/*.ts", "scripts/**/*.mjs"],
    rules: {
      "no-console": "off",
    },
  },
];

export default config;
