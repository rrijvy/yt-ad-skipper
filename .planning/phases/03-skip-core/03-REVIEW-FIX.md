---
phase: 03-skip-core
fixed_at: 2026-08-14T04:48:58Z
review_path: .planning/phases/03-skip-core/03-REVIEW.md
iteration: 1
findings_in_scope: 3
fixed: 3
skipped: 0
status: all_fixed
---

# Phase 03: Code Review Fix Report

**Fixed at:** 2026-08-14T04:48:58Z
**Source review:** .planning/phases/03-skip-core/03-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 3 (CR-01, WR-01, WR-02 -- per fix_scope `critical_warning`; the three Info findings IN-01/IN-02/IN-03 were excluded, matching the review's own "no action required" recommendation for each)
- Fixed: 3
- Skipped: 0

## Fixed Issues

### CR-01: cadence.ts's MutationObserver never attaches on a cold page load, and is never retried

**Files modified:** `src/content/cadence.ts`, `tests/content/cadence.test.ts`
**Commit:** `000802f`
**Applied fix:** Extracted the primary-signal attachment (the player-scoped class-attribute `MutationObserver` plus the `<video>` `durationchange`/`loadedmetadata` listeners) into a new `attachPlayerObservers(player)` function. `startCadence()` still calls it synchronously when `#movie_player` resolves immediately, but when it does not, a one-shot, self-disconnecting `MutationObserver` is now attached to `document.documentElement` (`childList`/`subtree`) that watches for `#movie_player`'s insertion and hands off to `attachPlayerObservers()` the moment it appears, then disconnects itself. This closes the cold-navigation gap the review identified: `document_start` regularly runs before the player exists, and previously the primary observer would simply never attach for the rest of that cadence's lifetime. Also added a `cadence.test.ts` case (`CR-01: retries attaching the primary observer once #movie_player appears after a cold start with no player present`) per the review's own minimum recommendation, exercising `startCadence()` against a document with no player, appending one shortly after, and asserting a tick still fires.

### WR-01: `.muted` writes are the one Action type not guarded like its siblings, and a throw here skips `teardown()`'s abort

**Files modified:** `src/content/executor.ts`
**Commit:** `06ec76e`
**Applied fix:** Wrapped both `.muted` writes (`'mute'` and `'restore-mute'`) in the same `try/catch`-and-ignore pattern already used for the `seek` and `writeRateOrIgnore` writes in this file, with a comment matching the file's existing convention. This closes both consequences the review flagged: a throwing `'mute'` can no longer abort the same-tick `'seek'` action, and a throwing `'restore-mute'` in `teardown()` can no longer skip `sessionController?.abort()`, which previously left the outgoing cadence's observer/listeners/interval permanently unreachable and never aborted.

### WR-02: `adShowing`/`isLive` detection queries the whole `document`, not the player it's meant to describe

**Files modified:** `src/content/snapshot.ts`
**Commit:** `a0cc72f`
**Applied fix:** Added a `playerHasClass(player, candidates)` helper that checks every candidate in a registry entry's `candidates` list (not just index 0) via `player.classList.contains(candidate.slice(1))`, and switched `adShowing`/`isLive`'s class checks to use it, scoped to `SELECTORS.adShowingClass.candidates` and `SELECTORS.liveIndicator.candidates` respectively -- the same approach the review's own recommendation and the existing test files already use. This closes the residual risk the review described: an unrelated element elsewhere on the page (a thumbnail, a "LIVE" badge, an end-screen overlay) carrying the same class name can no longer cause a false `adShowing`/`isLive` match against the real player. Selector strings still live only in `registry.ts` -- `resolve()`'s `querySelector`-based contract is untouched, and no new selector-shaped string literals were introduced outside the registry (verified against the `no-restricted-syntax` ENG-05 lint rule).

## Skipped Issues

None -- all in-scope findings were fixed.

## Verification

Full verification suite (`npm run ci` = `lint && typecheck && test && build`) was run **in the main checkout** (`D:/codebase/yt-ad-skipper`), after the isolated worktree's three fix commits were fast-forwarded onto `master` and the worktree was torn down. This is a deliberate ordering choice, not an oversight: the isolated worktree used to author/commit these fixes has no `node_modules` by design (per this agent's operating constraints), so `npm run lint`/`tsc`/`vitest`/`vite build` cannot run there. All per-fix verification during authoring was Tier 1 (re-read modified file sections, confirmed fix text present and surrounding code intact); the numbers below are the first point at which Tier 2/3 syntax and behavioral checks actually ran, and they are reproducible from the current `master` tree.

- `npm run lint` (eslint): clean, no errors -- including the ENG-05 selector-centralization rule, which the WR-02 fix deliberately stays within.
- `npm run typecheck` (`tsc --build`): clean, no errors.
- `npm test` (vitest): **67/67 passed** (up from the review's reported 66/66 -- the +1 is the new CR-01 cold-start test case).
- `npm run build` (`build:local` + `build:store` + `verify-dist`/`scan-network`/`lint-permissions`): succeeded. The two `lint-permissions` warnings about `chrome.declarativeNetRequest` having "no call site found yet" are pre-existing (declarativeNetRequest wiring is out of Phase 3's scope) and unrelated to any of these three fixes.

No regressions observed. All three fixes are self-contained to the files listed above; no other source files were touched.

---

_Fixed: 2026-08-14T04:48:58Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
