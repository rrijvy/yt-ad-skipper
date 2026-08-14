---
phase: 02-pure-decision-core-and-selector-registry
plan: 01
subsystem: core
tags: [typescript, vitest, tsconfig, state-machine, purity-boundary]

# Dependency graph
requires: []
provides:
  - "decide(state, signal) -> [DecisionState, Action[]] pure ad-decision core in src/core/decide.ts"
  - "PlayerSnapshot, Signal, DecisionState, Action types in src/core/types.ts"
  - "tsconfig.core.json — the compiler-enforced DOM/chrome-free purity boundary for src/core/**"
  - "9 table-driven Vitest branch tests in tests/core/decide.test.ts, one per ENG-04-listed case"
affects: [phase-03-skip-core]

# Actuals (#2632)
actuals:
  tokens: 2300
  tasks: 2
  commits: 5

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Purity boundary via a dedicated tsconfig.core.json (lib: [ES2022] only, types: []) rather than a lint rule — compile error, not convention"
    - "Rising-edge state transition detection (state.phase === 'idle' || state.videoIdentity !== signal.videoIdentity) resets restore baselines on element swap instead of on ad start/end alone"
    - "Exhaustive switch on a Signal.type discriminant with a never-typed default guard, catching any future Signal variant at compile time"

key-files:
  created:
    - tsconfig.core.json
    - src/core/types.ts
    - src/core/decide.ts
    - tests/core/decide.test.ts
  modified:
    - tsconfig.json

key-decisions:
  - "MAX_PLAUSIBLE_AD_SECONDS = 120 (not a larger safety margin) — real ads run under ~90s per project research; 120 gives margin without approaching the 3600s pathological case"
  - "SEEK_EPSILON = 0.25 to avoid re-issuing seek from currentTime floating-point jitter near duration"
  - "REFACTOR step skipped — the snapshot-handling branch stayed readable at ~25 lines after the Rule-1 lint fix; extracting isRisingEdge/plausible into named functions was judged unnecessary"

patterns-established:
  - "Pattern: any future src/core/** addition inherits the tsconfig.core.json purity boundary automatically via its include glob — no per-file opt-in needed"
  - "Pattern: decide() never resurrects a torn-down state; a new DecisionState is the caller's responsibility on re-attach"

requirements-completed: [ENG-03, ENG-04]

coverage:
  - id: D1
    description: "decide() is a pure function with a compiler-enforced DOM/chrome-free purity boundary (tsconfig.core.json: lib=[ES2022], types=[])"
    requirement: "ENG-03"
    verification:
      - kind: unit
        ref: "npx tsc --build tsconfig.core.json (verified document reference fails compile, then confirmed removed and clean)"
        status: pass
    human_judgment: false
  - id: D2
    description: "All nine ENG-04-listed decide() branches (Premium/no-ad-ever, NaN duration, Infinity/live duration, 3600s safety guard, ad pod, element swap mid-ad, user muted during ad, user's own playback rate, teardown mid-ad) pass as fast deterministic unit tests"
    requirement: "ENG-04"
    verification:
      - kind: unit
        ref: "tests/core/decide.test.ts (9/9 passing, ~0.4s total)"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-08-14
status: complete
---

# Phase 02 Plan 01: Pure Decision Core Summary

**A compiler-enforced-pure `decide(state, signal) -> [DecisionState, Action[]]` ad-decision state machine, with the 3600-second seek-safety guard and all nine ENG-04 branches passing as deterministic Vitest tests in under half a second.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-08-14T01:59:27Z
- **Completed:** 2026-08-14T02:05:27Z
- **Tasks:** 2
- **Files modified:** 5 (4 created, 1 modified)

## Accomplishments

- `tsconfig.core.json` established as a third project reference in the root `tsconfig.json`, mirroring `tsconfig.mainworld.json`'s structure but inverted on the `lib` axis (`["ES2022"]`, no `"DOM"`) and with `types: []`, making `document`/`window`/`chrome` compile errors, not conventions, inside `src/core/**`
- `src/core/types.ts` exports `PlayerSnapshot`, `Signal` (a real `'snapshot' | 'teardown'` discriminated union), `DecisionState` (idle/ad-active/torn-down), and `Action` (mute/restore-mute/seek/set-playback-rate/restore-playback-rate)
- `src/core/decide.ts` implements the full pure reducer: rising-edge detection resets the mute/rate restore baseline per `videoIdentity` (fixing stale restoration on element swap), a duration-plausibility guard (`Number.isFinite && >0 && <=120`) that the 3600-second and Infinity/live cases both fail, and a teardown path that replays the same restore actions before transitioning to the absorbing `torn-down` state
- `tests/core/decide.test.ts` covers all nine ENG-04-listed branches with a reusable `snapshot()` builder, table-driven and each named to match its required title substring

## Task Commits

Each task was committed atomically, following manual RED/GREEN protocol as specified in the plan's `<action>` text (Task 1 is `type="tracer"`, not `tdd="true"`, but the plan explicitly directed a RED/GREEN commit sequence):

