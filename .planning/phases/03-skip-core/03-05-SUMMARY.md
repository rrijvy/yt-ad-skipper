---
phase: 03-skip-core
plan: 05
subsystem: content-script
tags: [mutationobserver, requestAnimationFrame, AbortController, vitest, happy-dom, tdd]

# Dependency graph
requires:
  - phase: 03-skip-core (03-01)
    provides: "src/content/selectors/resolve.ts (silent option), registry.ts (video/liveIndicator entries)"
provides:
  - "startCadence(callbacks): AbortController -- the three-layered detection cadence entry point"
  - "CadenceCallbacks interface (onTick, onNavigate)"
affects: ["03-06 (content script orchestrator, imports startCadence unmodified)", "03-07 (fixtured harness / manual QA verifying the real 300ms budget)"]

# Actuals (#2632)
actuals:
  tokens: 1775
  tasks: 2
  commits: 4

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Dirty-flag + requestAnimationFrame coalescing, scoped as local closure state per startCadence() call"
    - "Single AbortController fans out to MutationObserver.disconnect(), addEventListener({signal}) auto-removal, and a manual clearInterval bridge for the one API (setInterval) that isn't natively AbortSignal-aware"

key-files:
  created:
    - src/content/cadence.ts
    - tests/content/cadence.test.ts
  modified: []

key-decisions:
  - "await vi.advanceTimersByTimeAsync(16) alone (no extra Promise.resolve() microtask flush) is sufficient to flush both the MutationObserver microtask queue and the coalescing requestAnimationFrame callback under this project's installed Vitest 4.1.10 / happy-dom 20.11.2 combination -- confirmed empirically per the plan's own instruction to determine this rather than assume it"
  - "Test fixtures use non-selector-shaped class values ('mutated-once', 'mutated-twice') for mutation-observer triggers instead of real 'ad-showing' strings, to stay clean under the ENG-05 selector-centralization ESLint rule which would otherwise flag those literals outside registry.ts"

patterns-established:
  - "Coalescing helper (dirty flag + rAF) as a pattern any future per-tick hot path in this codebase can reuse verbatim"

requirements-completed: [SKIP-01, SKIP-02, SKIP-06, SKIP-07, SAFE-07]

coverage:
  - id: D1
    description: "startCadence(callbacks) ticks once synchronously before returning, closing the document_start-to-first-paint timing gap"
    requirement: "SKIP-01"
    verification:
      - kind: unit
        ref: "tests/content/cadence.test.ts#calls onTick once synchronously before returning, then coalesces two rapid class mutations into exactly one additional tick"
        status: pass
    human_judgment: false
  - id: D2
    description: "MutationObserver scoped to attributeFilter:['class'] on the player only (never subtree:true, never document.documentElement), coalesces multiple rapid mutations into exactly one additional onTick call via a dirty-flag + requestAnimationFrame pattern"
    requirement: "SKIP-06"
    verification:
      - kind: unit
        ref: "tests/content/cadence.test.ts#calls onTick once synchronously before returning, then coalesces two rapid class mutations into exactly one additional tick"
        status: pass
      - kind: other
        ref: "node -e assertion that src/content/cadence.ts never contains the literal string 'subtree: true' or 'subtree:true'"
        status: pass
    human_judgment: false
  - id: D3
    description: "video durationchange/loadedmetadata events trigger a coalesced tick, closing the ad-flagged-but-duration-unknown window"
    requirement: "SKIP-02"
    verification:
      - kind: unit
        ref: "tests/content/cadence.test.ts#triggers a coalesced tick on a durationchange video event"
        status: pass
    human_judgment: false
  - id: D4
    description: "yt-navigate-finish calls onNavigate only, never onTick directly -- navigation handoff is entirely the caller's responsibility"
    requirement: "SKIP-07"
    verification:
      - kind: unit
        ref: "tests/content/cadence.test.ts#calls onNavigate, not onTick, on yt-navigate-finish"
        status: pass
    human_judgment: false
  - id: D5
    description: "controller.abort() removes every registered listener/observer and clears the 1s safety-net interval -- no further onTick calls after abort"
    requirement: "SAFE-07"
    verification:
      - kind: unit
        ref: "tests/content/cadence.test.ts#abort clears interval so no further onTick calls occur after 2000ms"
        status: pass
    human_judgment: false
  - id: D6
    description: "The observer/event fast path fires materially faster than the 1000ms safety-net poll, proving the poll never becomes the de-facto primary signal (this plan's flagged prohibition)"
    requirement: "SKIP-06"
    verification:
      - kind: unit
        ref: "tests/content/cadence.test.ts#primary path: a mutation-triggered tick fires within one frame, well under the 1000ms safety-net interval"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-08-14
status: complete
---

# Phase 3 Plan 05: Detection Cadence Summary

