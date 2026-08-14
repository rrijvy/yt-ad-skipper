---
phase: 03-skip-core
plan: 01
subsystem: content-script
tags: [typescript, vitest, eslint, selectors, tdd, chrome-extension]

# Dependency graph
requires:
  - phase: 02-pure-core-and-selector-registry
    provides: "decide()/types.ts pure core, SELECTORS registry, resolve() selector resolution, health.ts"
provides:
  - "resolve(id, root, { silent }) — additive third option suppressing console.warn on expected-absent selectors"
  - "SELECTORS.video and SELECTORS.liveIndicator registry entries"
  - "eslint.config.mjs's selector-centralization regex extended to catch video.html5-main-video outside the registry"
  - "deriveVideoIdentity(href): string — DOM-free pure helper parsing the v query param"
  - "happy-dom and @webext-core/fake-browser installed as devDependencies, unblocking every Wave 2+ happy-dom/fake-browser-backed test"
affects: [03-02, 03-03, 03-04, 03-05, 03-06, 03-07]

# Actuals (#2632)
actuals:
  tokens: 3659
  tasks: 3
  commits: 6

# Tech tracking
tech-stack:
  added: ["happy-dom@20.11.2 (devDependency)", "@webext-core/fake-browser@2.0.1 (devDependency)"]
  patterns:
    - "resolve() extended with an additive ResolveOptions.silent flag rather than a second query function, preserving the 'resolve() is the only DOM-query path' boundary"
    - "New selector families go through registry.ts + an extended ESLint no-restricted-syntax regex, never ad-hoc querySelector strings"
    - "Content-script-adjacent pure helpers (deriveVideoIdentity) take explicit string arguments instead of reading global browser state, keeping them in the fast node-environment Vitest tier"

key-files:
  created:
    - src/content/videoIdentity.ts
    - tests/content/videoIdentity.test.ts
  modified:
    - package.json
    - package-lock.json
    - src/content/selectors/resolve.ts
    - src/content/selectors/registry.ts
    - eslint.config.mjs
    - tests/content/selectors/resolve.test.ts

key-decisions:
  - "happy-dom and @webext-core/fake-browser approved for install after human review of the package-legitimacy checkpoint (both npm-registry-verified: real GitHub orgs, no postinstall scripts, high download counts; the automated SUS verdict was a 'too-new latest version' false positive)"
  - "resolve()'s silent option defaults to false, so all three pre-existing Phase 2 call sites (each calling resolve('player', root) with no third argument) keep warning on miss unchanged"
  - "liveIndicator stored in the registry as '.ytp-live' (leading-dot CSS class form), matching the adShowingClass convention, distinct from content.js's bare classList.contains check value"

patterns-established:
  - "Pattern: extend resolve()'s options object for new hot-path behavior rather than adding a parallel query function"
  - "Pattern: prove an ESLint centralization-regex extension with a throwaway probe file, verify the violation is caught, then delete the probe (never commit it)"

requirements-completed: [SKIP-07, SAFE-04]

coverage:
  - id: D1
    description: "resolve(id, root, options) preserves resolve(id, root)'s exact prior behavior with no third argument"
    requirement: "SKIP-07"
    verification:
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#returns the primary candidate match without warning"
        status: pass
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#falls back to a later candidate and warns with the selector id"
        status: pass
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#returns null element and matchedIndex when nothing matches, and warns with the selector id"
        status: pass
    human_judgment: false
  - id: D2
    description: "resolve(id, root, { silent: true }) suppresses console.warn on miss while returning the correct result"
    requirement: "SKIP-07"
    verification:
      - kind: unit
        ref: "tests/content/selectors/resolve.test.ts#suppresses console.warn when called with the silent option and nothing matches"
        status: pass
    human_judgment: false
  - id: D3
    description: "SELECTORS.video and SELECTORS.liveIndicator exist in the registry, sourced verbatim from content.js"
    requirement: "SAFE-04"
    verification:
      - kind: unit
        ref: "npx tsc --build tsconfig.app.json (registry satisfies SelectorSpec)"
        status: pass
    human_judgment: false
  - id: D4
    description: "deriveVideoIdentity(href) extracts the v param, ignores other params, returns '' when absent, and never throws on a malformed href"
    requirement: "SKIP-07"
    verification:
      - kind: unit
        ref: "tests/content/videoIdentity.test.ts#extracts the v query parameter from a well-formed watch URL"
        status: pass
      - kind: unit
        ref: "tests/content/videoIdentity.test.ts#ignores other query params and still extracts v"
        status: pass
      - kind: unit
        ref: "tests/content/videoIdentity.test.ts#returns an empty string when the v parameter is absent"
        status: pass
      - kind: unit
        ref: "tests/content/videoIdentity.test.ts#returns an empty string for a malformed href rather than throwing"
        status: pass
    human_judgment: false
  - id: D5
    description: "A document.querySelector('video.html5-main-video') written outside registry.ts/resolve.ts fails ESLint's selector-centralization rule"
    requirement: "SAFE-04"
    verification:
      - kind: manual_procedural
        ref: "Throwaway src/content/selectors/__lint_probe.ts, created and run through npx eslint src (confirmed ENG-05 error), then deleted and re-verified clean"
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-08-14
status: complete
---

# Phase 3 Plan 01: Skip Core Wave-0 Groundwork Summary

**Extended `resolve()` with a silent-miss option via TDD, registered `video`/`liveIndicator` selectors, closed the ESLint selector-centralization gap for `video.html5-main-video`, built the pure `deriveVideoIdentity()` helper, and installed `happy-dom`/`@webext-core/fake-browser` under explicit human sign-off — unblocking every Wave 2+ plan in Phase 3.**

