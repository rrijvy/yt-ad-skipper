---
phase: 03-skip-core
plan: 03
subsystem: content-script
tags: [typescript, vitest, happy-dom, tdd, selectors, snapshot]

# Dependency graph
requires:
  - phase: 03-skip-core
    plan: 01
    provides: "resolve()'s silent option, SELECTORS.video/liveIndicator, deriveVideoIdentity(href)"
provides:
  - "resolveVideoElement(player: Element): HTMLVideoElement | null"
  - "buildSnapshot(player: Element, video: HTMLVideoElement | null): PlayerSnapshot"
affects: [03-06]

# Actuals (#2632)
actuals:
  tokens: 1735
  tasks: 2
  commits: 4

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "happy-dom fixture DOM built via document.createElement/appendChild, not innerHTML strings, for snapshot construction tests"
    - "Object.defineProperty(video, 'duration', { value, configurable: true }) to set the read-only duration IDL attribute on a happy-dom HTMLVideoElement"
    - "vi.stubGlobal('location', { href }) to control deriveVideoIdentity's page-level input without real navigation"

key-files:
  created:
    - src/content/snapshot.ts
    - tests/content/snapshot.test.ts
  modified:
    - tsconfig.app.json

key-decisions:
  - "adShowingClass and liveIndicator queried from document, not player, inside buildSnapshot -- Rule 1 bug fix, see Deviations"
  - "resolveVideoElement's document-level fallback intentionally omits { silent: true } -- the one place this plan deliberately diverges from RESEARCH.md's own worked example, per the plan's locked prohibition: a video missing from the whole document is real selector drift worth the warning"
  - "tsconfig.app.json gained a project reference to tsconfig.core.json -- pre-existing TS6307 blocker shared with 03-04's executor.ts, fixed once for both"

patterns-established:
  - "Pattern: any registry selector whose real DOM target carries the matched class on itself (not a descendant) must be resolved from a root that contains that element as a descendant (document), never from the element itself -- Element.querySelector() never matches its own calling node"

requirements-completed: [SAFE-04, SAFE-05]

coverage:
  - id: D1
    description: "resolveVideoElement(player) returns the <video> found by a silent scoped resolve() when present"
    requirement: "SAFE-04"
    verification:
      - kind: unit
        ref: "tests/content/snapshot.test.ts#builds a faithful PlayerSnapshot from the currently-passed player/video references"
        status: pass
    human_judgment: false
  - id: D2
    description: "resolveVideoElement falls back to a NON-silent document-level query when the scoped attempt misses, preserving the drift-signal warning on a genuine double-miss"
    requirement: "SAFE-04"
    verification:
      - kind: unit
        ref: "tests/content/snapshot.test.ts#returns null when the video is not found by either the scoped or document-level query"
        status: pass
      - kind: unit
        ref: "tests/content/snapshot.test.ts#preserves the document-level drift-signal warning on a genuine double-miss"
        status: pass
    human_judgment: false
  - id: D3
    description: "buildSnapshot constructs every PlayerSnapshot field faithfully from the passed player/video references, never caching or re-querying an element itself"
    requirement: "SAFE-05"
    verification:
      - kind: unit
        ref: "tests/content/snapshot.test.ts#builds a faithful PlayerSnapshot from the currently-passed player/video references"
        status: pass
    human_judgment: false
  - id: D4
    description: "buildSnapshot's isLive is true when liveIndicator matches, OR when duration is non-finite (defense-in-depth OR, neither the sole gate)"
    requirement: "SAFE-04"
    verification:
      - kind: unit
        ref: "tests/content/snapshot.test.ts#sets isLive true when the liveIndicator class matches, even with a finite duration"
        status: pass
      - kind: unit
        ref: "tests/content/snapshot.test.ts#sets isLive true when duration is Infinity, even with no liveIndicator class present"
        status: pass
    human_judgment: false
  - id: D5
    description: "buildSnapshot's videoIdentity comes from deriveVideoIdentity(location.href), never element identity"
    requirement: "SAFE-05"
    verification:
      - kind: unit
        ref: "tests/content/snapshot.test.ts#builds a faithful PlayerSnapshot from the currently-passed player/video references"
        status: pass
    human_judgment: false
---

# Phase 3 Plan 03: Player-to-PlayerSnapshot Construction Summary

**Built `snapshot.ts`'s `resolveVideoElement`/`buildSnapshot` pair via TDD against a happy-dom fixture, closing the plan's flagged drift-signal prohibition with a passing negative test, and fixed a critical querySelector-root-scope bug that would have made real-DOM ad detection permanently silent.**

## Performance

- **Duration:** ~9 min
- **Completed:** 2026-08-14T03:55:00Z
- **Tasks:** 2
- **Files modified:** 3 (2 created, 1 modified)

