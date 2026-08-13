# Project Research Summary

**Project:** YT Ad Skipper
**Domain:** Manifest V3 Chrome extension (TypeScript) — YouTube desktop watch-page ad suppression, single-purpose, dual-distributed (Chrome Web Store + GitHub)
**Researched:** 2026-08-13
**Confidence:** MEDIUM-HIGH overall (HIGH on Chrome platform and store policy; MEDIUM on YouTube internals; LOW on YouTube server-side behaviour)

**Source documents:** [STACK.md](STACK.md) · [FEATURES.md](FEATURES.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [PITFALLS.md](PITFALLS.md)

---

## Corrections to PROJECT.md

**Read this section first.** Four research agents working independently surfaced findings that contradict assumptions currently written into PROJECT.md. Each is stated with the confidence the source research assigned. Do not soften these; do not overstate them either.

### C1. The prototype's DNR rules 5–8 are a detection liability, not a safety layer

PROJECT.md's three-layer rationale describes layer 1 as *"blocks third-party ad and telemetry hosts (`doubleclick.net`, `googlesyndication.com`, `/pagead/`, `/api/stats/ads`). Safe, but does not stop in-stream video ads."* Two of those four are first-party `youtube.com` paths, and lumping them in with the third-party hosts is where the reasoning breaks.

What the research actually establishes:

| Claim | Source | Confidence |
|---|---|---|
| Neither uBlock Origin's live `filters.min.txt` (2026-08-13) nor EasyList ships **a single** youtube.com-scoped rule for `/pagead/`, `/api/stats/ads`, `/ptracking`, or `/player/ad_break` | ARCHITECTURE (direct grep of both lists) | **HIGH** — a verified absence, not an interpretation |
| uBO's entire desktop-YouTube strategy is response manipulation, not request blocking | ARCHITECTURE | HIGH |
| `/pagead/`, `/api/stats/ads`, `/youtubei/v1/player/ad_break` are among the endpoints community sources name as anti-adblock detection signals (`/ptracking` is *not* on that named list) | PITFALLS, FEATURES | MEDIUM — vendor blogs and HN; no official documentation exists |
| Blocking these rules **plausibly causes** the enforcement dialog that layer 3 was designed to avoid provoking | PITFALLS | **[INFERENCE]** — explicitly flagged as "reasoning from verified premises, not a measured result" |
| These rules block nothing that matters — in-stream ads are unblockable by URL regardless | FEATURES, ARCHITECTURE | HIGH |

FEATURES calls this *"the most important finding in this document"*; PITFALLS calls the A/B that would settle it *"the single highest-value experiment in the project."* ARCHITECTURE's confidence table rates the causal claim **MEDIUM** with *"causation not proven."*

**Net for the roadmap:** the detection-avoidance thesis and the current ruleset are mutually exclusive — you cannot claim both. The two researchers propose slightly different remedies and they reconcile cleanly:

- FEATURES: delete first-party `youtube.com` paths from the ruleset; keep only third-party display-ad hosts.
- ARCHITECTURE: split into `rules/third-party.json` (`enabled: true`) and `rules/youtube-endpoints.json` (`enabled: false`, behind its own popup toggle). This keeps the risky surface **bisectable** — when the dialog appears, flip one ruleset and know within one video.
- PITFALLS: run three profiles for a week each (all layers / layers 2+3 with third-party hosts only / layer 3 alone) and count dialog appearances.

Recommended synthesis: ship the two-ruleset split with the same-origin ruleset **off by default**, and treat the A/B as an explicit roadmap experiment rather than a design assumption.

### C2. Overlay banner ads were discontinued on 2023-04-06

PROJECT.md active requirement *"Overlay/banner ads on the player are removed"* targets a format Google retired over three years ago. Source: YouTube Help advertising-formats page, cited by FEATURES — **HIGH confidence, primary official documentation**.

FEATURES' framing: keeping the legacy selectors costs nothing, *"but treating them as an acceptance criterion means testing something that cannot be reproduced."* Re-scope the requirement to surfaces that are actually live — featured product / product shelf (`.ytp-featured-product`), suggested-action chips (`.ytp-suggested-action`), companion slot (`#player-ads`, `.ytd-companion-slot-renderer`) — or demote it from table stakes to cosmetic nice-to-have.

### C3. `.ytp-paid-content-overlay` is a mandated disclosure, not an ad

The prototype's CSS hides it. It is the "Includes paid promotion" disclosure telling the viewer the creator was paid — a 10-second regulatory notice, sourced to YouTube Help (**factual, HIGH**). FEATURES: *"Suppressing a paid-promotion disclosure is user-hostile, has no ad-blocking value, and is a bad look at review. Remove this selector."* PITFALLS adds that it is *"a plausible review finding under deceptive behaviour"* — marked **[INFERENCE]** on the review-risk half specifically; the nature of the disclosure is not in dispute.

The same audit pass should remove `ytmusic-mealbar-promo-renderer` (targets music.youtube.com, already out of scope) and `.ytp-ad-survey-answer-button` from the *click* list — clicking a survey answer submits a response on the user's behalf.

### C4. A signed `.crx` on a GitHub release does not install

PROJECT.md lists *"Ships as a GitHub release with an installable build and instructions"* as a v1 deliverable, and the Key Decisions table frames the fallback as a CRX release. This does not work, and STACK and PITFALLS reach it independently:

- Chrome's own alternative-installation doc, quoted verbatim in STACK: no external installs from a local CRX path on **Windows since Chrome 33**, on **macOS since Chrome 44**. `update_url` must point at the Chrome Web Store on those platforms. **HIGH.**
- Drag-and-drop CRX onto `chrome://extensions` fails with `CRX_REQUIRED_PROOF_MISSING` — a proof only the store can issue. **HIGH** (PITFALLS, multiple sources).
- Off-store force-install on Windows requires Active Directory / Entra ID / Chrome Enterprise Core enrolment. **HIGH** (Google enterprise docs). A personal unmanaged PC cannot do it.
- **The author is on Windows 10. A CRX built for this project would not install on the author's own machine.**

**What to ship instead:** a `.zip` (the same artifact as the store upload) plus README instructions for `chrome://extensions` → Developer mode → Load unpacked. Set a `key` in the **local** build only so the extension ID is stable across folder moves; strip `key` from the store build (the store rejects it on first upload — STACK MEDIUM on the exact error string; PITFALLS MEDIUM and notes sources contradict each other on non-first uploads; "omit from store builds" is the safe rule either way).

Caveats carried at their stated confidence: the persistent "Disable developer mode extensions" nag is **[UNVERIFIED for Chrome 152]** (STACK); progressive tightening of load-unpacked auto-disabling through Chrome 149 is **MEDIUM, single-source** (PITFALLS). Load unpacked has no auto-update and is realistically **not viable for a non-technical user**.

PITFALLS raises a real middle path PROJECT.md does not consider: **Chrome Web Store "Unlisted"** — installable by URL, real auto-updates, but *"all visibility settings … go through the same review process"* (**HIGH**, official docs). It solves "no public listing"; it does not solve "review rejected me."

**Roadmap consequence (STACK):** the GitHub-release phase is *smaller* than a CRX-signing path — no key management in CI, no update-manifest hosting, no signing. It is mostly a docs task. Do not let a phase get written around "sign and host a CRX."

### C5. Store-rejection probability should be revised downward

PROJECT.md constraint: *"store rejection is a live possibility for a YouTube-specific ad blocker; the GitHub release path is not optional insurance."* The insurance conclusion survives. The probability estimate does not.

- PITFALLS read the [Chrome Web Store Ads policy](https://developer.chrome.com/docs/webstore/program-policies/ads) directly: **all eight clauses govern ads the extension *displays*.** The frequently-quoted "may not interfere with any ads on a third-party website" clause is clause 8, and it is an anti-ad-*injection* rule. **There is no clause prohibiting removal of a site's ads.** **HIGH.**
- Multiple YouTube-specific ad blockers are live in the store today. PITFALLS names four listings; FEATURES independently names four more of the "Ad Speedup" class (`Ad Speedup`, `YouTube Ad Fast-forwarder`, `Skip Ads – Adblocker for YouTube`, `YouTube Ad Auto-skipper`) whose published mechanism *is* this project's v1. **MEDIUM** — store URLs observed in search results, individual listings not each verified installable.
- The uBlock Origin removal was an **MV2 deprecation** action, not an ad-blocking-policy action. **MEDIUM.** The AdNauseam removal (2017) is nine years stale and not analogous — AdNauseam *clicked* blocked ads, a second adversarial purpose. **MEDIUM.**
- **A rejected update does not harm the live listing.** Verbatim from Chrome's review-process doc: *"The extension's listing in the Chrome Web Store is not affected; the description text, image assets, privacy disclosures, and published CRX all remain unchanged."* **HIGH.** PITFALLS calls this *"the single most reassuring fact in this document."*

The realistic rejection causes are mundane and entirely under the author's control: excess permissions (Purple Potassium), single-purpose description drift (Red Magnesium / Copper / Lithium / Argon), remotely hosted code (Blue Argon), privacy disclosure (Purple Lithium). PITFALLS: *"Plan for compliance work, not for martyrdom."*

**Direct roadmap consequence:** because a rejected update is free once a listing exists, **submit early and small** — publish a minimal, obviously-compliant v1 right after Skip Core and the on/off toggle work, not after the whole feature set is done. This moves Distribution substantially earlier than PROJECT.md's ordering implies.

### C6. Smaller corrections and ambiguities worth resolving

| Item | Finding | Source / confidence |
|---|---|---|
| **Live streams** | Not mentioned in PROJECT.md at all. `duration === Infinity`; seeking teleports the user to the live edge. Detect live and **do nothing**; mute-only is acceptable degraded behaviour. Add to Out of Scope explicitly | PITFALLS, MEDIUM |
| **Watch-page recommendations rail** | PROJECT.md puts "Homepage / search feed ad slots" out of scope, but Google documents watch-feed ads as appearing *"next to the player on computers"* — the right-hand rail is part of the watch page, and the prototype's CSS already hides it. Make the call explicitly either way | FEATURES, HIGH on the format; the ambiguity is in PROJECT.md |
| **`youtube-nocookie.com`** | The prototype requests it in `host_permissions` and `content_scripts.matches`. It is the embed domain, embeds are out of scope, and it is a second host a reviewer will make you justify. Delete | PITFALLS, HIGH on the policy pressure |
| **`all_frames: true`** | The prototype has it. The in-stream ad plays in the main frame's `<video>` — the same element as the content. It buys nothing and multiplies observer + interval cost per frame | PITFALLS + ARCHITECTURE, MEDIUM |
| **Enforcement-dialog default** | **Unresolved conflict between researchers.** FEATURES: *"keep the dialog toggle default-on but cheap."* PITFALLS: *"Keep the dialog dismissal off by default"* — and asserts PROJECT.md already specifies this, which it does not; PROJECT.md states only that it must be separately toggleable. Roadmapper must pick |
| **Skip counter in v1** | **Unresolved conflict.** FEATURES puts a local-only skip counter in the v1 MVP (P2). PITFALLS calls it a single-purpose review hazard, a storage-race source, and the only reason the service worker exists at all — acceptable in v1 only if framed strictly as "the extension is working" and implemented as an in-memory session count with no persistence |
| **Enforcement toggle wiring** | Existing prototype bug: `dismissEnforcementDialog()` is gated on `settings.hideStatic`, the cosmetic toggle. PROJECT.md requires separate toggles | PITFALLS, read from code |
| **`scripting` permission** | Not needed at all if the v2 MAIN-world script is **manifest-declared** (`content_scripts[].world: "MAIN"`). PITFALLS assumed v2 would need it; ARCHITECTURE's recommended route avoids it | ARCHITECTURE HIGH (MDN BCD: Chrome 111+) |

---

## Executive Summary

This is a narrow, single-purpose MV3 content-script extension whose entire value rests on one mechanic: when YouTube's player swaps the shared `<video class="html5-main-video">` element's media to an ad, `#movie_player` gains the `ad-showing` class, and the extension mutes then seeks `currentTime → duration` so the player believes the ad completed. All four research streams independently confirm this is the correct v1 approach — there is no separate ad `<video>`, no ad iframe, and no ad-only host, so request blocking structurally cannot work. The live Chrome Web Store competitors (`Ad Speedup` and its class) implement exactly this, except they fast-forward at 16x and still show over a second of animated ad. Seeking straight to `duration` beats them, and no competitor at any tier exposes selector-health diagnostics — which FEATURES identifies as the clearest open gap in the field and the strongest differentiator available to a single-maintainer project.

The recommended build is CRXJS 2.7.1 + Vite 8.2.1 + TypeScript 6.0.3 (pinned — TS 7.0.2 is GA but `typescript-eslint` peer-caps at `<6.1.0`, so type-aware linting simply will not run), Vitest 4.1.10 + `@webext-core/fake-browser` + happy-dom for units, Playwright 1.62.1 on `channel: 'chromium'` for E2E. The architecture is four processes sharing exactly one durable medium: `chrome.storage.local` is the bus, the service worker is a peripheral that only does the two things it uniquely can (DNR ruleset toggling, badge), and the popup talks to storage directly rather than round-tripping through a worker that may be asleep. The single load-bearing structural decision is that ad-decision logic must be a **pure function from day one** — `reduce(state, signal) -> [state, Action[]]` with zero DOM and zero `chrome.*` imports. PITFALLS states this as flatly as anything in the research: if Skip Core ships as DOM-entangled imperative code, the unit-test requirement is not retrofittable without a rewrite.

The risk profile is not what PROJECT.md assumes. Store rejection is *less* likely than feared and cheap when it happens (a rejected update leaves the live listing untouched), so the answer is to publish early and iterate in small diffs. What is *more* dangerous than assumed is the prototype's own network layer: blocking first-party `/pagead/` and `/api/stats/ads` is exactly the "requests that did not happen" signal YouTube's detection is described as watching for, and neither uBO nor EasyList ships those rules for youtube.com. Beyond that sit two strategic threats with no engineering answer — server-side ad insertion (SSAI), which would leave nothing to strip and nothing safe to seek past, and GAM DAI "snapback", which would undo client-side seeks. Both belong in a risk register with a defined trigger ("if `ad-showing` stops appearing, or a seek gets snapped back, this is a re-plan, not a patch"), not in the design.

---

## Key Findings

### Recommended Stack

Every version below was read from the live npm registry on 2026-08-13, not recalled. The binding constraint on the whole stack is `typescript-eslint@8.67.0`'s peer range `typescript >=4.8.4 <6.1.0`, which hard-caps TypeScript at 6.0.x. TS 6.0 also flips `strict` to default-true, which serves the "no `any` escape hatches" requirement for free.

**Core technologies:**

- **TypeScript `6.0.3`** — language and type checking. **Not 7.0.2**: it GA'd 2026-07-08 with the Go-native compiler but ships no stable programmatic API, and typescript-eslint closed the TS7 support request as *not planned* on GA day.
- **Vite `8.2.1`** (pin exactly) + **`@crxjs/vite-plugin@2.7.1`** — build. CRXJS reads a real MV3 manifest as the source of truth, bundles the service worker, extracts content-script CSS, and provides HMR.
- **`@types/chrome@0.2.5`** — API types. Verified against `chrome-types@0.1.439` by reading both tarballs: `@types/chrome` has 28 `any` in 15,166 lines and ships `chrome.runtime.ManifestV3`; `chrome-types` is pervasively `any` (including `storage.get()` returning `Promise<{[k:string]: any}>`, the exact path the settings toggles run through) and has **no** `ManifestV3` type at all.
- **`chrome.*` namespace, no polyfill.** `webextension-polyfill` is **archived** (2026-07-30, README: *"has served its purpose"*). Chrome 148 shipped the native `browser` namespace, but adopting it would mean `minimum_chrome_version: "148"` for zero benefit given Firefox/Safari are out of scope.
- **Vitest `4.1.10` + `@webext-core/fake-browser@2.0.1` + happy-dom `20.11.2`** — units. Vitest reuses `vite.config.ts` (one pipeline, not two). fake-browser is an in-memory *implementation*, not a spy library — storage actually round-trips. **`sinon-chrome` is the trap**: last published 2019-04-01, predates MV3, still ranks high in search.
- **Playwright `1.62.1`, `channel: 'chromium'`** — E2E. Chrome removed `--load-extension` (137) and `--disable-extensions-except` (139) from branded builds, which invalidates every pre-2026 tutorial using `channel: 'chrome'`.

**The one genuinely contested call — CRXJS vs WXT — and its documented tiebreaker.** On raw project health **WXT `0.21.4` wins outright**: 577 commits/52wk vs CRXJS's 267, built-in `wxt zip`, built-in Firefox output, and it bundles the same fake-browser. STACK rates its own recommendation **MEDIUM** and says so plainly. CRXJS wins here on exactly one property, which is PROJECT.md's learning goal: WXT's own docs state *"there is no `manifest.json` file in your source code."* You write `defineContentScript({...})` and never see `manifest_version`, never reason about why `run_at: "document_start"` matters, never hit the `web_accessible_resources` wall — *"that is precisely the material this project exists to learn."* Secondary reasons: `declarative_net_request.rule_resources` is a manifest key you author by hand; the dev/prod manifest split (`defineManifest` taking a function of `ConfigEnv`) is needed for the `key`-field trap; cross-browser is worth nothing here.

> **Tiebreaker, verbatim from STACK:** *"If the learning goal ever loses to shipping speed, switch to WXT `0.21.4` and do not feel bad about it. … The migration cost is roughly one afternoon."*

Known CRXJS risks, stated honestly: Vite 8 support is very fresh (open issues #1218, #1231 — pin `8.2.1` and do not opt into Vite's experimental bundled dev mode); the CRXJS docs site is partially 404 so several behaviours were inferred from the shipped `.d.ts`; bus-factor-1, though WXT is too, so that is a wash.

### Expected Features

**Must have (table stakes — if any fails, the user uninstalls):**

- Pre-roll and mid-roll never interrupt playback — the entire product
- **Zero audio leak** — mute *before* the seek, in the same synchronous tick. An ad you can hear is worse than a visible frame
- Full state restoration after every ad, **pod-aware** — capture the user's `playbackRate` on the *rising edge of the first ad in a pod*, never per-ad, or the second ad captures `16` as the user's rate
- **Never write to the content video's `currentTime`** — a false positive destroys the session. This is the safety-critical requirement
- Correct behaviour across ad pods (2 back-to-back ads on videos >= 5 min is a documented standard format, not an edge case) — detection must loop and re-arm, not one-shot
- Seeking / quality / captions / fullscreen / theater / miniplayer all unaffected
- Survives SPA navigation without a reload
- Inert for YouTube Premium users — the behavioural layer is naturally inert, **the cosmetic CSS layer is not** and will hide product shelves and disclosures for a paying user
- Centralised selector module with multiple fallbacks per target and **fail-soft** behaviour
- Real on/off toggle that fully reverts CSS, rate, mute and seeking without a reload
- No page breakage, no console spam, no CPU burn

**Should have (competitive):**

- **Selector health diagnostics in the popup** — turns "the extension is broken" into "selector `skipButton` stopped matching on 2026-09-04." Directly attacks the domain's #1 failure mode. **No mainstream blocker exposes this.** FEATURES: the strongest differentiator available to a single-maintainer project
- Enforcement-dialog handling on its own toggle
- Deliberately detection-minimising design — a testable, honest competitive claim, but it *requires deleting* the first-party DNR rules (see C1)
- Verbose debug mode, off by default, gated behind a hidden toggle
- Expedited store-update path for selector fixes — process, not code: keep every selector fix to a one-file diff so it qualifies as a trivial update. This is the lane AdGuard fell back to after losing Quick Fixes

**Defer (v2+):**

- **MAIN-world player-response interception** — the real milestone. Zero visible frames *and* the best detection posture, because the player's reported state and actual behaviour agree so there is no discrepancy to detect
- Response-shape resilience (prune by key name recursively, not by regex)
- Time-saved statistic; per-channel allowlist (genuinely low demand — do not build speculatively)

**Explicitly never:** general web blocking · tracker/privacy blocking · filter-list subscriptions · SponsorBlock-style segment skipping · telemetry · in-extension auto-update · Shorts · homepage · music.youtube.com · `googlevideo.com` blocking · hiding paid-promotion disclosures · **remote selector or rule updates**.

On that last one, the research settles a question the roadmap needed answered. By the letter of Chrome policy a remote JSON array of selectors is *data* and is allowed (*"Fetching a remote configuration file … where all logic for the functionality is contained within the extension package"*). In practice: **AdGuard was rejected five times**, including rejection 2 for fetching its Quick Fixes filter remotely and — the alarming one — **rejection 5 for bundled, first-party scriptlets on the grounds they "could be executed with parameters."** That is the empirical ceiling on how clever you are allowed to be. Ship boring code, bundle everything, and hold a hard **zero-outbound-network-request invariant** enforced by a bundle-scanning test. That invariant also makes the 2026-08-01 Limited Use privacy disclosure trivially defensible.

### Architecture Approach

Four processes sharing exactly one durable medium (`chrome.storage.local`) and one volatile medium (the page DOM). Nothing else crosses the boundaries. The service worker is deliberately a *peripheral*: it owns only DNR ruleset toggling and the badge, and if the badge is dropped it runs only on install, on startup, and on settings change — exactly the profile MV3 is designed for.

**Major components:**

1. **ISOLATED-world content controller (v1)** — `run_at: "document_start"`, `all_frames: false`. Detects ad state, mutes and seeks, clicks skip, dismisses the enforcement dialog, owns the selector registry, mirrors settings.
2. **`core/` — pure, no `chrome.*`, no DOM** — the `decide(state, signal)` state machine, settings schema, message types, health model. This is the 100% unit-test target and it satisfies PROJECT.md's unit-test requirement on day one.
3. **Selector registry** — the only place a YouTube selector string may appear. Ordered candidate lists, criticality tiers (`critical` / `degraded`), `lastVerified` dates, and a `resolve()` that records which fallback index matched so the popup can report *which* selector died. Protected by an ESLint `no-restricted-syntax` rule (without it the registry decays within a month) and used to **generate `hide-ads.css` at build time** so the CSS and TS selectors cannot drift.
4. **Service worker** — all listeners registered synchronously on the first pass, no module-scope mutable state, idempotent `onInstalled`/`onStartup`.
5. **Popup** — reads and writes `chrome.storage.local` directly; never asks the service worker for data.
6. **Two DNR static rulesets** — `third-party.json` (enabled) and `youtube-endpoints.json` (disabled, user-toggleable) per C1.
7. **MAIN-world interceptor (v2)** — manifest-declared `world: "MAIN"`, `run_at: "document_start"`, single self-contained IIFE, zero `chrome.*` access.

**Key patterns:** pure decision core with a thin effectful shell · selector registry with attributed degradation · **fail-open interception** (any throw, any unexpected shape, any failed post-prune validation returns the *original* value — an ad always beats a broken player) · storage as the bus with the SW as a peripheral · two rulesets, one risky and off by default.

**The v1/v2 relationship — the finding most likely to be mis-modelled in a roadmap.** ARCHITECTURE, verbatim: *"v2 does not replace v1, it starves it."* When interception works the ad metadata never reaches the player, so `ad-showing` never appears and the v1 detector idles at zero cost. When interception fails — a schema change, SSAI, a locked global that beat the hook — v1 catches the ad with a visible frame. They compose as primary/fallback with **no coordination code**, provided v1 is never disabled when v2 ships. FEATURES words it as v2 "supersedes" v1 but reaches the same operational conclusion: *"keep seek-to-end as fallback; do not run both blind — if interception works there is no ad to seek."* **Do not write a phase that deletes or disables v1 when v2 lands.** Removing v1 trades a visible-frame degradation for total failure whenever YouTube renames a field.

Also load-bearing for v2 planning: the MAIN-world entry **must bundle to a single self-contained IIFE** — no code splitting, no shared vendor chunks, no runtime ES `import` (a MAIN-world script cannot import from a `chrome-extension://` URL, and dynamic chunk loading at `document_start` arrives too late anyway). ARCHITECTURE recommends proving this second build entry out in Phase 0 while it is still empty, because discovering it later forces a painful refactor. And `main-world/` needs its own `tsconfig` **excluding `@types/chrome`**, which turns a runtime `chrome is not defined` into a build error.

### Critical Pitfalls

Beyond the corrections above, these are the highest-severity items:

1. **False-positive seek on the real video — the worst possible failure.** The prototype treats `ad-showing || ad-interrupting` as "seek to end." If either class ever appears without an ad in the `<video>`, **you seek the user's actual video to its end.** Guard the seek: require a short duration (ads are <= ~90s), require positive ad evidence, and require the duration to differ from the recorded content duration. PITFALLS: *"arguably the single most important safety requirement in the project."* [INFERENCE on likelihood; the impact is not in doubt.]
2. **Skip logic that is not a pure function.** Tier 1 unit tests become impossible and the "core logic is unit tested" requirement cannot be met without a rewrite. Rated *"the strongest architectural constraint in this document."* Non-negotiable, and it must be true from the first line of Skip Core.
3. **`duration` is `NaN`, `Infinity`, or stale exactly when you need it.** Ad metadata loads *after* `ad-showing` flips, so there is a window where you know it is an ad and cannot seek. Drive the seek off `durationchange`/`loadedmetadata`, not only the 300 ms tick — this is what actually meets the <= 300 ms budget. Seek to `duration - 0.1`, not exactly `duration` (LOW confidence, community convention). Bail entirely on live streams.
4. **`playbackRate` clobbering.** The prototype's restore is gated on `playbackRate === 16`; YouTube's player resets the rate on media transitions, so that guard goes false and **the user's 1.5x is never restored** — silent and permanent-feeling. Capture on the rising edge only; restore unconditionally on the falling edge; restore on teardown. Better: make the 16x fallback conditional on "seek failed" so it leaves the happy path entirely, which deletes the whole risk class.
5. **Extension context invalidation leaves a zombie content script.** After every extension reload or auto-update, the already-injected script keeps its interval and observer running with the *previous* version's logic — two generations fighting over one `<video>`. Detect with `chrome.runtime?.id` inside a try/catch (MEDIUM — community pattern, not a documented guarantee) and run a `teardown()` that clears the interval, disconnects the observer, aborts an `AbortController`, **and un-mutes and resets the rate.** Otherwise the user is left with a silent 16x video and no idea why.
6. **`MutationObserver(document.documentElement, {subtree: true, attributes: true})` with no coalescing** — the prototype's design, plus a 300 ms interval, plus `all_frames: true`. YouTube's Polymer app churns the DOM constantly; the callback fires hundreds of times per second, each running eight `querySelectorAll` calls over the whole document. Scope the observer to `#movie_player` with `attributeFilter: ['class']`, coalesce into one `requestAnimationFrame`, back the poll off to 1 s. [INFERENCE — code read, not profiled.]
7. **`chrome.storage` read-modify-write races and service-worker state loss.** The Storage API *"wasn't designed to be ACID compliant and doesn't support transactions."* One writer per key; separate keys rather than a single `settings` blob; guard `onChanged` handlers against self-triggered loops (the prototype has one that terminates only by accident); `return true` from `onMessage` and respond after the await.
8. **Content script gated behind an async storage read at `document_start`** — the prototype installs its observer only inside the storage callback, throwing away the entire timing advantage of `document_start` and plausibly losing the cold-load pre-roll, which is the single most important case. Install synchronously with defaults, apply real settings when storage resolves.

### Testing Strategy (three tiers, and one hard prerequisite)

PITFALLS is unambiguous that a real-YouTube E2E must never be a merge gate — *"YouTube does not reliably serve ads to fresh automated profiles … a passing test and a broken extension are indistinguishable."*

- **Tier 1 — pure unit tests, the bulk and where the rigor belongs.** `decide(prev, snapshot) -> [State, Action[]]` over a `PlayerSnapshot` (`adShowing`, `currentTime`, `duration`, `playbackRate`, `muted`, `isLive`, `videoIdentity`). Every Part-4 pitfall becomes a fast deterministic case. **Prerequisite: this only works if Skip Core is designed as a pure function from day one — retrofitting means rewriting.**
- **Tier 2 — fixtured local DOM harness, "the missing middle, and the highest-leverage thing to build."** A local static page with a real `<video>` playing a local sample, a `#movie_player` whose class you flip, the skip-button and enforcement-dialog DOM. Runs the *real* content script against *real* seek semantics, deterministically, offline, headless, in under a second. Fixture refresh doubles as the selector-drift early-warning system.
- **Tier 3 — exactly one real-YouTube smoke test**, headed, tagged `@smoke`, nightly, **excluded from the merge gate by configuration rather than convention**, `retries: 2`, with a committed pre-warmed user-data-dir (consent accepted, some history) which materially improves both ad-serving rate and bot-detection profile. Assert only: the extension loads, the SW is reachable, no uncaught extension errors, `currentTime` advances, the extension reports "player detected." **Do not assert "an ad was skipped."** And do not reach for stealth plugins — that is a losing arms race and it puts a real Google account in an adversarial posture.

---

## Implications for Roadmap

Phases below merge ARCHITECTURE's dependency-justified build order (steps 0-12) with PITFALLS' phase vocabulary and its "submit early, submit small" argument. They group into three milestones: **v1 core (1-6)**, **v1 polish (7-9)**, **v2 (10)**.

### Phase 1: Build skeleton and packaging spine
**Rationale:** Nothing can be observed until something loads in Chrome, and four separate pitfall classes are only preventable at the pipeline level — they are not retrofittable.
**Delivers:** CRXJS + Vite + TS 6.0.3 building to a loadable unpacked extension; `manifest.config.ts` as the typed single source of truth; **two build targets** (`store` / `local`) so `key` and debug permissions can never leak into the store zip; the ruleset authored as TS and emitted to JSON; `scripts/verify-dist.mjs`; a permission lint cross-referencing declared permissions against actual `chrome.*` usage; a bundle scan asserting **zero** `fetch`/`XHR`/`sendBeacon`/`WebSocket`; the zip artifact.
**Also delivers, deliberately empty:** the second **MAIN-world IIFE build entry**, proven to bundle with no chunking. Discovering that constraint in Phase 10 forces a refactor.
**Uses:** CRXJS 2.7.1, Vite 8.2.1 (pinned), TypeScript 6.0.3, ESLint 10.8.1 flat config with `strictTypeChecked`, `vite-plugin-zip-pack`.
**Avoids:** excess permissions; `youtube-nocookie.com`; remotely hosted code; the zero-network privacy invariant; store/local build divergence.
**Also settles here:** minimum permission set is exactly `["storage", "declarativeNetRequest"]` plus `host_permissions: ["*://*.youtube.com/*"]`. No `tabs`. No `scripting`. No `declarativeNetRequestFeedback` in the store build.

### Phase 2: Pure decision core
**Rationale:** ARCHITECTURE flags this as the non-obvious ordering call — the temptation is to get an ad skipping in the browser on day one and extract the logic later. *"It never gets extracted, and the unit-test requirement then has nothing pure to bite on."* Writing `core/` first also prevents three components inventing three ad-hoc state representations.
**Delivers:** the `decide()` state machine, settings schema with defaults and migrations, discriminated-union message types, the selector-health model — all with zero DOM and zero `chrome.*` imports. Tier 1 unit tests covering `NaN` duration, `Infinity` duration, ad pods (`currentTime` resets while `adShowing` stays true), element swap mid-ad, user mutes during ad, user rate 1.5x, Premium (never `adShowing`), teardown mid-ad, and **`adShowing` true with a 3600 s duration -> no seek**.
**Addresses:** "Core ad-decision logic is unit tested" — satisfied on day one, in milliseconds, never flaky.
**Avoids:** pitfall #2, the strongest architectural constraint in the research.

### Phase 3: Selector registry, resolver, and the fixtured DOM harness
**Rationale:** Every DOM-touching component below imports from the registry; adding it retroactively means rewriting them all. And the Tier 2 harness built here is what makes Phases 4-8 testable at all.
**Delivers:** `content/selectors/registry.ts` with candidate lists, criticality tiers and `lastVerified`; `resolve()` with fallback walk and health attribution; the ESLint rule banning selector literals outside that directory; saved real-YouTube DOM fixtures; and the **Tier 2 harness**.
**Avoids:** selector fragility, the #1 predicted failure. The fixture-refresh job doubles as the early-warning system for selector drift.

### Phase 4: Skip Core — ISOLATED content script
**Rationale:** First point where the core value is demonstrable. Everything before it is scaffolding.
**Delivers:** the layered detector (scoped `MutationObserver` on `#movie_player` with `attributeFilter: ['class']` as primary, `<video>` media events for pod boundaries, `yt-navigate-finish` as re-attach trigger, a 1 s poll as safety net only) feeding one edge-triggered state machine; mute-before-seek; the seek with its sanity guard; conditional 16x fallback; skip-button click as a redundant path; the `teardown()` contract with `AbortController` and context-liveness checking.
**Addresses:** every table-stakes feature except the toggle.
**Avoids:** pitfalls #1, #3, #4, #5, #6, #8. This phase carries the highest concentration of failure modes in the project — budget accordingly.

### Phase 5: Settings, popup, service worker
**Rationale:** The SW reacts to settings, so the settings shape must exist first. Deliberately last among the extension contexts because it does the least.
**Delivers:** `chrome.storage.local` as the bus with one writer per key and separate keys per setting; popup reading and writing storage directly; the on/off toggle with full revert; the SW with all listeners registered synchronously and no module-scope mutable state.
**Implements:** "storage as the bus, service worker as a peripheral."
**Avoids:** storage races; SW state loss; toggles that require a reload.

### Phase 6: First store submission + GitHub zip release
**Rationale:** **The phase most likely to be placed wrongly.** A rejected update leaves a live listing completely untouched (HIGH), so the cost of every future rejection drops to zero the moment a listing exists. Publish a minimal, obviously-compliant v1 here rather than at the end.
**Delivers:** the one-sentence purpose statement — *"Removes advertising from the YouTube watch page"* — used identically in the manifest description, store listing, README and privacy policy; a privacy policy at a working public URL (reviewers click it, in incognito); permission justifications written one sentence per permission *before* submitting; the store zip with `key` stripped; the GitHub release **zip plus Load-unpacked instructions executed by a second person on a clean profile** (C4); a name and icon with no YouTube wordmark, logo, or red-play-button motif.
**Avoids:** single-purpose description drift; privacy disclosure under the 2026-08-01 Limited Use rules; the `.crx` trap; trademark exposure (renaming a live listing is friction).

### Phase 7: Network and cosmetic layers
**Rationale:** Deliberately *after* first publish, because this is where C1's detection-risk decision gets made and it benefits from being an isolated, bisectable change against a working baseline.
**Delivers:** the two-ruleset split (`third-party.json` enabled, `youtube-endpoints.json` disabled behind its own toggle); `hide-ads.css` **generated from the selector registry**; the CSS audit removing `.ytp-paid-content-overlay` (C3), the music.youtube selectors, and the survey-answer click target; the click pass gated to ad breaks only; a `testMatchOutcome` test per rule with positive and negative cases, **including a permanent "must not match `googlevideo.com`" assertion**.
**Runs:** the three-profile A/B measuring enforcement-dialog frequency (C1). This is an experiment with a schedule, not a task with a completion criterion — plan it as such.
**Avoids:** DNR rules that silently never fire (there is no error for "matched nothing"); CSS hiding player chrome (never blanket-hide `.ytp-` — that is the player's own control namespace); clicking things that submit data.

### Phase 8: Enforcement-dialog handling
**Rationale:** Needs selectors, the action framework, and its own setting — and wants Phase 7 finished so you can bisect whether request blocking is what summons the dialog in the first place.
**Delivers:** dismissal behind its **own** toggle, wired to its own storage key (fixing the prototype's `hideStatic` mis-wiring); a local in-memory count of dialog appearances so you can tell whether avoidance is working.
**Carries an unresolved decision:** default-on (FEATURES) vs default-off (PITFALLS). See C6.
**Carries a kill criterion:** `RemoveAdblockThing` — the best-known dismissal-first userscript — was archived 2024-12-24 with the author's own account of an unsustainable arms race against a project YouTube had targeted by name. PITFALLS' recommendation: *if the dialog handler needs fixing more than once a month, turn the feature off rather than maintaining it.*

### Phase 9: Selector health diagnostics + Tier 3 smoke test
**Rationale:** Deliberately late, but do not cut it — the health panel is what makes Phase 3's investment pay off, and FEATURES rates it the project's strongest differentiator.
**Delivers:** the popup health panel (`player: ok` · `skipButton: fallback since Tue` · `overlayAd: missing since 2026-08-11`); the single non-gating real-YouTube smoke test described under Testing Strategy.
**Avoids:** the E2E-as-gate trap.

### Phase 10 (v2 milestone): MAIN-world player-response interception
**Rationale:** Genuinely independent of Phases 3, 4, 7, 8 — it touches no DOM and no selectors. That lack of dependency is exactly what makes it a clean milestone boundary rather than a stretch goal. It should still not come first: v1 delivers the core value with a technique that is far easier to debug, and shipping it establishes the pipeline, settings model and test harness that v2 reuses.
**Delivers, in this internal order:** pure `prune()` + `validate()` first (fully unit-testable, no browser); then the `ytInitialPlayerResponse` `defineProperty` trap (cold load, easiest to verify); then `fetch`; then XHR; then the `Function.prototype.toString` cloak.
**Both delivery paths are mandatory.** `ytInitialPlayerResponse` covers only the first page load; `POST /youtubei/v1/player` covers every SPA navigation. Shipping one without the other produces "ads only appear after I click a related video," which reads to users as total failure.
**Hard requirements carried from research:** a **structured prune** (parse, delete the three known keys, re-serialise), never a greedy regex — even uBO's non-greedy version is anchored on a following known key because truncated JSON produces a dead player that looks like a YouTube outage. Then **validate**: if `streamingData` and `playabilityStatus` are not both intact, discard the pruned object and return the original. That single check converts an entire class of catastrophic bug into a benign one. Leave `adBreakHeartbeatParams` alone — it is present even with zero ads.
**Also:** solve the bootstrap race with a synchronous page-`localStorage` settings mirror written by the ISOLATED script; keep the MAIN-to-ISOLATED `CustomEvent` channel strictly non-load-bearing (telemetry only, never control).
**Does not delete v1.** See the "starves, not replaces" finding above.

### Phase Ordering Rationale

- **`core/` before the content script (Phase 2 before Phase 4)** is the dependency that will feel wrong and is right. Both ARCHITECTURE and PITFALLS make the same argument independently: extract-later never happens, and the unit-test requirement is not retrofittable.
- **The registry before anything that touches the DOM (Phase 3 before Phase 4)** — retrofitting means rewriting every consumer.
- **First publish before the feature set is complete (Phase 6 before 7-9)** inverts instinct and is directly justified by the HIGH-confidence finding that a rejected update leaves the live listing untouched. It also means Phases 7-9 ship as small, individually-reviewable diffs, which review faster and localise any rejection.
- **Network/cosmetic after first publish (Phase 7)** keeps the C1 detection-risk change isolated and measurable against a known-good baseline, and keeps the first submission's rule surface minimal.
- **Enforcement dialog after the DNR split (Phase 8 after 7)** so avoidance is exhausted before dismissal is attempted, and so the A/B can attribute dialog appearances.
- **v2 last (Phase 10)** despite having no dependency on 3/4/7/8 — the independence is the point of the boundary, not a reason to reorder.
- **The MAIN-world IIFE entry is proven in Phase 1**, nine phases before it is used, purely because the bundling constraint is discovered painfully otherwise.

### Research Flags

Phases likely needing `/gsd:research-phase` during planning:

- **Phase 1** — the CRXJS docs site is partially 404 (`/getting-started`, `/guide`, `/docs`, `/guide/content-scripts` all dead, `sitemap.xml` empty), so several behaviours were inferred from the shipped `.d.ts`. Vite 8 support is brand new with two open issues, and CRXJS removed a Windows CI lint job in June 2026. STACK explicitly budgets *"an afternoon of empirical spiking."*
- **Phase 6** — the 2026-08-01 Limited Use enforcement was twelve days old at research time with no case reports; reviewers will apply it aggressively and inconsistently for months. Sources also contradict each other on CWS behaviour for a `key` field on non-first uploads. Store posture on `world: "MAIN"` and on the `declarativeNetRequest` permission warning had no authoritative source at all.
- **Phase 8** — no official documentation of the enforcement dialog exists, rollout is staged per account, region and cohort, and detection scripts are reported to rotate multiple times per day. Any single observation is one sample.
- **Phase 10** — the largest cluster of open technical questions: which transport the desktop client actually uses, whether `Response.prototype.json()` routes through the patchable `JSON.parse`, what an ad-bearing player response actually looks like, whether the "locker script" A/B is active for this browser, and whether `world: "MAIN"` really is immune to YouTube's Trusted Types CSP.

Phases with standard patterns (skip research-phase):

- **Phase 2** — pure TypeScript, no external surface. Vitest + fake-browser setup is documented and verified.
- **Phase 5** — MV3 storage areas, quotas, access levels, and service-worker lifecycle timings are all HIGH-confidence from official Chrome documentation.
- **Phase 7** — the `declarativeNetRequest` API reference is complete and HIGH confidence. *The A/B experiment is empirical measurement, not research — it cannot be resolved by reading.*
- **Phase 9** — the Playwright MV3 extension recipe is quoted verbatim from Playwright's own docs source and is current.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | **HIGH** on versions, **MEDIUM** on the build-tool call | Every version read from the live npm registry 2026-08-13; maintenance claims backed by GitHub commit-activity API; type signatures quoted from downloaded tarballs. The CRXJS-over-WXT recommendation is self-rated MEDIUM and rests on interpreting PROJECT.md's learning goal — tiebreaker documented |
| Features | **MEDIUM-HIGH** | HIGH on MV3 policy mechanics and on uBO's published filter technique (primary sources, filter list retrieved same-day); MEDIUM on YouTube's current enforcement behaviour (fast-moving, staged, undocumented); LOW on anything server-side. Search results for this domain are heavily polluted with AI-generated SEO content and the researcher named and rejected seven such domains, including one asserting a fabricated "uBlock Origin 2026 Dynamic Filtering Mode" |
| Architecture | **HIGH** on the MV3 platform, **MEDIUM** on YouTube internals, **LOW** on the private player API | Chrome docs + MDN BCD + live verification (three CSP headers captured by `curl`, watch page fetched and byte offsets measured, InnerTube POST executed, uBO source read directly). YouTube internals are undocumented and change without notice; `onAdStart` specifically was *not* corroborated |
| Pitfalls | **MEDIUM-HIGH** | HIGH on store policy and MV3 platform behaviour (official docs, verified same-day); MEDIUM-LOW on YouTube detection heuristics — no official docs exist, all sources are inferring, and the surface changes weekly. Every claim in that document carries an explicit HIGH/MEDIUM/LOW/[INFERENCE] tag; prototype defects were identified by reading code, not by running it, and are marked accordingly |

**Overall confidence:** MEDIUM-HIGH. The platform layer (what Chrome permits, how MV3 behaves, what store policy says) is solid and verifiable. The adversary layer (what YouTube detects, when it escalates, how widely SSAI is deployed) is inference on top of vendor blogs and community reports, and should be treated as hypotheses to test rather than facts to design around.

### Gaps to Address

Consolidated from all four researchers' open-questions sections, ordered by impact on the plan.

1. **Actual SSAI deployment on YouTube desktop web in 2026.** *"The single biggest unknown affecting whether the project's core strategy works at all."* Under full SSAI there is no metadata field to strip and `currentTime = duration` would skip the real video — **neither v1 nor v2 survives.** No source gives a current rollout percentage. Cheaply answerable by direct observation; do it before committing to the architecture, and write the trigger into a risk register: *"if `ad-showing` stops appearing, this is a re-plan, not a patch."*
2. **Whether blocking `/api/stats/ads` and `/youtubei/v1/player/ad_break` actually increases enforcement-dialog frequency.** Reasoning says yes; no measurement exists (C1, [INFERENCE]). Resolved by the three-profile A/B in Phase 7. Until then, default the risky ruleset off.
3. **Whether YouTube's consumer player applies GAM DAI "snapback"** to client-side seeks through an ad segment. Snapback exists as a documented Google Ad Manager feature (HIGH); its use on youtube.com is UNVERIFIED. Watch for the signature symptom — the ad restarting immediately after your seek. That is a stop-and-re-plan signal, not an iterate signal.
4. **Does the seek approach with a pared-back ruleset actually avoid the dialog over a week of normal use?** No public data exists; enforcement is staged per account. Same experiment as #2.
5. **Does `world: "MAIN"` survive YouTube's Trusted Types CSP** where `<script>`-element injection does not? MEDIUM confidence yes, and it determines whether v2 is viable as designed. Cheap to test in the Phase 10 spike.
6. **v2 mechanics cluster:** which transport (`fetch` / XHR / both) the desktop client uses for `/youtubei/v1/player`; whether `Response.prototype.json()` routes through the patchable `JSON.parse` (MEDIUM-HIGH that it does not); the actual shape of `adPlacements[]` / `playerAds[]` / `adSlots[]` in an ad-bearing response (a logged-out `curl` returns none — capture one from a real session **before** writing `prune()`, so `validate()` is written against reality); whether the "locker script" A/B is active for this browser. All four are minutes of DevTools work at the start of Phase 10.
7. **CRXJS + Vite 8 in anger, on Windows.** Two open Vite-8 issues, a removed Windows CI lint job, and partially inaccessible docs. Validate `npm run dev` with HMR on a real YouTube page before committing Phase 1.
8. **`declarativeNetRequest` has no unit-test fake.** `@webext-core/fake-browser` does not implement it, so the network layer is E2E-only. Decide early: unit-test the ruleset *data* (unique ascending IDs, no rule matching `googlevideo.com`) and assert behaviour via `testMatchOutcome` inside a Playwright `serviceWorker.evaluate()`. Note the feedback APIs are unpacked-only in Chrome, so production installs cannot be diagnosed remotely.
9. **Whether `run_at: "document_start"` is early enough** for the ~300 ms budget given CRXJS's dev-mode loader shim adds an indirection. Untested. A v1 core-value risk that the build tool touches; measure in Phase 4.
10. **`minimum_chrome_version`.** STACK suggested `"116"` as a conservative dNR-safe floor but did not verify the minimum for every API used; ARCHITECTURE requires `"111"` for `world: "MAIN"`. Pin deliberately during implementation.
11. **Exact CWS behaviour for a `key` field on a non-first upload.** Sources contradict. Sidestepped by the "omit from store builds" rule.
12. **How the 2026-08-01 Limited Use enforcement is applied in practice.** Twelve days old at research time; no case reports. Hold the zero-network invariant and the answer stays trivially defensible.
13. **Whether load-unpacked extensions are auto-disabled more aggressively in Chrome 149+.** One secondary source with version specifics, uncorroborated against Chromium release notes. Verify before writing the GitHub install instructions.
14. **Whether a 2025-2026 DMCA wave against YouTube-adblock GitHub repos occurred.** One passing assertion, no primary evidence found. **Treat as unsubstantiated.** The documented case is youtube-dl (2020, RIAA section 1201), which GitHub reinstated.

---

## Sources

Full source lists with per-claim attribution live in the four research documents. Aggregated here by tier.

### Primary (HIGH confidence)

- **Chrome extension platform docs** — [service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [manifest content_scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts), [chrome.declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest), [chrome.storage](https://developer.chrome.com/docs/extensions/reference/api/storage), [chrome.scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), [chrome.runtime](https://developer.chrome.com/docs/extensions/reference/api/runtime), [manifest key](https://developer.chrome.com/docs/extensions/reference/manifest/key), [browser namespace](https://developer.chrome.com/docs/extensions/develop/concepts/browser-namespace)
- **Chrome Web Store policy** — [program policies](https://developer.chrome.com/docs/webstore/program-policies/policies), [Ads policy](https://developer.chrome.com/docs/webstore/program-policies/ads) (C5), [MV3 additional requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements), [remote hosted code](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code), [review process](https://developer.chrome.com/docs/webstore/review-process) (rejected-update-does-not-affect-listing), [troubleshooting / violation codes](https://developer.chrome.com/docs/webstore/troubleshooting), [CWS policy updates 2026](https://developer.chrome.com/blog/cws-policy-updates-2026), [distribution setup](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution), [install-extensions / CRX restrictions](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions) (C4), [Windows enterprise policy](https://support.google.com/chrome/a/answer/7532015), [MV2 deprecation timeline](https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline)
- **YouTube Help** — [advertising formats](https://support.google.com/youtube/answer/2467968) (ad pods, durations, **overlay-ad discontinuation 2023-04-06** — C2), [paid product placements](https://support.google.com/youtube/answer/10588440) (C3)
- **Live verification, 2026-08-13** — npm registry and downloads APIs (all versions, publish dates, peer deps, engines); GitHub REST API (archived flags, `stats/participation`); tarballs of `@types/chrome@0.2.5`, `chrome-types@0.1.439`, `@crxjs/vite-plugin@2.7.1`; `curl -I` on the watch page (three CSP headers incl. `require-trusted-types-for` and `strict-dynamic`); full watch-page fetch with `ytInitialPlayerResponse` parse and script-tag byte offsets; direct `POST /youtubei/v1/player`; [uBO filters.min.txt](https://ublockorigin.github.io/uAssetsCDN/filters/filters.min.txt) and [EasyList](https://easylist.to/easylist/easylist.txt) grepped for youtube-scoped `/pagead/`, `/api/stats/ads`, `/ptracking`, `/player/ad_break` — **all absent** (C1)
- **uBlock Origin source, master, read directly** — [scriptlets.js](https://github.com/gorhill/uBlock/blob/master/src/js/resources/scriptlets.js), [proxy-apply.js](https://github.com/gorhill/uBlock/blob/master/src/js/resources/proxy-apply.js), [json-prune.js](https://github.com/gorhill/uBlock/blob/master/src/js/resources/json-prune.js), [set-constant.js](https://github.com/gorhill/uBlock/blob/master/src/js/resources/set-constant.js); [uAssets filters.txt](https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt); [uBOL FAQ](https://github.com/uBlockOrigin/uBOL-home/wiki/Frequently-asked-questions-(FAQ))
- **Tooling docs** — [Playwright Chrome extensions](https://playwright.dev/docs/chrome-extensions) (recipe quoted verbatim from docs source), [typescript-eslint getting-started and typed-linting](https://typescript-eslint.io/getting-started/), [MDN browser-compat-data content_scripts](https://github.com/mdn/browser-compat-data/blob/main/webextensions/manifest/content_scripts.json) (`world`: Chrome 111), [SchemaStore chrome-manifest](https://www.schemastore.org/chrome-manifest.json), [chromiumdash](https://chromiumdash.appspot.com) (Stable 152.0.7977.42)
- **Legal** — [BGH / Axel Springer v. Eyeo analysis](https://www.insidetechlaw.com/blog/2025/08/german-federal-court-refers-ad-blocker-case-back-to-hamburg-higher-regional-court), [heise](https://www.heise.de/en/news/Copyright-Springer-vs-Adblock-Plus-enters-another-round-10505898.html), [EFF on youtube-dl reinstatement](https://www.eff.org/deeplinks/2020/11/github-reinstates-youtube-dl-after-riaas-abuse-dmca)

### Secondary (MEDIUM confidence)

- **AdGuard engineering blog** (HIGH on their own experience) — [the five CWS rejections](https://adguard.com/en/blog/review-issues-in-chrome-web-store.html), [MV3 release](https://adguard.com/en/blog/adguard-browser-extension-mv3-release.html), [server-side ad insertion](https://adguard.com/en/blog/youtube-server-side-ad-insertion.html), [Feb 2026 comments/descriptions suppression](https://adguard.com/en/blog/youtube-missing-comments-descriptions.html)
- **RemoveAdblockThing** — [archived 2024-12-24](https://github.com/TheRealJoelmatic/RemoveAdblockThing), author's own post-mortem, read directly
- **Named tech press** — [9to5Google (2026-02-16)](https://9to5google.com/2026/02/16/youtube-ad-blocker-comments-descriptions/), [PPC Land on the skip button](https://ppc.land/youtube-clarifies-changes-to-ad-skip-button-functionality/), BleepingComputer (enforcement escalation, SSAI), [gHacks on Ad Speedup](https://www.ghacks.net/2023/12/03/ad-speedup-mute-skip-and-fast-forward-ads-on-youtube/)
- **chromium-extensions Google Group** — [registerContentScripts ordering has no guarantee](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/xFqeapnCJYI), [isolated-world CSP exemption](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/kZkpKcCNawI), concurrent storage updates, `key` field threads; Chrome 137/139 flag-removal PSAs
- [Plasmo — CRX_REQUIRED_PROOF_MISSING](https://www.plasmo.com/blog/posts/crx-required-proof-missing), [Jane Street — finding the missing proof](https://blog.janestreet.com/chrome-extensions-finding-the-missing-proof/), [webext-core fake-browser docs](https://webext-core.aklinker1.io/fake-browser/), [WXT manifest and entrypoints docs](https://wxt.dev/guide/essentials/config/manifest.html)

### Tertiary (LOW confidence — orientation only, not load-bearing)

- [Hacker News: how does YouTube detect adblock](https://news.ycombinator.com/item?id=38210713) — detection-mechanism theories, corroborative only
- [iter.ca — YouTube's anti-adblock measures](https://iter.ca/post/yt-adblock/) (2025-06-20) — the "locker script"; vendor-unverifiable
- [YouTube internal player API gist](https://gist.github.com/Araxeus/fc574d0f31ba71d62215c0873a7b048e) — `getAdState` / `onAdEnd`; `onAdStart` **not** corroborated
- [qaskills.sh Playwright MV3 guide](https://qaskills.sh/blog/playwright-chrome-extension-testing-manifest-v3-2026) — single source for SW-suspension-in-Playwright behaviour
- **Explicitly rejected as fabricated or unreliable:** superchargebrowser.com, getblockify.com, shop.bottegadelsarto.com, top5soft.com, alibaba.com/product-insights, growthscribe.com, whoerip.com, and framework-comparison blogs whose maintenance claims were contradicted by same-day registry and GitHub API data

### Local artifacts read

`.planning/PROJECT.md`; the plain-JS prototype at the repo root (`manifest.json`, `rules.json`, `content.js`, `background.js`, `hide-ads.css`, `popup.*`). Prototype defects cited above were found by reading code, not by executing it, and are marked [INFERENCE] where behaviour was not observed.

---
*Research completed: 2026-08-13*
*Ready for roadmap: yes*
