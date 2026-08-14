---
phase: 02-pure-decision-core-and-selector-registry
verified: 2026-08-14T08:25:00Z
status: passed
score: 12/12 must-haves verified
behavior_unverified: 0
overrides_applied: 0
---

# Phase 02: Pure Decision Core and Selector Registry Verification Report

**Phase Goal:** Every ad-decision branch and every YouTube selector string lives in a module with no DOM access and no `chrome.*` import, so the decision logic is exhaustively unit tested before a browser is ever opened and no later phase can scatter selectors across call sites.
**Verified:** 2026-08-14
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `decide(state, signal) -> [state, Action[]]` exists with zero DOM/`chrome.*` access, and an import-boundary lint rule fails the build if either creeps in | ✓ VERIFIED | `src/core/decide.ts` implements the full reducer; `tsconfig.core.json` (`lib: ["ES2022"]`, `types: []`) compiles it with no DOM/chrome globals; `eslint.config.mjs`'s `no-restricted-globals`/`no-restricted-imports` block scoped to `src/core/**`. Independently re-proved: injected a real `navigator.userAgent` read into `decide.ts` — both `npx eslint src` (4 errors incl. `no-restricted-globals`) and `npx tsc --build tsconfig.core.json` (`TS2304: Cannot find name 'navigator'`) failed; reverted and both passed clean again; `git status --porcelain src/core/decide.ts` empty after revert. |
| 2 | Every decision branch has a unit test, fast and deterministic — NaN, Infinity/live, ad-pod reset, element swap, mutes during ad, own playback rate, Premium, teardown, 3600s no-seek | ✓ VERIFIED | `tests/core/decide.test.ts` contains 9 tests, one per required case, each titled with the required substring. Independently ran each by name (`npx vitest run ... -t "<substring>"`) for all 9 required substrings (Premium, NaN, live, 3600, pod, swap, "mutes during", "playback rate", teardown) — all pass. Full file runs in ~11ms test time. |
| 3 | Every YouTube selector string resolves through the registry module; a selector literal written anywhere else fails lint | ✓ VERIFIED | `src/content/selectors/registry.ts` holds all 3 selector families (`player`, `adShowingClass`, `skipButton`) with candidates matching `content.js`. `eslint.config.mjs`'s `no-restricted-syntax` block (scoped to `**/*.ts`, ignoring only `registry.ts`) bans selector-shaped literals; a `no-restricted-properties` block bans raw `document.querySelector*`/`getElementById` outside `resolve.ts`. Independently re-proved: added a throwaway file with a `.ytp-ad-skip-button` literal — `npx eslint src` failed with `no-restricted-syntax` naming ENG-05; removed the file — lint passed clean again. |
| 4 | When a selector stops matching, the runtime reports which named selector degraded and which fallback index (if any) matched — by name | ✓ VERIFIED | `resolve()` in `src/content/selectors/resolve.ts` calls `console.warn` with a message containing the selector's `id` on any non-primary match or full miss, and returns `matchedIndex`. `tests/content/selectors/resolve.test.ts` asserts the warn message contains `'player'` for both the fallback and no-match cases, and asserts `matchedIndex` values. `src/core/health.ts`'s `recordHit`/`recordMiss` provide pure, by-name attribution (`ok`/`fallback`/`missing`) consumable by a later phase's storage layer. All 6 resolve/health tests independently re-run and pass. |

**Score:** 4/4 ROADMAP success criteria verified

### Plan-Level Must-Haves (from PLAN frontmatter, cross-checked)