1. **Task 1: Compiler-enforced core purity boundary + decide() happy path (tracer)**
   - `5aacc65` - `test(02-01): add failing test for decide() Premium happy path` (RED — tsconfig.core.json + test file, decide.ts/types.ts do not yet exist)
   - `d80a2ce` - `feat(02-01): implement decide() skeleton and core purity boundary` (GREEN — types.ts, decide.ts skeleton)
2. **Task 2: TDD — full decide() branch coverage (remaining 8 ENG-04 cases)**
   - `56f7957` - `test(02-01): add failing tests for remaining decide() branches` (RED — 8 new tests, 5 fail against the skeleton)
   - `cbddf85` - `feat(02-01): implement full decide() branch coverage` (GREEN — full algorithm, all 9 tests pass)
   - `e99e60b` - `fix(02-01): remove redundant ad-active phase check flagged by ESLint` (Rule 1 auto-fix)

**Plan metadata:** committed as part of this execution's final docs commit (see below).

_Note: The compiler-boundary verification step (temporarily adding a `document.title` read, confirming `tsc --build` fails with "Cannot find name 'document'", then removing it) was performed and confirmed but intentionally not committed, per the plan's explicit instruction._

## Files Created/Modified

- `tsconfig.core.json` - The purity boundary: `lib: ["ES2022"]` (no DOM), `types: []`, `include: ["src/core/**/*.ts"]`
- `tsconfig.json` - Added `tsconfig.core.json` as a third `references` entry
- `src/core/types.ts` - `PlayerSnapshot`, `Signal`, `DecisionState`, `Action` exported types
- `src/core/decide.ts` - `decide(state, signal)` pure reducer, `MAX_PLAUSIBLE_AD_SECONDS`/`SEEK_EPSILON` constants, `restoreActions()` helper
- `tests/core/decide.test.ts` - 9 table-driven tests, one per ENG-04 branch, plus the reusable `snapshot()` builder

## Decisions Made

- `MAX_PLAUSIBLE_AD_SECONDS = 120` — matches the plan's stated rationale (real ads run under ~90s; 120 gives margin without approaching the 3600s pathological case)
- `SEEK_EPSILON = 0.25` — matches the plan's stated rationale (avoids re-issuing seek from float jitter)
- Skipped the optional REFACTOR step in Task 2: after the Rule 1 lint fix simplified the rising-edge check to one line, the snapshot-handling branch read cleanly without extracting named predicate functions — the plan's REFACTOR clause is conditional ("only if... reads as one long branch"), and it did not meet that bar

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug/Lint] Removed redundant `state.phase === 'ad-active'` re-check**
- **Found during:** Task 2, post-GREEN verification pass (ran `npx eslint` on the new files, which is standard practice before considering a task's code final even though the plan's `<verify>` block only names `tsc`/`vitest`)
- **Issue:** `@typescript-eslint/no-unnecessary-condition` flagged the `state.phase === 'ad-active'` check inside the `isRisingEdge` computation as always-true — TypeScript had already narrowed `state.phase` to `'ad-active'` via the preceding `state.phase === 'idle' ||` short-circuit, since `'torn-down'` was excluded earlier in the function and only two variants remained
- **Fix:** Simplified `isRisingEdge` to `state.phase === 'idle' || state.videoIdentity !== signal.videoIdentity`, relying on TypeScript's control-flow narrowing instead of re-asserting the phase
- **Files modified:** `src/core/decide.ts`
- **Verification:** `npx eslint src/core/types.ts src/core/decide.ts tests/core/decide.test.ts` exits clean; `npx vitest run tests/core/decide.test.ts` still 9/9 passing; `npx tsc --build tsconfig.core.json` still exits 0
- **Committed in:** `e99e60b`

---

**Total deviations:** 1 auto-fixed (1 Rule 1 lint bug)
**Impact on plan:** No scope creep — a one-line simplification enabled by TypeScript's own narrowing, required to keep the codebase's existing `strictTypeChecked` ESLint gate green (per CLAUDE.md's "no `any` escape hatches" / rigor requirement, and this project's established ESLint config).

## Issues Encountered

None beyond the lint deviation above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `decide()`, `Signal`, `DecisionState`, and `Action` are the stable contract Phase 3 (Skip Core) will build its DOM-facing consumer against — the discriminant (`Signal.type`) and `Action` variants are final per the plan's stated reversibility rating ("costly")
- `tsconfig.core.json` is wired into the root `tsconfig.json` and will automatically cover any future file added under `src/core/**`
- No blockers for Plan 02-02 (selector registry, running in parallel) or Plan 02-03 — this plan touched only `src/core/**`, `tests/core/**`, and the two root `tsconfig*.json` files

---
*Phase: 02-pure-decision-core-and-selector-registry*
*Completed: 2026-08-14*

## Self-Check: PASSED

All 4 created/modified files verified present on disk; all 5 commit hashes (5aacc65, d80a2ce, 56f7957, cbddf85, e99e60b) verified present in `git log --oneline --all`.
