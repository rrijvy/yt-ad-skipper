# YT Ad Skipper

## What This Is

A Manifest V3 Chrome extension, written in TypeScript, that removes advertising from the
YouTube desktop watch page. It is built for its author's daily use first, and published to
the Chrome Web Store second — with a GitHub zip release as the fallback distribution path.

The project has a second, equally real purpose: it is a hands-on vehicle for learning MV3
architecture, TypeScript, and extension build tooling properly. Engineering rigor is
justified here even where a shorter path exists.

## Core Value

A YouTube video plays start to finish without an ad interrupting it — reliably, on the
watch page, every time.

If everything else fails (store listing, diagnostics, polish), that one thing must work.

## Requirements

### Validated

**Engineering**

- [x] Written in TypeScript with a real build pipeline and no `any` escape hatches —
      `npm run build` chains local + store builds and three hand-rolled verification gates
      into one command; ESLint's `strictTypeChecked` enforces no `any` in first-party code.
      *Validated in Phase 1: Build Skeleton and Packaging Spine*

**Distribution**

- [x] Requests exactly two permissions (`storage`, `declarativeNetRequest`) and one host
      permission (`*://*.youtube.com/*`) — enforced at build time by `verify-dist.mjs` and
      `lint-permissions.mjs`, not just by manifest authoring intent. The store build carries
      no `key` field; the local build does, for a stable unpacked extension ID.
      *Validated in Phase 1: Build Skeleton and Packaging Spine*
- [x] Ad-decision logic is a pure function with no DOM and no `chrome.*` imports —
      `decide(state, signal) -> [state, Action[]]` compiles under a dedicated
      `tsconfig.core.json` (`lib: [ES2022]`, `types: []`), with a `no-restricted-globals`
      ESLint layer as a second, independent boundary.
      *Validated in Phase 2: Pure Decision Core and Selector Registry*
- [x] That decision logic is unit tested — all 9 ENG-04-listed branches pass deterministically
      in milliseconds, including the safety-critical guard that a 3600-second "ad" duration
      never produces a seek action.
      *Validated in Phase 2: Pure Decision Core and Selector Registry*
- [x] DOM selectors live in one registry, not scattered across call sites — every YouTube
      selector string lives in `src/content/selectors/registry.ts`; `resolve()` is the only
      function permitted to call `querySelector*`, enforced by a `no-restricted-syntax` /
      `no-restricted-properties` ESLint boundary proven against a real violation.
      *Validated in Phase 2: Pure Decision Core and Selector Registry*
- [x] A selector that stops matching is detectable at runtime, identifying which one broke —
      `resolve()` warns by selector id on fallback/miss; `health.ts` attributes pure
      ok/fallback/missing state transitions by name.
      *Validated in Phase 2: Pure Decision Core and Selector Registry*

### Active

**Ad suppression**

- [ ] Pre-roll video ads do not interrupt playback on the youtube.com watch page
- [ ] Mid-roll video ads do not interrupt playback
- [ ] Ad pods (multiple ads back to back) are handled, not just the first ad
- [ ] Skippable ads are skipped without the user clicking anything
- [ ] Ad audio is never audible, including during the brief visible frame v1 permits
- [ ] Live player ad surfaces are removed — product shelf, suggested-action chips,
      companion slot
- [ ] Promoted slots in the watch-page right rail are removed
- [ ] YouTube's anti-adblock enforcement dialog does not permanently block playback

**Not breaking things**

- [ ] Seek, quality, fullscreen, and theater controls keep working
- [ ] The user's own playback rate and mute state survive an ad break
- [ ] Live streams are detected and left alone rather than seeked
- [ ] A false-positive ad detection can never seek the user's real video to its end

**Control**

- [ ] User can toggle the extension on and off without reinstalling
- [ ] User can toggle enforcement-dialog dismissal separately from ad skipping
- [ ] Enforcement-dialog dismissal is off by default

**Engineering**

- [ ] A fixtured local DOM harness exercises the content script against a real `<video>`
- [ ] One Playwright smoke test loads the extension against real YouTube, excluded from the
      merge gate by configuration

