---
phase: 03-skip-core
verified: 2026-08-14T11:00:00Z
status: human_needed
score: 11/15 must-haves verified
behavior_unverified: 4
overrides_applied: 0
behavior_unverified_items:
  - truth: "SAFE-01 -- seek, quality, fullscreen, theater controls, speed menu, and keyboard shortcuts behave exactly as they do without the extension, and no ad audio is ever audible beyond the brief accepted visible-frame window"
    test: "Load dist/local (npm run build:local) unpacked in a real Chrome profile on a real youtube.com/watch video with pre-roll/mid-roll ads. Scrub the timeline, change quality, toggle fullscreen, toggle theater, open the speed menu, use j/k/l and arrow-key shortcuts, both during and outside an ad break. Listen for any audible ad audio."
    expected: "Every control behaves identically to the extension being uninstalled; no ad audio is ever audible beyond the accepted ~100-300ms visible-frame window."
    why_human: "Real player-chrome interaction and audio perception cannot be asserted by an offline unit test -- the executor only ever writes muted/currentTime/playbackRate and calls click() on the resolved skip button (verified by code inspection), but whether that composes into an indistinguishable real-browser experience is not mechanically checkable."
  - truth: "SKIP-06 -- ad detection reacts within roughly 300ms of the break starting, measured against the real production build"
    test: "With devtools performance trace or console timestamps, load dist/local on a real YouTube watch page and time from navigation/page-load to the first observable ad-showing reaction."
    expected: "Detection reacts within ~300ms. If not, RESEARCH.md's Open Question 1 (document_start budget under CRXJS's production build vs. dev-mode loader shim) needs revisiting."
    why_human: "cadence.ts's coalesced-MutationObserver-as-primary-signal design and the CR-01 cold-start bootstrap observer are both unit-proven to be structurally faster than the 1000ms safety net, but the actual wall-clock budget on a real page load is not simulable in a fixture that calls handleTick() directly."
  - truth: "RESEARCH.md Assumption A1 -- video.currentTime = duration - EXEC_SEEK_MARGIN (0.1s) reliably triggers YouTube's own roll-to-content logic with no stall and no visible frame beyond the accepted window"
    test: "Observe several real pre-roll/mid-roll/pod ads with the built extension active."
    expected: "No stall, no ended failing to fire, no visible frame beyond ~100-300ms."
    why_human: "No authoritative spec settles this; RESEARCH.md is explicit it must be observed against YouTube's actual ad player, not simulated. The harness proves the executor writes the margin-adjusted value correctly (tests/content/harness.test.ts); it cannot prove YouTube's player reacts to that write the way assumed."
  - truth: "SAFE-06 -- a real YouTube Premium account, served no ads, sees zero behavioural difference"
    test: "If a Premium account is available, load the extension on a Premium-authenticated session and browse several videos."
    expected: "No console errors, no CPU/interval overhead beyond idle baseline, video.playbackRate/video.muted never mutated."
    why_human: "Requires an actual Premium-authenticated session; not simulable offline. The 'Premium: adShowing never true across three ticks' unit test (tests/content/index.test.ts) proves the mechanism (zero writes, zero clicks when adShowing never fires) but not a real authenticated session's actual behavior."
