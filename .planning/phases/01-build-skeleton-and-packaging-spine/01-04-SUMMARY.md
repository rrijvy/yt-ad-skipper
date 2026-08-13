---
phase: 01-build-skeleton-and-packaging-spine
plan: 04
subsystem: testing
tags: [vitest, build-time-assertion, network-scan, mv3, tdd]

requires:
  - phase: 01-build-skeleton-and-packaging-spine (plan 02)
    provides: "Real dist/local and dist/store bundles, including a proven-standalone src/mainworld/interceptor.iife.ts bundle, to validate scan logic against"
provides:
  - "scripts/scan-network.mjs: scanNetwork(distDir) — static-analysis scan of every shipped .js file for call-syntax network tokens (fetch(, XMLHttpRequest, sendBeacon(, new WebSocket()"
  - "scripts/scan-network.mjs: checkMainWorldIife(distDir, hint) — asserts the MAIN-world bundle carries no cross-chunk import/export token"
  - "scripts/scan-network.mjs: runGate() CLI entrypoint running both scans against dist/local and dist/store"
affects: ["01-05 (wires runGate/these scans into npm run verify)", "Phase 5 (DIST-05 privacy claim)"]

actuals:
  tokens: 1025
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Build-time bundle scans as pure functions (distDir -> errors[]) over the shipped artifact, zero runtime npm dependencies — only node:fs/node:path/node:url built-ins"
    - "Regex call-syntax tokens (e.g. /fetch\\(/) rather than bare substring match, specifically to avoid flagging string/comment mentions of network-related words"

key-files:
  created:
    - scripts/scan-network.mjs
    - tests/build/scan-network.test.ts
    - tests/build/mainworld-iife.test.ts
    - tests/fixtures/bundle-samples-network/clean/app.js
    - tests/fixtures/bundle-samples-network/false-positive-string/app.js
    - tests/fixtures/bundle-samples-network/dirty-fetch/app.js
    - tests/fixtures/bundle-samples-network/dirty-websocket/app.js
    - tests/fixtures/mainworld-samples/clean/clean.js
    - tests/fixtures/mainworld-samples/dirty/dirty.js
  modified: []

key-decisions:
  - "Followed the plan's provided implementation verbatim for both scanNetwork and checkMainWorldIife — no deviation needed"

patterns-established:
  - "Network-token regex list (fetch(, XMLHttpRequest, sendBeacon(, new WebSocket() lives as a single NETWORK_TOKENS array in scan-network.mjs, ready for npm run verify wiring in 01-05"

requirements-completed: [ENG-01]

coverage:
  - id: D1
    description: "scanNetwork(distDir) detects call-syntax network tokens (fetch(, XMLHttpRequest, sendBeacon(, new WebSocket() and ignores bare string/comment mentions of the same words"
    requirement: "ENG-01"
    verification:
      - kind: unit
        ref: "tests/build/scan-network.test.ts#scanNetwork"
        status: pass
    human_judgment: false
  - id: D2
    description: "checkMainWorldIife(distDir, hint) proves the MAIN-world bundle has no cross-chunk import/export reference, and errors by name when no candidate file is found"
    requirement: "ENG-01"
    verification:
      - kind: unit
        ref: "tests/build/mainworld-iife.test.ts#checkMainWorldIife"
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-08-14
status: complete
---

# Phase 1 Plan 4: Build Skeleton and Packaging Spine — Network and MAIN-World Purity Scans Summary

Two hand-rolled, dependency-free static-analysis functions — `scanNetwork(distDir)` and `checkMainWorldIife(distDir, hint)` — added to `scripts/scan-network.mjs`, each proven against both the pass path and RESEARCH.md's named false-positive edge via TDD, ready to be wired into `npm run verify` in Plan 01-05.

## Performance

- **Duration:** 8 min
- **Started:** 2026-08-13T19:04:54Z
- **Tasks:** 2
- **Files modified:** 9 (all created)