**Distribution**

- [ ] Ships as a Chrome Web Store listing, published early and updated in small diffs
- [ ] Ships as a GitHub zip release with Load-unpacked instructions

### Out of Scope

- **YouTube Shorts ads** — different DOM, different skip mechanics; the watch page is where
  the author actually watches
- **Homepage and search feed ad slots** — cosmetic only, they interrupt nothing. The watch
  page's own right rail is in scope; the rest of the site is not
- **music.youtube.com** — separate app, separate DOM tree, an extra host permission to
  justify at review for no core-value gain
- **`youtube-nocookie.com` embeds** — a second host permission for a surface out of scope
- **Sponsor segment skipping (SponsorBlock-style)** — a different product; needs a
  third-party crowdsourced API and breaks the single-purpose framing at review
- **Skip counter and stats UI** — deferred to v2. Scope for v1 is ad blocking only
- **Selector-health diagnostics UI** — deferred to v2, same reason. Centralizing selectors
  is v1 hygiene; surfacing their health as a feature is not
- **Firefox and Safari ports** — Chrome MV3 is the learning target
- **Zero-visible-ad-frame guarantee** — v2, needs a different technique
- **Seeking past ads on live streams** — `duration` is `Infinity` and seeking teleports the
  viewer to the live edge. Mute-only is the accepted degraded behaviour
- **Blocking `googlevideo.com`** — that host also serves the real video; blocking it breaks
  playback and is the classic naive mistake
- **Blocking first-party YouTube ad endpoints** — see Key Decisions; this is a detection
  liability that blocks nothing
- **Signing and hosting a `.crx`** — Chrome will not install off-store CRX files
- **Remote selector updates** — MV3 permits remote *data*, but AdGuard was rejected five
  times over adjacent ground. Not worth the review risk
- **Telemetry of any kind** — nothing leaves the machine

## Context

**Prototype exists.** A plain-JavaScript spike sits in the repo root. It is a reference
artifact, not a foundation — it will be replaced by the TypeScript build. It has been
corrected against research findings, so it is safe to run and safe to read.

**The layers, and their honest weights:**

1. **Behavioral** (content script) — the layer that delivers the core value. When the player
   gains the `ad-showing` class, the shared `<video>` element holds the ad's media, so
   `video.currentTime = video.duration` makes the player believe the ad completed.
2. **Cosmetic** (CSS) — hides static ad surfaces. Cheap, no risk.
3. **Network** (`declarativeNetRequest`) — third-party ad hosts only. Modest value.

**Why seeking rather than blocking.** In-stream ads share hosts, player, and `<video>`
element with the real video. There is no URL to block that does not also break playback.
Fast-forwarding locally is the only approach that works.

**Selector fragility is the standing risk.** YouTube renames player classes and custom
element tags regularly. Every break will trace back to a selector, which is why they get
centralized on day one.

**Two threats with no engineering answer.** Server-side ad insertion would leave nothing to
strip and nothing safe to seek past. GAM DAI "snapback" would undo client-side seeks. Both
sit in the risk register with a defined trigger: if `ad-showing` stops appearing, or a seek
gets snapped back, that is a re-plan, not a patch.

**Research is in `.planning/research/`.** SUMMARY.md leads with a corrections section
listing where this document was previously wrong. Read it before planning any phase.

## Constraints

- **Tech stack**: TypeScript, Manifest V3, Chrome — MV3 is the learning target and the only
  option for a new Web Store submission
- **Tech stack**: TypeScript pinned to 6.0.x — `typescript-eslint` peer-caps below 6.1, so
  TS 7 disables type-aware linting entirely
- **Tech stack**: no `webRequest` blocking API — removed in MV3; `declarativeNetRequest`
  static rules are the only network layer available
- **Compatibility**: Chrome Web Store policy — no remotely hosted code, minimal justified
  permissions, single purpose, privacy disclosure required for the listing
- **Compatibility**: host permissions limited to `*://*.youtube.com/*` — every extra
  permission is a review liability
