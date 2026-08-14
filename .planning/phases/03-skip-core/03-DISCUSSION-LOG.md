# Phase 3: Skip Core - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-08-14
**Phase:** 3-skip-core
**Areas discussed:** Video identity signal, Skip-button click handling, Storage read shape

**Mode:** `--auto` — no interactive session. Every area below was auto-selected by Claude from the recommended option (no `AskUserQuestion` calls made) and is logged here for the user to review and override if desired.

---

## Video identity signal

| Option | Description | Selected |
|--------|-------------|----------|
| URL `v` query param, parsed at snapshot time | Synchronous, available before `ytInitialData` resolves, matches what YouTube's own SPA router treats as page identity | ✓ |
| `<video>` DOM-node identity (`lastVideo !== video`) | PITFALLS.md's "video element is not stable" suggests this for a related but distinct problem (stale element references) | |
| `ytInitialData` / player response fields | Not synchronously available at snapshot time; adds a dependency this phase doesn't otherwise need | |

**Selected:** URL `v` query param (recommended default).
**Notes:** `[auto] Video identity — Q: "what feeds decide()'s Signal.videoIdentity discriminant?" → Selected: "URL v param, parsed per snapshot" (recommended default).` DOM-node identity was considered because PITFALLS.md's "`<video>` element is not stable" pitfall explicitly recommends `lastVideo !== video` — but that pitfall is solving a different problem (don't cache a stale element reference across ticks) than the one `videoIdentity` solves (does `decide()`'s rising-edge logic think this is the same video or a new one). A quality change swaps the `<video>` DOM node without changing which video is loaded, which would make DOM-node identity a noisier signal for this specific purpose than the URL param.

---

## Skip-button click handling

| Option | Description | Selected |
|--------|-------------|----------|
| Carry forward `clickSkippables()`, gated on `adShowing` | Matches the corrected prototype; PITFALLS.md's "Clicking things you should not click" already satisfied by Phase 2's registry (survey-answer button already excluded) | ✓ |
| Drop click-based dismissal entirely, rely on seek only | Simpler, but doesn't independently verify the seek always closes the skippable ad's own UI chrome | |
| Carry forward unconditionally (every tick, ad or not) | Matches the prototype literally, but PITFALLS.md flags this exact behavior as the concrete bug to fix | |

**Selected:** Carry forward, gated on `adShowing` (recommended default).
**Notes:** `[auto] Skip-button clicks — Q: "does Phase 3 click skip/dismiss buttons, and when?" → Selected: "yes, gated on adShowing only" (recommended default).` `decide()`'s `Action` union has no click variant by design (Phase 2) — this stays a content-script-local action run alongside, not instead of, the seek-based Actions.

---

## Storage read shape

| Option | Description | Selected |
|--------|-------------|----------|
| Individual top-level keys (`enabled`, `skipVideoAds`) | Matches Phase 4's roadmap notes, which already commit the project to "separate keys per setting, one writer per key" | ✓ |
| Single nested `settings` object | Matches `content.js`'s prototype exactly, but conflicts with Phase 4's already-decided storage shape | |

**Selected:** Individual top-level keys (recommended default).
**Notes:** `[auto] Storage shape — Q: "what chrome.storage.local shape does Phase 3's reader assume, given Phase 4 owns the writer?" → Selected: "separate keys, not a blob" (recommended default).` Rated costly-to-reverse in CONTEXT.md: if Phase 3 read a blob shape, Phase 4 would either have to migrate it or write two shapes.

---

## Claude's Discretion

Technical/implementation items left to `gsd-phase-researcher` and `gsd-planner` rather than decided here — full detail in CONTEXT.md's `<decisions>` → "Claude's Discretion" section:
- Detection cadence mechanics (MutationObserver scoping, media events, `yt-navigate-finish`, 1s safety-net poll) — already locked at ROADMAP level, consolidated into CONTEXT.md rather than re-derived.
- Observer callback coalescing (dirty-flag + `requestAnimationFrame` or early-return).
- Teardown mechanics (`AbortController` covering all listeners/observers/intervals).
- Seek target precision (`duration` exactly vs. `duration - ~0.1s`) — flagged as an open question for research, not decided; does not require changing `decide()`'s locked contract either way.
- New selector registry entries needed (`video`, live-indicator) — mechanical extension of the existing Phase 2 registry pattern.
- Fixtured DOM harness tooling (ENG-07) — `vitest.config.ts` currently has no DOM environment configured; closing this gap is research/planner's job.

## Deferred Ideas

None — discussion stayed within phase scope. Enforcement dialog handling (Phase 7), popup/settings UI (Phase 4), cosmetic CSS and network blocking (Phase 6) were recognized during analysis as other phases' scope and excluded rather than raised as in-phase questions.
