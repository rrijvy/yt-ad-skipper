---
phase: 01-build-skeleton-and-packaging-spine
plan: 05
subsystem: build
tags: [eslint, typescript-strict, npm-scripts, vite, ci-gate]

requires:
  - phase: 01-build-skeleton-and-packaging-spine (plan 03)
    provides: "scripts/verify-dist.mjs runGate() — manifest/permissions build-time gate"
  - phase: 01-build-skeleton-and-packaging-spine (plan 04)
    provides: "scripts/scan-network.mjs runGate() — zero-outbound-network and MAIN-world purity gate"
provides:
  - "npm run build — single command chaining build:local, build:store, and npm run verify; non-zero exit on any gate failure"
  - "npm run verify — chains verify-dist.mjs, scan-network.mjs, lint-permissions.mjs with &&"
  - "eslint.config.mjs — strictTypeChecked + stylisticTypeChecked flat config with no-explicit-any and no-unsafe-* set to error, scoped to tsconfig.app.json + tsconfig.mainworld.json via projectService"
  - "tsconfig.app.json / tsconfig.mainworld.json — strict: true made explicit, skipLibCheck + resolveJsonModule added to unblock a real build against third-party .d.ts noise"
  - "scripts/*.d.mts — type declarations for the three gate scripts so test imports are not silently any-typed"
affects: ["01-06 (any remaining Phase 1 wrap-up plan reads npm run build as the ground truth for ENG-01/DIST-07)", "every later phase's CI/commit gate"]

actuals:
  tokens: 1839
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "npm run verify chains three independent, dependency-free gate scripts with && so the first failure stops the chain and the failing gate's own message is the diagnostic"
    - "skipLibCheck: true is the standard escape valve for third-party .d.ts noise (here: @crxjs/vite-plugin@2.7.1 shipping a type-only import of 'type-fest' it never declares as a dependency) — it does not weaken checking of first-party code"
    - "typescript-eslint projectService + a small, explicit allowDefaultProject glob list (not '**') for root-level config files and tests/build/*.ts, per the parser's own anti-'**'-glob guard"
    - "Co-located .d.mts declaration files for plain .mjs build scripts, so consumers (test files) get real types instead of falling through to an implicit any that strictTypeChecked's no-unsafe-* family would otherwise flag"

key-files:
  created:
    - eslint.config.mjs
    - scripts/verify-dist.d.mts
    - scripts/scan-network.d.mts
    - scripts/lint-permissions.d.mts
  modified:
    - package.json
    - tsconfig.app.json
    - tsconfig.mainworld.json
    - src/manifest.config.ts
    - vite.config.ts

key-decisions:
  - "skipLibCheck: true added to both tsconfig leaves — @crxjs/vite-plugin@2.7.1's shipped .d.mts imports type-fest's IsStringLiteral without declaring type-fest as a dependency, and separately vite/rolldown/fdir's own .d.ts files assume ambient Node types this project's tsconfig.app.json deliberately restricts to types: ['chrome'] only. skipLibCheck is the standard, dependency-free fix; installing type-fest/@types/node as a workaround would have been treated as a package-legitimacy checkpoint under Rule 3's install exclusion, and neither package is actually needed by first-party code."
  - "resolveJsonModule: true + package.json added to tsconfig.app.json's include — manifest.config.ts imports ../package.json for the version field; tsc --build enforces every referenced file be in a project's file list, which package.json (living outside src/) was not."
  - "eslint.config.mjs uses projectService (not project: [...]) — typescript-eslint 8.67's parser now hard-errors when both are set simultaneously ('project does nothing when projectService is enabled'), a behavior the plan's literal snippet predates. projectService with tsconfigRootDir auto-discovers the right leaf via the root tsconfig.json solution file, which is the CLAUDE.md-mandated pattern anyway ('parserOptions.project is superseded for flat config')."
  - "projectService.allowDefaultProject: ['*.ts', 'tests/build/*.ts'] added for vite.config.ts, vitest.config.ts, and the four test files — none of these live under either tsconfig leaf's include globs (both only cover src/**). The parser rejects '**' in allowDefaultProject globs as a known performance footgun, so the list is the explicit small set rather than a recursive tests/** pattern."
  - "eslint.config.mjs's globalIgnores extended to exclude .agents/**, .claude/**, .codex/**, .cursor/**, .hermes/** — these are gitignored agent-tooling scratch directories materialized on disk (not part of this project's source), and eslint . was linting their .cjs files by default, surfacing dozens of 'rule definition not found' parsing errors from inline eslint-disable comments referencing rules this project's .ts-only plugin set never loads."
  - "src/manifest.config.ts's defineManifest callback changed from async (env) => {...} to (env) => {...} — no await was ever used inside it, and @typescript-eslint/require-await (part of strictTypeChecked) correctly flagged it as a real, if harmless, bug. defineManifest's own type accepts a plain (non-Promise) return."
  - "vite.config.ts sets build.modulePreload: false — scan-network.mjs's runGate() (Plan 01-04) correctly flagged a real fetch( call Vite injects into the popup bundle as its modulepreload browser-compat polyfill. The extension's manifest.config.ts already pins minimum_chrome_version: '111' (native modulepreload support since Chrome 66) and the popup is a single HTML entry with nothing else to preload, so the polyfill is dead code that only adds unneeded network-capable surface to a bundle this gate exists specifically to keep network-free. This was the exact deferred triage item flagged in Plan 01-04's Summary."