- **Architecture**: service worker, not a persistent background page — it sleeps, so no
  state may live in module-scope variables; `chrome.storage.local` is the bus
- **Architecture**: ad-decision logic must be pure from the first commit — retrofitting
  testability into DOM-entangled imperative code means rewriting it
- **Performance**: ad detection must react within roughly 300ms — shorter than the shortest
  unskippable bumper
- **Distribution**: Chrome refuses off-store `.crx` installs on Windows and macOS. The
  fallback is a zip plus Load unpacked, which has no auto-update and suits a technical user
  only

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Seek-to-end for in-stream ads rather than request blocking | Ads share hosts, player, and `<video>` with real content; nothing blockable exists that does not break playback. Confirmed independently by all four research streams | — Pending |
| Network layer blocks third-party ad hosts only, never first-party YouTube paths | The original ruleset blocked `/pagead/`, `/api/stats/ads`, `/ptracking`, `/player/ad_break`. Those block nothing that matters, and absent ad requests are reported to be what detection watches for. uBO and EasyList ship zero such rules for youtube.com. Causation is inference, so the A/B is a roadmap experiment, not an assumption | — Pending |
| v1 accepts a brief visible ad frame (~100-300ms), muted throughout | Player-level seek cannot land before first paint; chasing zero frames in v1 would block the core value on a harder technique | — Pending |
| v2 targets zero visible frames via MAIN-world player-response interception | Different architecture, cleanly separable — a real milestone boundary | — Pending |
| v2 starves v1 rather than replacing it; the seek layer stays | With ad slots stripped from the player response, `ad-showing` simply stops firing. They compose as primary and fallback with no coordination code. No phase may delete the v1 layer | — Pending |
| Enforcement-dialog dismissal defaults to OFF, user-toggleable | Follows directly from choosing avoidance as the primary strategy: dismissal is the fallback, and fallbacks do not default on. Researchers split on this; this is the reading consistent with the rest of the design | — Pending |
| Ad-decision logic is a pure `reduce(state, signal) -> [state, Action[]]` from day one | The unit-test requirement is not satisfiable otherwise, and retrofit means rewrite | — Pending |
| Publish to the Web Store early and small, right after skip core and the on/off toggle | A rejected update leaves an existing listing untouched (verified, official docs). Publishing early converts the biggest distribution risk into a free retry loop | — Pending |
| Store-rejection probability revised downward; the fallback is kept anyway | The store Ads policy governs ads an extension displays, not ad removal, and comparable extensions are live. Realistic rejection causes are permissions, disclosure, remote code, and description drift — all controllable. Insurance still cheap | — Pending |
| Fallback distribution is a GitHub zip plus Load unpacked, not a CRX | Chrome refuses off-store CRX installs on Windows and macOS; a signed CRX would not install on the author's own machine. This makes the distribution phase smaller, not larger | — Pending |
| Counter and diagnostics UI deferred to v2 | v1 scope was chosen as ad blocking only. Both are also the only reason the service worker would sit on a hot path | — Pending |
| Build on CRXJS + Vite rather than WXT | WXT is the healthier project but generates the manifest and hides the MV3 primitives behind conventions — exactly the material this project exists to learn. Tiebreaker recorded: if learning ever loses to shipping, switching to WXT is about an afternoon | — Pending |
| Three-tier testing: unit, fixtured DOM harness, one non-gating real-YouTube smoke test | YouTube does not reliably serve ads to fresh automated profiles, so "an ad was skipped" is unassertable in CI. The smoke test is a canary, excluded from the merge gate by configuration rather than convention | — Pending |
| Scope limited to the watch page, right rail included | Core value is uninterrupted playback. The right rail is part of the watch page and costs a few selectors; the rest of the site interrupts nothing | — Pending |
| Existing plain-JS prototype treated as a corrected spike, not a base | Rewriting in TypeScript from a known-good reference is cleaner than incrementally typing a spike | — Pending |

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
*Last updated: 2026-08-14 after Phase 2 (Pure Decision Core and Selector Registry) completion*