human_verification:
  - test: "Load the production unpacked build (dist/local, via npm run build:local) in a real Chrome profile on a real youtube.com/watch video known to carry pre-roll/mid-roll ads. Scrub the timeline, change video quality, toggle fullscreen, toggle theater mode, open the playback-speed menu, and use j/k/l and arrow-key keyboard shortcuts, both during and outside an ad break."
    expected: "Every control behaves exactly as it does with the extension uninstalled -- no control is intercepted, delayed, or visually altered by this extension (SAFE-01). No ad audio is ever audible beyond the brief accepted visible-frame window (SKIP-05, cross-checked here against a real ad)."
    why_human: "Real player-chrome interaction and audio perception cannot be asserted by an offline unit test."
  - test: "With devtools performance trace (or console timestamps) running, load the same production unpacked build and time from navigation/page-load to the first observable ad-showing reaction."
    expected: "Detection reacts within roughly 300ms of the ad break starting (SKIP-06). If not, measure against dist/local specifically, not npm run dev."
    why_human: "Real per-navigation timing on the actual production build; not simulable in a fixture that calls handleTick() directly rather than going through document_start's real install path."
  - test: "Observe several real pre-roll/mid-roll/pod ads with the extension active."
    expected: "video.currentTime = duration - EXEC_SEEK_MARGIN (0.1s) reliably triggers YouTube's own roll-to-content logic -- no stall, no ended failing to fire, no visible frame beyond the accepted ~100-300ms window."
    why_human: "No authoritative source settles this; RESEARCH.md is explicit it must be observed against YouTube's actual player, not simulated."
  - test: "If a YouTube Premium account is available, load the extension on a Premium-authenticated session and browse several videos."
    expected: "No console errors, no CPU/interval overhead beyond idle baseline, and video.playbackRate/video.muted are never mutated by this extension at any point (SAFE-06)."
    why_human: "Requires an actual Premium-authenticated session; not simulable offline. If no Premium account is available, record that explicitly rather than silently skipping -- this remains flagged/unverified until one is available."
---

# Phase 3: Skip Core Verification Report

**Phase Goal:** A YouTube video plays start to finish without an ad interrupting it — reliably, on the watch page, every time — demonstrable in a real browser.
**Verified:** 2026-08-14
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Pre-roll ad is detected, muted, and skipped via a seek short of exact duration | VERIFIED | `tests/content/harness.test.ts` "pre-roll" scenario runs the real `handleTick()`; `video.muted===true`, `currentTime≈duration-EXEC_SEEK_MARGIN` |
| 2 | Mid-roll ad's "duration unknown" window never triggers a premature seek, then seeks once duration resolves | VERIFIED | `harness.test.ts` "mid-roll" scenario: no seek while `duration` is `NaN`, seek follows once finite |
| 3 | Ad pod (2+ ads, no idle tick between them) is fully cleared, restore fires exactly once at the pod's actual end | VERIFIED | `harness.test.ts` "pod" scenario: `playbackRate` stays at distinctive `1.5` between ads, restores only after the class clears |
| 4 | Skippable ad is dismissed via `skipButton.click()`, ad-gated (D-02), never unconditional | VERIFIED | `src/content/index.ts` `handleTick()`'s click pass is inside `if (snapshot.adShowing)`; `tests/content/index.test.ts` "happy path" + "gating" tests |
| 5 | Mute happens strictly before seek in the same synchronous tick (SKIP-05's mechanism) | VERIFIED | `tests/content/executor.test.ts` "mute-before-seek" — order-recording spy, not just final values; code confirms `for...of` sequential `applyActions` |
| 6 | Skipping works after in-page navigation with no reload (SKIP-07) | VERIFIED | `handleNavigate()` calls `teardown()` → resets state → rebuilds cadence via `startCadence()`; `deriveVideoIdentity()` is page-level (`v` param), independent of `<video>` node identity; `cadence.test.ts` "navigate" test |
| 7 | Detection cadence's fast path (coalesced MutationObserver + video events) fires materially faster than the 1s safety-net poll, and never fails to attach even on a cold navigation | VERIFIED | `cadence.test.ts` "primary path" test (fires within one frame, well under 1000ms); CR-01 fix adds a self-disconnecting bootstrap observer for the cold-start case, proven by the "CR-01: retries attaching..." test — both independently re-run and passing |
| 8 | A user's playback rate set before an ad is restored unconditionally and exactly after it (SAFE-02) | VERIFIED | `executor.test.ts` "restore-playback-rate precision"/"boundary" tests; `harness.test.ts` "pod" test proves it composes end-to-end |
| 9 | A user who muted themselves stays muted; extension never unmutes on their behalf (SAFE-03) | VERIFIED | `executor.test.ts` "restore-mute unconditional" test + `decide.ts`'s Phase-2-tested `userMutedBeforeAd` capture (unchanged, out of this phase's scope) |
| 10 | A live stream is detected and never seeked (SAFE-04) | VERIFIED | `snapshot.test.ts` `isLive` OR-logic tests (liveIndicator class OR non-finite duration) + `decide.ts`'s unchanged `Number.isFinite(duration)` guard (Phase 2, tested) |
| 11 | No false-positive seek to the end of a real video (SAFE-05) | VERIFIED | `decide.ts`'s unchanged `MAX_PLAUSIBLE_AD_SECONDS`/`SEEK_EPSILON` guards (Phase 2, tested) fed by `snapshot.ts`'s faithful, player-scoped `adShowing`/`duration` construction (WR-02 fix confirmed landed) |
| 12 | Extension survives being reloaded with a YouTube tab open — no console throw, no video left muted/stuck (SAFE-07) | VERIFIED | `context.test.ts`'s 3-way `contextAlive()` tests (alive/invalidated/throws); `index.test.ts` "restore-before-abort" proves `teardown()` restores before `sessionController.abort()`; `cadence.test.ts` "abort clears interval" |
| 13 | The fixtured local DOM harness runs the real content script against a real `<video>` element offline, headless, deterministically (ENG-07) | VERIFIED | `tests/content/harness.test.ts` imports and calls the real exported `handleTick`/`teardown` from `src/content/index.ts` (not a re-implementation), confirmed by direct code read; `npm run ci` passes with all 67 tests green |
| 14 | SAFE-01 — seek/quality/fullscreen/theater/speed/keyboard controls behave exactly as without the extension, and no ad audio is ever audible | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Mechanism verified (executor touches only `muted`/`currentTime`/`playbackRate` via 5 enumerated `Action` variants and calls `.click()` only on the resolved `skipButton`; no fullscreen/quality/theater API called anywhere in `src/content/**`, confirmed by grep) — but "behaves exactly as without the extension" and "audio never audible" against real player chrome cannot be proven by an offline fixture. See Human Verification. |
| 15 | SKIP-06 — ad detection reacts within ~300ms on the real production build; SAFE-06 — a real Premium account sees no behavioural difference; RESEARCH.md A1 — the seek margin reliably triggers YouTube's real roll-to-content logic | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Mechanisms verified (cadence's fast path structurally beats the safety net; Premium/no-ad-ever path proven to never write/click across 3 ticks; executor writes the margin-adjusted value correctly) — real-world timing, a real Premium session, and YouTube's actual ad-player reaction are outside what an offline unit test can settle. See Human Verification. |

