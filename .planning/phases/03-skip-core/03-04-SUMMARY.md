---
phase: 03-skip-core
plan: 04
subsystem: content-script
tags: [typescript, vitest, happy-dom, tdd, executor]

# Dependency graph
requires:
  - phase: 03-skip-core (Plan 03-01)
    provides: happy-dom devDependency, selector registry conventions
provides:
  - "src/content/executor.ts -- EXEC_SEEK_MARGIN constant, applyAction(video, action), applyActions(video, actions)"
  - "Faithful, ordered, unconditional application of decide()'s Action[] output to a real <video> element"
affects: [03-06 (index.ts orchestration wires applyActions into handleTick), 03-07 (harness/manual verification of no-audible-frame claim)]

# Actuals (#2632)
actuals:
  tokens: 1800
  tasks: 2
  commits: 4

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Executor applies Action[] via a for...of loop -- the loop's own sequential order is the entire ordering guarantee, no batching/dedup/reordering"
    - "Fallible player-DOM writes (seek, playbackRate) wrapped in try/catch-and-ignore, matching content.js's own established precedent"
    - "Exhaustive switch with `const _exhaustive: never = action` idiom, mirroring decide.ts"

key-files:
  created:
    - src/content/executor.ts
    - tests/content/executor.test.ts
  modified: []

key-decisions:
  - "EXEC_SEEK_MARGIN = 0.1, kept meaningfully below decide.ts's SEEK_EPSILON (0.25) so the seek write lands past the re-issue guard's threshold without over-trimming real content"
  - "restore-mute and restore-playback-rate apply video.muted/video.playbackRate unconditionally -- no read-before-write guard on the current value, per RESEARCH.md's explicit anti-pattern warning"
  - "Instrumented the synthetic <video> in tests by shadowing happy-dom's configurable prototype accessors (muted/currentTime/playbackRate) with own-property get/set pairs on the instance, to record write order and exact written values without happy-dom's internal coercion interfering"

patterns-established:
  - "Pattern: any new Action variant requires the executor's exhaustive switch to grow a case or the build fails -- this is intentional and must not be worked around with a default no-op"

requirements-completed: [SKIP-05, SAFE-02, SAFE-03]

coverage:
  - id: D1
    description: "applyActions writes video.muted before video.currentTime when a mute and a seek Action appear together (SKIP-05's mute-before-seek mechanism)"
    requirement: "SKIP-05"
    verification:
      - kind: unit
        ref: "tests/content/executor.test.ts#writes muted strictly before currentTime and applies the seek margin (mute-before-seek)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Seek writes land at duration - EXEC_SEEK_MARGIN (0.1s), not exact duration, keeping the margin under decide.ts's SEEK_EPSILON"
    requirement: "SKIP-05"
    verification:
      - kind: unit
        ref: "tests/content/executor.test.ts#writes muted strictly before currentTime and applies the seek margin (mute-before-seek)"
        status: pass
    human_judgment: false
  - id: D3
    description: "restore-mute and restore-playback-rate apply unconditionally and precisely (SAFE-02/SAFE-03's mechanism -- a user who muted themselves stays muted)"
    requirement: "SAFE-02"
    verification:
      - kind: unit
        ref: "tests/content/executor.test.ts#restore-mute unconditional: sets video.muted to action.to with no guard on the current value"
        status: pass
      - kind: unit
        ref: "tests/content/executor.test.ts#restore-playback-rate precision: writes action.to exactly, e.g. 1.75 stays exactly 1.75"
        status: pass
      - kind: unit
        ref: "tests/content/executor.test.ts#restore-playback-rate boundary: 0.25 and 2 both land at exactly that value"
        status: pass
    human_judgment: false
  - id: D4
    description: "applyActions(video, []) performs zero writes; applyAction(null, action) never throws"
    verification:
      - kind: unit
        ref: "tests/content/executor.test.ts#empty actions: applyActions(video, []) performs zero writes"
        status: pass
      - kind: unit
        ref: "tests/content/executor.test.ts#null video: applyAction(null, action) does not throw"
        status: pass
    human_judgment: false
  - id: D5
    description: "set-playback-rate writes action.rate directly to video.playbackRate, exercised via the same try/catch-wrapped pattern as the other fallible writes"
    verification:
      - kind: unit
        ref: "tests/content/executor.test.ts#set-playback-rate: sets video.playbackRate to action.rate"
        status: pass
    human_judgment: false
  - id: D6
    description: "End-to-end 'ad audio never audible' claim (SKIP-05) and 'extension never unmutes a self-muted user' claim (SAFE-03) against real YouTube -- this plan proves the mechanism, not the live-page outcome"
    human_judgment: true
    rationale: "Both truths are flagged 'backstop' in the plan's must_haves -- no mechanical edge-case predicate beyond the mute-before-seek/unconditional-restore mechanism was derivable. Manual verification against real YouTube happens in Plan 03-07's harness."

duration: 15min
completed: 2026-08-14
status: complete
---

# Phase 3 Plan 04: Action Executor Summary

**Built `src/content/executor.ts` -- the sole translation point from `decide()`'s pure `Action[]` output to real `video.muted`/`video.currentTime`/`video.playbackRate` writes, with mute strictly preceding seek and unconditional, exact restore semantics.**

## Performance

- **Duration:** 15 min
- **Tasks:** 2
- **Files modified:** 2 (both created: `src/content/executor.ts`, `tests/content/executor.test.ts`)

## Accomplishments
- `applyAction`/`applyActions` apply every one of `decide()`'s five `Action` variants faithfully, in the array's own order, via a plain `for...of` loop
- Mute writes provably land before seek writes when both are present in the same tick (order-recording spy test, not just final-value assertion)
- Seek writes land at `duration - EXEC_SEEK_MARGIN` (0.1s), composing correctly under `decide.ts`'s own `SEEK_EPSILON` (0.25s) re-issue guard
- `restore-mute` and `restore-playback-rate` write their target value unconditionally -- no guard against the current `video.muted`/`video.playbackRate` value, matching the phase's explicit anti-pattern warning
- Fallible writes (`seek`, `restore-playback-rate`, `set-playback-rate`) are wrapped in try/catch-and-ignore, matching `content.js`'s established precedent for rejecting/detaching ad players
- Exhaustive switch (`const _exhaustive: never = action`) means any future `Action` variant this executor doesn't handle fails the build

## Task Commits

Each task followed RED -> GREEN (no REFACTOR commit needed -- the shared rate-write helper was extracted directly in GREEN, not as a follow-up cleanup):

1. **Task 1: applyAction's mute-before-seek ordering + seek margin (tracer)**
   - `7b4a694` test(03-04): add failing test for applyActions mute-before-seek ordering and seek margin
   - `140817e` feat(03-04): implement applyAction mute/seek with ordering and margin
2. **Task 2: TDD -- unconditional restore, set-playback-rate, and the SAFE-02 category truths**
   - `00e1017` test(03-04): add failing tests for restore actions, set-playback-rate, and empty actions
   - `861988b` feat(03-04): implement unconditional restore actions, set-playback-rate, and exhaustive switch

## Files Created/Modified
- `src/content/executor.ts` -- `EXEC_SEEK_MARGIN` constant, `applyAction(video, action): void`, `applyActions(video, actions): void`, exhaustive switch over `Action`'s five variants
- `tests/content/executor.test.ts` -- happy-dom-environment unit tests; instrumented synthetic `<video>` helper (`createInstrumentedVideo`) shadowing `muted`/`currentTime`/`playbackRate` with order-recording accessors

## Decisions Made
- `EXEC_SEEK_MARGIN = 0.1` chosen per RESEARCH.md's Assumption A1, kept under `decide.ts`'s `SEEK_EPSILON = 0.25` by a bound-checking test/acceptance criterion, so the composition (seek lands past the re-issue guard's threshold) provably holds
- Test instrumentation shadows happy-dom's prototype accessors on the instance (`Object.defineProperty(video, 'muted', { configurable: true, get, set })`) rather than spying on `HTMLMediaElement.prototype`'s descriptor setter -- happy-dom's accessors were confirmed configurable empirically, so the simpler per-instance shadow approach was viable and avoids mutating shared prototype state across tests
- No REFACTOR commit: the `writeRateOrIgnore` helper shared by `restore-playback-rate`/`set-playback-rate` was written directly during Task 2's GREEN phase rather than duplicated first and extracted after, since the duplication was already obvious before writing either case

## Deviations from Plan

None - plan executed exactly as written. Both tasks' RED phases failed for the expected reasons (module-not-found for Task 1; three still-empty switch cases returning wrong `playbackRate` values for Task 2's meaningful assertions), and both GREEN phases turned every test green with no unplanned scope.

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `applyAction`/`applyActions` are ready for Plan 03-06's `handleTick()` to import and call unmodified with `decide()`'s return value
- The end-to-end "no audible ad frame" and "self-muted user stays muted" claims remain to be verified manually against real YouTube in Plan 03-07's harness, per this plan's flagged backstop truths
- No blockers for sibling Wave 2 plans (03-02, 03-03, 03-05) -- `executor.ts`/`executor.test.ts` are exclusively this plan's files and did not touch `snapshot.ts`, `settings.ts`, `context.ts`, or `cadence.ts`

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED

- FOUND: src/content/executor.ts
- FOUND: tests/content/executor.test.ts
- FOUND: .planning/phases/03-skip-core/03-04-SUMMARY.md
- FOUND commit: 7b4a694
- FOUND commit: 140817e
- FOUND commit: 00e1017
- FOUND commit: 861988b
