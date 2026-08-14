---
phase: 03-skip-core
plan: 06
subsystem: content-script
tags: [typescript, vitest, happy-dom, tdd, orchestrator, mutationobserver, chrome-extension]

# Dependency graph
requires:
  - phase: 03-skip-core
    plan: 02
    provides: "settings.ts (D-03 gating), context.ts (contextAlive())"
  - phase: 03-skip-core
    plan: 03
    provides: "snapshot.ts (resolveVideoElement, buildSnapshot)"
  - phase: 03-skip-core
    plan: 04
    provides: "executor.ts (applyActions)"
  - phase: 03-skip-core
    plan: 05
    provides: "cadence.ts (startCadence)"
provides:
  - "src/content/index.ts -- the real content-script entry point: handleTick(), teardown(), handleNavigate(), module-level state/sessionController, wired at document_start"
affects: ["03-07 (fixtured DOM harness exercises this file end-to-end)"]

# Actuals (#2632)
actuals:
  tokens: 3137
  tasks: 2
  commits: 5

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Dynamic import + vi.resetModules() per test to get an independent module instance (module-level state/sessionController) while still exercising index.ts's real document_start side effects"
    - "Registry-sourced class-name constants in test fixtures (SELECTORS.adShowingClass.candidates[0].slice(1)) to stay clean under ENG-05's selector-centralization ESLint rule, which flags bare 'ad-showing'/'ad-interrupting' literals even without a leading dot"

key-files:
  created:
    - tests/content/index.test.ts
    - tests/fixtures/bundle-samples/always-available-namespace/some.js
  modified:
    - src/content/index.ts
    - scripts/lint-permissions.mjs
    - tests/build/lint-permissions.test.ts

key-decisions:
  - "handleTick() gates in this exact order: contextAlive() first (teardown()+return on failure), then settings.enabled && settings.skipVideoAds, then player resolution -- no DOM read or decide() call happens before both gates pass"
  - "teardown() re-resolves the current player/video itself (does not rely on a cached reference) before calling decide({type:'teardown'}), so the restore actions always target the actual outgoing video, then applies them, then aborts sessionController -- in that literal order"
  - "The ad-gated skip-button click pass (D-02) is a plain conditional in handleTick(), entirely separate from decide()'s Action[] output -- it fires on every tick where snapshot.adShowing is true, not as a one-shot event"

patterns-established:
  - "Any future test that needs an ad-showing/ad-interrupting fixture class must pull it from SELECTORS.adShowingClass.candidates rather than writing the literal, since the ESLint selector-centralization regex is dot-optional for those two class names specifically"

requirements-completed: [SKIP-03, SKIP-04, SAFE-01, SAFE-06, ENG-07]

coverage:
  - id: D1
    description: "handleTick's single happy path (adShowing snapshot, finite duration, present skip button) results in applyActions being called with exactly decide()'s mute+seek actions, and the skip button's click() invoked exactly once in that same synchronous call"
    requirement: "SKIP-03"
    verification:
      - kind: unit
        ref: "tests/content/index.test.ts#happy path: pre-roll ad mutes, seeks near duration, and clicks the skip button exactly once"
        status: pass
    human_judgment: false
  - id: D2
    description: "handleTick gates the entire decide()/executor/click-pass pass on settings.enabled && settings.skipVideoAds -- no DOM write happens for that tick when either is false, even with adShowing true"
    requirement: "SAFE-01"
    verification:
      - kind: unit
        ref: "tests/content/index.test.ts#gating: settings.enabled/skipVideoAds=false blocks the entire decide/executor/click pass, even with adShowing true"
        status: pass
    human_judgment: false
  - id: D3
    description: "The skip-button click pass fires only when the current snapshot's adShowing is true, using exactly resolve('skipButton', player, {silent:true}) -- never unconditionally every tick"
    requirement: "SKIP-04"
    verification:
      - kind: unit
        ref: "tests/content/index.test.ts#happy path: pre-roll ad mutes, seeks near duration, and clicks the skip button exactly once"
        status: pass
      - kind: unit
        ref: "tests/content/index.test.ts#gating: settings.enabled/skipVideoAds=false blocks the entire decide/executor/click pass, even with adShowing true"
        status: pass
    human_judgment: false
  - id: D4
    description: "When adShowing never becomes true across a sequence of ticks (Premium/no-ad-ever case), handleTick never applies a non-empty actions array and never attempts the skip-button click pass"
    requirement: "SAFE-06"
    verification:
      - kind: unit
        ref: "tests/content/index.test.ts#Premium: adShowing never true across three ticks never writes to the video or clicks the skip button"
        status: pass
    human_judgment: false
  - id: D5
    description: "teardown() applies decide()'s restore actions to the outgoing player/video BEFORE aborting sessionController's AbortController -- restore-before-abort ordering, closing ENG-07's concurrency edge"
    requirement: "ENG-07"
    verification:
      - kind: unit
        ref: "tests/content/index.test.ts#restore-before-abort: teardown() applies restore actions to the video before aborting sessionController"
        status: pass
    human_judgment: false
  - id: D6
    description: "SKIP-03 (ad pod fully cleared) and SKIP-04 (no-click dismissal) end-to-end 'the ad actually disappears' claim, and SAFE-01's full seek/quality/fullscreen/theater-controls-unaffected claim, against real YouTube"
    human_judgment: true
    rationale: "Flagged 'backstop' in the plan's must_haves -- this plan's concrete, unit-tested contribution is the orchestration mechanism (fresh snapshots feeding decide()'s existing re-issue behavior; the ad-gated click pass). The live-page outcome is Plan 03-07's fixtured harness and manual QA, not something an offline unit test can prove."