**Score:** 11/15 truths verified (4 present + wired, behavior-unverified — real-browser confirmation pending)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/content/videoIdentity.ts` | `deriveVideoIdentity(href): string`, DOM-free, pure | ✓ VERIFIED | Confirmed by direct read; `try/catch` around `new URL(href).searchParams.get('v')`, no `document`/`window.location` references |
| `src/content/selectors/resolve.ts` | `resolve(id, root, options)` with additive `silent` option | ✓ VERIFIED | `ResolveOptions.silent`, defaults `false`, both `console.warn` sites guarded |
| `src/content/selectors/registry.ts` | `SELECTORS.video`/`SELECTORS.liveIndicator` entries | ✓ VERIFIED | Both entries present, `video.html5-main-video` / `.ytp-live`, `satisfies Record<string, SelectorSpec>` |
| `eslint.config.mjs` | `no-restricted-syntax` regex extended for `video.html5-main-video` | ✓ VERIFIED | Confirmed via grep: `video\\.html5-main-video` alternative present in the regex |
| `src/content/settings.ts` | D-03 individual-key storage read, hardcoded defaults, partial-overwrite tolerance | ✓ VERIFIED | `settings = { enabled: true, skipVideoAds: true }` at module scope; `applyIfBoolean` per-key type guard; try/catch swallows read failures |
| `src/content/context.ts` | `contextAlive(): boolean` | ✓ VERIFIED | `try { return Boolean(runtime?.id) } catch { return false }` |
| `src/content/snapshot.ts` | `resolveVideoElement`, `buildSnapshot` | ✓ VERIFIED | Two-root fallback (silent scoped, non-silent document-level) present; `playerHasClass` fix (WR-02) confirmed landed — player-scoped, not document-wide |
| `src/content/executor.ts` | `EXEC_SEEK_MARGIN`, `applyAction`, `applyActions` | ✓ VERIFIED | `EXEC_SEEK_MARGIN = 0.1` (under `SEEK_EPSILON = 0.25`); exhaustive switch with `_exhaustive: never`; all 5 writes now try/catch-wrapped including `mute`/`restore-mute` (WR-01 fix confirmed landed) |
| `src/content/cadence.ts` | `startCadence(callbacks): AbortController` | ✓ VERIFIED | Coalesced MutationObserver, video events, `yt-navigate-finish` handoff, 1s safety net, all behind one `AbortController`; CR-01 cold-start bootstrap observer confirmed landed |
| `src/content/index.ts` | `handleTick`/`teardown`/`handleNavigate`, wired at `document_start` | ✓ VERIFIED | No longer `export {}`; manifest confirms `js: ['src/content/index.ts']`, `run_at: 'document_start'`, matched to `*://www.youtube.com/watch*` |
| `tests/content/harness.test.ts` | Tier 2 fixtured DOM harness (ENG-07) | ✓ VERIFIED | Imports real `src/content/index.ts` via dynamic import, not a re-implementation; pre-roll/mid-roll/pod scenarios all present and passing |

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| `videoIdentity.ts` | `core/types.ts` | `PlayerSnapshot.videoIdentity` assignment in `snapshot.ts` | ✓ WIRED | `buildSnapshot` returns `videoIdentity: deriveVideoIdentity(location.href)` |
| `eslint.config.mjs` | `registry.ts` | selector-centralization regex | ✓ WIRED | Confirmed present in regex; matches `video.html5-main-video` |
| `settings.ts` | `index.ts` | `settings.enabled && settings.skipVideoAds` gate | ✓ WIRED | `handleTick()` line 38: `if (!settings.enabled || !settings.skipVideoAds) return;` |
| `context.ts` | `index.ts` | `contextAlive()` called first in `handleTick()` | ✓ WIRED | `handleTick()` line 33: `if (!contextAlive()) { teardown(); return; }` |
| `snapshot.ts` | `core/types.ts` | `buildSnapshot` return satisfies `PlayerSnapshot` | ✓ WIRED | `decide(state, { type: 'snapshot', ...snapshot })` in `index.ts` |
| `cadence.ts` | `index.ts` | `startCadence({ onTick: handleTick, onNavigate: handleNavigate })` | ✓ WIRED | Confirmed at both module-level install and `handleNavigate()` rebuild |
| `executor.ts` | `index.ts` | `applyActions(video, actions)` | ✓ WIRED | Called in both `handleTick()` and `teardown()` |
| `harness.test.ts` | `index.ts` | real `handleTick`/`teardown` import, not re-implementation | ✓ WIRED | `await import('../../src/content/index')`, no parallel logic |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|---------------------|--------|
| `snapshot.ts` | `adShowing`/`isLive` | `player.classList.contains(...)` scoped to the real `player` element (WR-02 fix) | Yes — real DOM class query, not document-wide | ✓ FLOWING |
| `snapshot.ts` | `currentTime`/`duration`/`playbackRate`/`muted` | Real `<video>` element properties, re-resolved every call (no caching) | Yes | ✓ FLOWING |
| `executor.ts` | `video.muted`/`currentTime`/`playbackRate` | `decide()`'s `Action[]` output, applied faithfully | Yes | ✓ FLOWING |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| SKIP-01 | 03-05 | Pre-roll delay ≤1s | SATISFIED (mechanism); timing itself human_needed | cadence.ts fast path + human-check #2 |
| SKIP-02 | 03-05 | Mid-roll interrupt ≤1s | SATISFIED | harness.test.ts "mid-roll" |
| SKIP-03 | 03-06 | Ad pod fully cleared | SATISFIED | harness.test.ts "pod" |
| SKIP-04 | 03-06 | Skip without click | SATISFIED | index.ts ad-gated click pass, tested |
| SKIP-05 | 03-04 | Audio never audible | SATISFIED (mechanism); real-audio confirmation human_needed | executor.test.ts "mute-before-seek" + human-check #1 |
| SKIP-06 | 03-05 | React within 300ms | SATISFIED (mechanism); real timing human_needed | cadence.test.ts "primary path" + human-check #2 |
| SKIP-07 | 03-01/03-05 | Survives in-page navigation | SATISFIED | videoIdentity.ts + cadence.ts navigate handoff + index.ts handleNavigate |
| SAFE-01 | 03-06/03-07 | Controls unaffected | SATISFIED (mechanism); real-browser confirmation human_needed | executor scope-of-writes confirmed by code read + human-check #1 |
| SAFE-02 | 03-04 | Playback rate restored | SATISFIED | executor.test.ts restore-playback-rate tests |
| SAFE-03 | 03-04 | Self-muted user stays muted | SATISFIED | executor.test.ts restore-mute unconditional |
| SAFE-04 | 03-01/03-03 | Live stream never seeked | SATISFIED | snapshot.ts isLive OR-logic + decide.ts guard (Phase 2) |
| SAFE-05 | 03-03 | No false-positive end-seek | SATISFIED | decide.ts MAX_PLAUSIBLE_AD_SECONDS/SEEK_EPSILON (Phase 2) + snapshot fidelity |
| SAFE-06 | 03-06/03-07 | Premium sees no difference | SATISFIED (mechanism); real Premium session human_needed | index.test.ts "Premium" test + human-check #4 |
| SAFE-07 | 03-02/03-05/03-06 | Survives reload cleanly | SATISFIED | context.ts + cadence.ts abort + index.ts restore-before-abort |
| ENG-07 | 03-07 | Fixtured DOM harness | SATISFIED | tests/content/harness.test.ts |