## Accomplishments
- `scanNetwork(distDir)` walks every shipped `.js` file and flags call-syntax network tokens (`fetch(`, `XMLHttpRequest`, `sendBeacon(`, `new WebSocket(`) — proven to ignore a string that merely contains the word "retrieve" with no call parenthesis following it, the exact false-positive edge RESEARCH.md's Pattern 6 names.
- `checkMainWorldIife(distDir, hint)` asserts the emitted MAIN-world bundle contains no `import`/`export {` token, and reports a named error (not a silent pass) when no file matches the hint at all.
- `runGate()` CLI entrypoint wires both scans against `dist/local` and `dist/store`, guarded to run only when the file is invoked directly (`node scripts/scan-network.mjs`), ready for `npm run verify` wiring in 01-05.
- Sanity-ran both functions against the real `dist/local`/`dist/store` output from Plan 01-02: `checkMainWorldIife` returns `[]` for the real `interceptor.iife` bundle in both dist trees, confirming Plan 01-02's manual grep finding as a now-automated, unit-tested assertion. `scanNetwork` flagged one legitimate `fetch(` call in `dist/local/assets/index.html-*.js` — this is Vite's built-in `modulepreload` polyfill (not extension code), a real finding left for 01-05's `npm run verify` wiring to triage rather than fixed here, since this plan's scope is the scan functions and their unit tests only.

## Task Commits

Each task followed the RED → GREEN TDD cycle:

1. **Task 1: scan-network.mjs zero-outbound-network gate**
   - `b7b793f` (test) — failing test + 4 fixture bundles
   - `9289038` (feat) — `scanNetwork` + `walkJsFiles` implementation, all 4 behaviors pass
2. **Task 2: MAIN-world standalone-IIFE purity check**
   - `1805c17` (test) — failing test + 2 fixture files
   - `0acf20c` (feat) — `checkMainWorldIife` + `runGate` implementation, all 3 behaviors pass

## Files Created/Modified
- `scripts/scan-network.mjs` - exports `scanNetwork`, `checkMainWorldIife`, `runGate`; zero runtime npm dependencies
- `tests/build/scan-network.test.ts` - 4 tests: clean, false-positive string, dirty fetch, dirty websocket
- `tests/build/mainworld-iife.test.ts` - 3 tests: clean IIFE, dirty cross-chunk import, missing-file-hint error
- `tests/fixtures/bundle-samples-network/{clean,false-positive-string,dirty-fetch,dirty-websocket}/app.js` - fixture bundles per RESEARCH.md Pattern 6
- `tests/fixtures/mainworld-samples/{clean,dirty}/*.js` - fixture MAIN-world bundles

## Decisions Made
None - plan executed exactly as written, using the implementation blocks provided verbatim in PLAN.md's `<action>` sections.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

`scanNetwork` and `checkMainWorldIife` are implemented, unit-tested, and exported from `scripts/scan-network.mjs` alongside a `runGate()` CLI entrypoint. Plan 01-05 can wire `runGate()` (or the individual exports) into `npm run verify` directly — no further scan-logic work needed. One real, non-blocking finding surfaces for 01-05 to triage: `scanNetwork` currently flags a `fetch(` call inside Vite's own `modulepreload` polyfill shipped with the popup HTML bundle (`dist/*/assets/index.html-*.js`), which is first-party Vite runtime code, not extension-authored network activity — 01-05 will need to decide whether the gate should exclude Vite's own polyfill chunks or whether this is acceptable to leave failing until that polyfill is removed (e.g. via `build.modulePreload: false` if no benefit is needed for a single popup HTML entry).

---
*Phase: 01-build-skeleton-and-packaging-spine*
*Completed: 2026-08-14*

## Self-Check: PASSED

All 10 created files confirmed present on disk. Commits `b7b793f`, `9289038`, `1805c17`, `0acf20c` confirmed in `git log --oneline --all`.