duration: 14min
completed: 2026-08-14
status: complete
---

# Phase 3 Plan 06: Content Script Orchestrator Summary

**Filled in `src/content/index.ts` from `export {}` to the real content-script entry point -- `handleTick()` composes snapshot -> `decide()` -> `applyActions()` -> D-02's ad-gated skip-button click pass, `teardown()` proves restore-before-abort ordering, and the module installs `startCadence()` synchronously at import with a fire-and-forget `loadSettings()`.**

## Performance

- **Duration:** 14 min
- **Started:** 2026-08-14T03:56:55Z (approx, from prior plan's STATE.md timestamp)
- **Completed:** 2026-08-14T04:10:00Z
- **Tasks:** 2
- **Files modified:** 5 (2 created, 3 modified)

## Accomplishments

- `handleTick()`: `contextAlive()` gate first (SAFE-07), then `settings.enabled && settings.skipVideoAds` gate (D-03), then player resolution, `buildSnapshot`, `decide()`, `applyActions()`, then D-02's ad-gated skip-button click pass (`resolve('skipButton', player, {silent:true})`, `aria-hidden` skip check, try/catch-around-click preserved from `content.js`)
- `teardown()`: re-resolves the current player/video, applies `decide({type:'teardown'})`'s restore actions, then aborts `sessionController` -- in that literal order, proven by a call-order regression test
- `handleNavigate()`: `teardown()` -> fresh idle state -> rebuilds the cadence via `startCadence()`
- Module-level top-level code installs `startCadence()` synchronously at import and fires `loadSettings()` without gating cadence install on the read (D-03's top pitfall)
- 4 passing tests in `tests/content/index.test.ts`: the happy-path tracer, gating, the Premium no-ad-ever case, and restore-before-abort ordering
- Fixed a real `npm run build`/`npm run verify` regression this plan's wiring surfaced: `chrome.runtime` (via `context.ts`'s `contextAlive()`) was finally reachable in the bundled content script for the first time, and `lint-permissions.mjs` flagged it as an undeclared-permission namespace even though `chrome.runtime` is not permission-gated in Chrome's manifest model

## Task Commits

Each task followed RED -> GREEN (Task 1's `tracer` gate; Task 2's tests passed on first write, documented below):

1. **Task 1: Wire the single happy path -- pre-roll ad, mute+seek, skip-button click (tracer)**
   - `8cc4c64` test(03-06): add failing test for index.ts happy-path pre-roll wiring
   - `296830f` feat(03-06): wire index.ts orchestrator -- happy path
2. **Task 2: TDD -- gating, Premium no-op, and teardown restore-before-abort ordering**
   - `d0babeb` test(03-06): add failing/regression tests for gating, Premium no-op, and teardown ordering
   - `2f8178f` feat(03-06): confirm gating, Premium no-op, and teardown restore-before-abort ordering

**Deviation fix commit:** `8d657f6` fix(03-06): exempt chrome.runtime from lint-permissions' undeclared-namespace check

_Task 2's three new tests (gating, Premium, restore-before-abort) all passed against Task 1's implementation on first write -- no bug was exposed. They are kept as permanent regression guards per the plan's own instruction for this TDD outcome._

## Files Created/Modified

- `src/content/index.ts` -- filled in from `export {}`: `handleTick()`, `teardown()`, `handleNavigate()`, module-level `state`/`sessionController`, top-level `startCadence()` + `loadSettings()` wiring
- `tests/content/index.test.ts` -- new file, 4 tests against a happy-dom fixture (`#movie_player`/`<video>`/skip-button tree), using `vi.resetModules()` + dynamic import per test for independent module instances
- `scripts/lint-permissions.mjs` -- added an `ALWAYS_AVAILABLE_NAMESPACES` exemption for `chrome.runtime` (not permission-gated per Chrome's docs)
- `tests/build/lint-permissions.test.ts` -- added a regression test for the exemption
- `tests/fixtures/bundle-samples/always-available-namespace/some.js` -- new fixture backing the regression test

## Decisions Made

- **Gate ordering in `handleTick()`: `contextAlive()` before `settings.enabled/skipVideoAds` before any `resolve()`/`decide()` call** -- proven by the "gating" test, which asserts zero writes and zero clicks even with `adShowing` true once `skipVideoAds` is disabled.
- **`teardown()` re-resolves player/video itself rather than trusting a cached reference** -- matches Plan 03-03's "never cache a captured element reference across ticks" pattern (D-01), applied here to the teardown path specifically so a stale reference can never be restored against.
- **The skip-button click pass is unconditional per-tick on `adShowing`, not a one-shot latch** -- consistent with D-02's design and confirmed by the happy-path test's explicit `clickSpy.mockClear()` after import, which isolates the assertion from `startCadence()`'s own implicit initial tick (also a real ad-gated click) rather than trying to suppress that first tick's legitimate click.
- **Test fixtures source the `ad-showing` class name from the registry (`SELECTORS.adShowingClass.candidates[0].slice(1)`), not a literal** -- ENG-05's selector-centralization ESLint rule is dot-optional for `ad-showing`/`ad-interrupting` specifically, so even a bare literal would violate it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking issue] `lint-permissions.mjs` false-positived on `chrome.runtime` once index.ts actually bundled `context.ts`**

- **Found during:** post-Task-2 full verification pass (`npm run build`), which is not itself part of this plan's `<verification>` block but was run as an extra confidence check before summarizing.
- **Issue:** `index.ts` was previously `export {}`, so `context.ts`'s `contextAlive()` (which calls `chrome.runtime.id`) was never actually reachable from the built content-script bundle. Now that `index.ts` imports and calls it, `chrome.runtime` appears in the real bundle for the first time -- and `lint-permissions.mjs`'s namespace map only recognized `storage`/`declarativeNetRequest` as permission-backed namespaces, so it flagged `chrome.runtime` as "bundle calls it but no manifest permission declares it." This is a false positive: `chrome.runtime` (extension id/lifecycle) is not permission-gated in Chrome's extension model at all -- no manifest permission could ever satisfy this check.
- **Fix:** Added an `ALWAYS_AVAILABLE_NAMESPACES` exemption set (currently `{'chrome.runtime'}`) to `scripts/lint-permissions.mjs`, exempting it from the "used but undeclared" error while leaving genuinely permission-gated namespaces (like the existing `chrome.tabs` test case) unaffected.
- **Files modified:** `scripts/lint-permissions.mjs`, `tests/build/lint-permissions.test.ts`, `tests/fixtures/bundle-samples/always-available-namespace/some.js`
- **Verification:** `npx vitest run tests/build/lint-permissions.test.ts` (4 passing) and a full `npm run ci` (lint, typecheck, test, build+verify) all green.
- **Commit:** `8d657f6`

---

**Total deviations:** 1 auto-fixed (1 blocking build-config fix, Rule 3)
**Impact on plan:** The fix is outside this plan's declared `files_modified`, but it's a direct, unavoidable consequence of this plan finally making `context.ts`'s `chrome.runtime` call site reachable in the real bundle -- without it, `npm run build`/`npm run ci` (the project's single ground-truth verification command per STATE.md) would be broken by every future plan touching content-script code. No scope creep beyond the one exemption plus its regression test.

## Issues Encountered

- A JSDoc block comment in the first draft of `index.ts` contained the literal substring `SKIP-*/SAFE-*`, whose `*/` prematurely closed the comment and broke the Vite/oxc parser. Caught immediately by the first `npx vitest run` after GREEN, before any commit landed -- reworded to `SKIP-/SAFE-` and not logged as a Rule 1-4 deviation since it never reached a committed state.

## User Setup Required

None -- no external service configuration required.

## Next Phase Readiness

- `handleTick()`, `teardown()`, and `handleNavigate()` are all exported and ready for Plan 03-07's fixtured DOM harness to exercise end-to-end against a more complete simulated YouTube page.
- `npm run ci` (lint, typecheck, test, build+verify) passes cleanly with this plan's changes in place -- the `chrome.runtime` permissions false-positive that would have blocked every subsequent content-script plan is resolved.
- The end-to-end "ad pod fully cleared," "no-click dismissal," and "seek/quality/fullscreen/theater controls unaffected" claims remain manual-QA/harness verification in Plan 03-07, per this plan's flagged backstop truths.
- No blockers for Plan 03-07.

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED
