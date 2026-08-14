# Roadmap: YT Ad Skipper

## Overview

v1 gets built from the inside out and published from the middle. The pipeline comes first
because four classes of failure — leaked `key` fields, excess permissions, an unbundlable
MAIN-world entry, `any` creeping into first-party code — are only preventable at the build
level and are not retrofittable. Then the parts that every DOM consumer depends on: the pure
`decide()` state machine and the selector registry, both testable with no browser open. Only
then does anything touch YouTube, and when it does it delivers the entire core value in one
phase. The popup and settings follow, because the toggle is the last thing standing between
"it works" and "it ships."

Publishing then happens at the halfway mark, not the end. A rejected update leaves a live
listing completely untouched, so the moment a listing exists every future rejection costs
nothing. Everything after that — the network and cosmetic layers, the enforcement dialog, the
detection experiment — ships as a small, individually reviewable diff against a working
baseline, which is also what makes the first-party-blocking question measurable instead of
assumed.

Milestone: **v1**. The ZERO-* and VIS-* requirements are v2 and appear in no phase here.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Build Skeleton and Packaging Spine** - TypeScript builds to a loadable extension in both store and local flavours, with the permission and packaging invariants locked
- [x] **Phase 2: Pure Decision Core and Selector Registry** - Ad-decision logic and every YouTube selector exist as DOM-free, testable modules before any code touches the page
- [ ] **Phase 3: Skip Core** - Ads stop interrupting playback on the watch page, without breaking anything the user was doing
- [ ] **Phase 4: Settings, Popup, and Service Worker** - The user can turn the extension off and on and see YouTube change immediately
- [ ] **Phase 5: First Store Publish and GitHub Release** - The extension is live and installable, so every later change ships as a small, low-risk update
- [ ] **Phase 6: Network and Cosmetic Layers** - Static ad surfaces disappear and third-party ad hosts are blocked, with no first-party path touched
- [ ] **Phase 7: Enforcement Dialog, Detection Experiment, and v1 Close-out** - The anti-adblock dialog can never permanently block playback, and the blocking-versus-detection question gets answered with data

## Phase Details

### Phase 1: Build Skeleton and Packaging Spine

**Goal**: The project builds from TypeScript sources to an extension that loads in Chrome, in both a store flavour and a local flavour, with the permission, packaging and code-purity invariants enforced by the build rather than by discipline.
**Depends on**: Nothing (first phase)
**Requirements**: ENG-01, ENG-02, DIST-02, DIST-03, DIST-07
**Success Criteria** (what must be TRUE):

  1. One command produces both a local unpacked build (carrying `key`, so the extension ID is stable across folder moves) and a store zip (carrying no `key`) from the same sources, and the local build loads via Load unpacked with no errors in the extensions page.
  2. The built manifest declares exactly `storage` and `declarativeNetRequest`, plus the single host permission `*://*.youtube.com/*`, and nothing else — no `tabs`, no `scripting`, no `youtube-nocookie.com`.
  3. Type-checking passes under `strict` with no `any` in first-party code, and the build fails if either regresses.
  4. The MAIN-world entry point bundles to a single self-contained IIFE with no code splitting and no runtime ES imports, proven while it is still deliberately empty.
  5. A bundle scan proves the shipped code issues zero outbound network calls — no `fetch`, XHR, `sendBeacon` or WebSocket anywhere in first-party or vendored code.

**Plans**: 6/6 plans executed

Plans:

- [x] 01-01-PLAN.md — Package legitimacy approval gate (blocking checkpoint before first `npm install`)
- [x] 01-02-PLAN.md — Toolchain scaffold and dual-build tracer (manifest.config.ts, vite.config.ts, tsconfig split, source stubs, proven dual-manifest divergence)
- [x] 01-03-PLAN.md — Manifest & permission invariant gate (verify-dist.mjs + lint-permissions.mjs, TDD)
- [x] 01-04-PLAN.md — Bundle integrity scans (scan-network.mjs + MAIN-world IIFE purity check, TDD)
- [x] 01-05-PLAN.md — Wire verification gate into npm run build + enforce strict/no-explicit-any via ESLint
- [x] 01-06-PLAN.md — Manual verification: Load unpacked + Windows HMR spike

Notes:

- Stack is pinned: CRXJS 2.7.1 + Vite 8.2.1 + TypeScript 6.0.3, ESLint flat config with `strictTypeChecked`.
- Criterion 4 carries no v1 requirement of its own. It exists because discovering the IIFE
  bundling constraint during the v2 milestone forces a refactor of the whole build. See
  Coverage Notes.

