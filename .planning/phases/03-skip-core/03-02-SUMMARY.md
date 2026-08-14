---
phase: 03-skip-core
plan: 02
subsystem: content-script
tags: [typescript, vitest, tdd, chrome-extension, settings, lifecycle]

# Dependency graph
requires:
  - phase: 03-skip-core/03-01
    provides: "happy-dom and @webext-core/fake-browser installed as devDependencies"
provides:
  - "settings.ts — Settings interface, settings mutable object with D-03 hardcoded defaults ({ enabled: true, skipVideoAds: true }), loadSettings(): Promise<void>"
  - "context.ts — contextAlive(): boolean, the liveness primitive every later tick checks before a chrome.* call"
affects: [03-06]

# Actuals (#2632)
actuals:
  tokens: 997
  tasks: 2
  commits: 4

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "loadSettings() applies each storage key individually via a typeof-boolean guard (applyIfBoolean helper), so a partially-populated or malformed stored value never clobbers the hardcoded default for the untouched key"
    - "contextAlive() widens chrome.runtime's type to `typeof chrome.runtime | undefined` before the optional-chain read — @types/chrome types chrome.runtime as always-present, but it is actually undefined post-invalidation; the cast keeps the type-aware lint honest about the real runtime shape instead of suppressing the rule"

key-files:
  created:
    - src/content/settings.ts
    - tests/content/settings.test.ts
    - src/content/context.ts
    - tests/content/context.test.ts
  modified: []

key-decisions:
  - "loadSettings() uses the Promise-returning chrome.storage.local.get(['enabled', 'skipVideoAds']) overload rather than the callback-style form, per the plan's explicit discretion call (matches @webext-core/fake-browser's promise-only shape; supported since Chrome 88, well under this project's Chrome 111+ floor)"
  - "A storage-read failure inside loadSettings() is swallowed silently (try/catch), leaving settings at its prior values — the read must never throw into the page console and must never gate cadence installation (D-03)"

patterns-established:
  - "Impure-shell modules with zero DOM/chrome.* dependency beyond one API (chrome.storage.local or chrome.runtime) stay on the default node Vitest environment with '@webext-core/fake-browser/auto' + fakeBrowser.reset() in beforeEach — no happy-dom needed"

requirements-completed: [SAFE-07]

coverage:
  - id: D1
    description: "settings starts at D-03's hardcoded defaults synchronously on import, and loadSettings() applies only the storage keys actually present, leaving an absent key's hardcoded default untouched"
    requirement: "SAFE-07"
    verification:
      - kind: unit
        ref: "tests/content/settings.test.ts#starts at hardcoded defaults, then applies only present keys after loadSettings() resolves (partial-overwrite tolerance)"
        status: pass
    human_judgment: false
  - id: D2
    description: "contextAlive() returns true when chrome.runtime.id is a truthy string"
    requirement: "SAFE-07"
    verification:
      - kind: unit
        ref: "tests/content/context.test.ts#returns true when chrome.runtime.id is alive (fake browser default state)"
        status: pass
    human_judgment: false
  - id: D3
    description: "contextAlive() returns false, never throws, when chrome.runtime is undefined"
    requirement: "SAFE-07"
    verification:
      - kind: unit
        ref: "tests/content/context.test.ts#returns false when the extension context has been invalidated (chrome.runtime undefined)"
        status: pass
    human_judgment: false
  - id: D4
    description: "contextAlive() returns false, never throws, when accessing chrome.runtime.id itself throws"
    requirement: "SAFE-07"
    verification:
      - kind: unit
        ref: "tests/content/context.test.ts#returns false, never throws, when accessing chrome.runtime.id itself throws"
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-08-14
status: complete
---

# Phase 3 Plan 02: Settings and Context Liveness Summary