No orphaned requirements: `.planning/REQUIREMENTS.md`'s Phase 3 mapping (SKIP-01..07, SAFE-01..07, ENG-07 — 15 items) matches exactly the union of `requirements:` fields declared across all 7 plans' frontmatter. SAFE-08 is correctly excluded (mapped to Phase 7 in REQUIREMENTS.md, not part of this phase).

### Anti-Patterns Found

None. `grep` for `TODO|FIXME|XXX|TBD|HACK|PLACEHOLDER|not yet implemented|coming soon` across `src/content/**` returned zero matches. No debt markers in any file this phase modified.

### Code Review Fix Verification (independent re-check, not trusting REVIEW-FIX.md's claims)

All three in-scope findings from `03-REVIEW.md` were independently confirmed present in the current code, not just claimed in `03-REVIEW-FIX.md`:

- **CR-01** (MutationObserver never attaches on cold load): `src/content/cadence.ts` now has an `attachPlayerObservers()` extraction plus a self-disconnecting bootstrap `MutationObserver` on `document.documentElement` for the case where `#movie_player` doesn't exist yet — confirmed by direct code read (lines 63-114). The regression test `"CR-01: retries attaching the primary observer once #movie_player appears after a cold start with no player present"` exists in `tests/content/cadence.test.ts` and was independently re-run (`npm run ci` — full suite green, 67/67).
- **WR-01** (`.muted` writes unguarded): `src/content/executor.ts`'s `'mute'` and `'restore-mute'` cases are both now wrapped in try/catch — confirmed by direct code read (lines 46-54, 66-79).
- **WR-02** (`adShowing`/`isLive` queried from whole `document`): `src/content/snapshot.ts` now uses a `playerHasClass(player, candidates)` helper checking `player.classList.contains(...)`, scoped to the real player element, not `document.querySelector` — confirmed by direct code read (lines 33-35, 72, 78).