**`startCadence()` wires a coalesced MutationObserver, video-event listeners, `yt-navigate-finish` handoff, and a 1s safety-net poll behind one `AbortController`, replacing `content.js`'s flat 300ms single-timer design.**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-08-14T03:40:00Z (approx)
- **Completed:** 2026-08-14T03:54:26Z
- **Tasks:** 2
- **Files modified:** 2 (both created)

## Accomplishments
- `src/content/cadence.ts` exports `CadenceCallbacks` and `startCadence(callbacks): AbortController`, ticking once synchronously before returning
- A class-attribute-only `MutationObserver` on the resolved player coalesces multiple rapid mutations into exactly one `onTick` call via a dirty-flag + `requestAnimationFrame` pattern, proven by a named "coalesce" test
- `<video>` `durationchange`/`loadedmetadata` listeners, and the `yt-navigate-finish` document listener, are registered against the same `AbortController`'s `signal`; a 1s safety-net `setInterval` is bridged to the same abort via an explicit listener (since `setInterval` isn't natively `AbortSignal`-aware)
- A dedicated "primary path" test proves the observer/event fast path fires within one animation frame, well under the 1000ms safety-net interval — closing this plan's flagged prohibition (T-03-09) with a passing test rather than leaving it as an assumption

## Task Commits

Each task was committed atomically (TDD RED/GREEN per task):

1. **Task 1: MutationObserver + coalesced tick + AbortController wiring (tracer)**
   - `ebd02de` test(03-05): add failing test for startCadence coalesced mutation observer
   - `768e063` feat(03-05): implement startCadence with coalesced MutationObserver
2. **Task 2: video events, yt-navigate-finish, safety-net poll, primary-path prohibition**
   - `214619f` test(03-05): add failing tests for video events, navigate handoff, and the primary-path prohibition
   - `d73d3d2` feat(03-05): add video-event listeners, yt-navigate-finish handoff, and safety-net poll

_TDD tasks: each task followed RED (failing test) → GREEN (implementation, tests pass) with no REFACTOR commit needed._

## Files Created/Modified
- `src/content/cadence.ts` - `CadenceCallbacks` interface, `startCadence(callbacks): AbortController`; the three-layered detection cadence (MutationObserver primary, video events, yt-navigate-finish handoff, 1s safety-net poll)
- `tests/content/cadence.test.ts` - happy-dom-backed Vitest suite: synchronous initial tick, coalescing, video events, navigate handoff, abort-clears-interval, and the primary-path prohibition test

## Decisions Made
- `await vi.advanceTimersByTimeAsync(16)` alone (no additional `Promise.resolve()` microtask flush) reliably flushes both the MutationObserver's microtask-queued callback and the coalescing `requestAnimationFrame` callback under this project's installed Vitest/happy-dom versions — determined empirically per the plan's own instruction, rather than assumed
- Test fixtures use non-selector-shaped class values (`'mutated-once'`, `'mutated-twice'`) instead of real `'ad-showing'`-style strings to avoid tripping the ENG-05 selector-centralization ESLint rule, since the coalescing/primary-path tests only need "the class attribute changed," not any particular value

## Deviations from Plan

None - plan executed exactly as written. One micro-adjustment during implementation: an in-code comment in `cadence.ts` originally read "Never subtree: true, never attached to document.documentElement" — this literally contained the substring `subtree: true`, which tripped Task 1's own acceptance-criteria script (`node -e ... if(t.includes('subtree: true'))`). Reworded to "No subtree observation, never attached to document.documentElement" before the GREEN commit; not logged as a Rule 1-4 deviation since it was caught and fixed within the same task before any commit landed, not a post-hoc bug.

## Issues Encountered
None.

## Next Phase Readiness
- `startCadence(callbacks)` is ready for Plan 03-06's orchestrator to import unmodified — signature matches the plan's `key_links` contract exactly (`resolve('player'` pattern present, `startCadence(` exported)
- The actual sub-1s/300ms timing claims (SKIP-01, SKIP-02, SKIP-06) remain to be measured against real YouTube in Plan 03-07's manual QA, per this plan's frontmatter `backstop`-verification truths and RESEARCH.md's Open Question 1 (document_start budget under CRXJS's dev-mode loader shim) — this plan's contribution is the layered, event-driven cadence architecture itself, not the empirical timing measurement
- No blockers for 03-06 or 03-07

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED

- FOUND: src/content/cadence.ts
- FOUND: tests/content/cadence.test.ts
- FOUND: .planning/phases/03-skip-core/03-05-SUMMARY.md
- FOUND: ebd02de (test(03-05): add failing test for startCadence coalesced mutation observer)
- FOUND: 768e063 (feat(03-05): implement startCadence with coalesced MutationObserver)
- FOUND: 214619f (test(03-05): add failing tests for video events, navigate handoff, and the primary-path prohibition)
- FOUND: d73d3d2 (feat(03-05): add video-event listeners, yt-navigate-finish handoff, and safety-net poll)