**Built `settings.ts` (D-03's individual-key `chrome.storage.local` read with hardcoded synchronous defaults and partial-overwrite tolerance) and `context.ts` (`contextAlive()`, the liveness primitive every later tick checks before touching a `chrome.*` API), both fully unit-tested via `@webext-core/fake-browser` with no DOM dependency.**

## Performance

- **Duration:** 8 min
- **Completed:** 2026-08-14
- **Tasks:** 2
- **Files modified:** 4 (all created)

## Accomplishments

- `settings.ts` — `Settings` interface, `settings` mutable module-level object at `{ enabled: true, skipVideoAds: true }` the instant the module is imported, `loadSettings(): Promise<void>` reading the two individual top-level `enabled`/`skipVideoAds` keys via the Promise-returning `chrome.storage.local.get` overload, applying each key only if present and boolean-typed
- `context.ts` — `contextAlive(): boolean`, a two-line liveness check (`chrome.runtime?.id` inside a try/catch) proven against all three cases: alive, invalidated (`chrome.runtime` undefined), and defensive-throw
- Both modules built via strict RED/GREEN TDD, unit-tested with `@webext-core/fake-browser` alone on the default node Vitest environment — no `happy-dom` needed for either

## Task Commits

Each task was committed atomically:

1. **Task 1: settings.ts — D-03's individual-key storage read (tracer)**
   - `27e07ff` test(03-02): add failing test for settings.ts defaults and partial-overwrite
   - `ca407f7` feat(03-02): implement settings.ts with D-03 individual-key defaults
2. **Task 2: TDD — context.ts's contextAlive() liveness check**
   - `2eeaf2e` test(03-02): add failing tests for contextAlive
   - `bf9a054` feat(03-02): implement contextAlive

_Note: both tasks are TDD (test → feat); no REFACTOR commit was needed for either — neither implementation had duplicated logic worth extracting beyond what was already factored (settings.ts's `applyIfBoolean` helper was written directly in GREEN, not split out in a separate refactor step)._

## Files Created/Modified

- `src/content/settings.ts` — new file, `Settings` interface, `settings` object, `loadSettings()`
- `tests/content/settings.test.ts` — new file, one test proving both the synchronous-default half and the partial-overwrite half of D-03
- `src/content/context.ts` — new file, `contextAlive()`
- `tests/content/context.test.ts` — new file, three tests (alive / invalidated / throws)

## Decisions Made

- **Promise-returning `chrome.storage.local.get` overload, not callback-style** — matches `@webext-core/fake-browser`'s promise-only shape and is supported since Chrome 88, well under this project's Chrome 111+ floor. D-03's locked constraint is the individual-key shape, not the calling convention.
- **Storage-read failures are swallowed silently** — `loadSettings()` never throws into the page console and never blocks the caller; a failed read leaves `settings` at its prior values.
- **`contextAlive()` widens `chrome.runtime`'s type before the optional chain** — `@types/chrome` types `chrome.runtime` as always-present, but it is actually `undefined` post-invalidation (the exact "typing lies" pattern documented in this project's own STACK.md for `chrome.storage`). An explicit `chrome.runtime as typeof chrome.runtime | undefined` cast keeps the type-aware `no-unnecessary-condition` lint rule honest about the real runtime shape, rather than suppressing it with a disable comment.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking lint error] `contextAlive()`'s initial `chrome.runtime?.id` read failed `@typescript-eslint/no-unnecessary-condition`**

- **Found during:** Task 2, GREEN phase, post-implementation lint check
- **Issue:** `@types/chrome` types `chrome.runtime` as always non-nullish, so type-aware ESLint flagged the optional chain (`chrome.runtime?.id`) as unnecessary — even though the whole point of the function is that `chrome.runtime` genuinely goes `undefined` at runtime after extension-context invalidation.
- **Fix:** Widened the local binding's type via `const runtime = chrome.runtime as typeof chrome.runtime | undefined;` before the optional-chain read, so the type-checker's view matches the documented runtime behavior instead of suppressing the rule.
- **Files modified:** `src/content/context.ts`
- **Commit:** `bf9a054` (included in the GREEN commit; no separate fix commit was needed since this was caught before the initial commit)

## Threat Flags

None — both threats this plan's `<threat_model>` register identified (T-03-02, T-03-03) were addressed as designed: T-03-02 by `applyIfBoolean`'s per-key type guard, T-03-03 explicitly deferred to Plan 03-06's `teardown()` as the mitigation consumer.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- `settings` and `loadSettings()` are ready for Plan 03-06's `handleTick()` to gate the decide()/executor pass on `settings.enabled && settings.skipVideoAds`, unmodified.
- `contextAlive()` is ready for Plan 03-06's `handleTick()` to call first, before any `chrome.*` call, tearing down on `false`.
- No blockers identified for sibling Wave 2 plans (03-03, 03-04, 03-05) or downstream Plan 03-06.

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED

All created files confirmed present (`src/content/settings.ts`, `tests/content/settings.test.ts`, `src/content/context.ts`, `tests/content/context.test.ts`, this SUMMARY.md). All four task commits confirmed present in git log (`27e07ff`, `ca407f7`, `2eeaf2e`, `bf9a054`).
