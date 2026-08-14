---
phase: 02-pure-decision-core-and-selector-registry
plan: 02
subsystem: selectors
tags: [typescript, eslint, vitest, dom-selectors, selector-registry]

# Dependency graph
requires:
  - phase: 01-build-skeleton-and-packaging-spine
    provides: eslint.config.mjs flat-config baseline, tsconfig.app.json project structure
provides:
  - src/content/selectors/registry.ts — the single table every YouTube selector string lives in
  - src/content/selectors/resolve.ts — the only function permitted to call querySelector against a registry candidate
  - src/core/health.ts — pure selector-health attribution (ok/fallback/missing) by name
  - Two independent ESLint boundary blocks: core purity (src/core/**) and selector centralization (**/*.ts)
affects: [phase-03-skip-core, phase-06-cosmetic-and-network-layers]

# Actuals (#2632)
actuals:
  tokens: 3000
  tasks: 2
  commits: 6

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Candidate-ordered selector registry: SELECTORS as const satisfies Record<string, SelectorSpec>, resolve(id, root) walks candidates[] in order"
    - "console.warn attribution sink naming the selector id on fallback/no-match, consumed later by health.ts's pure state transitions"
    - "Two independent ESLint boundary layers stacked on the same tsconfig.core.json purity concern: no-restricted-globals/imports (compiler-adjacent fast feedback) and no-restricted-syntax/properties (selector centralization)"

key-files:
  created:
    - src/content/selectors/registry.ts
    - src/content/selectors/resolve.ts
    - src/core/health.ts
    - tests/content/selectors/resolve.test.ts
    - tests/core/health.test.ts
  modified:
    - eslint.config.mjs

key-decisions:
  - "resolve()'s QueryRoot interface is deliberately narrower than DOM's ParentNode (just querySelector) so every test uses a plain fake object, never a real DOM node"
  - "Test fakes for resolve() match by querySelector call order, not by comparing against literal selector-shaped strings — avoids the new selector-centralization ESLint rule firing inside the test file itself, and is what resolve() actually depends on (candidate order, not candidate content)"
  - "adShowingClass registry candidates keep the leading dot ('.ad-showing', '.ad-interrupting') even though content.js's classList.contains check omits it — resolve()'s single querySelector mechanism needs the CSS class-selector form to find the player element"

patterns-established:
  - "Living-pattern ESLint rule: the selector-shaped-literal regex in eslint.config.mjs is annotated in-line as needing extension whenever Phase 3+ introduces a new selector family, with the extension recorded as a STATE.md decision"

requirements-completed: [ENG-03, ENG-05, ENG-06]

coverage:
  - id: D1
    description: "resolve() walks a selector's ordered candidates, returns which index matched (or null), and warns naming the selector id on fallback or no-match"
    requirement: "ENG-05"
    verification:
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#resolve() returns the primary candidate match without warning"
        status: pass
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#resolve() falls back to a later candidate and warns with the selector id"
        status: pass
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#resolve() returns null element and matchedIndex when nothing matches, and warns with the selector id"
        status: pass
    human_judgment: false
  - id: D2
    description: "recordHit/recordMiss are pure functions attributing selector health (ok/fallback/missing) by name, zero DOM"
    requirement: "ENG-06"
    verification:
      - kind: unit
        ref: "tests/core/health.test.ts#recordHit / recordMiss records an ok state when the primary candidate (index 0) matched"
        status: pass
      - kind: unit
        ref: "tests/core/health.test.ts#recordHit / recordMiss records a fallback state when a later candidate matched"
        status: pass
      - kind: unit
        ref: "tests/core/health.test.ts#recordHit / recordMiss records a missing state when no candidate matched"
        status: pass
    human_judgment: false
  - id: D3
    description: "Every YouTube selector string lives in registry.ts; selector-shaped literals and raw document.querySelector*/getElementById calls anywhere else fail ESLint"
    requirement: "ENG-05"
    verification:
      - kind: other
        ref: "npx eslint src (throwaway probe file src/content/selectors/__lint_probe.ts proved non-zero exit naming no-restricted-syntax, then deleted and confirmed clean exit)"
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-08-14
status: complete
---

# Phase 02 Plan 02: Selector Registry, resolve(), and Health Attribution Summary

**Selector registry (registry.ts) + resolve() with console.warn attribution, pure health.ts state transitions, and two independent ESLint boundaries (core purity + selector centralization) proven against a real throwaway violation.**

## Performance

- **Duration:** 8 min
- **Started:** 2026-08-14T01:59:47Z
- **Completed:** 2026-08-14T02:07:08Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- `src/content/selectors/registry.ts` holds all three YouTube selector families (`player`, `adShowingClass`, `skipButton`) with candidates copied verbatim from `content.js`, typed `as const satisfies Record<string, SelectorSpec>`
- `resolve(id, root)` is the sole DOM-query entry point for registry selectors, warning by selector id whenever it falls back or misses entirely
- `src/core/health.ts` provides pure, fully unit-tested `recordHit`/`recordMiss` selector-health transitions with zero DOM
- Two independent ESLint boundary layers added to `eslint.config.mjs`: `src/core/**` purity (`no-restricted-globals`/`no-restricted-imports`) and repo-wide selector centralization (`no-restricted-syntax`/`no-restricted-properties`), both proven live against a real (throwaway, reverted) violation

## Task Commits

Each task was committed atomically:

