---
phase: 05-first-store-publish-and-github-release
plan: 01
subsystem: build
tags: [manifest-v3, crxjs, vite, chrome-web-store, verify-dist]

requires: []
provides:
  - "EXPECTED_DESCRIPTION build-time invariant in scripts/verify-dist.mjs"
  - "manifest.description carrying the locked single-purpose sentence in dist/local and dist/store"
  - "manifest.icons / action.default_icon wired to the existing repo-root icons/*.png files"
  - "icon-existence build gate in verify-dist.mjs"
affects: [05-02, 05-03, 05-04, 05-05, 05-06, chrome-web-store-listing, github-zip-release]

actuals:
  tokens: 4700
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Manual character-for-character sync between src/manifest.config.ts and scripts/verify-dist.mjs constants (EXPECTED_DESCRIPTION), enforced by the build's own verify gate rather than a shared import"

key-files:
  created:
    - tests/fixtures/dist-samples/invalid-wrong-description/manifest.json
    - tests/fixtures/dist-samples/invalid-missing-icon/manifest.json
    - tests/fixtures/dist-samples/valid-local/icons/icon16.png
    - tests/fixtures/dist-samples/valid-local/icons/icon48.png
    - tests/fixtures/dist-samples/valid-local/icons/icon128.png
    - tests/fixtures/dist-samples/valid-store/icons/icon16.png
    - tests/fixtures/dist-samples/valid-store/icons/icon48.png
    - tests/fixtures/dist-samples/valid-store/icons/icon128.png
  modified:
    - src/manifest.config.ts
    - scripts/verify-dist.mjs
    - tests/build/verify-dist.test.ts
    - tests/fixtures/dist-samples/valid-local/manifest.json
    - tests/fixtures/dist-samples/valid-store/manifest.json

key-decisions:
  - "Locked purpose sentence: \"Automatically skips in-stream video ads on YouTube's watch page.\" — matches Phase 3 (Skip Core) scope only, deliberately omits cosmetic/network claims that ship in Phase 6"
  - "Icon paths (icons/icon16.png etc.) resolve relative to project root, matching the existing src/background/index.ts convention, so the already-present repo-root icons/ directory (from the plain-JS prototype) is reused as-is with no new production PNGs needed"
  - "invalid-missing-icon fixture given a key field (matching valid-local's expectKey:true shape) instead of mirroring valid-store's keyless shape as literally specified — a keyless fixture under expectKey:true trivially satisfies the RED assertion via the pre-existing key-presence error, whose message accidentally contains the substring 'icon' from the fixture's own directory name (invalid-missing-icon), producing a false-passing RED test that never exercised the new icon-check logic"

patterns-established:
  - "verify-dist.mjs check pattern: walk a list of manifest-declared paths, existsSync() each one relative to distDir, push a descriptive error string per miss — now used by rule_resources and icons alike"

requirements-completed: [DIST-04]

coverage:
  - id: D1
    description: "Both dist/local/manifest.json and dist/store/manifest.json declare description equal to the locked purpose sentence; npm run build fails if it drifts"
    requirement: "DIST-04"
    verification:
      - kind: unit
        ref: "tests/build/verify-dist.test.ts#errors when description does not match the expected purpose sentence"
        status: pass
      - kind: integration
        ref: "npm run build (grep -F confirms description string in dist/local/manifest.json and dist/store/manifest.json)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Both dist/local and dist/store declare icons/action.default_icon resolving to real PNG files in the build output; npm run build fails if an icon path is missing"
    requirement: "DIST-04"
    verification:
      - kind: unit
        ref: "tests/build/verify-dist.test.ts#errors when an icon path does not exist"
        status: pass
      - kind: integration
        ref: "npm run build (test -f dist/local/icons/icon128.png and dist/store/icons/icon128.png both succeed)"
        status: pass
    human_judgment: false

duration: 13min
completed: 2026-08-14
status: complete
---

# Phase 5 Plan 1: Manifest Description and Icon Build-Time Invariants Summary

**Locked the Chrome Web Store single-purpose description and wired the extension icon into `src/manifest.config.ts`, both enforced as `npm run build` failures via new checks in `scripts/verify-dist.mjs`.**

## Performance

- **Duration:** 13 min
- **Started:** 2026-08-14T15:21:00Z
- **Completed:** 2026-08-14T15:34:00Z
- **Tasks:** 2
- **Files modified:** 13

