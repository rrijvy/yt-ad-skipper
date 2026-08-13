---
phase: 01-build-skeleton-and-packaging-spine
plan: 02
subsystem: build-tooling
tags: [vite, crxjs, typescript, manifest-v3, packaging]

dependency-graph:
  requires: ["01-01"]
  provides:
    - "npm run build:local / build:store / build / dev / typecheck / lint / test scripts"
    - "src/manifest.config.ts (single defineManifest source of truth, mode-branched)"
    - "vite.config.ts (CRXJS + mode-gated zip plugin)"
    - "solution-style tsconfig split (tsconfig.json, tsconfig.app.json, tsconfig.mainworld.json)"
    - "empty stub entry points: background/index.ts, content/index.ts, mainworld/interceptor.iife.ts, popup/index.html+index.ts"
    - "src/dev-key.ts (committed RSA public key for stable local extension ID)"
  affects:
    - "Every later plan in this phase (verification scripts, ESLint wiring, manual Load-unpacked check) builds on this toolchain"

tech-stack:
  added:
    - "typescript@6.0.3"
    - "vite@8.2.1"
    - "@crxjs/vite-plugin@2.7.1"
    - "@types/chrome@0.2.5"
    - "vite-plugin-zip-pack@1.2.4"
    - "eslint@10.8.1"
    - "@eslint/js@10.0.1"
    - "typescript-eslint@8.67.0"
    - "prettier@3.9.6"
    - "eslint-config-prettier@10.1.8"
    - "globals@17.11.0"
    - "vitest@4.1.10"
  patterns:
    - "Two chained `vite build` invocations (--mode + --outDir) drive one npm run build, sharing one manifest.config.ts, diverging on the key field"
    - "Solution-style tsconfig references split: MAIN-world leaf excludes @types/chrome so a stray chrome.* call fails tsc --build, not a silent runtime error"
    - "MAIN-world entry point declared inline in manifest.config.ts's content_scripts array with world: 'MAIN' and .iife naming — no manual Rollup build input"

key-files:
  created:
    - package.json
    - tsconfig.json
    - tsconfig.app.json
    - tsconfig.mainworld.json
    - vite.config.ts
    - vitest.config.ts
    - src/manifest.config.ts
    - src/dev-key.ts
    - src/background/index.ts
    - src/content/index.ts
    - src/mainworld/interceptor.iife.ts
    - src/popup/index.html
    - src/popup/index.ts
  modified:
    - .gitignore

decisions:
  - "Vite mode string renamed from 'local' to 'unpacked' (discovered blocker, see Deviations) — npm script names (build:local) and output directory (dist/local) kept unchanged since only the --mode CLI value was reserved"

metrics:
  duration: "~15min"
  completed: 2026-08-14

actuals:
  tokens: 1064
  tasks: 1
  commits: 1

status: complete
---

# Phase 1 Plan 2: Build Skeleton and Packaging Spine — Dual-Mode CRXJS/Vite Build Pipeline Summary

Two chained `vite build` invocations, mode-branched via a renamed `unpacked`/`store` Vite `--mode` and split by `--outDir`, produce two structurally divergent manifests (`key` present vs. absent) from one shared `src/manifest.config.ts` — proving RESEARCH.md's MEDIUM-confidence Pattern 2 before any verification tooling is built on top of it.

## What Was Built

