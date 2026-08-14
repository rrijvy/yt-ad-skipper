---
phase: 02-pure-decision-core-and-selector-registry
plan: 03
subsystem: infra
tags: [npm-scripts, eslint, typescript-eslint, project-service, ci]

# Dependency graph
requires:
  - phase: 02-pure-decision-core-and-selector-registry (plans 02-01, 02-02)
    provides: src/core/decide.ts (pure decision core under tsconfig.core.json) and the eslint.config.mjs core-purity / selector-centralization boundary blocks this plan's ci script proves
provides:
  - "npm run ci: chains lint, typecheck, test, and build into one always-green command"
  - "tsconfig.tests.json: a real composite TS project for tests/**/*.ts, vite.config.ts, vitest.config.ts, referenced from root tsconfig.json"
affects: [phase-03-content-script-wiring, any future phase that adds new test files or root-level *.ts config files]

# Actuals (#2632)
actuals:
  tokens: 544
  tasks: 1
  commits: 1

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "npm run ci is the single concrete owner of ROADMAP's 'the build' success criterion — npm run build alone never ran lint or typecheck (RESEARCH.md Pitfall 5)"
    - "Test files and root tooling configs (vite.config.ts, vitest.config.ts) get their own composite tsconfig project (tsconfig.tests.json) referenced from the root solution-style tsconfig.json, rather than being carved out via eslint's projectService allowDefaultProject escape hatch"

key-files:
  created:
    - tsconfig.tests.json
  modified:
    - package.json
    - eslint.config.mjs
    - tsconfig.json

key-decisions:
  - "Fixed a pre-existing, silently-broken eslint parserOptions.projectService 'default project' file-count overflow (>8 files matched the allowDefaultProject globs) discovered while proving npm run ci green on a clean tree -- Rule 3 (blocking issue), since this is precisely the failure mode this plan exists to surface"
  - "Chose a real tsconfig.tests.json project over raising typescript-eslint's maximumDefaultProjectFileMatchCount escape hatch, matching the project's existing pattern of one composite tsconfig per source area (app/core/mainworld) and avoiding a deliberately-discouraged config knob"

patterns-established:
  - "Adding a new tests/** file or root *.ts config file now falls under tsconfig.tests.json's include globs automatically -- no eslint.config.mjs edit needed unless the new file lives outside tests/**, vite.config.ts, or vitest.config.ts"

requirements-completed: [ENG-03]

coverage:
  - id: D1
    description: "npm run ci exists and chains lint, typecheck, test, and build into one always-green command"
    requirement: "ENG-03"
    verification:
      - kind: other
        ref: "npm run ci (clean tree) -- exit 0, logged in /tmp/ci_clean_run.log equivalent run"
        status: pass
    human_judgment: false
  - id: D2
    description: "npm run ci fails on a real src/core/** purity-boundary violation (navigator reference) and recovers to green after the violation is reverted"
    requirement: "ENG-03"
    verification:
      - kind: other
        ref: "npm run ci (with temporary navigator.userAgent read in decide.ts) -- exit 1, no-restricted-globals ENG-03 error; npm run ci (after git checkout -- src/core/decide.ts) -- exit 0"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-08-14
status: complete
---

# Phase 02 Plan 03: CI Gate Summary

**Added `npm run ci` (lint && typecheck && test && build) as the single always-green owner of ROADMAP's build-gate success criterion, and proved it end-to-end with a real, reverted `src/core/**` purity violation.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-08-14T02:11:08Z
- **Completed:** 2026-08-14T02:16:33Z
- **Tasks:** 1
- **Files modified:** 4 (package.json, eslint.config.mjs, tsconfig.json, tsconfig.tests.json created)

## Accomplishments

- `npm run ci` script added to `package.json`, chaining `npm run lint && npm run typecheck && npm test && npm run build`
- Adversarial proof: a temporary `navigator.userAgent` read added to `src/core/decide.ts` made `npm run ci` exit non-zero, failing at the lint stage with the exact `no-restricted-globals` ENG-03 message ("src/core/** must stay pure — no DOM/host access"), plus TypeScript-inferred `no-unsafe-*` errors on the same line since `navigator` is undeclared under `tsconfig.core.json`'s `types: []`
- Reverted the violation via `git checkout -- src/core/decide.ts`; `npm run ci` returned to exit 0
- Discovered and fixed a pre-existing, silent break in `npm run ci`'s lint stage: ESLint's `projectService.allowDefaultProject` glob list matched 9 files (over its 8-file safety cap), which had been failing since at least the 02-02 commit but was never caught because no prior command ran `lint` and `build` together

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire and prove npm run ci as ENG-03's concrete build-gate owner (tracer)** - `b6f840f` (chore)

**Plan metadata:** (this commit)

## Files Created/Modified