- Criterion 5 is the invariant that makes DIST-05 (Phase 5) trivially defensible at review.
- Research flag: CRXJS docs are partially 404 and Vite 8 support is very fresh. Budget an
  empirical spike; validate `npm run dev` with HMR against a real YouTube page on Windows
  before committing the phase.

### Phase 2: Pure Decision Core and Selector Registry

**Goal**: Every ad-decision branch and every YouTube selector string lives in a module with no DOM access and no `chrome.*` import, so the decision logic is exhaustively unit tested before a browser is ever opened and no later phase can scatter selectors across call sites.
**Depends on**: Phase 1
**Requirements**: ENG-03, ENG-04, ENG-05, ENG-06
**Success Criteria** (what must be TRUE):

  1. Ad-decision logic exists as `decide(state, signal) -> [state, Action[]]` with zero DOM access and zero `chrome.*` imports, and an import-boundary lint rule fails the build if either creeps in.
  2. Every decision branch has a unit test that runs in milliseconds and never flakes — `NaN` duration, `Infinity`/live duration, ad pods where `currentTime` resets while the ad flag stays true, element swap mid-ad, user mutes during an ad, user's own playback rate, Premium (the ad flag never fires), teardown mid-ad, and a 3600-second "ad" that must produce no seek.
  3. Every YouTube selector string in the repository resolves through the registry module; a selector literal written anywhere else fails lint.
  4. When a selector stops matching, the runtime reports which named selector degraded and which fallback index (if any) matched instead — by name, not as a generic failure.

**Plans**: 3/3 plans executed

Plans:

- [x] 02-01-PLAN.md — Pure decide() state machine: compiler-enforced purity boundary (tsconfig.core.json) + full ENG-04 branch coverage, incl. the 3600s safety guard
- [x] 02-02-PLAN.md — Selector registry + resolve() with attributed degradation, health.ts, and both ESLint boundaries (core purity + selector centralization)
- [x] 02-03-PLAN.md — Wire npm run ci as the concrete build-gate owner and prove it against a real, reverted violation

Notes:

- This ordering is the one that will feel wrong and is right. Getting an ad to skip in the
  browser first and extracting the logic later means the extraction never happens and ENG-04
  has nothing pure to bite on.

- Registry carries ordered candidate lists per target, criticality tiers (`critical` /
  `degraded`) and `lastVerified` dates. It is also the source the cosmetic CSS is generated
  from in Phase 6, so the CSS and TS selectors cannot drift.

- The health *model* is v1 hygiene here. Surfacing it in the popup is VIS-02, which is v2.
- Standard patterns; no phase research expected.

### Phase 3: Skip Core

**Goal**: A YouTube video plays start to finish without an ad interrupting it — the core value, demonstrable in a real browser. Everything before this phase is scaffolding.
**Depends on**: Phase 2
**Requirements**: SKIP-01, SKIP-02, SKIP-03, SKIP-04, SKIP-05, SKIP-06, SKIP-07, SAFE-01, SAFE-02, SAFE-03, SAFE-04, SAFE-05, SAFE-06, SAFE-07, ENG-07
**Success Criteria** (what must be TRUE):

  1. A pre-roll, a mid-roll, and a full ad pod each clear within about one second of the break starting, detection reacts inside 300ms, skippable ads are dismissed with no click from the user, and all of this still works after navigating to another video in-page with no reload.
  2. No ad audio is ever audible, including during the brief visible frame v1 permits, because muting happens before the seek in the same synchronous tick.
  3. Seek, quality, fullscreen and theater controls behave exactly as they do without the extension; the user's own playback rate and mute state are exactly as they left them once the break ends; and a Premium account sees no behavioural difference at all.
  4. A live stream is detected and never seeked, and no false-positive detection can ever seek a real video to its end — the seek is gated on positive ad evidence and a duration sanity check.
  5. The fixtured local DOM harness runs the real content script against a real `<video>` element offline, headless and deterministically, covering the paths above; and reloading the extension with a YouTube tab open tears the previous instance down cleanly — no console throw, no video left muted or stuck at 16x.

**Plans**: 7/7 plans executed

Plans:
**Wave 1**

- [x] 03-01-PLAN.md — Package legitimacy gate + resolve()/registry extensions (silent option, video/liveIndicator entries) + deriveVideoIdentity

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 03-02-PLAN.md — settings.ts (D-03 individual-key storage read) + context.ts (contextAlive liveness check)
- [x] 03-03-PLAN.md — snapshot.ts (PlayerSnapshot construction: video resolution, isLive defense-in-depth)
- [x] 03-04-PLAN.md — executor.ts (Action[] -> real <video> mutations: mute-before-seek ordering, unconditional restore, seek margin)
- [x] 03-05-PLAN.md — cadence.ts (three-layered detection: coalesced MutationObserver, video events, yt-navigate-finish, safety-net poll)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 03-06-PLAN.md — index.ts orchestrator (wires cadence -> snapshot -> decide -> executor -> D-02 ad-gated click pass)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 03-07-PLAN.md — Tier 2 fixtured DOM harness (ENG-07) + consolidated manual verification (SAFE-01, SKIP-06, seek-margin, SAFE-06)

Notes:

- Highest concentration of failure modes in the project. Budget accordingly; this phase will
  need several plans.

- Detection is layered: scoped `MutationObserver` on `#movie_player` with
  `attributeFilter: ['class']` as primary, `<video>` media events (`durationchange`,
  `loadedmetadata`) for pod boundaries and for the window where the ad flag is set but
  duration is not yet known, `yt-navigate-finish` as the re-attach trigger, and a 1s poll as
  a safety net only.

- Capture playback rate on the rising edge of the *first* ad in a pod, never per-ad; restore
  unconditionally on the falling edge and on teardown. Prefer making the 16x fallback
  conditional on "seek failed" so it leaves the happy path entirely.

- Install synchronously with defaults at `document_start`; apply stored settings when they
  resolve. Gating the observer behind the storage read throws away the timing advantage and
  loses the cold-load pre-roll.

- Measure here whether `document_start` is early enough for the 300ms budget given CRXJS's
  dev-mode loader shim.

- Watch for the two re-plan triggers: if the ad-showing class stops appearing (server-side
  ad insertion), or a seek gets snapped back, that is a re-plan, not a patch.

### Phase 4: Settings, Popup, and Service Worker

**Goal**: The user can turn the extension, and the skip layer specifically, off and on from the popup and see YouTube change on the tab already in front of them, with settings that survive a browser restart.
**Depends on**: Phase 3
**Requirements**: CTRL-01, CTRL-02, CTRL-05, CTRL-06
**Success Criteria** (what must be TRUE):

  1. Turning the extension off in the popup makes YouTube behave exactly as it does with the extension uninstalled — mute, playback rate and seeking all reverted — with no reinstall and no page reload.
  2. Ad skipping can be turned off on its own, leaving the extension enabled, from the popup.
  3. A settings change takes visible effect on an already-open YouTube tab, without a reload.
  4. Settings survive a browser restart and a service-worker sleep-and-wake cycle.

**Plans**: TBD

Notes:

- `chrome.storage.local` is the bus. One writer per key, separate keys per setting rather
  than one settings blob, and `onChanged` handlers guarded against self-triggered loops.

- The popup reads and writes storage directly. It never asks the service worker for data,
  because the worker may be asleep.

- The service worker is a peripheral: all listeners registered synchronously on first pass,
  no module-scope mutable state, idempotent install and startup handlers. It owns only DNR
  ruleset toggling (arriving in Phase 6) and, if kept, the badge.

- CTRL-02's independence from the cosmetic and network layers is fully observable once those
  layers land in Phase 6 and read their already-defined keys. The settings shape is defined
  here so Phase 6 wires rather than invents.

- Standard patterns; no phase research expected.

### Phase 5: First Store Publish and GitHub Release

**Goal**: The extension is live on the Chrome Web Store and installable from GitHub, which converts the project's biggest distribution risk into a free retry loop for every phase that follows.
**Depends on**: Phase 4
**Requirements**: DIST-01, DIST-04, DIST-05, DIST-06
**Success Criteria** (what must be TRUE):

  1. The extension is published on the Chrome Web Store and installs from its listing.
  2. One sentence states the extension's single purpose, and that same sentence appears in the manifest description, the store listing, the README and the privacy policy, with no drift between them.
  3. A privacy disclosure at a working public URL states that no user data is collected or transmitted, and the shipped bundle contains nothing capable of contradicting it.
  4. A GitHub release provides an installable zip plus Load-unpacked instructions that a second person can follow to a working install on a clean profile.

**Plans**: 3/6 plans executed

Plans:
**Wave 1**

- [x] 05-01-PLAN.md — Manifest description + icons wired into the build, gated by an extended verify-dist.mjs (tracer, TDD)
- [x] 05-02-PLAN.md — Redesigned extension icon (indigo, no red/play-button motif), generated programmatically