1. **Task 1: Selector registry + resolve() with attributed degradation, plus both ESLint boundaries (tracer)**
   - `180d9a3` test(02-02): add failing tests for resolve() candidate matching and attribution
   - `c0045ec` fix(02-02): make resolve() fake roots call-order-based, not literal-selector-based (Rule 1 auto-fix, see Deviations)
   - `a704f15` feat(02-02): implement selector registry and resolve() with attribution
   - `35776af` feat(02-02): add core purity and selector centralization ESLint boundaries
2. **Task 2: TDD — health.ts pure selector-health transitions**
   - `063cce9` test(02-02): add failing tests for health.ts selector-health transitions
   - `00050cd` feat(02-02): implement health.ts pure selector-health transitions

**Plan metadata:** (final docs commit follows this summary)

_Note: Task 1 (tracer) required one interstitial fix commit between RED and the GREEN implementation commit, documented below._

## Files Created/Modified
- `src/content/selectors/registry.ts` - SELECTORS table (player, adShowingClass, skipButton), SelectorSpec interface, SelectorId type
- `src/content/selectors/resolve.ts` - resolve(id, root) walking ordered candidates, QueryRoot/ResolveResult interfaces, console.warn attribution
- `src/core/health.ts` - HealthEntry/SelectorHealth types, recordHit/recordMiss pure transitions
- `tests/content/selectors/resolve.test.ts` - three behavior cases for resolve()
- `tests/core/health.test.ts` - three behavior cases for recordHit/recordMiss
- `eslint.config.mjs` - core-purity block, selector-centralization block, resolve.ts DOM-method exemption block, extended `allowDefaultProject`

## Decisions Made
- Test fakes for `resolve()` compare by `querySelector` call order rather than literal selector-shaped strings, both to avoid the new selector-centralization ESLint rule firing inside the test file and because call order (not candidate content) is what `resolve()` actually depends on
- `adShowingClass` registry candidates keep the leading dot (`'.ad-showing'`, `'.ad-interrupting'`) as CSS class selectors, per the plan's explicit instruction, distinct from `content.js`'s bare `classList.contains` check values

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Rewrote resolve() test fakes to be call-order-based instead of literal-selector-based**
- **Found during:** Task 1, immediately after the GREEN implementation commit, while adding the two ESLint boundary blocks
- **Issue:** The original inline `QueryRoot` fakes in `tests/content/selectors/resolve.test.ts` compared the incoming selector string against real selector-shaped literals (`'#movie_player'`, `'.html5-video-player'`). Once the selector-centralization `no-restricted-syntax` rule was added, those literals — living outside `registry.ts` — would have been flagged the moment anyone ran ESLint against the tests directory. The fakes also used `.mockImplementation(() => {})`, which trips `@typescript-eslint/no-empty-function`.
- **Fix:** Rewrote each fake to match by `querySelector` call order (first call vs. second call vs. always-null) instead of by comparing to a literal selector string, and changed `.mockImplementation(() => {})` to `.mockImplementation(() => undefined)`. Semantically equivalent — `resolve()`'s behavior depends only on candidate index and call order, not on the literal candidate text — and now lints clean.
- **Files modified:** tests/content/selectors/resolve.test.ts
- **Verification:** `npx vitest run tests/content/selectors/resolve.test.ts` still passes all three cases; `npx eslint tests/content/selectors/resolve.test.ts` now exits 0 (this file is outside the plan's official `<verify>` gate of `npx eslint src`, but keeping it clean avoids a latent trap for the next contributor who runs `npx eslint .`)
- **Committed in:** `c0045ec`

**2. [Out-of-scope, logged not fixed] Sibling plan's src/core/decide.ts flagged by the new no-restricted-syntax... (unrelated) ESLint check**
- **Found during:** Task 1, proving the selector-centralization rule via the throwaway probe file — `npx eslint src` also surfaced a pre-existing `no-unnecessary-condition` error in `src/core/decide.ts`, owned by the parallel sibling plan 02-01
- **Action:** Logged to `.planning/phases/02-pure-decision-core-and-selector-registry/deferred-items.md` per the scope-boundary rule rather than fixed directly, since that file is not in this plan's `files_modified`
- **Resolution:** The sibling plan 02-01 fixed it independently (commit `e99e60b`) before this plan's tracer feedback gate re-verification completed; `npx eslint src` now exits 0 across the whole `src` tree. No action was required from this plan. Note updated to reflect resolution.

---

**Total deviations:** 1 auto-fixed (Rule 1), 1 logged-and-resolved-by-sibling (out of scope)
**Impact on plan:** No scope creep. Both fixes kept this plan's own verification gates green without touching files outside `files_modified`.

## Issues Encountered
None beyond the deviations above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `resolve()` and `SELECTORS` are ready for Phase 3's DOM-facing content script to consume as the sole selector-query path
- `health.ts`'s pure transitions are ready to be wired to `resolve()`'s call sites once Phase 3 needs runtime selector-health tracking
- Both ESLint boundaries are live and proven; Phase 3+ contributors adding new selector families must extend the `no-restricted-syntax` regex in `eslint.config.mjs` and record the extension as a STATE.md decision (per the in-line living-pattern comment)
- No blockers for Phase 3

---
*Phase: 02-pure-decision-core-and-selector-registry*
*Completed: 2026-08-14*

## Self-Check: PASSED

All created files (registry.ts, resolve.ts, health.ts, resolve.test.ts, health.test.ts, eslint.config.mjs, this SUMMARY.md) confirmed present on disk. All six task commit hashes (180d9a3, c0045ec, a704f15, 35776af, 063cce9, 00050cd) confirmed present in `git log --oneline --all`.