requirements-completed: [ENG-01, ENG-02, DIST-07]

coverage:
  - id: D1
    description: "npm run build is the single command that chains build:local, build:store, and all three verification gates, and exits non-zero if any gate fails"
    requirement: "DIST-07"
    verification:
      - kind: manual
        ref: "rm -rf dist release && npm run build — observed exit 0, verify-dist OK, scan-network OK, lint-permissions OK printed in order"
        status: pass
    human_judgment: false
  - id: D2
    description: "npm run typecheck && npm run lint both pass on the current tree"
    requirement: "ENG-02"
    verification:
      - kind: manual
        ref: "npm run typecheck && npm run lint — both exit 0"
        status: pass
    human_judgment: false
  - id: D3
    description: "eslint.config.mjs's no-explicit-any rule is set to error and would fail on an explicit any in first-party TypeScript"
    requirement: "ENG-02"
    verification:
      - kind: manual
        ref: "npx eslint --print-config src/background/index.ts confirms @typescript-eslint/no-explicit-any === 'error'"
        status: pass
    human_judgment: false
  - id: D4
    description: "npm run build produces dist/local/manifest.json, dist/store/manifest.json, and release/*.zip from one invocation, from a clean state"
    requirement: "DIST-07"
    verification:
      - kind: manual
        ref: "rm -rf dist release && npm run build && test -f dist/local/manifest.json && test -d dist/local && ls release/*.zip — all present; dist/local manifest has key, dist/store manifest does not"
        status: pass
    human_judgment: false

duration: ~25min
completed: 2026-08-14
status: complete
---

# Phase 1 Plan 5: Build Skeleton and Packaging Spine — Wire Verify Chain and Strict Lint Summary

`npm run build` is now the single command DIST-07 requires — it chains `build:local`, `build:store`, and a new `npm run verify` that runs all three Plan 01-03/01-04 gate scripts in sequence, failing loudly (non-zero exit) on the first violation. `npm run typecheck && npm run lint` enforces ENG-02 for real: `strict: true` is now explicit in both tsconfig leaves, and `eslint.config.mjs`'s `strictTypeChecked` + `no-unsafe-*` rule family catches explicit `any` that `noImplicitAny` alone would miss.

## Performance

- **Duration:** ~25 min
- **Tasks:** 2
- **Files modified:** 9 (5 modified, 4 created)

## Accomplishments

- `package.json`'s `build` script now chains `build:local && build:store && verify`; a new `verify` script chains `verify-dist.mjs && scan-network.mjs && lint-permissions.mjs`.
- `tsconfig.app.json` and `tsconfig.mainworld.json` both carry an explicit `strict: true`, independent of TypeScript 6.0's version-default.
- `eslint.config.mjs` created with `tseslint.configs.strictTypeChecked` + `stylisticTypeChecked`, `no-explicit-any` and the full `no-unsafe-*` family set to `error`, scoped via `projectService` to the two tsconfig leaves.
- A real, clean-state `rm -rf dist release && npm run build` run produces `dist/local/` (with `key`), `dist/store/` (without `key`), and `release/yt-ad-skipper-0.1.0.zip`, with all three gates reporting OK — this is the actual observed outcome, not an inference from Plans 01-03/01-04's isolated fixture runs.
- Resolved Plan 01-04's deferred triage item: the `fetch(` call `scan-network.mjs` found in Vite's own `modulepreload` polyfill (shipped inside the popup bundle) is now eliminated at the source via `build.modulePreload: false`, rather than allowlisted around.

## Task Commits

1. **Task 1: Wire the verify chain into npm run build, enforce strict + no-explicit-any**
   - `ec6e96e` (feat) — package.json build/verify scripts, tsconfig strict+skipLibCheck+resolveJsonModule, eslint.config.mjs, three `.d.mts` declaration files, manifest.config.ts async-fix
2. **Task 2: Run the full build+verify chain and confirm both artifacts exist**
   - `7683812` (fix) — vite.config.ts `build.modulePreload: false`, which was the only thing standing between a clean `npm run build` and a genuinely green run

## Files Created/Modified