### Independent Verification Commands Run

- `npm run ci` (lint && typecheck && test && build) — **exit 0**. 67/67 tests passed across 15 files; `dist/local`/`dist/store` built successfully; `verify-dist`/`scan-network`/`lint-permissions` all OK (two pre-existing, unrelated `declarativeNetRequest` "no call site yet" warnings, correctly out of Phase 3 scope per Phase 6).
- `npx vitest run tests/content/cadence.test.ts -t "primary path"` — pass (1/1, 5 skipped as expected)
- `npx vitest run tests/content/cadence.test.ts -t "coalesce"` — pass (2/2 matched, 4 skipped)
- Direct code reads of every file this phase created/modified (`src/content/index.ts`, `cadence.ts`, `executor.ts`, `snapshot.ts`, `settings.ts`, `context.ts`, `videoIdentity.ts`, `selectors/registry.ts`, `selectors/resolve.ts`, `eslint.config.mjs`, `manifest.config.ts`, `core/types.ts`, `core/decide.ts`'s guard constants)

### Human Verification Required

The four items below require a real Chrome browser against real (or Premium-authenticated) youtube.com — no offline fixture can settle them, per `03-VALIDATION.md`'s own Manual-Only Verifications table and this phase's plans' explicit `<human-check>` blocks (embedded per `workflow.human_verify_mode = end-of-phase`). Every requirement these items touch already has genuine automated-test coverage backing its underlying mechanism (see Requirements Coverage table) — these are the real-world confirmation layer on top of that, not a substitute for it.

### 1. Real player-controls and audio-perception pass (SAFE-01, cross-checks SKIP-05)

**Test:** Load `dist/local` (`npm run build:local`) unpacked in a real Chrome profile on a real youtube.com/watch video known to carry pre-roll/mid-roll ads. Scrub the timeline, change quality, toggle fullscreen, toggle theater mode, open the speed menu, use j/k/l and arrow-key shortcuts, both during and outside an ad break.
**Expected:** Every control behaves exactly as without the extension; no ad audio is ever audible beyond the brief accepted visible-frame window.
**Why human:** Real player-chrome interaction and audio perception cannot be asserted by an offline unit test.

### 2. Real production-build timing budget (SKIP-06)

**Test:** With devtools performance trace or console timestamps, load `dist/local` on a real YouTube watch page and time from navigation/page-load to the first observable ad-showing reaction.
**Expected:** Detection reacts within roughly 300ms. If not, revisit RESEARCH.md's Open Question 1 (measure against `dist/local`, not `npm run dev`).
**Why human:** Real per-navigation timing on the actual production build under `document_start`; not simulable in a fixture that calls `handleTick()` directly.

### 3. Seek-margin assumption against YouTube's real ad player (RESEARCH.md Assumption A1)

**Test:** Observe several real pre-roll/mid-roll/pod ads with the built extension active.
**Expected:** `video.currentTime = duration - EXEC_SEEK_MARGIN` (0.1s) reliably triggers YouTube's own roll-to-content logic — no stall, no `ended` failing to fire, no visible frame beyond ~100-300ms.
**Why human:** No authoritative spec settles this; must be observed against YouTube's actual player.

### 4. Real YouTube Premium session (SAFE-06)

**Test:** If a Premium account is available, load the extension on a Premium-authenticated session and browse several videos.
**Expected:** No console errors, no CPU/interval overhead beyond idle baseline, `playbackRate`/`muted` never mutated.
**Why human:** Requires an actual Premium-authenticated session; not simulable offline. If unavailable, record that explicitly rather than silently skipping.

### Gaps Summary

No gaps. All automated, offline-verifiable truths for this phase are genuinely implemented and pass — confirmed by independent code reads (not SUMMARY.md claims) and an independently-run `npm run ci` (67/67 tests, clean build). The three code-review findings (CR-01 critical, WR-01/WR-02 warnings) were independently re-confirmed as actually fixed in the current code, not just claimed in REVIEW-FIX.md. The phase's four remaining open items are exactly the class of claim the phase's own plans (03-07) correctly identified as impossible to settle offline — real player-chrome behavior, real production-build timing, YouTube's real ad-player reaction to the seek margin, and a real Premium session — and are properly recorded as human-verification items rather than silently passed or treated as blocking failures.

---

_Verified: 2026-08-14_
_Verifier: Claude (gsd-verifier)_