| # | Must-Have (Plan) | Status | Evidence |
|---|---|---|---|
| 5 | `npx tsc --build tsconfig.core.json` compiles `src/core/**` with zero errors and rejects DOM/host globals (02-01) | ✓ VERIFIED | Confirmed via clean `npm run ci` run and the adversarial `navigator` probe (fails then recovers). |
| 6 | `decide()` is pure — same inputs, same output, zero DOM/`chrome.*` (02-01) | ✓ VERIFIED | Read `src/core/decide.ts` in full — no side effects, no DOM/chrome references, returns `[nextState, actions]` deterministically from inputs. |
| 7 | A 3600s duration with `adShowing: true` never produces a seek (02-01) | ✓ VERIFIED | `MAX_PLAUSIBLE_AD_SECONDS = 120` guard in `decide.ts`; dedicated test titled "implausible 3600-second duration" independently re-run and passes. |
| 8 | Every YouTube selector string lives in `registry.ts`; a literal or raw `document.querySelector*`/`getElementById` elsewhere fails `npx eslint` (02-02) | ✓ VERIFIED | See Truth 3 above; both `no-restricted-syntax` and `no-restricted-properties` blocks present and independently re-proved. |
| 9 | `resolve(id, root)` walks candidates, returns matched index, and `console.warn`s naming the id on fallback/miss (02-02) | ✓ VERIFIED | `src/content/selectors/resolve.ts` read in full; matches spec exactly. |
| 10 | `recordHit`/`recordMiss` in `src/core/health.ts` are pure, fully unit-tested, zero DOM (02-02) | ✓ VERIFIED | Read in full — pure spread-based transitions, no DOM/chrome references; compiles under `tsconfig.core.json` (confirmed via `npm run ci`'s `typecheck` stage). |
| 11 | `npm run ci` exists and chains lint, typecheck, test, build — the single owner of "the build" (02-03) | ✓ VERIFIED | `package.json`'s `"ci"` script chains all four; independently re-ran `npm run ci` on the clean tree — exit 0 (32/32 tests passed, build + verify succeeded). |
| 12 | A real DOM/chrome-adjacent reference in `src/core/**` makes `npm run ci` fail; removing it makes it pass again (02-03) | ✓ VERIFIED | Independently re-proved with the `navigator.userAgent` probe (see Truth 1) — both ESLint and `tsc --build` stages failed on the violation; reverted, `git status --porcelain` on the file was empty, and `npx eslint src`/`tsc --build tsconfig.core.json` were clean again. |

**Combined score:** 12/12 must-haves verified (0 overrides used)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tsconfig.core.json` | `lib: [ES2022]`, `types: []`, purity boundary | ✓ VERIFIED | Exact match to plan spec; referenced from root `tsconfig.json`. |
| `src/core/types.ts` | `PlayerSnapshot`, `Signal`, `DecisionState`, `Action` | ✓ VERIFIED | All four types present, match plan spec exactly (real `'snapshot'/'teardown'` discriminant). |
| `src/core/decide.ts` | `decide(state, signal)`, ENG-04 branches, `MAX_PLAUSIBLE_AD_SECONDS`/`SEEK_EPSILON` | ✓ VERIFIED | Exhaustive switch with `never`-typed default; both constants present with documented rationale. |
| `tests/core/decide.test.ts` | One test per ENG-04 branch | ✓ VERIFIED | 9 tests, all titled per spec, all independently re-run and passing. |
| `src/content/selectors/registry.ts` | `SELECTORS` table, `SelectorSpec` | ✓ VERIFIED | 3 entries (player, adShowingClass, skipButton), `as const satisfies Record<string, SelectorSpec>`. |
| `src/content/selectors/resolve.ts` | `resolve(id, root)`, sole `querySelector*` caller | ✓ VERIFIED | Matches spec; only file exempted from the `no-restricted-properties` rule. |
| `src/core/health.ts` | `recordHit`/`recordMiss` pure transitions | ✓ VERIFIED | Matches spec exactly; independently re-run tests pass. |
| `eslint.config.mjs` | core-purity block, selector-centralization block, extended `projectService` | ✓ VERIFIED (with disclosed, sound deviation) | Both boundary blocks present and independently re-fired against real violations. `projectService` simplified from an overflowing `allowDefaultProject` list to plain `true` (02-03 deviation) — see Deviation Analysis below; confirmed this did not weaken coverage. |
| `package.json` | `ci` script chaining lint/typecheck/test/build | ✓ VERIFIED | Present, independently re-run, exit 0. |
| `tsconfig.tests.json` (unplanned addition) | Composite project for `tests/**`, `vite.config.ts`, `vitest.config.ts` | ✓ VERIFIED | Referenced from root `tsconfig.json`; covers every test file found in the repo. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| `tsconfig.json` | `tsconfig.core.json` | references array | ✓ WIRED | Confirmed present as 3rd (now 4th, alongside `tsconfig.tests.json`) reference entry. |
| `tests/core/decide.test.ts` | `src/core/decide.ts` | `import { decide } from '../../src/core/decide'` | ✓ WIRED | Confirmed in file. |
| `src/content/selectors/resolve.ts` | `src/content/selectors/registry.ts` | `import { SELECTORS, type SelectorId } from './registry'` | ✓ WIRED | Confirmed in file. |
| `eslint.config.mjs` | `src/content/selectors/registry.ts` | `no-restricted-syntax`'s `ignores` array names `registry.ts` | ✓ WIRED | Confirmed; independently re-proved the rule fires everywhere else. |
| `package.json`'s `ci` script | `eslint.config.mjs`'s boundary blocks | `npm run lint` invokes `eslint .` | ✓ WIRED | Confirmed — `npm run ci`'s lint stage covers the full repo including both boundary blocks. |

### Deviation Analysis (02-03's unplanned but disclosed fix)

The 02-03 executor discovered a pre-existing, silent bug: `eslint.config.mjs`'s `projectService.allowDefaultProject` glob list had drifted to 9 matched files, one over typescript-eslint's 8-file safety cap, causing `eslint .` (not `eslint src`) to hard-fail on `vitest.config.ts` before any rule ran. This was present since at least the 02-02 commit and had never been caught because no prior command chained `lint` with anything else.

**Fix applied:** Added `tsconfig.tests.json` (a real composite project for `tests/**/*.ts`, `vite.config.ts`, `vitest.config.ts`), wired it into root `tsconfig.json`'s `references`, and simplified `eslint.config.mjs`'s `projectService` from the overflowing allow-list to plain `true`.

**Independent verification of soundness:**
- Enumerated every `.ts` file in the repo (19 files, excluding `node_modules`/`dist*`/tool-config dirs) and confirmed each falls under exactly one of the four composite tsconfig projects (`app`, `core`, `mainworld`, `tests`) — no file relies on ESLint's "default project" fallback anymore, closing the root cause rather than papering over it.
- Re-ran `npx eslint .` (full repo, not just `src`) — exits 0.
- Re-ran the core-purity probe (`navigator` reference in `decide.ts`) — `no-restricted-globals` still fires with the exact ENG-03 message.
- Re-ran the selector-centralization probe (`.ytp-ad-skip-button` literal outside `registry.ts`) — `no-restricted-syntax` still fires with the exact ENG-05 message.

**Conclusion:** The deviation is a genuine bug fix, not a scope-narrowing shortcut. Both boundary rules built in Plan 02-02 fire identically before and after the fix; the fix only closes a fallback-project gap that could have silently let a future file escape linting altogether. No override needed — this is VERIFIED, not an accepted deviation.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|---|---|---|---|---|
| ENG-03 | 02-01, 02-02, 02-03 | Ad-decision logic is a pure function with no DOM access and no `chrome.*` imports | ✓ SATISFIED | Compiler boundary (`tsconfig.core.json`) + ESLint boundary (`no-restricted-globals`/`no-restricted-imports`) + `npm run ci` gate, all independently re-proved against a real violation. |
| ENG-04 | 02-01 | Every ad-decision branch has a unit test | ✓ SATISFIED | 9/9 required branches, all independently re-run by name. |
| ENG-05 | 02-02 | DOM selectors are defined in a single registry module every consumer imports | ✓ SATISFIED | `registry.ts` + `no-restricted-syntax`/`no-restricted-properties` ESLint rules, independently re-proved. |
| ENG-06 | 02-02 | A selector that stops matching is detectable at runtime, identifying which one broke | ✓ SATISFIED | `resolve()`'s named `console.warn` + `health.ts`'s pure attribution, tested. |

No orphaned requirements — REQUIREMENTS.md maps exactly these 4 IDs to Phase 2, and all 4 are declared across the three plans' frontmatter.

### Anti-Patterns Found

None. Scanned all phase-created/modified files (`decide.ts`, `types.ts`, `health.ts`, `registry.ts`, `resolve.ts`, both tsconfig files, `eslint.config.mjs`, `package.json`) for `TBD`/`FIXME`/`XXX`/`TODO`/`HACK`/`PLACEHOLDER`/empty-implementation patterns — zero matches.

One informational note: `Action`'s `set-playback-rate` variant (declared in `types.ts`) is never produced by `decide()` and has no dedicated test — this matches the plan's literal type-union specification (Task 1 of 02-01 lists all 5 `Action` variants; Task 2's algorithm intentionally only emits `mute`/`seek`/`restore-mute`/`restore-playback-rate`). Not a stub — it's a declared-but-currently-unused union member, consistent with the plan text. No action needed.

### Behavioral Spot-Checks / Probe Execution

| Check | Command | Result | Status |
|---|---|---|---|
| Full CI chain on clean tree | `npm run ci` | exit 0, 32/32 tests, build + verify succeed | ✓ PASS |
| Core-purity violation caught | inject `navigator.userAgent` into `decide.ts`, run `npx eslint src` + `npx tsc --build tsconfig.core.json` | both fail with ENG-03-scoped errors | ✓ PASS |
| Core-purity violation reverted | restore `decide.ts`, re-run both | both clean; `git status --porcelain` empty | ✓ PASS |
| Selector-centralization violation caught | add file with `.ytp-ad-skip-button` literal outside `registry.ts`, run `npx eslint src` | fails with `no-restricted-syntax`, ENG-05 message | ✓ PASS |
| Selector-centralization violation reverted | delete probe file, re-run | clean | ✓ PASS |
| Each of the 9 ENG-04 branch tests | `npx vitest run tests/core/decide.test.ts -t "<substring>"` for all 9 required substrings | all 9 pass individually | ✓ PASS |
| resolve()/health.ts test files | `npx vitest run tests/content/selectors/resolve.test.ts tests/core/health.test.ts` | 6/6 pass, 381ms | ✓ PASS |
| Full-repo lint (not just `src`) | `npx eslint .` | exit 0 | ✓ PASS |

### Human Verification Required

None. All must-haves are compiler/lint/test-verifiable and were independently re-executed in this verification pass.

### Gaps Summary

No gaps found. All 4 ROADMAP success criteria and all 8 plan-level must-haves (across 02-01, 02-02, 02-03) are verified against the actual codebase, not just SUMMARY.md claims. The 02-03 executor's unplanned but disclosed ESLint `projectService`/`tsconfig.tests.json` fix was independently re-tested and confirmed to preserve (not weaken) both ESLint boundary rules built in 02-02, while closing a genuine pre-existing silent-lint-failure bug. `npm run ci` independently re-run and confirmed exit 0 on the current tree.

---

_Verified: 2026-08-14_
_Verifier: Claude (gsd-verifier)_