- `package.json` — `build` now chains `build:local && build:store && verify`; new `verify` script
- `tsconfig.app.json` / `tsconfig.mainworld.json` — `strict: true`, `skipLibCheck: true`; `tsconfig.app.json` additionally gets `resolveJsonModule: true` and `package.json` in its `include`
- `eslint.config.mjs` (new) — flat config, `strictTypeChecked` + `stylisticTypeChecked`, `no-explicit-any` + `no-unsafe-*` at `error`, `projectService` with a small `allowDefaultProject` list, `globalIgnores` covering `dist/**`, `release/**`, `dist-types/**`, `node_modules/**`, and the gitignored agent-tooling scratch directories (`.agents/**`, `.claude/**`, `.codex/**`, `.cursor/**`, `.hermes/**`)
- `scripts/verify-dist.d.mts`, `scripts/scan-network.d.mts`, `scripts/lint-permissions.d.mts` (new) — type declarations for the three plain-`.mjs` gate scripts, so `tests/build/*.test.ts` imports get real types instead of an implicit `any`
- `src/manifest.config.ts` — dropped the unused `async` keyword on the `defineManifest` callback
- `vite.config.ts` — `build.modulePreload: false`

## Decisions Made

See `key-decisions` in frontmatter — six decisions, all Rule 1/Rule 3 auto-fixes (real bugs or blocking issues directly caused by wiring this plan's own build chain), none architectural.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] `tsc --build` failed against third-party `.d.ts` noise before any first-party code was even reached**
- **Found during:** Task 1, first `npm run typecheck` run after adding `strict: true`
- **Issue:** `@crxjs/vite-plugin@2.7.1`'s shipped `.d.mts` imports `type-fest`'s `IsStringLiteral` type without declaring `type-fest` as a dependency (a real upstream packaging gap); separately, `vite`/`rolldown`/`fdir`'s own `.d.ts` files assume ambient Node globals (`Buffer`, `NodeJS`, `node:fs`) that `tsconfig.app.json`'s `types: ["chrome"]` deliberately excludes.
- **Fix:** Added `skipLibCheck: true` to both tsconfig leaves — the standard, dependency-free fix for third-party declaration-file noise. Confirmed via `git stash` that this failure pre-existed before this plan's changes (Plan 01-02 never actually ran `npm run typecheck` against the real dependency tree).
- **Files modified:** `tsconfig.app.json`, `tsconfig.mainworld.json`
- **Commit:** `ec6e96e`

**2. [Rule 3 - Blocking issue] `manifest.config.ts`'s `package.json` import failed `tsc --build`'s project file-list check**
- **Found during:** Task 1, second `npm run typecheck` run
- **Issue:** `src/manifest.config.ts` imports `../package.json` for the version field, but `tsconfig.app.json`'s `include` only covered `src/**`, and `tsc --build`'s composite-project mode requires every referenced file to be in a project's file list (TS6307).
- **Fix:** Added `resolveJsonModule: true` and `"package.json"` to `tsconfig.app.json`'s `include`.
- **Files modified:** `tsconfig.app.json`
- **Commit:** `ec6e96e`

**3. [Rule 1 - Bug] `eslint.config.mjs`'s literal plan snippet set both `projectService: true` and `project: [...]` simultaneously, which typescript-eslint 8.67 hard-errors on**
- **Found during:** Task 1, first `npm run lint` run
- **Issue:** `Parsing error: Enabling "project" does nothing when "projectService" is enabled.` — a parser behavior that postdates the plan's snippet.
- **Fix:** Removed the `project` array, kept `projectService: true` with `tsconfigRootDir: import.meta.dirname` so the parser auto-discovers the correct leaf via the root `tsconfig.json` solution file (this also matches CLAUDE.md's explicit guidance that `parserOptions.project` is superseded for flat config).
- **Files modified:** `eslint.config.mjs`
- **Commit:** `ec6e96e`

**4. [Rule 1 - Bug] `eslint .` was linting gitignored agent-tooling scratch directories and failing on their inline eslint-disable comments**
- **Found during:** Task 1, first `npm run lint` run
- **Issue:** `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `.hermes/` are gitignored scratch directories materialized on disk by the GSD tooling itself, not part of this project's source. ESLint's flat config lints all JS-like files under cwd by default; their `.cjs` files carry inline `eslint-disable` comments referencing rules (`n/no-process-exit`, `@typescript-eslint/no-require-imports`, etc.) that this project's `.ts`-only plugin config never registers, producing dozens of "rule definition not found" parsing errors.
- **Fix:** Extended `globalIgnores` in `eslint.config.mjs` to exclude all five directories.
- **Files modified:** `eslint.config.mjs`
- **Commit:** `ec6e96e`

**5. [Rule 1 - Bug] Test files and root config files (`vite.config.ts`, `vitest.config.ts`, `tests/build/*.test.ts`) aren't covered by either tsconfig leaf, so `projectService` couldn't resolve a project for them**
- **Found during:** Task 1, subsequent `npm run lint` runs
- **Issue:** `Parsing error: ... was not found by the project service.` Neither `tsconfig.app.json` nor `tsconfig.mainworld.json` includes `vite.config.ts`, `vitest.config.ts`, or `tests/**` (both leaves only cover `src/**`), and the root `tsconfig.json` solution file has `"files": []`.
- **Fix:** Added `projectService.allowDefaultProject: ['*.ts', 'tests/build/*.ts']` — an explicit small list rather than a recursive `tests/**/*.ts` glob, since typescript-eslint's parser hard-rejects `**` in `allowDefaultProject` as a known performance footgun.
- **Files modified:** `eslint.config.mjs`
- **Commit:** `ec6e96e`

**6. [Rule 2 - Missing critical functionality] Test imports of the plain-`.mjs` gate scripts were silently `any`-typed, which `strictTypeChecked`'s `no-unsafe-*` family correctly flagged as 70 errors across the four test files**
- **Found during:** Task 1, after fixing the project-resolution issues above
- **Issue:** `tests/build/*.test.ts` import `verify`, `scanNetwork`, `checkMainWorldIife`, and `lintPermissions` from the three plain `.mjs` gate scripts. Without type declarations, these imports resolve to an implicit `any`, which is precisely the class of escape hatch this plan's ESLint wiring exists to catch — and it caught it, correctly, in test code rather than first-party extension code.
- **Fix:** Added co-located `.d.mts` declaration files (`scripts/verify-dist.d.mts`, `scripts/scan-network.d.mts`, `scripts/lint-permissions.d.mts`) declaring the real exported function signatures, so the imports get real types instead of `any`.
- **Files modified:** `scripts/verify-dist.d.mts`, `scripts/scan-network.d.mts`, `scripts/lint-permissions.d.mts` (all new)
- **Commit:** `ec6e96e`

**7. [Rule 1 - Bug] `src/manifest.config.ts`'s `defineManifest` callback was declared `async` with no `await` inside it**
- **Found during:** Task 1, final `npm run lint` run
- **Issue:** `@typescript-eslint/require-await` (part of `strictTypeChecked`) flagged `async (env) => {...}` as having no `await` expression — a real, if harmless, leftover from early scaffolding.
- **Fix:** Removed `async`; `defineManifest`'s type accepts a plain, non-Promise return.
- **Files modified:** `src/manifest.config.ts`
- **Commit:** `ec6e96e`

**8. [Rule 1 - Bug] `scan-network.mjs` correctly failed a genuine clean-build run on a real `fetch(` call in Vite's own `modulepreload` polyfill**
- **Found during:** Task 2, first `rm -rf dist release && npm run build` run
- **Issue:** This was the exact deferred triage item flagged in Plan 01-04's Summary. Vite injects a `modulepreload` browser-compat polyfill (containing a real `fetch(` call) into the popup bundle by default. The extension's own manifest already pins `minimum_chrome_version: '111'` (native `modulepreload` support since Chrome 66), and the popup is a single HTML entry with nothing else to preload, so the polyfill provides zero benefit while adding real network-capable surface to a bundle this gate exists specifically to keep network-free.
- **Fix:** Set `build.modulePreload: false` in `vite.config.ts` — this removes the polyfill (and its `fetch(` call) from the shipped bundle entirely, rather than allowlisting or weakening `scan-network.mjs`'s gate.
- **Files modified:** `vite.config.ts`
- **Commit:** `7683812`

## Issues Encountered

None beyond the deviations documented above — all were resolved within this plan's scope and did not require an architectural decision (Rule 4 never triggered).

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

`npm run build` is now the real, single ground-truth command for ENG-01, ENG-02, and DIST-07: a clean-state run produces `dist/local/`, `dist/store/`, and `release/*.zip`, with `verify-dist OK`, `scan-network OK`, and `lint-permissions OK` all printed and no failing gate silently ignored. `npm run typecheck && npm run lint` is the fast per-commit check, and both are genuinely enforcing `strict: true` plus a real `no-explicit-any` / `no-unsafe-*` barrier — proven by the fact that this plan's own execution surfaced and fixed 8 real issues the lint/typecheck wiring caught, none of them pre-existing false alarms.

Plan 01-06 (or whatever closes out Phase 1) can treat `npm run build`'s exit code as the actual trust boundary described in this plan's threat model — no further wiring work is needed.

---
*Phase: 01-build-skeleton-and-packaging-spine*
*Completed: 2026-08-14*

## Self-Check: PASSED

All 9 created/modified files confirmed present on disk. Commits `ec6e96e`, `7683812` confirmed in `git log --oneline --all`.
