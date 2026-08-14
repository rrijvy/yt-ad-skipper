# Phase 3: Skip Core - Context

**Gathered:** 2026-08-14
**Status:** Ready for planning

<domain>
## Phase Boundary

Wire Phase 2's pure `decide()` core and selector registry to the real YouTube watch page: read real player/video DOM state into `PlayerSnapshot`/`Signal` on a three-layered detection cadence, call `decide()`, execute the returned `Action[]` against the real `<video>` element — so a pre-roll, mid-roll, or ad pod clears within ~1s with no audible ad audio, nothing else about playback breaks, and this survives in-page navigation and an extension reload. This is the core-value phase: everything before it is scaffolding, everything after it is control surface and polish.

**Not in this phase's scope:** the popup/toggle UI and its storage writer (Phase 4 — this phase only *reads* storage with hardcoded fallback defaults), the enforcement dialog (Phase 7), cosmetic CSS / network blocking (Phase 6), the fixtured DOM harness's own test infrastructure choices beyond "must exist" (ENG-07, researcher/planner's call).

This discussion ran in `--auto` mode (no interactive session) — every decision below was auto-selected by Claude from the recommended option and logged for review, not confirmed by the user turn-by-turn.

</domain>

<decisions>
## Implementation Decisions

### Video identity signal
- **D-01:** `Signal.videoIdentity` is derived by parsing the `v` query parameter from `location.href` at snapshot time, not from `<video>` DOM-node identity and not from `ytInitialData`. `decide()`'s rising-edge/pod logic (Phase 2) needs "which video is this," a page-level concept — the `v` param is synchronous, available before `ytInitialData` finishes, and matches what YouTube's own SPA router treats as page identity. This is a separate concern from re-querying the `<video>` element itself fresh on every tick (never cache a captured element reference across ticks — the element gets swapped on quality changes and ad transitions without the video identity changing).

### Skip-button click handling
- **D-02:** The prototype's `clickSkippables()` behavior carries into Phase 3, tightened to fire only when the current snapshot's `adShowing` is true (never unconditionally every tick), using exactly the registry's existing `skipButton` candidates via `resolve('skipButton', ...)`. This lives entirely in the content script's impure shell, run alongside — not instead of — the seek-based `Action`s `decide()` returns, because `Action`'s union (`mute` / `restore-mute` / `seek` / `set-playback-rate` / `restore-playback-rate`) has no click variant by design (Phase 2). The registry's `skipButton` candidate list already excludes the survey-answer button that PITFALLS.md's "Clicking things you should not click" flags as submitting data on the user's behalf — no further trimming needed.

### Storage read shape
- **D-03:** Phase 3's initial `chrome.storage.local` read uses individual top-level keys (e.g. `chrome.storage.local.get(['enabled', 'skipVideoAds'], ...)`), not a single nested `settings` object the way `content.js`'s prototype does. — **Reversibility:** costly — Phase 4 (not yet built) builds the storage *writer* against whichever shape Phase 3's reader already assumes; Phase 4's own roadmap notes already commit the project to "separate keys per setting, one writer per key," so reading that shape now avoids a Phase 3 rewrite once Phase 4 lands. Both keys default to `true` when absent — install synchronously with these hardcoded defaults at `document_start`, apply real values once the read resolves; never gate the observer/interval install behind it (this exact race is PITFALLS.md's top Skip Core pitfall).

### Claude's Discretion
Technical wiring the researcher/planner should resolve empirically or by convention, not areas needing a vision call:
- **Detection cadence mechanics** — already locked at the ROADMAP level (see Canonical References): scoped `MutationObserver` on `#movie_player` / `attributeFilter: ['class']` as primary signal, `<video>` `durationchange`/`loadedmetadata` events for pod boundaries and the ad-flagged-but-duration-unknown window, `yt-navigate-finish` as re-attach trigger, 1s poll as safety net only. This replaces `content.js`'s flat 300ms single-timer design — do not carry that shape forward even though the prototype is otherwise the trusted reference.
- **Observer callback coalescing** — PITFALLS.md's "SPA navigation leaves stale observers" flags the prototype's document-wide, uncoalesced observer as a hot loop; the ROADMAP's player-scoped/class-filtered observer already avoids most of this, but coalescing via a dirty-flag + `requestAnimationFrame` (or early-returning when the observed class list hasn't actually changed) is still worth doing and is a pure implementation detail.
- **Teardown mechanics** — an `AbortController` covering every registered listener/observer/interval, aborted and rebuilt on `yt-navigate-finish` and on the content script's own reload, is the concrete mechanism behind the `teardown` `Signal` / `torn-down` `DecisionState` Phase 2 already built and tested. Phase 3 needs the real listener plumbing, not new decision logic.
- **Seek target precision (flagged for research, not decided here)** — `decide()`'s `seek` `Action` already carries `to: signal.duration` exactly (Phase 2, locked, tested, out of this phase's scope to change). PITFALLS.md notes an exact-duration seek can be clamped or leave `ended` un-fired on some players, and that `duration - ~0.1s` is the safer community-convention target. Whether the Phase 3 *executor* (the code that turns a `seek` Action into a real `video.currentTime` assignment) should apply a small local margin when executing the action is an open question for `gsd-phase-researcher` to verify against real YouTube — it does not require touching `decide()`'s contract either way.
- **New registry entries** — Phase 2's `SELECTORS` table covers `player`, `adShowingClass`, `skipButton` only. Phase 3 will need at least a `video` entry (`video.html5-main-video`, matching `content.js`'s `getVideo()`) and a live-indicator entry (`.ytp-live`, matching `content.js`'s `isLive()`) to compute `PlayerSnapshot.isLive` correctly. Any new entry goes through the same `registry.ts` + ESLint centralization boundary Phase 2 built — no ad-hoc selectors outside it.
- **Live-stream safety is defense-in-depth, not the only guard** — `decide()`'s existing `Number.isFinite(duration)` plausibility check already rejects a seek on `Infinity` duration regardless of whether `isLive` is computed correctly, so getting the live-indicator selector slightly wrong does not reopen the "seek a live stream" failure mode on its own. Compute it correctly anyway; don't treat it as the sole safety mechanism.
- **Never hide `.ytp-paid-content-overlay`** — SURF-04 requires the "includes paid promotion" disclosure to stay visible. The CSS side is Phase 6 scope, but flagging now because `content.js`'s prototype currently hides it and must not be copied verbatim on this one point if any cosmetic touch happens incidentally in this phase.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project-level (mandatory for every phase)
- `.planning/research/SUMMARY.md` — leads with a corrections-to-PROJECT.md section; read before planning any phase per PROJECT.md's own instruction.

### Phase 3-specific pitfalls (highest-relevance sections of PITFALLS.md for this phase)
- `.planning/research/PITFALLS.md` §"Content script gated behind an async storage read at `document_start`" — the install-synchronously requirement behind D-03.
- `.planning/research/PITFALLS.md` §"The `<video>` element is not stable" — re-query every tick, never store state on the element itself.
- `.planning/research/PITFALLS.md` §"`duration` is `NaN`, `Infinity`, or stale when you need it" — the seek-target-precision open question under Claude's Discretion.
- `.planning/research/PITFALLS.md` §"Live streams, and seeking during a live ad break"
- `.planning/research/PITFALLS.md` §"SPA navigation leaves stale observers and leaked intervals" — coalescing, AbortController/teardown pattern.
- `.planning/research/PITFALLS.md` §"Ad pods — skipping one ad reveals another"
- `.planning/research/PITFALLS.md` §"Clicking things you should not click" — behind D-02's click-gating.
- `.planning/research/PITFALLS.md` §"Breaking things for YouTube Premium users" — false-positive seek risk; `decide()`'s `MAX_PLAUSIBLE_AD_SECONDS` guard already mitigates this at the core level (Phase 2, tested), Phase 3 just has to feed real snapshots faithfully.
- `.planning/research/PITFALLS.md` §"Breaking seek / quality / fullscreen / theater controls" — the manual-QA checklist items (scrub, quality, fullscreen, theater, speed menu, keyboard shortcuts) apply as a verification pass for this phase even though CSS hiding itself is Phase 6.

### Phase 2 artifacts this phase wires to (contract, not to be re-decided)
- `src/core/decide.ts`, `src/core/types.ts` — `decide(state, signal) -> [DecisionState, Action[]]`, exhaustively tested; Phase 3 is the impure shell around it, not a place to add decision branches.
- `src/content/selectors/registry.ts`, `src/content/selectors/resolve.ts` — the only sanctioned DOM-query path; extend the registry, never bypass it.
- `src/core/health.ts` — pure `recordHit`/`recordMiss`; wire `resolve()`'s per-call result into it if this phase surfaces selector health at all (diagnostics UI itself is v2/VIS-02, out of scope).
- `eslint.config.mjs` — core-purity (`src/core/**`) and selector-centralization boundaries; any file this phase adds under `src/core/**` must stay DOM/chrome-free, verified by `npm run ci`.

### Roadmap notes already locking Phase 3 architecture (consolidated here so they aren't re-derived from ROADMAP.md piecemeal)
- `.planning/ROADMAP.md` §"Phase 3: Skip Core" Notes — detection layering, rate-capture-on-first-ad-of-pod, `document_start` install, 300ms budget measurement caveat re: CRXJS dev-mode loader shim.
- `.planning/ROADMAP.md` §"Phase 4: Settings, Popup, and Service Worker" Notes — storage key shape (`chrome.storage.local` bus, separate keys, one writer per key) that D-03 reads forward into Phase 3.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `content.js` (repo root, 221 lines) — corrected reference prototype (per PROJECT.md: "safe to run and safe to read," not a base to extend in place). `getPlayer()`, `getVideo()`, `isLive()`, `fastForwardAd()`, `restoreAfterAd()`, `clickSkippables()`, and the `tick()`/`start()` shape are all directly informative for this phase's impure shell — but see Claude's Discretion above for the specific places the new architecture deliberately diverges (300ms single timer → three-layered detection; unconditional `clickSkippables()` → ad-gated; single `settings` blob → separate keys; exact-duration seek target flagged for re-verification).
- `src/manifest.config.ts` — `content_scripts` already registers `src/content/index.ts` (currently `export {};`, the file this phase fills in) matched to `*://www.youtube.com/watch*` at `document_start`. No manifest changes expected for this phase.

### Established Patterns
- `src/core/**` purity boundary (`tsconfig.core.json` + ESLint) — any new pure logic this phase needs belongs under `src/core/**`; anything touching `document`/`chrome`/`window` belongs in `src/content/**`.
- Selector registry + `resolve()` — the established, tested pattern for any new DOM query this phase adds (the `video` and live-indicator entries under Claude's Discretion).
- Vitest config (`vitest.config.ts`) currently sets `test.environment: 'node'` globally with no `happy-dom`/`jsdom` dependency installed yet — ENG-07's fixtured DOM harness will need either a per-file environment override or a separate vitest project, and a DOM library added. This is a real gap the researcher/planner must close, not yet decided here.

### Integration Points
- `src/content/index.ts` — currently `export {};`; this is where the phase's entire impure shell (detection cadence → snapshot building → `decide()` call → Action execution) attaches.
- `src/content/selectors/registry.ts` — extend, don't bypass, for any new selector.

</code_context>

<specifics>
## Specific Ideas

No specific UI/UX references — this phase has no user-facing surface (that's Phase 4's popup). The concrete "look and feel" for this phase is behavioral: ads clear within ~1s, no audible ad audio, and every existing player control (seek/quality/fullscreen/theater/speed/keyboard shortcuts) behaves exactly as it does without the extension — per ROADMAP's own Phase 3 success criteria and PITFALLS.md's manual-QA checklist.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope. (Enforcement dialog handling, popup/settings UI, cosmetic CSS, and network blocking were all recognized as other phases' scope during analysis and excluded above rather than raised as in-phase questions.)

### Reviewed Todos (not folded)
None — `todo.match-phase 3` returned zero matches.

</deferred>

---

*Phase: 3-skip-core*
*Context gathered: 2026-08-14*