- **`package.json`** — initialized via `npm init -y`, then set to `name: yt-ad-skipper`, `version: 0.1.0`, `private: true`, `type: module`, with scripts `dev`, `build:local`, `build:store`, `build`, `typecheck`, `lint`, `test`.
- **Dependency set** — installed exactly the 12 dev dependencies at the pins approved in Plan 01-01 (`npm i -D typescript@6.0.3 vite@8.2.1 @crxjs/vite-plugin@2.7.1 @types/chrome@0.2.5 vite-plugin-zip-pack@1.2.4 eslint@10.8.1 @eslint/js@10.0.1 typescript-eslint@8.67.0 prettier@3.9.6 eslint-config-prettier@10.1.8 globals@17.11.0 vitest@4.1.10`).
- **`.gitignore`** — appended `dist-types/` and `release/` after the existing `*.pem` line, leaving all prior lines unchanged.
- **Solution-style tsconfig split**: `tsconfig.json` (root, references only), `tsconfig.app.json` (SW/content/popup, includes `@types/chrome`), `tsconfig.mainworld.json` (MAIN-world entry only, `types: []`, no chrome ambient types).
- **`src/dev-key.ts`** — a freshly-generated RSA public key (base64, SPKI/DER), committed intentionally to give the local build a stable extension ID.
- **`src/manifest.config.ts`** — single `defineManifest(async (env) => ...)` source of truth; throws on an unrecognized mode; spreads `key: DEV_PUBLIC_KEY` only when `env.mode === 'unpacked'`.
- **`vite.config.ts`** — wires `crx({ manifest })` and conditionally registers `vite-plugin-zip-pack` only when `mode === 'store'`; no manual `rollupOptions.input` (per RESEARCH.md Pitfall 2 / CRXJS issue #865).
- **`vitest.config.ts`** — node environment, `tests/**/*.test.ts` include glob.
- **Four empty-but-real source stubs**: `src/background/index.ts`, `src/content/index.ts`, `src/mainworld/interceptor.iife.ts` (all `export {};`), `src/popup/index.html` + `src/popup/index.ts`.

## Verification Performed

- `npm run build:local` and `npm run build:store` both exit 0.
- `dist/local/manifest.json` contains a `key` field; `dist/store/manifest.json` does not.
- Both manifests declare exactly `permissions: ["declarativeNetRequest","storage"]` and `host_permissions: ["*://*.youtube.com/*"]` (verified via the plan's `<verify>` script — prints `dual-build divergence OK`).
- All six `<acceptance_criteria>` checks passed (manifest existence, key presence/absence, exact `devDependencies` set, tsconfig existence, mainworld tsconfig `types: []`).
- `interceptor.iife.js` is emitted under both `dist/local/src/mainworld/` and `dist/store/src/mainworld/`; grepped for `import `/`export {` tokens — none found, confirming it is a standalone bundle with no dependency imports, not a dynamically-loaded chunk.
- `npm run dev` started, printed the CRXJS/Vite dev-server banner ("Load dist as unpacked extension"), and was stopped cleanly — no parse error. Confirmed no leftover process on the default Vite port (5173) afterward.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] Vite 8 rejects `"local"` as a mode name**
- **Found during:** First `npm run build:local` run
- **Issue:** Vite 8.2.1 throws `Error: "local" cannot be used as a mode name because it conflicts with the .local postfix for .env files` — a hard error from `loadEnv`, not something documented in RESEARCH.md's Pattern 2/3 (which used `--mode local` throughout as the example mode string).
- **Fix:** Renamed the internal Vite `--mode` value from `local` to `unpacked` in `package.json`'s `dev`/`build:local` scripts and in `src/manifest.config.ts`'s mode guard and `key`-field branch. Left the npm script name (`build:local`) and output directory (`dist/local`) unchanged — neither is a reserved Vite identifier, only the literal `--mode` CLI value was. `vite.config.ts`'s `mode === 'store'` branch was unaffected (`store` is not a reserved mode name).
- **Files modified:** `package.json`, `src/manifest.config.ts`
- **Commit:** `14ede0c`

### None Other

No other deviations. Plan executed exactly as written otherwise.

## TDD Gate Compliance

This task is `tdd="true"` but is explicitly the phase's tracer slice, not a unit-testable pure function (per the task's own `<behavior>` text: "its 'test' is the real end-to-end build command, run twice"). No RED/GREEN/REFACTOR commit sequence applies — the single `feat(01-02): ...` commit's verification *is* the real `npm run build:local && npm run build:store` invocation plus the divergence assertion script, matching the plan's stated design. This is expected, not a gap.

## Tracer Feedback Gate

Auto mode is active (`workflow.auto_advance: true`). Re-ran the tracer's `<verify>` command end-to-end after commit — it passed (`dual-build divergence OK`). Logged: `⚡ Tracer verified end-to-end`. This plan has exactly one task (the tracer itself), so there is no expansion task to gate into; the plan is complete once the tracer is proven.

## Known Stubs

None beyond the plan's explicitly-intended empty entry points (`src/background/index.ts`, `src/content/index.ts`, `src/mainworld/interceptor.iife.ts`, `src/popup/index.ts` — all `export {};`). These are deliberate per the plan's objective ("while the two content-script entry points are still deliberately empty stubs") and will be filled in later phases.

## Threat Flags

None. Both threats in this plan's `<threat_model>` (T-01-01 permission-set correctness, T-01-02 key-field zip isolation) are mitigated as designed: the exact permission arrays are hardcoded in `manifest.config.ts` and independently re-verified by the plan's own verify script; the zip plugin is structurally absent from the plugin array (not just conditionally skipped) when `mode !== 'store'`.

## Self-Check: PASSED

All 14 created/modified files confirmed present on disk. Commit `14ede0c` confirmed in `git log --oneline --all`.
