/**
 * ESLint flat config — Nurse Academy (Next.js 15.5.29 + React 19 + TypeScript 5.9).
 *
 * Version pairing (verified 2026-11-30):
 * - `eslint` 9.39.5 — NOT eslint 10. `eslint-config-next@16.4.6` itself
 *   accepts eslint >= 9, but the plugins it bundles (eslint-plugin-import
 *   2.32, eslint-plugin-jsx-a11y 6.10, eslint-plugin-react 7.37) declare
 *   peer ranges ending at eslint ^9, so eslint 10 leaves those peers
 *   unmet (`pnpm peers check` fails). eslint 9.39.5 satisfies everything.
 * - `eslint-config-next` 16.4.6 — the version that resolves for this repo
 *   (latest at install time). It ships native flat-config arrays
 *   (`core-web-vitals`, `typescript`); no eslintrc FlatCompat shim needed.
 *   It is the Next 16 line, but the rules it enables are the standard
 *   Next + React + a11y recommended sets and apply cleanly to this
 *   Next 15.5 codebase.
 * - `typescript-eslint` 8.74.0 — installed as a direct devDependency, but
 *   NOT spread in separately: `eslint-config-next/typescript` already
 *   bundles typescript-eslint's recommended rules + parser (its 5th block
 *   is the recommended set). Spreading `tseslint.configs.recommended`
 *   again would only duplicate those rules.
 *
 * Scope: only the two recommended sets above. No stylistic / formatting
 * rules are enabled — this config must never reformat the repo. Run with
 * `pnpm lint` (or `./node_modules/.bin/eslint .`).
 *
 * Pre-existing violations in files this config now covers are NOT all
 * fixed in the same change: the 2026-11-30 lint baseline (see the
 * batch-3 report) lists them by file for the coordinator to decide.
 */

import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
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
