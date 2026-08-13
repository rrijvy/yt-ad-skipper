# YT Ad Skipper

## What This Is

A Manifest V3 Chrome extension, written in TypeScript, that removes advertising from the
YouTube desktop watch page. It is built for its author's daily use first, and submitted to
the Chrome Web Store second — with a GitHub release as the fallback distribution path if
store review rejects it.

The project has a second, equally real purpose: it is a hands-on vehicle for learning MV3
architecture, TypeScript, and extension build tooling properly. Engineering rigor is
justified here even where a shorter path exists.

## Core Value

A YouTube video plays start to finish without an ad interrupting it — reliably, on the
watch page, every time.

If everything else fails (store listing, stats UI, polish), that one thing must work.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Pre-roll video ads do not interrupt playback on the youtube.com watch page
- [ ] Mid-roll video ads do not interrupt playback
- [ ] Skippable ads are skipped without the user clicking anything
- [ ] Ad audio is never audible, even during the brief visible frame v1 permits
- [ ] Overlay/banner ads on the player are removed
- [ ] YouTube's anti-adblock enforcement dialog does not permanently block playback
- [ ] User can toggle the extension on and off without reinstalling
- [ ] User can toggle enforcement-dialog dismissal separately from ad skipping
- [ ] Written in TypeScript with a real build pipeline and no `any` escape hatches
- [ ] Core ad-decision logic is unit tested
- [ ] An automated Playwright end-to-end test loads the extension and exercises a real
      YouTube watch page
- [ ] Ships as a Chrome Web Store submission package
- [ ] Ships as a GitHub release with an installable build and instructions

### Out of Scope

- **YouTube Shorts ads** — different DOM, different skip mechanics; watch page is where the
  author actually watches
- **Homepage / search feed ad slots** — cosmetic only, does not interrupt anything; the
  core value is about playback, not feed clutter
- **music.youtube.com** — separate app, separate DOM tree, extra host permission to justify
  at store review for no core-value gain
- **Sponsor segment skipping (SponsorBlock-style)** — a different product; would require a
  third-party crowdsourced API and break the store's single-purpose framing
- **Firefox / Safari ports** — Chrome MV3 is the learning target
- **Zero-visible-ad-frame guarantee** — deferred to v2, see below; needs a different
  technique than v1's approach
- **Blocking `googlevideo.com`** — that host also serves the real video; blocking it breaks
  playback and is the classic naive mistake

## Context

**Prototype exists.** A working plain-JavaScript spike sits in the repo root
(`manifest.json`, `rules.json`, `content.js`, `hide-ads.css`, `background.js`, `popup.*`,
`icons/`). It is a reference artifact, not a foundation — it will be replaced by the
TypeScript build. It is worth reading because it establishes the three-layer approach and
the selector inventory.

**The three layers, and why:**

1. **Network** (`declarativeNetRequest` static rules) — blocks third-party ad and telemetry
   hosts (`doubleclick.net`, `googlesyndication.com`, `/pagead/`, `/api/stats/ads`). Safe,
   but does not stop in-stream video ads.
2. **Cosmetic** (CSS) — hides static ad elements by selector.
3. **Behavioral** (content script) — the layer that actually solves the core value. When the
   player gains the `ad-showing` class, the `<video>` element holds the ad's media, so
   `video.currentTime = video.duration` makes the player believe the ad completed and roll
   on to the content.

**Why seeking rather than blocking.** In-stream ads are served from the same hosts and the
same player as the real video. There is no URL to block that does not also break playback.
Fast-forwarding locally is the only approach that works without degrading the video.

**Why that also matters for detection.** Because layer 3 lets the ad request through and
only changes local playback, it trips YouTube's anti-adblock detection less often than hard
request blocking does. That informs the enforcement strategy below.

**Selector fragility is the standing risk.** YouTube renames player classes and custom
element tags regularly. Every break will trace back to a selector. Wherever selectors live,
they need to be centralized and easy to revise.

## Constraints

- **Tech stack**: TypeScript, Manifest V3, Chrome — MV3 is the learning target and the only
  option for a new Web Store submission
- **Tech stack**: no `webRequest` blocking API — removed in MV3; `declarativeNetRequest`
  static rules are the only network layer available
- **Compatibility**: Chrome Web Store policy — no remotely hosted code, minimal justified
  permissions, single purpose, privacy policy required for the listing
- **Compatibility**: host permissions limited to `*://*.youtube.com/*` — every extra
  permission is a review liability
- **Architecture**: service worker, not a persistent background page — it sleeps, so no
  state may live in module-scope variables; `chrome.storage` is the only durable store
- **Performance**: ad detection must react within roughly 300ms — shorter than the shortest
  unskippable bumper
- **Distribution**: store rejection is a live possibility for a YouTube-specific ad blocker;
  the GitHub release path is not optional insurance, it is a v1 deliverable

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Seek-to-end for in-stream ads rather than request blocking | Ads share hosts and player with real video; nothing blockable exists that does not break playback | — Pending |
| v1 accepts a brief visible ad frame (~100-300ms), muted | Player-level seek cannot land before first paint; chasing zero frames in v1 would block the core value on a harder technique | — Pending |
| v2 targets zero visible frames via MAIN-world player-response interception | Different architecture, cleanly separable from v1 — a real milestone boundary rather than a stretch goal | — Pending |
| Enforcement dialog: avoid detection first, dismiss as fallback, user-toggleable | Avoidance is more durable; dismissal is aggressive cat-and-mouse. Having both behind a toggle means one can be disabled when it starts costing more than it gives | — Pending |
| Scope limited to the watch page | Core value is uninterrupted playback. Feed and Shorts ads do not interrupt anything | — Pending |
| Chrome Web Store submission with GitHub release fallback, both in v1 | Store rejection is likely enough that a single distribution path is a real project risk | — Pending |
| Unit tests plus a real-YouTube Playwright E2E, accepting flakiness | Learning goal justifies the E2E harness; the flakiness is inherent and will be managed, not avoided | — Pending |
| Existing plain-JS prototype treated as a spike, not a base | Rewriting in TypeScript from a known-good reference is cleaner than incrementally typing a spike | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-08-13 after initialization*