## Accomplishments
- `resolveVideoElement(player)`: scoped silent `resolve('video', player, {silent:true})` first, falling back to a non-silent `resolve('video', document)` -- the document-level call deliberately omits `{silent:true}` per this plan's locked prohibition, so a video missing from the whole page still produces the drift-signal warning
- `buildSnapshot(player, video)`: constructs every `PlayerSnapshot` field faithfully from the passed-in references every call -- no caching, no re-querying an element itself
- `isLive` computed as defense-in-depth: `resolve('liveIndicator', ...)` match OR `!Number.isFinite(duration)`, neither the sole gate (decide()'s own `Number.isFinite(duration)` check, Phase 2, remains the actual safety mechanism)
- `videoIdentity` sourced from `deriveVideoIdentity(location.href)` per D-01, never from the `<video>` element itself
- 5 passing tests in `tests/content/snapshot.test.ts`, all against a real happy-dom fixture tree

## Task Commits

Each task was committed atomically (RED/GREEN pairs per the TDD gate):

1. **Task 1: resolveVideoElement + core snapshot fields (tracer)**
   - `1ab10cb` test(03-03): add failing test for snapshot faithful construction
   - `4669795` feat(03-03): implement resolveVideoElement and core snapshot fields (includes the tsconfig.app.json project-reference fix)
2. **Task 2: TDD -- isLive computation, drift-signal prohibition, and the video-swap contract**
   - `ddcbc7e` test(03-03): add failing tests for isLive and the video drift-signal prohibition
   - `f9d6e8f` feat(03-03): implement isLive defense-in-depth and confirm drift-signal prohibition (includes the adShowingClass/liveIndicator root-scope fix)

_TDD tasks have test → feat commit pairs, per the RED/GREEN gate sequence. Verified in git log: both `test(03-03)` and `feat(03-03)` (2 each) present, in the correct order._

## Files Created/Modified
- `src/content/snapshot.ts` -- new file: `resolveVideoElement(player)`, `buildSnapshot(player, video)`
- `tests/content/snapshot.test.ts` -- new file: 5 tests (faithful construction, liveIndicator OR, Infinity OR, not-found, drift-signal preservation)
- `tsconfig.app.json` -- added `"references": [{ "path": "./tsconfig.core.json" }]` (Rule 3 blocking-issue fix, shared with 03-04's `executor.ts`, which also imports from `../core/types`)

## Decisions Made
- **`resolveVideoElement`'s document-level fallback omits `{ silent: true }`** -- the plan's own explicitly flagged, test-verified prohibition. RESEARCH.md's prose and its own worked code example disagreed on this point; the implementation follows the prose (and the plan's `<prohibitions>` block), not the example.
- **`adShowingClass`/`liveIndicator` queried from `document`, not `player`** -- see Deviations below.
- **`tsconfig.app.json` gained a `tsconfig.core.json` project reference** -- pre-existing `TS6307` build blocker triggered by any `src/content/**` file importing a type from `src/core/**` (composite-project boundary); fixed once, benefiting both this plan and 03-04's `executor.ts`, which hit the identical error.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `adShowingClass`/`liveIndicator` resolved from `document`, not `player`, inside `buildSnapshot`**
- **Found during:** Task 2, while writing the "liveIndicator" test against a happy-dom fixture -- the test failed even after implementing the plan's literally-specified code (`resolve('liveIndicator', player, { silent: true })`).
- **Issue:** Per `content.js` and `.planning/research/FEATURES.md` ("#movie_player gains the ad-showing class"), YouTube applies `.ad-showing`/`.ad-interrupting`/`.ytp-live` directly to the player element itself, not to a descendant. `Element.querySelector()` never matches the element it is called on, only its descendants -- so `resolve('adShowingClass', player, {silent:true})` (querying `player.querySelector('.ad-showing')`) would silently and permanently return `null` against the real DOM, making `adShowing` always `false` and defeating the entire ad-detection feature (SAFE-04/SAFE-05's fidelity requirement, and by extension the extension's core value) with no error or warning anywhere.
- **Fix:** Both calls now query from `document` (the same root `resolve('player', document)` itself already uses to find the player element in the first place), which correctly finds the player element as a descendant of `document` when it carries the matched class.
- **Files modified:** `src/content/snapshot.ts`
- **Commit:** `f9d6e8f`

**2. [Rule 3 - Blocking issue] `tsconfig.app.json` missing a project reference to `tsconfig.core.json`**
- **Found during:** Task 1 GREEN, running `npx tsc --build tsconfig.app.json` after importing `type { PlayerSnapshot } from '../core/types'`.
- **Issue:** `TS6307: File 'src/core/types.ts' is not listed within the file list of project 'tsconfig.app.json'`. `tsconfig.core.json` is a separate `composite: true` TS project; any file under `src/content/**` importing from `src/core/**` needs an explicit project reference (the same pattern `tsconfig.tests.json` already uses), which `tsconfig.app.json` did not have. Confirmed this is not new to this plan -- `src/content/executor.ts` (03-04, in-flight in a sibling parallel agent) hits the identical error on its own `../core/types` import.
- **Fix:** Added `"references": [{ "path": "./tsconfig.core.json" }]` to `tsconfig.app.json`, matching `tsconfig.tests.json`'s established pattern.
- **Files modified:** `tsconfig.app.json`
- **Commit:** `4669795`

## Issues Encountered
None beyond the two auto-fixed deviations above.

## User Setup Required

None -- no external service configuration required.

## Next Phase Readiness
- `resolveVideoElement`/`buildSnapshot` are ready for Plan 03-06 (orchestrator) to import unmodified, and for Plan 03-05 (cadence) to call every tick.
- The `document`-root fix for `adShowingClass`/`liveIndicator` is a pattern any future registry entry whose real DOM target self-carries its matched class should follow -- flagged in `patterns-established` above for the next agent that adds a similar selector.
- No blockers identified for downstream plans.

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED

All created files confirmed present (`src/content/snapshot.ts`, `tests/content/snapshot.test.ts`, this SUMMARY.md). All four task commits confirmed present in git log (`1ab10cb`, `4669795`, `ddcbc7e`, `f9d6e8f`).