- `package.json` - added `"ci": "npm run lint && npm run typecheck && npm test && npm run build"` immediately after `"test"`
- `tsconfig.tests.json` - new composite TS project covering `tests/**/*.ts`, `vite.config.ts`, `vitest.config.ts`, referencing `tsconfig.app.json`, `tsconfig.core.json`, `tsconfig.mainworld.json` for cross-project type resolution; `allowJs`/`checkJs: false` so test imports of `scripts/*.mjs` (plain JS, no ambient types) don't error
- `tsconfig.json` - added `tsconfig.tests.json` to the root solution-style `references` array, alongside the existing app/core/mainworld references
- `eslint.config.mjs` - `parserOptions.projectService` simplified from an object with an `allowDefaultProject` glob list (which had silently drifted past its 8-file cap) to plain `true`, now that every `.ts` file in the repo belongs to a real referenced tsconfig project

## Decisions Made

- Adversarial-proof choice: read `navigator.userAgent` in `decide.ts` rather than importing `document`/`chrome` — a real, minimal one-line violation that both `no-restricted-globals` (eslint.config.mjs's ENG-03 block, added in Plan 02-02) and `tsconfig.core.json`'s `types: []` axis (added in Plan 02-01) would independently catch, proving both layers of the purity boundary are wired into the same chain, not just unit-tested in isolation.
- Fixed the pre-existing eslint default-project overflow via a proper `tsconfig.tests.json` composite project (matching the codebase's established one-tsconfig-per-area pattern) rather than raising `maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING` — the latter is typescript-eslint's own name for a discouraged escape hatch; a real project is the sustainable fix as more test files accumulate in later phases.
- `tsconfig.tests.json` is intentionally *not* wired into a way that would make `tsc --build tsconfig.json` (the `typecheck` script) fail on test-only type errors it wasn't previously checking — it composes cleanly alongside the existing app/core/mainworld references without changing `typecheck`'s prior scope beyond what's structurally required for ESLint's project-service discovery.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Fixed pre-existing eslint projectService default-project file-count overflow**
- **Found during:** Task 1, first clean-tree run of `npm run ci`
- **Issue:** `eslint.config.mjs`'s `allowDefaultProject` glob list (`'*.ts'`, `'tests/build/*.ts'`, `'tests/core/*.test.ts'`, `'tests/content/selectors/*.test.ts'`) matched 9 files — one over typescript-eslint's 8-file safety cap — causing `eslint .` to fail with a hard parsing error on `vitest.config.ts` before any rule ran. Confirmed via `git stash` that this was already broken at HEAD (last commit `8ad09dc`, end of Plan 02-02), not caused by this plan's `package.json` change. This is precisely the "build gate doesn't actually gate" failure mode ENG-03's `npm run ci` exists to catch and prevent recurrence of.
- **Fix:** Added `tsconfig.tests.json` (composite project covering `tests/**/*.ts`, `vite.config.ts`, `vitest.config.ts`, with `references` to `tsconfig.app.json`/`tsconfig.core.json`/`tsconfig.mainworld.json` for cross-project imports and `allowJs: true, checkJs: false` for the plain-JS `scripts/*.mjs` build-script imports in `tests/build/*.test.ts`), referenced it from root `tsconfig.json`, and simplified `eslint.config.mjs`'s `projectService` from the overflowing `allowDefaultProject` list to plain `true`.
- **Files modified:** `tsconfig.tests.json` (new), `tsconfig.json`, `eslint.config.mjs`
- **Verification:** `npm run lint` and `npm run typecheck` both exit 0 on the clean tree; full `npm run ci` exits 0.
- **Committed in:** `b6f840f` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Necessary to make `npm run ci` actually reach green — without it, the plan's own acceptance criterion ("`npm run ci` exits 0") was unsatisfiable on the current tree. No scope creep beyond fixing the blocking failure.

## Issues Encountered

- None beyond the deviation documented above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `npm run ci` is now the concrete, provably-gating command for ENG-03's import-boundary requirement; future phases (and any CI runner) should invoke `npm run ci`, not `npm run build` alone, to get a real pass/fail signal on the purity and selector-centralization boundaries.
- Any new test file added in Phase 3+ under `tests/**` is automatically covered by `tsconfig.tests.json`'s glob — no `eslint.config.mjs` edit needed unless the new file lives outside `tests/**`, `vite.config.ts`, or `vitest.config.ts`.
- No blockers for Phase 3.

---
*Phase: 02-pure-decision-core-and-selector-registry*
*Completed: 2026-08-14*

## Self-Check: PASSED

- FOUND: tsconfig.tests.json
- FOUND: .planning/phases/02-pure-decision-core-and-selector-registry/02-03-SUMMARY.md
- FOUND: b6f840f (task commit, in git log)