## Accomplishments
- `EXPECTED_DESCRIPTION` constant added to `scripts/verify-dist.mjs`, checked against `manifest.description` in `verify()`; the string `"Automatically skips in-stream video ads on YouTube's watch page."` now lands verbatim in both `dist/local/manifest.json` and `dist/store/manifest.json`
- `icons` and `action.default_icon` fields added to `src/manifest.config.ts`, referencing the pre-existing repo-root `icons/icon16.png`, `icon48.png`, `icon128.png` — CRXJS copies them into `dist/local/icons/` and `dist/store/icons/` on every build
- Icon-existence check added to `verify()`: fails the build if `manifest.icons` is empty, or if any declared icon path does not resolve inside the build output directory
- `npm run ci` (lint, typecheck, test, build) passes clean — 69 tests, 15 test files

## Task Commits

Each task was committed atomically:

1. **Task 1: Lock the purpose sentence as a build-time invariant (manifest.description)** - `efdd82c` (feat, TDD RED/GREEN)
2. **Task 2: Wire the extension icon into the manifest and gate its presence in the build output** - `41f68bb` (feat, TDD RED/GREEN)

_Note: tdd="true" tasks followed RED (failing test added first, confirmed failing) then GREEN (implementation added, confirmed passing) within each single commit per this project's existing verify-dist.mjs TDD convention — the test file changes for both tasks' RED cases were combined into the Task 1 commit since both were authored together before either GREEN implementation._

## Files Created/Modified
- `src/manifest.config.ts` - Added `description`, `icons`, and `action.default_icon` fields to the manifest object
- `scripts/verify-dist.mjs` - Added `EXPECTED_DESCRIPTION` constant, description-equality check, and icon-existence check to `verify()`
- `tests/build/verify-dist.test.ts` - Added two test cases: description mismatch and missing icon path
- `tests/fixtures/dist-samples/valid-local/manifest.json` - Added `description` and `icons` fields
- `tests/fixtures/dist-samples/valid-store/manifest.json` - Added `description` and `icons` fields
- `tests/fixtures/dist-samples/invalid-wrong-description/manifest.json` - New fixture with a deliberately wrong description
- `tests/fixtures/dist-samples/invalid-missing-icon/manifest.json` - New fixture with an `icons` field pointing at non-existent files
- `tests/fixtures/dist-samples/valid-local/icons/*.png`, `tests/fixtures/dist-samples/valid-store/icons/*.png` - Zero-byte placeholder icon files (existsSync only checks presence)

## Decisions Made
- Icon paths in `manifest.config.ts` resolve relative to project root (same convention as `src/background/index.ts`), so the existing repo-root `icons/` directory (carried over from the plain-JS prototype) supplies the real PNGs with no new production assets needed
- Fixed the `invalid-missing-icon` fixture to include a `key` field (deviating from the plan's literal "mirror valid-store's keyless shape" instruction) — see Deviations below

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed a false-passing RED test in Task 2's icon-check fixture**
- **Found during:** Task 2 RED phase
- **Issue:** The plan specified creating `invalid-missing-icon/manifest.json` "with the same valid shape as valid-store" (which has no `key` field) under `expectKey: true`. That combination makes `verify()`'s pre-existing key-presence check fire ("expected 'key' field, none found"), and because the fixture's own directory name is `invalid-missing-icon`, that unrelated error string already contains the substring `icon` — so `errors.some((e) => e.includes('icon'))` was `true` *before* any icon-check logic existed, i.e., the RED test passed when it should have failed. This violates the TDD fail-fast rule (a test passing before implementation must be investigated, not proceeded past).
- **Fix:** Added a `key: "AAAA"` field to the fixture (matching `valid-local`'s `expectKey: true` shape instead of `valid-store`'s), which suppresses the key-presence error and isolates the test to genuinely require the new icon-check logic. Re-verified RED (test failed with 0 errors returned) before implementing GREEN.
- **Files modified:** tests/fixtures/dist-samples/invalid-missing-icon/manifest.json
- **Verification:** `npx vitest run tests/build/verify-dist.test.ts` — confirmed the icon test failed before the GREEN implementation and passed after
- **Committed in:** 41f68bb (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug fix — TDD fixture correction)
**Impact on plan:** Necessary to keep the icon-check test meaningful; no scope creep. The plan's stated outcome (icon-existence gate working) is unchanged.

## Issues Encountered
None beyond the deviation documented above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `EXPECTED_DESCRIPTION` in `scripts/verify-dist.mjs` is now the single source of truth every later plan in this phase (README, privacy.html, store listing copy) should copy verbatim
- Both `dist/local` and `dist/store` ship a real, non-placeholder icon at three sizes — the extension will show a real toolbar/`chrome://extensions` icon instead of Chrome's generic default
- No blockers for subsequent 05-0x plans

---
*Phase: 05-first-store-publish-and-github-release*
*Completed: 2026-08-14*

## Self-Check: PASSED

All created/modified files confirmed present on disk; both task commit hashes (`efdd82c`, `41f68bb`) confirmed in git log.