**Wave 2** *(blocked on Wave 1 completion)*

- [ ] 05-03-PLAN.md — Public GitHub repo + pushed codebase + privacy.html live via GitHub Pages
- [x] 05-04-PLAN.md — README purpose-sentence consistency gate + accurate Install section

**Wave 3** *(blocked on Wave 2 completion)*

- [ ] 05-05-PLAN.md — GitHub release (build's own zip) + promo tile + store screenshot

**Wave 4** *(blocked on Wave 3 completion)*

- [ ] 05-06-PLAN.md — Permission justifications + Chrome Web Store Developer Dashboard submission

Notes:

- Placed here deliberately, against instinct. A rejected update leaves the live listing
  completely untouched — description, images, privacy disclosures and published build all
  unchanged. Once a listing exists, every later rejection is free.

- No `.crx`. Chrome refuses off-store CRX installs on Windows and macOS, so a signed CRX
  would not install on the author's own Windows 10 machine. The fallback is the same zip the
  store gets, plus instructions. This makes the phase smaller, not larger.

- Permission justifications written one sentence per permission before submitting. Name and
  icon carry no YouTube wordmark, logo, or red-play-button motif — renaming a live listing
  is friction.

- Research flag: the 2026-08-01 Limited Use enforcement is new and will be applied
  inconsistently for months; store posture on the `declarativeNetRequest` permission warning
  had no authoritative source. Verify current load-unpacked auto-disable behaviour before
  writing the install instructions.

### Phase 6: Network and Cosmetic Layers

**Goal**: The static ad surfaces on the watch page disappear and third-party ad hosts are blocked, while every first-party youtube.com path stays untouched — shipped as an isolated, bisectable diff against a published, working baseline.
**Depends on**: Phase 5
**Requirements**: SURF-01, SURF-02, SURF-03, SURF-04, SURF-05
**Success Criteria** (what must be TRUE):

  1. The player product shelf, the suggested-action chips and the companion slot beside the player are gone.
  2. Promoted slots in the watch-page right rail are gone, leaving no empty gap where they were.
  3. The "Includes paid promotion" disclosure is still visible — it is a mandated disclosure, not an ad.
  4. Requests to third-party ad hosts are blocked, and no shipped rule matches any youtube.com path or `googlevideo.com`; both are asserted permanently by test, positive and negative cases per rule.
  5. The first-party endpoint rules exist as a separate ruleset that is disabled on install and flippable from its own toggle, so the Phase 7 experiment can change one variable and know the answer within one video.

**Plans**: TBD

Notes:

- After first publish on purpose: this is where the detection-risk decision lands, and it is
  worth far more as a measurable change against a known-good baseline than as part of an
  opening submission.

- The cosmetic CSS is generated at build time from the Phase 2 selector registry so the two
  cannot drift. Never blanket-hide `.ytp-` — that is the player's own control namespace.

- Audit pass removes what the prototype got wrong: the paid-promotion disclosure selector,
  the music.youtube.com selectors, and the survey-answer button from the click list
  (clicking it submits a response on the user's behalf).

- Any click pass is gated to ad breaks only.
- `declarativeNetRequest` has no unit-test fake. Unit-test the ruleset *data* (unique
  ascending IDs, the googlevideo assertion) and assert behaviour via `testMatchOutcome`
  inside a Playwright `serviceWorker.evaluate()`.

- Standard patterns; no phase research expected. The open question here is empirical and is
  settled in Phase 7, not by reading.

### Phase 7: Enforcement Dialog, Detection Experiment, and v1 Close-out

**Goal**: YouTube's anti-adblock dialog can never leave playback permanently blocked, the relationship between first-party endpoint blocking and dialog appearances is measured rather than assumed, and the v1 surface is closed out with a real-YouTube canary and the prototype retired.
**Depends on**: Phase 6
**Requirements**: SAFE-08, CTRL-03, CTRL-04, EXPR-01, ENG-08
**Success Criteria** (what must be TRUE):

  1. When the enforcement dialog appears, playback is never left permanently blocked.
  2. Dialog dismissal has its own toggle wired to its own storage key — independent of ad skipping and independent of the cosmetic toggle.
  3. A fresh install has dialog dismissal off.
  4. Dialog appearances are counted across ruleset configurations over real daily use, and the measured relationship between first-party endpoint blocking and dialog frequency is written into PROJECT.md's Key Decisions, replacing the current inference.
  5. One Playwright test loads the built extension against real YouTube and is excluded from the merge gate by configuration rather than by convention; and the plain-JS prototype is deleted from the repo root once nothing references it.

**Plans**: TBD

Notes:

- After the network layer so dialog appearances can be attributed. Avoidance is exhausted
  before dismissal is attempted.

- Criterion 4 is an experiment with a schedule, not a task with a completion criterion. Plan
  it as such: distinct configurations, a week each, a count. Its output is a PROJECT.md edit.

- Kill criterion, carried from research: `RemoveAdblockThing`, the best-known
  dismissal-first userscript, was archived by its author over an unsustainable arms race. If
  the dialog handler needs fixing more than once a month, turn the feature off rather than
  maintaining it.

- The smoke test asserts only that the extension loads, the service worker is reachable, no
  uncaught extension errors occur, `currentTime` advances, and the player was detected. It
  must not assert "an ad was skipped" — YouTube does not reliably serve ads to fresh
  automated profiles, so a passing test and a broken extension would be indistinguishable.
  Headed, tagged, nightly, `retries: 2`, committed pre-warmed user-data-dir. No stealth
  plugins.

- Research flag: no official documentation of the enforcement dialog exists, rollout is
  staged per account and region, and detection scripts are reported to rotate several times
  a day. Any single observation is one sample.

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Build Skeleton and Packaging Spine | 6/6 | Complete | 2026-08-14 |
| 2. Pure Decision Core and Selector Registry | 3/3 | Complete | 2026-08-14 |
| 3. Skip Core | 7/7 | In Progress|  |
| 4. Settings, Popup, and Service Worker | 0/TBD | Not started | - |
| 5. First Store Publish and GitHub Release | 3/6 | In Progress|  |
| 6. Network and Cosmetic Layers | 0/TBD | Not started | - |
| 7. Enforcement Dialog, Detection Experiment, and v1 Close-out | 0/TBD | Not started | - |

## Coverage

All 42 v1 requirement IDs map to exactly one phase. No orphans, no duplicates.

| Phase | Requirements | Count |
|-------|--------------|-------|
| 1 | ENG-01, ENG-02, DIST-02, DIST-03, DIST-07 | 5 |
| 2 | ENG-03, ENG-04, ENG-05, ENG-06 | 4 |
| 3 | SKIP-01..07, SAFE-01..07, ENG-07 | 15 |
| 4 | CTRL-01, CTRL-02, CTRL-05, CTRL-06 | 4 |
| 5 | DIST-01, DIST-04, DIST-05, DIST-06 | 4 |
| 6 | SURF-01..05 | 5 |
| 7 | SAFE-08, CTRL-03, CTRL-04, EXPR-01, ENG-08 | 5 |

**Coverage Notes:**

1. REQUIREMENTS.md's summary line claimed 45 v1 requirements. Counting the actual REQ-IDs
   gives 42 (SKIP 7, SURF 5, SAFE 8, CTRL 6, ENG 8, DIST 7, EXPR 1). The count has been
   corrected in REQUIREMENTS.md; no requirement is missing.

2. Phase 1 criterion 4 (MAIN-world IIFE bundling, proven empty) has no supporting v1
   requirement. It is a binding architectural constraint whose payoff is entirely in the v2
   milestone — proving it late forces a build refactor. It is kept deliberately as an
   unrequirement-backed criterion rather than being dropped or converted into a fake v1
   requirement.

3. DIST-02, DIST-03 and DIST-07 are properties of the build pipeline, so they are delivered
   and verified in Phase 1, not in the publish phase. Phase 5 inherits them as invariants;
   it does not re-own them.

4. CTRL-02 is owned by Phase 4, which defines the settings shape and delivers the skip-layer
   toggle. Its independence *from the cosmetic and network layers* only becomes observable
   in Phase 6, where those layers read the keys Phase 4 defined.

5. SAFE-06 (Premium inertness) is owned by Phase 3 as a behavioural property. Phase 6 must
   not break it cosmetically, which is what SURF-04 guards.

## v2 (not roadmapped)

ZERO-01, ZERO-02, ZERO-03, VIS-01, VIS-02 belong to a later milestone and are mapped to no
phase above. ZERO-03 is load-bearing on the v1 work: no v2 phase may delete or disable the
seek layer. v2 starves v1 rather than replacing it — when interception works the ad metadata
never reaches the player and the v1 detector idles at zero cost; when it fails, v1 catches
the ad with a visible frame.

---
*Roadmap created: 2026-08-13*
