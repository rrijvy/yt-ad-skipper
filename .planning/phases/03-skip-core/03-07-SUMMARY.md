---
phase: 03-skip-core
plan: 07
subsystem: testing
tags: [vitest, happy-dom, tdd, integration-harness, chrome-extension, content-script]

# Dependency graph
requires:
  - phase: 03-skip-core
    plan: 06
    provides: "src/content/index.ts -- the real, wired content-script entry point (handleTick/teardown/handleNavigate) this harness drives end-to-end"
provides:
  - "tests/content/harness.test.ts -- the Tier 2 fixtured local DOM harness ENG-07 requires: pre-roll, mid-roll, and pod scenarios exercising the real wired content script offline, headless, and deterministically"
  - "Consolidated manual-only verification pass (SAFE-01, SKIP-06, RESEARCH.md A1/Open Question 2, SAFE-06) recorded as human-check items for end-of-phase harvest into 03-UAT.md"
affects: ["03-skip-core phase closeout (last plan in the phase)"]

# Actuals (#2632)
actuals:
  tokens: 1520
  tasks: 2
  commits: 3

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "buildPlayerFixture(options) local helper -- one call builds the full #movie_player/video/skip-button static DOM tree per scenario, replacing repeated document.createElement boilerplate"
    - "EXEC_SEEK_MARGIN imported directly from executor.ts and asserted with toBeCloseTo, rather than a hand-picked tolerance range, so the harness's seek assertions stay exact against the real constant"

key-files:
  created:
    - tests/content/harness.test.ts
  modified: []

key-decisions:
  - "All three scenarios (pre-roll, mid-roll, pod) passed on first write with zero implementation changes -- this harness is an integration proof over already-independently-tested modules (snapshot.ts, executor.ts, decide.ts, index.ts), not new RED-phase logic. No composition bug was surfaced; the passing tests are kept as permanent regression guards per the plan's own instruction for this TDD outcome."
  - "Tracer feedback gate (Task 1, type=tracer) re-ran the full harness suite after Task 1's commits, before starting Task 2's expansion work -- passed, logged and proceeded per auto_mode_detection (workflow.auto_advance=true)."
  - "The four manual-only verification items (SAFE-01 controls checklist, SKIP-06 timing budget, RESEARCH.md Assumption A1/seek-margin, SAFE-06 Premium account) are NOT performed by this executor -- embedded in the plan's Task 2 <verify><human-check> blocks per workflow.human_verify_mode=end-of-phase, for the phase verifier to harvest into 03-UAT.md."

patterns-established:
  - "Any future Tier 2 fixtured-DOM test needing a distinctive non-default video state (to catch a stray restore-to-default bug) should follow the pod scenario's approach: set playbackRate to a value that would never occur naturally (1.5) rather than 1, so an incorrect restore is visible in the assertion rather than accidentally matching the default."

requirements-completed: [ENG-07, SAFE-01, SKIP-06, SAFE-06]

coverage:
  - id: D1
    description: "Pre-roll scenario: the wired content script mutes and seeks (short of exact duration by EXEC_SEEK_MARGIN) on the tick where ad-showing is detected, then restores the originally-captured mute/rate baseline once ad-showing clears -- proven through the real handleTick()/teardown composition, not a re-implementation"
    requirement: "ENG-07"
    verification:
      - kind: unit
        ref: "tests/content/harness.test.ts#pre-roll: mutes and seeks short of duration on the ad-showing tick, then restores mute/rate once ad-showing clears"
        status: pass
    human_judgment: false
  - id: D2
    description: "Mid-roll scenario: no seek is attempted while duration is NaN (metadata not yet loaded), even though the mute action still fires; the seek follows on the very next handleTick() once duration resolves to a finite value"
    requirement: "ENG-07"
    verification:
      - kind: unit
        ref: "tests/content/harness.test.ts#mid-roll: no seek attempted while duration is unknown (NaN); a seek follows on the very next handleTick() once duration resolves"
        status: pass
    human_judgment: false
  - id: D3
    description: "SAFE-02 adjacency: a pod of two ads with zero idle tick between them (adShowing stays true throughout, videoIdentity unchanged, currentTime resets to 0 and duration changes at the boundary) is treated as one continuous ad-active session -- restore-mute/restore-playback-rate fire exactly once, only at the pod's actual end, never between the two ads"
    requirement: "ENG-07"
    verification:
      - kind: unit
        ref: "tests/content/harness.test.ts#pod: a pod of two adjacent ads with no idle tick between them restores mute/rate exactly once, only at the pod's actual end"
        status: pass
    human_judgment: false
  - id: D4
    description: "Four manual-only verifications no offline fixture can settle: real player-chrome controls (scrub/quality/fullscreen/theater/speed/keyboard) behave unaffected during and outside an ad break (SAFE-01); detection reacts within ~300ms on the production build (SKIP-06); video.currentTime = duration - EXEC_SEEK_MARGIN reliably triggers YouTube's real roll-to-content logic (RESEARCH.md Assumption A1); a real Premium-authenticated session sees zero mutation of playbackRate/muted (SAFE-06)"
    human_judgment: true
    rationale: "Real player-chrome interaction, audio perception, production-build timing, YouTube's own ad-player behavior, and a real Premium-authenticated session are exactly the class of claim VALIDATION.md's Manual-Only Verifications table flags as 'not automatable cheaply' -- no offline fixture can settle them. Embedded as <human-check> blocks in 03-07-PLAN.md's Task 2 <verify> section for the phase verifier to harvest into 03-UAT.md, per workflow.human_verify_mode=end-of-phase."