## Performance

- **Duration:** 5 min (this execution session's task work; Task 1's package-legitimacy checkpoint was resolved in a prior session)
- **Completed:** 2026-08-14T09:40:00+06:00
- **Tasks:** 3 (Task 1 checkpoint resolved prior session; Task 2 and Task 3 executed this session)
- **Files modified:** 8 (6 modified, 2 created)

## Accomplishments
- Human-approved and installed `happy-dom@20.11.2` and `@webext-core/fake-browser@2.0.1` as devDependencies, unblocking every Wave 2+ happy-dom/fake-browser-backed test file
- Extended `resolve()` with an additive `ResolveOptions.silent` parameter via TDD (RED/GREEN), suppressing `console.warn` on selectors whose steady state is "not currently present" without changing any of Phase 2's three existing test cases' behavior
- Registered `SELECTORS.video` (`video.html5-main-video`, critical) and `SELECTORS.liveIndicator` (`.ytp-live`, degraded), sourced verbatim from `content.js`
- Extended `eslint.config.mjs`'s `no-restricted-syntax` selector-centralization regex to catch `video.html5-main-video` written outside the registry — proven live with a throwaway probe file, then reverted
- Built `deriveVideoIdentity(href): string`, a DOM-free pure helper (`URL`/`URLSearchParams`, try/catch, never regex) via TDD, testable under the plain node Vitest environment with zero `happy-dom` dependency

## Task Commits

Each task was committed atomically:

1. **Task 1: Approve the two new test-only devDependencies before install** — checkpoint resolved (user approved via AskUserQuestion in a prior session); no commit of its own
2. **Task 2: Install test deps + extend resolve() with a silent option + register video/liveIndicator (tracer)**
   - `0f5d356` test(03-01): add failing test for resolve() silent option
   - `a8c9af0` feat(03-01): add silent option to resolve()
   - `eab0499` feat(03-01): register video and liveIndicator selectors
   - `2bd7d8d` feat(03-01): extend selector-centralization regex for video.html5-main-video
3. **Task 3: TDD — deriveVideoIdentity(), a DOM-free pure helper**
   - `abe9fd9` test(03-01): add failing tests for deriveVideoIdentity
   - `52dcc73` feat(03-01): implement deriveVideoIdentity

_Note: TDD tasks have multiple commits (test → feat), per the RED/GREEN gate sequence._

## Files Created/Modified
- `package.json` / `package-lock.json` — added `happy-dom` and `@webext-core/fake-browser` devDependencies
- `src/content/selectors/resolve.ts` — added `ResolveOptions` interface, `resolve(id, root, options)` third parameter with `silent` field
- `src/content/selectors/registry.ts` — added `video` and `liveIndicator` `SelectorSpec` entries
- `eslint.config.mjs` — extended the `no-restricted-syntax` selector-centralization regex with a `video\.html5-main-video` alternative
- `tests/content/selectors/resolve.test.ts` — added the "suppresses console.warn when called with the silent option" test case
- `src/content/videoIdentity.ts` — new file, `deriveVideoIdentity(href: string): string`
- `tests/content/videoIdentity.test.ts` — new file, four test cases (extracts/ignores/absent/malformed)

## Decisions Made
- **happy-dom / @webext-core/fake-browser approved for install** — the automated package-legitimacy audit flagged both `SUS` solely on a "latest-version-too-new" heuristic. Human review (spot-checked GitHub org identity, download counts, absence of `postinstall` scripts) confirmed both are legitimate, long-established packages and approved the install via the Task 1 checkpoint in a prior session.
- **`silent` defaults to `false`** — preserves every Phase 2 call site's existing warn-on-miss behavior with zero changes required at those call sites.
- **`liveIndicator` stored with a leading dot (`.ytp-live`)** — matches the `adShowingClass` registry convention (CSS class selector form for `querySelector` use), distinct from `content.js`'s bare `classList.contains('ytp-live')` check value.

## Deviations from Plan

None - plan executed exactly as written. The Task 2 acceptance-criteria one-liner for checking the ESLint regex extension (`node -e "...t.includes('video\\\\.html5-main-video')..."`) has an ambiguous shell-escaping depth that does not match the actual single-backslash regex content written into `eslint.config.mjs` per the plan's own `<action>` instructions. The functional behavior was verified directly and authoritatively via the plan's own prescribed procedure: a throwaway probe file containing the literal string `video.html5-main-video` was created, `npx eslint src` was run and confirmed a `no-restricted-syntax` / `ENG-05` error naming the violation, the probe was deleted, and `npx eslint src` was re-run to confirm a clean exit. This is not a deviation from the plan's intent — the regex change is correct and proven; the discrepancy is confined to the acceptance-criteria check string's own escaping, not the implementation.

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `resolve()`, the registry, and the ESLint boundary are ready for Wave 2 plans (03-02 through 03-05) to build `settings.ts`, `context.ts`, `snapshot.ts`, `executor.ts`, and `cadence.ts` on top of.
- `deriveVideoIdentity()` is ready for `snapshot.ts` (Plan 03-03) to assign to `PlayerSnapshot.videoIdentity`.
- `happy-dom` and `@webext-core/fake-browser` are installed and available for every later wave's DOM-backed and `chrome.*`-backed test files.
- No blockers identified for Wave 2.

---
*Phase: 03-skip-core*
*Completed: 2026-08-14*

## Self-Check: PASSED

All created files confirmed present (`src/content/videoIdentity.ts`, `tests/content/videoIdentity.test.ts`, this SUMMARY.md). All six task commits confirmed present in git log (`0f5d356`, `a8c9af0`, `eab0499`, `2bd7d8d`, `abe9fd9`, `52dcc73`).