# Metrics
duration: 4min
completed: 2026-08-14
status: complete
---

# Phase 3 Plan 07: Fixtured DOM Harness and Manual Verification Closeout Summary

**Built `tests/content/harness.test.ts` -- the Tier 2 fixtured local DOM harness proving pre-roll, mid-roll, and ad-pod scenarios through the real, wired `index.ts` content script offline, headless, and deterministically, with all three scenarios passing against the existing implementation on first write.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-08-14T04:13:32Z
- **Completed:** 2026-08-14T04:17:38Z
- **Tasks:** 2
- **Files modified:** 1 (created)

## Accomplishments

- `buildPlayerFixture(options)`: a reusable static-DOM-tree builder (`#movie_player`/`video.html5-main-video`/skip-button) that every scenario constructs its fixture from in one call
- Pre-roll scenario: idle steady state -> ad-showing tick (mute + seek to `duration - EXEC_SEEK_MARGIN`) -> ad-showing cleared (mute/rate restored to originally-captured baseline) -- all through the real `handleTick()`
- Mid-roll scenario: ad-showing with `duration = NaN` produces no seek (mute still fires) on that tick; once `duration` resolves to a finite value, the very next `handleTick()` seeks
- Pod scenario (SAFE-02 adjacency): two back-to-back ads with no idle tick between them (same `videoIdentity`, `currentTime` reset to 0, `duration` changed at the boundary) produce exactly one restore-mute/restore-playback-rate pair, issued only after the pod's actual end -- proven with a distinctive `playbackRate: 1.5` baseline so a stray premature restore would be visible
- `npm run ci` (lint, typecheck, 66 tests across 15 files, build:local + build:store + verify) green with this plan's addition in place
- Four manual-only verification items (SAFE-01, SKIP-06, RESEARCH.md Assumption A1, SAFE-06) consolidated into the plan's `<human-check>` blocks for end-of-phase harvest -- not performed by this executor, per `workflow.human_verify_mode=end-of-phase`

## Task Commits

Task 1 was a `tracer` task (RED/GREEN not needed -- see Decisions Made):

1. **Task 1: Harness scaffold + pre-roll/mid-roll scenarios (tracer)**
   - `219dac6` test(03-07): add harness scaffold and pre-roll scenario
   - `e7a963c` test(03-07): add mid-roll duration-unknown-window scenario
2. **Task 2: Pod scenario (SAFE-02 adjacency) + consolidated manual verification pass**
   - `0efede0` test(03-07): add pod scenario closing SAFE-02 adjacency

_Tracer feedback gate: after Task 1's two commits, the full harness suite was re-run end-to-end before starting Task 2's expansion work -- passed (auto mode, `workflow.auto_advance=true`)._

## Files Created/Modified

- `tests/content/harness.test.ts` -- new file: `buildPlayerFixture()` helper plus pre-roll, mid-roll, and pod scenario tests exercising the real wired `src/content/index.ts` end-to-end

## Decisions Made

- **All three scenarios passed on first write, zero implementation changes** -- this harness is an integration proof over Plans 03-01 through 03-06's already-independently-tested modules (`snapshot.ts`, `executor.ts`, `decide.ts`, `index.ts`), not new RED-phase logic. Per the plan's own instruction, the passing tests are kept as permanent regression guards rather than treated as a TDD failure to investigate.
- **`EXEC_SEEK_MARGIN` imported directly from `executor.ts`** and asserted with `toBeCloseTo(duration - EXEC_SEEK_MARGIN, 5)` rather than a hand-picked tolerance range -- keeps the harness's seek assertions exact against the real constant instead of a proxy value.
- **Distinctive non-default `playbackRate: 1.5`** in the pod scenario, rather than the default `1` -- makes a stray restore-to-1-instead-of-1.5 bug visible in the assertion.
- **The four manual-only items are embedded, not performed** -- consistent with `workflow.human_verify_mode=end-of-phase` and VALIDATION.md's own Manual-Only Verifications table; this executor recorded them in the plan's `<verify><human-check>` blocks for the phase verifier to harvest into `03-UAT.md`.

## Deviations from Plan

None - plan executed exactly as written. All three scenarios passed against the existing implementation on first write; no composition bug was surfaced, no auto-fix was required, and `npm run ci` required no fixup commit.

## Issues Encountered

None.

## User Setup Required

None -- no external service configuration required. The four manual-only verification items require a real Chrome browser against real (or Premium) youtube.com and are explicitly deferred to end-of-phase human review, not user setup for this plan.

## Next Phase Readiness

- `tests/content/harness.test.ts` closes out ENG-07 (fixtured local DOM harness) and Wave 0's `❌ Wave 0` status in `03-VALIDATION.md`'s Per-Task Verification Map for the `harness.test.ts` row -- all three of that table's `harness.test.ts`-mapped requirements (SKIP-03, ENG-07) now have a passing automated test.
- This is the last plan in Phase 3 (skip-core). `npm run ci` is green with all 15 test files / 66 tests, including this plan's addition.
- Four manual-only verification items (SAFE-01, SKIP-06, RESEARCH.md Assumption A1, SAFE-06) remain open for the phase verifier / human reviewer at end-of-phase -- not a blocker for this plan's own completion, but a blocker for the phase's overall sign-off per VALIDATION.md's Manual-Only Verifications table.
- No blockers for phase transition once the manual-only items are reviewed.

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED
