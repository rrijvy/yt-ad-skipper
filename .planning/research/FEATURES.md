# Feature Research

**Domain:** YouTube-specific ad blocking / ad skipping browser extension (Chrome MV3, desktop watch page)
**Researched:** 2026-08-13
**Confidence:** MEDIUM-HIGH overall — HIGH on MV3 policy mechanics and on uBO's published filter technique (primary sources), MEDIUM on YouTube's current enforcement behaviour (fast-moving, staged rollouts, no official documentation), LOW on any claim about what YouTube does *server-side*.

> **Source hygiene warning for anyone re-running this research.** Search results for "YouTube adblock 2026" are heavily polluted with AI-generated SEO content (`superchargebrowser.com`, `getblockify.com`, `shop.bottegadelsarto.com`, `alibaba.com/product-insights`, `top5soft.com`). Several of those pages assert confident-sounding technical detail that does not appear in any primary source — e.g. a claimed "uBlock Origin 2026 Dynamic Filtering Mode that hooks `yt.player.Application`" (no such feature exists in the uBO repo; **treat as fabricated**). Everything below is sourced to primary material (Google/Chrome docs, uBlockOrigin repos, AdGuard engineering blog) or to named tech press, and is labelled where it is not.

---

## Part 1: The Ad Surface — What Actually Appears on the Desktop Watch Page

This is the load-bearing inventory. Every feature decision downstream depends on getting this right.

### 1a. In-player video ads (the core value)

All in-stream ads share one mechanic: **the same `<video class="html5-main-video">` element swaps its media source to the ad**, and `#movie_player` gains the `ad-showing` class (plus `ad-interrupting` during the transition). There is no separate ad `<video>`, no ad iframe, and no ad-only host to block. This is why request blocking cannot work and why `PROJECT.md`'s seek-based layer 3 is the correct call.

| Ad type | Duration | User experience | What the extension must do | Complexity |
|---|---|---|---|---|
| **Skippable in-stream (pre-roll)** | Any length; Skip button unlocks at 5s | Ad plays, progress bar at bottom, "Skip" appears at 5s | Either seek `currentTime → duration`, or click the skip button once it exists. Seeking is strictly better: it fires at t≈0 instead of t≈5s | LOW |
| **Non-skippable in-stream** | 15s or 20s regionally (up to 30s on TV) | Ad plays to completion, no skip control at all | Seek-to-end is the **only** option. No button exists to click | LOW |
| **Bumper** | ≤6s, non-skippable, pre-roll | Very short unskippable spot | Seek-to-end. **This format sets the reaction-time budget** — a 6s bumper is the shortest window, hence `PROJECT.md`'s ~300ms constraint | LOW |
| **Mid-roll** | Same formats as above | Fires during playback, at a creator-placed or auto cue point | Same seek. **Plus** the hard part: restore `playbackRate` and `muted` to pre-ad values, and never write to the *content* video's `currentTime` | MEDIUM |
| **Ad pods (2 back-to-back)** | Two ads; e.g. skippable + bumper | Two ads in a row on videos ≥5 min | Detection must be a **loop, not a one-shot**. The `ad-showing` class may not clear between pod members, or may flicker off and on. Skip logic must re-arm | MEDIUM |
| **Post-roll** | Same formats | Ad after the video ends | Same seek; low user impact (video is already over) | LOW |

**Verified:** ad pods are two back-to-back ads on long-form (≥5 min) videos, in combinations such as two skippable ads or a skippable ad followed by a 6-second bumper — [YouTube Help: advertising formats](https://support.google.com/youtube/answer/2467968).

**Verified:** in October 2024 YouTube redesigned the ad UI, replacing the skip countdown with a progress bar. A YouTube spokesperson confirmed the skip button itself was not removed and still appears at 5s — [PPC Land, 2024-10-13](https://ppc.land/youtube-clarifies-changes-to-ad-skip-button-functionality/). Practical consequence: **do not depend on countdown text or on the button's visual affordance.** Depend on the class, and prefer seeking over clicking.

### 1b. Player-surface overlays (mostly a dead format — important scope correction)

| Surface | Live in 2026? | Notes |
|---|---|---|
| **Overlay banner ads** (`.ytp-ad-overlay-slot`, `.ytp-ad-text-overlay`, `.ytp-ad-image-overlay`) | **No — discontinued** | Google states overlay ads were **discontinued as of April 6, 2023** ([YouTube Help](https://support.google.com/youtube/answer/2467968)). The selectors are cheap to keep as legacy insurance, but this is not a live ad surface |
| **Featured product / product shelf** (`.ytp-featured-product`) | Yes | Creator-side YouTube Shopping product tags, not a Google-sold ad. Commerce clutter, not an interruption |
| **Suggested action chips** (`.ytp-suggested-action`) | Yes | Player-corner prompts (e.g. "Shop now", channel actions). Same category |
| **Paid promotion disclosure** (`.ytp-paid-content-overlay`) | Yes | **Not an ad.** A mandatory 10-second disclosure that the creator was paid, shown at video start ([YouTube Help](https://support.google.com/youtube/answer/10588440)). See anti-features — hiding this is a defect, not a feature |
| **Merch shelf** (`ytd-merch-shelf-renderer`) | Yes, moved | YouTube relocated the merch shelf; it is creator merchandise, not advertising |

> **Flag for requirements.** `PROJECT.md` active requirement *"Overlay/banner ads on the player are removed"* targets a format Google retired in April 2023. The requirement should be re-scoped to the surfaces that are actually live (product shelf, suggested-action chips, companion slot) or dropped from table stakes to cosmetic-nice-to-have. Keeping the old selectors costs nothing; **treating them as an acceptance criterion means testing something that cannot be reproduced.**

### 1c. Non-player watch-page surfaces

| Surface | Selectors seen in the prototype | Live? | Scope call |
|---|---|---|---|
| **Companion ads** | `#player-ads`, `.ytd-companion-slot-renderer` | Yes | Banner served alongside an in-stream ad, beside/below the player. Cosmetic-only, in scope, LOW complexity |
| **Watch-feed ads in the recommendations rail** | `ytd-ad-slot-renderer`, `ytd-compact-promoted-video-renderer`, `ytd-promoted-sparkles-web-renderer`, `ytd-in-feed-ad-layout-renderer` | Yes | See flag below |
| **Engagement-panel ads** | `ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]` | Yes | Cosmetic, in scope, LOW |
| **Masthead** | `#masthead-ad`, `ytd-video-masthead-ad-v3-renderer` | Yes, homepage only | Out of scope, correctly |

> **Flag for requirements.** Google explicitly documents watch-feed ads as appearing *"next to the player on computers"* ([YouTube Help](https://support.google.com/youtube/answer/2467968)). `PROJECT.md` puts "Homepage / search feed ad slots" out of scope — that reasoning is sound, but the **right-hand recommendations rail is part of the watch page**, and the prototype's CSS already hides it. Recommend making this explicit either way rather than leaving it ambiguous: the CSS rules already exist, cost nothing, and their absence would be visible on the exact page the project claims to own.

---

## Part 2: Feature Landscape

### Table Stakes (Users Expect These)

If any of these fails, the user uninstalls. They earn no credit for working; they cost everything when they don't.

| Feature | Why Expected | Complexity | Notes |
|---|---|---|---|
| **Pre-roll and mid-roll never interrupt playback** | This is the entire product | MEDIUM | Seek `currentTime → duration` while `#movie_player.ad-showing`. Already prototyped |
| **Zero audio leak** | An ad you can *hear* is an ad. Worse than a visible frame — audio leak is what users notice and complain about | LOW | Mute **before** the seek, in the same synchronous tick as the ad-class detection. Must not clobber a user's own pre-existing mute — track `mutedByUs` and only restore what you changed. The prototype does this correctly |
| **Full state restoration after every ad** | A "fixed" playbackRate of 16x or a stuck mute after a mid-roll is a worse bug than the ad | MEDIUM | Restore `playbackRate` and `muted`. Capture the user's rate *before* the first ad of a pod, not per-ad, or a pod overwrites the saved value with 16 |
| **Never write to the content video's `currentTime`** | Losing the user's playback position is unforgivable | MEDIUM | Ad-vs-content discrimination must be correct before any seek. A false positive here destroys the session |
| **Correct behaviour across ad pods** | Two ads in a row is a common, documented format | MEDIUM | Loop, not one-shot. Re-arm on every `ad-showing` transition |
| **Seeking, quality, captions, fullscreen, theater, miniplayer all unaffected** | Users blame the extension for any player weirdness | MEDIUM | Never touch the player outside ad state. Cosmetic CSS must not use layout-affecting rules on player containers |
| **Survives SPA navigation without a reload** | YouTube is a single-page app; clicking a related video must Just Work | LOW | `yt-navigate-finish` listener + `MutationObserver`. Both already in the prototype |
| **Inert for YouTube Premium users** | Premium users get no ads; an extension that damages their UI is pure downside | LOW | Behavioural layer is naturally inert (no `ad-showing` ever fires). **The cosmetic CSS layer is not** — it applies unconditionally and will hide product shelves, merch shelves and disclosure overlays for a paying user |
| **Working on-page after YouTube ships DOM changes** | Breakage is guaranteed and periodic, not hypothetical | MEDIUM | Centralised selector module; multiple fallback selectors per target; **fail soft** — a missing selector must never throw or block the other layers |
| **Real on/off toggle that fully reverts** | The universal escape hatch; also the first thing a user tries when YouTube breaks | LOW | Must revert CSS (the `html.ytskip-off` class trick works), restore rate/mute, and stop seeking — without a reload or reinstall. Prototype does this |
| **No page breakage, no console spam, no CPU burn** | Silent tax that users eventually trace back to you | MEDIUM | ⚠️ The prototype's `MutationObserver` watches `document.documentElement` with `subtree:true` + `attributes:true` **plus** a 300ms `setInterval`. On YouTube's DOM that is a meaningful cost. Scope the observer to `#movie_player`, keep the interval only as a re-attach safety net |

### Differentiators (Competitive Advantage)

| Feature | Value Proposition | Complexity | Notes |
|---|---|---|---|
| **MAIN-world player-response interception (the v2 technique)** | The only approach that produces **zero visible ad frames** *and* leaves no detection fingerprint. This is what uBO actually does | HIGH | Detailed in Part 3. This is the single highest-value item on the roadmap after v1 works |
| **Enforcement-dialog handling, on its own toggle** | The dialog is the one failure mode that fully blocks playback. A separate toggle lets the user disable an aggressive behaviour when it starts costing more than it gives | MEDIUM | `PROJECT.md`'s "avoid first, dismiss as fallback, user-toggleable" is the right architecture. See Part 4 |
| **Selector health diagnostics in the popup** | Turns "the extension is broken" into "selector `X` stopped matching on 2026-09-04." Directly attacks the domain's #1 failure mode, and makes bug reports actionable | MEDIUM | Track per-selector last-match timestamp + match count in `chrome.storage`. Surface a red/green list in the popup. **This is the strongest differentiator available to a single-maintainer project** — no mainstream blocker exposes this |
| **Skip counter / time saved** | Cheap dopamine; also doubles as a liveness signal ("0 skips in 3 days" means something broke) | LOW | Needs a debounce — one skip fires the tick loop repeatedly. Prototype already debounces at 3s. Store in `chrome.storage`, not module scope (service worker sleeps) |
| **Verbose debug log mode** | Makes the Playwright E2E harness and post-breakage triage tractable | LOW | Off by default. Gate behind a hidden toggle so normal users never see console output |
| **Deliberately detection-minimising design** | The competitive claim: "does not trip the anti-adblock wall because it never blocks an ad request." Testable, honest, and differentiated from every filter-list blocker | MEDIUM | Requires *removing* things — see the `/api/stats/ads` finding in anti-features |
| **Expedited store-update path for selector fixes** | Chrome offers a fast-track review lane for filter/rule updates; AdGuard now uses it in place of the remote Quick Fixes filter they were forced to drop | LOW | Process, not code. Keep the diff for a selector fix to one file so it qualifies as a trivial update |

### Anti-Features (Deliberately NOT Built)

| Feature | Why Requested | Why Problematic | Alternative |
|---|---|---|---|
| **General web ad blocking** | "Why not block ads everywhere?" | Kills the single-purpose framing at review, demands `<all_urls>` host permission, and puts you in a maintenance war with the entire web. Every extra permission is a rejection surface | Stay `*://*.youtube.com/*`. Tell users to run a general blocker alongside |
| **Tracker / privacy blocking** | Feels like a free adjacent win | Not the single purpose; requires a privacy-policy story you don't need; and on YouTube specifically it is **actively counterproductive** — see the DNR finding below | Drop non-ad telemetry rules entirely |
| **⚠️ Blocking `/api/stats/ads` and `/pagead/` via DNR** *(currently in the prototype's `rules.json`)* | Looks like obvious ad plumbing | **This directly contradicts the project's own detection-avoidance strategy.** `/api/stats/ads` is the ad-playback *reporting* beacon. Missing ad beacons and absent ad requests are exactly the signals YouTube's detection watches for — HN and press reporting consistently describe detection as "notice which requests did not happen" ([HN discussion](https://news.ycombinator.com/item?id=38210713)). You are paying detection risk for zero core-value gain, since in-stream ads are unblockable by URL anyway | Keep DNR rules **only** for third-party display-ad hosts that carry no signal back to YouTube's player (`doubleclick.net`, `googlesyndication.com`). Remove first-party `youtube.com` paths from the ruleset. Verify empirically in the spike |
| **Cosmetic filter-list subscriptions (EasyList etc.)** | "Reuse the community's work" | Requires an interpreter for third-party rule syntax — which is precisely what got AdGuard rejected. Also drags in the whole web again | Ship a hand-curated, hard-coded YouTube selector set |
| **SponsorBlock-style sponsor-segment skipping** | Most-requested adjacent feature by far | Different product; needs a third-party crowdsourced API; adds a network dependency and a privacy-policy obligation; breaks single-purpose framing. Already out of scope in `PROJECT.md` — correctly | Recommend SponsorBlock. It composes fine alongside |
| **Remote filter / selector updates** | "So a break can be fixed in an hour, not a week" | The genuinely hard call. **See the full analysis in Part 5** — the short version is that Chrome's written policy permits remote *data*, but AdGuard was rejected **five times** in practice for exactly this shape of thing | Bundle selectors. Keep the fix diff to one file and use the expedited review lane. Revisit only after the extension has an approval history |
| **Telemetry / usage analytics** | "How else do I know it works?" | Triggers the data-disclosure and privacy-policy regime for zero user benefit, on an extension already facing elevated review scrutiny. Also contradicts the product's implicit promise | Local-only counters in `chrome.storage`. Nothing leaves the machine. Say so in the listing — it's a selling point |
| **Hiding `.ytp-paid-content-overlay`** *(currently in the prototype's CSS)* | It's an overlay on the player, so it looks like an overlay ad | It is **not an ad**. It is the mandated "Includes paid promotion" disclosure telling the viewer the creator was paid ([YouTube Help](https://support.google.com/youtube/answer/10588440)). Suppressing a paid-promotion disclosure is user-hostile, has no ad-blocking value, and is a bad look at review | **Remove this selector.** Ten seconds of honest disclosure is not the enemy |
| **Auto-update from GitHub for the sideloaded build** | Keeps the fallback distribution channel current | An extension that fetches and runs a new bundle from GitHub is textbook remotely-hosted code. Fine for `.crx` released via GitHub as a *manual* download; not fine as an in-extension updater | Ship GitHub releases as manual downloads with clear instructions, exactly as `PROJECT.md` specifies |
| **Blocking `googlevideo.com`** | It's in every ad request | It is also every *video* request. Breaks playback. Already out of scope — the classic naive mistake |
| **Shorts / homepage / `music.youtube.com`** | Completeness | Different DOM, extra permissions, no interruption to prevent. Already out of scope |

---

## Part 3: Reference Implementations — What the Real Ones Actually Do

### uBlock Origin (MV2) — the technique everyone copies

uBO's published YouTube rules ([uAssets `filters.txt`](https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt), verified 2026-08-13) reveal the full technique stack. Verbatim, the live rules are:

```
||youtube.com/youtubei/v1/get_watch?$xhr,1p,replace=/"adPlacements"/"no_ads"/
||youtube.com/youtubei/v1/get_watch?$xhr,1p,replace=/"adSlots"/"no_ads"/

www.youtube.com##+js(trusted-replace-fetch-response, '"adPlacements"', '"no_ads"', player?)
www.youtube.com##+js(trusted-replace-fetch-response, '"adSlots"', '"no_ads"', player?)
www.youtube.com##+js(trusted-replace-xhr-response, /"adPlacements.*?("adSlots"|"adBreakHeartbeatParams")/gms, $1, /\/player(?:\?.+)?$/)

www.youtube.com##+js(set, ytInitialPlayerResponse.playerAds, undefined)
www.youtube.com##+js(set, ytInitialPlayerResponse.adPlacements, undefined)
www.youtube.com##+js(set, ytInitialPlayerResponse.adSlots, undefined)
```

**The mechanism, stated plainly.** YouTube tells the player what ads to run via three JSON keys — `adPlacements`, `adSlots`, `playerAds` — delivered two ways:

1. **First page load:** inlined into `window.ytInitialPlayerResponse` in the HTML.
2. **Every SPA navigation after that:** in the `POST /youtubei/v1/player` JSON response.

uBO strips those keys from both paths **before the player ever reads them**. The player then genuinely believes there are no ads to run. There is no ad to skip, no ad frame to paint, no ad request to block, and — critically — **nothing anomalous for a detection script to observe**. The player's own reported state and its actual behaviour agree.

That last property is why this technique is durable while reactive DOM-level approaches are not. YouTube's detection, as best anyone outside Google can characterise it, keys on **discrepancies**: ad slots that loaded but never played, missing ad-request/beacon traffic, and timing anomalies in the ad-request cycle. Removing the instruction upstream produces no discrepancy.

**What has broken for uBO:**
- YouTube reshapes the player-response payload periodically, invalidating the regex-shaped rules; each reshape is a filter-list emergency. The uBO YouTube megathread ([#30157](https://github.com/uBlockOrigin/uAssets/issues/30157), open since 2025-09-24, **1,291 comments, last active today**) is a permanent standing wound, and [#30158](https://github.com/uBlockOrigin/uAssets/issues/30158) is the separate uBOL-only equivalent.
- **Trusted Types.** YouTube began applying a Trusted Types CSP policy to a subset of users, which breaks the classic `<script>`-element scriptlet injection path. uBO reportedly disabled its server-side-ads filter on Chromium to stop the resulting breakage. *(MEDIUM confidence — surfaced via search summary of a GitHub discussion; I could not load the primary thread. Worth verifying, because the mitigation is architecturally significant — see below.)*
- **uBO MV2 is simply gone on Chrome.** Chrome 138 (July 2025) disabled MV2 for all users on all channels; Chrome 139 removed the `ExtensionManifestV2Availability` enterprise escape hatch; remaining MV2 listings are removed from the store on **2026-08-31** ([Chrome MV2 timeline](https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline), [Google blog](https://blog.google/chromium/manifest-v2-phase-out-begins/)). **The competitive baseline on Chrome in 2026 is MV3-only.**

### uBlock Origin Lite (MV3) — the constrained cousin, and the closest structural analogue to this project

From the [uBOL FAQ](https://github.com/uBlockOrigin/uBOL-home/wiki/Frequently-asked-questions-(FAQ)), verbatim:

> "There are no filter lists proper in uBOL. There are declarative rulesets and scripts which are the results of compiling filter lists when the extension package is generated."

> "uBOL never makes network requests to any remote servers."

Updates ship only "when the extension updates to a new version." uBOL **does** inject scriptlets — it is not purely declarative — but every fix waits on Chrome Web Store review. That is the same constraint this project operates under, and it is why uBOL has a dedicated YouTube complaints megathread of its own.

**Two capabilities uBOL structurally cannot have, and neither can this project:**
- The `replace=` network-filter modifier. Chrome's `declarativeNetRequest` has **no response-body modification action at all** (actions are limited to block / redirect / allow / allowAllRequests / upgradeScheme / modifyHeaders). The `||youtube.com/youtubei/v1/get_watch?$xhr,replace=...` rule above is MV2-only, permanently.
- `trusted-*` scriptlets, which uBO restricts to trusted (built-in) filter sources.

**The consequence for this project's v2 is precise and important:** the only MV3-legal way to reproduce uBO's winning technique is a **bundled MAIN-world content script** that patches `fetch`/`XMLHttpRequest` and installs an accessor on `window.ytInitialPlayerResponse`. That is first-party bundled code, not remote code, and is fully compliant. It also **sidesteps the Trusted Types problem entirely**, because a declarative `world: "MAIN"` content script (Chrome 111+) is injected by the browser rather than by appending a `<script>` element to the page. *(HIGH confidence that MAIN-world content scripts are the right vehicle; MEDIUM confidence on the Trusted Types immunity specifically — validate in the spike, it is cheap to test.)*

### AdGuard — the cautionary tale about remote rules

- Migrated its browser extension to MV3 on **2024-09-24**. Statement: *"With Manifest V3 we cannot update filter rules dynamically because the rules are now built into the extension and are only updated with the whole extension."*
- Built **Quick Fixes** — a small remotely-fetched filter applied through `updateDynamicRules` — specifically to patch breakage without a full review cycle.
- **Chrome rejected the extension five times.** Per AdGuard's own account ([2025-02-03](https://adguard.com/en/blog/review-issues-in-chrome-web-store.html)): rejection 1 for using `<script>` tags to apply rules; rejection 2 for **downloading the Quick Fixes filter from a remote source**; rejections 3–4 after Quick Fixes was removed; rejection 5 for **built-in bundled scriptlets, on the grounds that they "could be executed with parameters."**
- AdGuard's summary of the policy problem: *"the wording is so broad that even ad-blocking rules can fall under these restrictions."*
- Outcome: Quick Fixes dropped, custom filters moved to the `chrome.userScripts` API (which requires a per-extension user toggle since Chrome 138), and rapid fixes now ride Chrome's **expedited review lane** instead of a remote channel.

**Read this as the empirical ceiling on how clever you are allowed to be.** Rejection 5 is the alarming one: bundled, first-party, parameterised scriptlets were flagged. Ship boring code.

### "Ad Speedup" class extensions — the direct competitors, and proof the category is approvable

`Ad Speedup`, `YouTube Ad Fast-forwarder`, `Skip Ads – Adblocker for YouTube`, `YouTube Ad Auto-skipper` are all live on the Chrome Web Store. Their published mechanism is exactly this project's v1: mute the ad, set `playbackRate` to 16, click skip when available, restore afterward ([gHacks review](https://www.ghacks.net/2023/12/03/ad-speedup-mute-skip-and-fast-forward-ads-on-youtube/)).

**Two conclusions:**
1. **A YouTube-specific ad skipper is demonstrably approvable on the Chrome Web Store.** `PROJECT.md` treats rejection as likely; the evidence suggests the risk is real but lower than assumed, provided the extension stays narrowly scoped and avoids remote anything. The GitHub fallback remains correct insurance.
2. **These competitors are the bar, and the bar is low.** They fast-forward at 16x rather than seeking, which means a 20-second ad still shows ~1.25 seconds of visible, animated ad. None of them expose selector diagnostics. Seeking straight to `duration` plus a health-diagnostics popup clears the field.

### `RemoveAdblockThing` — the cautionary tale about dismissal-first strategies

A once-popular userscript targeting the enforcement popup. **Archived 2024-12-24.** The author's own README: *"youtube was aware of this project and actively taking measures against it and then we would find ways around it"* — and, on giving up, *"If you want to block ads on youtube without pop up just use like uBlock origin."* It also required users to disable all other blockers, because conflicts re-triggered the popup or produced black screens.

**Lesson, directly applicable to this project's enforcement-dialog toggle:** a project whose primary strategy is *dismissing the enforcement UI* loses the arms race and burns out its maintainer. A project whose primary strategy is *never being detected* does not have to play. `PROJECT.md`'s ordering — avoid first, dismiss as fallback — is validated by this.

---

## Part 4: The Enforcement Dialog

### What it is and what it does

YouTube renders an interstitial built on the custom element `ytd-enforcement-message-view-model`, wrapped in a `tp-yt-paper-dialog` with a `tp-yt-iron-overlay-backdrop`. Copy reads *"Ad blockers are not allowed on YouTube."* Playback is paused behind it.

Escalation ladder, as it developed publicly:
1. **Mid-2023** — dismissible warning ([BleepingComputer](https://www.bleepingcomputer.com/news/technology/youtube-tests-blocking-videos-unless-you-disable-ad-blockers/)).
2. **Late 2023** — the "three videos" limit: a countdown warning that the player will be blocked after three views, with temporary playback bans for users who repeatedly ignore it.
3. **2024–2025** — escalating waves, each reshaping how ad metadata is packaged in player API responses, invalidating scriptlet-based fixes.
4. **June 2025** — a wave widely described in the filter-maintainer community as the most disruptive to date. *(MEDIUM confidence — corroborated by the sustained volume on uAssets #30157, but I found no primary post-mortem.)*
5. **February 2026** — a genuinely new tactic: **YouTube stopped serving comments and video descriptions to detected ad-block users.** Turning the blocker off restored them. Confirmed by AdGuard and reported independently by [9to5Google (2026-02-16)](https://9to5google.com/2026/02/16/youtube-ad-blocker-comments-descriptions/), [Windows Central](https://www.windowscentral.com/software-apps/youtubes-war-on-ad-blockers-just-got-personal-punishing-users-by-hiding-video-descriptions-and-comments) and [Dexerto](https://www.dexerto.com/youtube/youtube-is-apparently-punishing-ad-blockers-by-hiding-comment-section-3320581/). Rollout was limited/staged.

**Everything about enforcement is staged.** It varies by account, region, browser and cohort. Any single observation — including the author's own daily experience — is one sample. Build the feature so it degrades gracefully rather than assuming a fixed behaviour.

### What triggers it

No official documentation exists. Best available characterisation, triangulated from press reporting and the [HN technical discussion](https://news.ycombinator.com/item?id=38210713):

- **Missing network requests** — ad fetches and ad-playback beacons that should have fired and didn't. *"It's not very hard to see when particular web requests did not happen, or particular JS did not execute."*
- **Response-tampering verification** — YouTube reportedly issues probe requests and checks whether the response was processed as sent, catching blockers that rewrite ad JSON *after* delivery.
- **Timing anomalies** — requesting content segment B immediately after A when a 2-minute ad gap should sit between them is detectable **server-side**, where no extension can reach.
- **High-frequency script rotation** — detection scripts are reported to change multiple times per day, making static countermeasures a treadmill rather than a fix.

### Strategy assessment for this project

| Approach | Durability | Assessment |
|---|---|---|
| **Never generate the signal** (don't block ad requests; alter only local playback) | **Most durable** | This is `PROJECT.md`'s core insight and it is correct. **But it is undermined by the DNR rules currently blocking `/api/stats/ads` and `/pagead/`** — those are exactly the missing requests detection looks for. Removing them is the single highest-leverage change available |
| **Strip ad metadata before the player reads it** (v2 MAIN-world) | **Most durable + zero visible frames** | Produces no discrepancy for detection to find. The technique uBO relies on. High complexity, clean milestone boundary |
| **Hide the dialog with CSS** | Fragile | Renderer tag names churn; YouTube can render the same enforcement without that element. Zero cost to keep as one line, but do not depend on it |
| **Remove the dialog from the DOM and resume playback** | Fragile, and the arms-race path | What `RemoveAdblockThing` did until it was abandoned. Correct as a fallback behind a toggle, wrong as a primary strategy |
| **Server-side timing detection** | Unbeatable client-side | Nothing an extension can do. Accept it as a known limit and say so honestly in the README |

**Recommendation, confirming the existing decision:** keep the dialog toggle **default-on but cheap**, invest the engineering effort in avoidance, and treat dismissal as a two-selector fallback that is expected to break and is trivially disabled.

---

## Part 5: Remote Code vs Remote Data Under MV3 — The Precise Answer

This is the question the roadmap most needs settled, so here is the exact line, quoted.

### What the policy actually says

**Definition** ([Chrome: Deal with remote hosted code violations](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code)), verbatim:

> "Remotely hosted code, or RHC, is what the Chrome Web Store calls anything that is executed by the browser that is loaded from someplace other than the extension's own files. Things like JavaScript and WASM." … RHC "does **not** include data or things like JSON or CSS."

**Explicitly disallowed** ([MV3 additional requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements)):
- "Including a `<script>` tag that points to a resource that is not within the extension's package"
- "Using JavaScript's `eval()` method or other mechanisms to execute a string fetched from a remote source"
- **"Building an interpreter to run complex commands fetched from a remote source"**

**Explicitly allowed:**
- "Fetching a remote configuration file for A/B testing or determining enabled features, **where all logic for the functionality is contained within the extension package**"
- "Fetching remote resources that are not used to evaluate logic, such as images"

**Exempted APIs:** the Debugger API and the **User Scripts API**, when used for their documented purposes. Note `chrome.userScripts` now requires a **per-extension "Allow User Scripts" toggle** the user must flip themselves (Chrome 138+, replacing the global Developer Mode requirement) — so it is not a viable path for a general-audience extension.

### So: is a remotely fetched selector list allowed?

**By the letter: yes.** A JSON array of CSS selector strings is data. It is not executed. All logic lives in the package.

**In practice: no, and you should not attempt it.** The third disallowed bullet — *"building an interpreter to run complex commands fetched from a remote source"* — is exactly how Chrome's reviewers read filter-list machinery. AdGuard's five rejections are the proof, and rejection 5 (bundled, first-party scriptlets flagged because they "could be executed with parameters") shows the interpretation extends well past anything a plain reading would predict.

**Ruling for this project:**

| Mechanism | Letter of policy | Practical verdict |
|---|---|---|
| Selectors bundled in the package | Clearly fine | ✅ **Do this** |
| DNR **static** rulesets shipped in the package | Clearly fine | ✅ **Do this** (pared back — see anti-features) |
| Remote JSON of selectors → applied through a fixed code path | Arguably fine ("remote configuration file") | ❌ **Do not ship in v1.** Elevated review scrutiny already; do not hand the reviewer a filter-list-shaped object |
| Remote rules → `declarativeNetRequest.updateDynamicRules` | Arguably fine (data) | ❌ **This is literally what AdGuard was rejected for** |
| Remote JS bundle, `eval`, remote `<script>` | Prohibited | ❌ Never |
| `chrome.userScripts` | Exempted | ❌ Requires a per-extension user toggle; unusable for general distribution |

**The compensating control** is process, not code: keep every selector in one file so a fix is a one-file diff, and use Chrome's **expedited review lane** — the same path AdGuard fell back to after losing Quick Fixes.

---

## Feature Dependencies

```
Ad-state detection (is #movie_player.ad-showing?)
    ├──requires──> Centralised selector module
    └──gates────> Mute-before-seek
                  Seek-to-end
                  Skip-button click
                  State restoration (rate + muted)
                  Skip counter

Centralised selector module
    ├──enables──> Selector health diagnostics
    └──enables──> One-file-diff expedited store updates

State restoration ──requires──> Pre-ad state capture
    (capture must happen on the FIRST ad of a pod, not per-ad)

Ad-pod handling ──requires──> Re-arming detection loop
    (conflicts with any one-shot "already skipped this video" guard)

On/off toggle
    ├──requires──> chrome.storage (service worker sleeps; no module-scope state)
    └──must revert──> CSS layer + rate + muted + seek behaviour

Enforcement-dialog dismissal ──independent toggle──> ad skipping
    (must be separately switchable, per PROJECT.md)

Detection avoidance ──CONFLICTS──> DNR rules blocking /api/stats/ads and /pagead/
    (cannot claim both; must pick one)

MAIN-world player-response interception (v2)
    ├──requires──> world:"MAIN" content script at document_start (Chrome 111+)
    ├──requires──> fetch + XMLHttpRequest patch  (covers SPA navigation)
    ├──requires──> ytInitialPlayerResponse accessor  (covers first page load)
    │              ↑ BOTH are required — either alone leaves a hole
    └──SUPERSEDES──> seek-to-end for in-stream ads
                     (keep seek-to-end as fallback; do not run both blind —
                      if interception works there is no ad to seek)

Selector diagnostics ──enhances──> every table-stakes feature
    (it is how you find out which one broke)
```

### Dependency Notes

- **Pre-ad state capture must be pod-aware.** Naively capturing `playbackRate` at each `ad-showing` transition means the second ad in a pod captures `16` as the "user's rate" and restores to 16x content playback. The prototype guards this with `if (!adInProgress)`; keep that invariant explicit and unit-test it.
- **Both interception hooks are mandatory in v2.** `ytInitialPlayerResponse` covers only the first page load; `/youtubei/v1/player` covers every SPA navigation after it. Shipping one without the other yields "ads only appear after I click a related video," which reads as a total failure to users.
- **Detection avoidance and the current DNR ruleset are mutually exclusive.** This is the sharpest unresolved conflict in the current design. Resolve it in the spike with an A/B: run a week with first-party `youtube.com` paths blocked and a week without, and count enforcement-dialog appearances.
- **v2 supersedes rather than supplements v1's behavioural layer.** Design the seek path as a fallback that activates only when an ad actually starts, so the two layers compose instead of fighting.

---

## MVP Definition

### Launch With (v1)

- [ ] **Ad-state detection with a centralised selector module** — everything hangs off this, and every future break routes through it
- [ ] **Mute-before-seek, in the same synchronous tick** — audio leak is the most-noticed failure
- [ ] **Seek-to-end on `ad-showing`** — the core value; strictly better than 16x fast-forward, which still shows over a second of animated ad
- [ ] **Skip-button click as a redundant path** — cheap, and covers cases where `duration` is not yet finite
- [ ] **Full state restoration, pod-aware** — a stuck 16x or stuck mute is worse than the ad
- [ ] **Ad-pod re-arming** — two ads in a row is a documented standard format, not an edge case
- [ ] **SPA-navigation survival** — non-negotiable on a single-page app
- [ ] **On/off toggle that fully reverts** — the escape hatch, and the first thing a user tries
- [ ] **Enforcement-dialog dismissal on its own toggle** — the only failure mode that fully blocks playback
- [ ] **Cosmetic CSS for live watch-page surfaces**, minus `.ytp-paid-content-overlay`
- [ ] **Pared-back DNR ruleset** — third-party display-ad hosts only; no first-party `youtube.com` paths
- [ ] **Local-only skip counter** — cheap, and doubles as a liveness signal

### Add After Validation (v1.x)

- [ ] **Selector health diagnostics in the popup** — add as soon as the first selector break happens in the wild; that is the moment its value becomes self-evident
- [ ] **Verbose debug mode** — add when the Playwright E2E harness needs observability
- [ ] **Time-saved statistic** — add once the skip counter proves the counting logic is sound
- [ ] **Per-channel allowlist** — only if the author actually wants to support a specific creator. Genuinely low demand; do not build speculatively

### Future Consideration (v2+)

- [ ] **MAIN-world player-response interception** — the real milestone. Zero visible frames *and* the best detection posture. Defer because it is a different architecture and v1 must not be blocked on it
- [ ] **Response-shape resilience for interception** — prune by key name recursively rather than by regex, so YouTube reshaping the payload does not immediately break it
- [ ] **Remote selector updates** — defer indefinitely. Revisit only with an established approval history, and even then expect rejection

### Explicitly Never

- General web blocking · tracker blocking · filter-list subscriptions · SponsorBlock · telemetry · in-extension auto-update · Shorts · homepage · `music.youtube.com` · `googlevideo.com` blocking · hiding paid-promotion disclosures

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---|---|---|---|
| Ad-state detection + centralised selectors | HIGH | LOW | **P1** |
| Mute before seek | HIGH | LOW | **P1** |
| Seek-to-end | HIGH | LOW | **P1** |
| Pod-aware state restoration | HIGH | MEDIUM | **P1** |
| Ad-pod re-arming | HIGH | LOW | **P1** |
| SPA-navigation survival | HIGH | LOW | **P1** |
| On/off toggle with full revert | HIGH | LOW | **P1** |
| Remove `/api/stats/ads` + `/pagead/` from DNR | HIGH *(risk reduction)* | LOW *(deletion)* | **P1** |
| Remove `.ytp-paid-content-overlay` from CSS | MEDIUM *(correctness)* | LOW *(deletion)* | **P1** |
| Enforcement-dialog dismissal + toggle | HIGH | MEDIUM | **P1** |
| Cosmetic CSS, live surfaces only | MEDIUM | LOW | **P1** |
| Skip counter | LOW | LOW | **P2** |
| Selector health diagnostics | MEDIUM *(HIGH for the maintainer)* | MEDIUM | **P2** |
| Scoped MutationObserver (perf) | MEDIUM | LOW | **P2** |
| Verbose debug mode | LOW | LOW | **P2** |
| MAIN-world interception | HIGH | HIGH | **P3 → v2 milestone** |
| Time-saved stat | LOW | LOW | **P3** |
| Per-channel allowlist | LOW | MEDIUM | **P3** |

---

## Competitor Feature Analysis

| Feature | uBlock Origin (MV2, Firefox only on desktop) | uBlock Origin Lite (MV3) | AdGuard (MV3) | "Ad Speedup" class | **Our approach** |
|---|---|---|---|---|---|
| **In-stream ad removal** | Strips `adPlacements`/`adSlots`/`playerAds` from player response — zero frames | Same scriptlets, bundled; frequently lags YouTube changes | DNR + cosmetic engine; scriptlets constrained after review pushback | 16x fast-forward + mute; ~1s+ of visible ad | v1: seek-to-end (~100–300ms muted frame). v2: interception, zero frames |
| **Ad-request blocking** | Yes | Yes | Yes | No | **No, deliberately** — the detection-avoidance thesis |
| **Update cadence** | Hours (remote lists, MV2) | Store review only; "never makes network requests to any remote servers" | Store review; **Quick Fixes killed by policy**, now expedited review | Store review | Store review + expedited lane; one-file selector diffs |
| **Enforcement dialog** | Filter-list rules, updated continuously | Bundled rules, lags | Bundled rules, lags | Not addressed | Avoid-first; dismissal behind its own toggle |
| **Scope** | Whole web | Whole web | Whole web | YouTube only | **YouTube watch page only** |
| **Selector diagnostics** | No | No | No | No | **Yes — the clearest open gap in the field** |
| **Telemetry** | None | None | Configurable | Varies by vendor | **None, local counters only** |
| **Chrome availability** | ❌ Dead (MV2 disabled Chrome 138; delisted 2026-08-31) | ✅ | ✅ | ✅ | ✅ Target |

**Read of the competitive position.** On Chrome in 2026 the strong option (uBO MV2) no longer exists, and every surviving option is squeezed by the same MV3 constraints this project faces. A narrow, single-purpose YouTube skipper is not competing with uBO — it is competing with `Ad Speedup`, which fast-forwards visibly at 16x and ships no diagnostics. Seeking instead of speeding, plus a popup that tells you which selector broke, is a genuinely better product in that field.

---

## Flags for Requirements Definition

Five things where research contradicts or sharpens the current `PROJECT.md`:

1. **`rules.json` blocking `/api/stats/ads` and `/pagead/` contradicts the stated detection-avoidance strategy.** Those are first-party YouTube paths whose absence is a detection signal, and they block nothing that matters (in-stream ads are unblockable by URL regardless). Deleting them is a P1 risk reduction with zero functional cost. **This is the most important finding in this document.**
2. **Overlay banner ads were discontinued by Google on 2023-04-06.** The active requirement targeting them cannot be tested against reality. Re-scope to live surfaces (product shelf, suggested-action chips, companion slot) or demote from table stakes.
3. **`.ytp-paid-content-overlay` is a mandated disclosure, not an ad.** Remove it from the CSS. Hiding it is user-hostile, adds nothing, and is a poor look at review.
4. **The watch-page recommendations rail contains real ad slots** and Google documents them as appearing "next to the player on computers." The prototype already hides them, but `PROJECT.md`'s out-of-scope wording is ambiguous about whether that is intentional. Make the call explicitly.
5. **Store-rejection risk is likely lower than assumed.** `Ad Speedup`, `YouTube Ad Fast-forwarder`, `Skip Ads – Adblocker for YouTube` and `YouTube Ad Auto-skipper` are all live on the Chrome Web Store today. The GitHub fallback remains correct insurance, but this should not be treated as a coin flip. What *does* get extensions rejected, on AdGuard's five-rejection evidence, is anything remote-rule-shaped — which is exactly what to avoid.

**Two things to validate empirically in the spike, because research could not settle them:**
- Does the seek-to-end approach, with the pared-back DNR ruleset, actually avoid the enforcement dialog over a week of normal use? *(No public data exists; enforcement is staged per-account.)*
- Does a `world: "MAIN"` declarative content script survive YouTube's Trusted Types CSP where `<script>`-element injection does not? *(MEDIUM confidence yes; cheap to test; determines whether v2 is viable as designed.)*

---

## Sources

**Primary — official documentation (HIGH confidence)**
- [YouTube Help: YouTube advertising formats](https://support.google.com/youtube/answer/2467968) — ad format taxonomy, durations, ad pods, overlay-ad discontinuation date
- [YouTube Help: Watching videos with paid product placements, sponsorships & endorsements](https://support.google.com/youtube/answer/10588440) — paid-promotion disclosure behaviour
- [Chrome: Deal with remote hosted code violations](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code) — RHC definition
- [Chrome Web Store: Additional Requirements for Manifest V3](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements) — allowed/disallowed list, exemptions
- [Chrome: Manifest V2 support timeline](https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline) and [Google: Manifest V2 phase-out begins](https://blog.google/chromium/manifest-v2-phase-out-begins/) — MV2 end-of-life dates
- [Chrome: Enabling chrome.userScripts is changing](https://developer.chrome.com/blog/chrome-userscript) — Chrome 138 per-extension toggle
- [chrome.declarativeNetRequest reference](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) — available actions; no response-body modification

**Primary — implementation source (HIGH confidence)**
- [uAssets `filters/filters.txt`](https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt) — verbatim current YouTube rules, retrieved 2026-08-13
- [uBOL FAQ](https://github.com/uBlockOrigin/uBOL-home/wiki/Frequently-asked-questions-(FAQ)) — no remote requests, package-time compilation
- [uAssets #30157](https://github.com/uBlockOrigin/uAssets/issues/30157) (uBO YouTube megathread, 1,291 comments, active 2026-08-13) and [#30158](https://github.com/uBlockOrigin/uAssets/issues/30158) (uBOL equivalent)
- [TheRealJoelmatic/RemoveAdblockThing](https://github.com/TheRealJoelmatic/RemoveAdblockThing) — archived 2024-12-24, author's own post-mortem

**Vendor engineering blogs (HIGH confidence on their own experience)**
- [AdGuard: What happened to Custom filters and Quick Fixes filter](https://adguard.com/en/blog/review-issues-in-chrome-web-store.html) (2025-02-03) — the five rejections
- [AdGuard: Browser Extension for Chrome MV3 release](https://adguard.com/en/blog/adguard-browser-extension-mv3-release.html) (2024-09-24)
- [AdGuard KB: MV3 version](https://adguard.com/kb/adguard-browser-extension/mv3-version/) — no auto filter updates
- [AdGuard: YouTube server-side ad insertion](https://adguard.com/en/blog/youtube-server-side-ad-insertion.html) — SSAI analysis
- [AdGuard: YouTube finds a brand new way to bother users of ad blockers](https://adguard.com/en/blog/youtube-missing-comments-descriptions.html) — February 2026 comments/descriptions suppression

**Named tech press (MEDIUM-HIGH confidence)**
- [9to5Google (2026-02-16): comments and descriptions vanish for ad blocker users](https://9to5google.com/2026/02/16/youtube-ad-blocker-comments-descriptions/) · [Windows Central](https://www.windowscentral.com/software-apps/youtubes-war-on-ad-blockers-just-got-personal-punishing-users-by-hiding-video-descriptions-and-comments) · [Dexerto](https://www.dexerto.com/youtube/youtube-is-apparently-punishing-ad-blockers-by-hiding-comment-section-3320581/)
- [PPC Land (2024-10-13): YouTube clarifies skip button changes](https://ppc.land/youtube-clarifies-changes-to-ad-skip-button-functionality/)
- [BleepingComputer: YouTube tests blocking videos unless you disable ad blockers](https://www.bleepingcomputer.com/news/technology/youtube-tests-blocking-videos-unless-you-disable-ad-blockers/) · [restricting ad blocker users to 3 video views](https://www.bleepingcomputer.com/news/technology/youtube-tests-restricting-ad-blocker-users-to-3-video-views/) · [server-side ad injection](https://www.bleepingcomputer.com/news/google/youtube-tests-harder-to-block-server-side-ad-injection-in-videos/)
- [9to5Google (2024-06-12): YouTube testing server-side ad injection](https://9to5google.com/2024/06/12/youtube-ad-injection/) · [SponsorBlock on X](https://x.com/SponsorBlock/status/1800835402666054072)
- [gHacks (2023-12-03): Ad Speedup review](https://www.ghacks.net/2023/12/03/ad-speedup-mute-skip-and-fast-forward-ads-on-youtube/)
- [The Register (2025-02-07): Google's 7-year slog to improve Chrome extensions](https://www.theregister.com/2025/02/07/google_chrome_extensions/)

**Community / technical discussion (MEDIUM-LOW confidence — corroborative only)**
- [Hacker News: How does YouTube detect adblock anyway?](https://news.ycombinator.com/item?id=38210713) — detection mechanism theories
- [zen-desktop discussion #321 (2025-05-04)](https://github.com/irbis-sh/zen-desktop/discussions/321) — proxy-level `ytInitialPlayerResponse` / `youtubei/v1/player` pruning
- Chrome Web Store listings: [Ad Speedup](https://chromewebstore.google.com/detail/ad-speedup-skip-video-ads/pcjlckhhhmlefmobnnoolakplfppdchi), [YouTube Ad Fast-forwarder](https://chromewebstore.google.com/detail/youtube-ad-fast-forwarder/gimgmkmpmjfjdnlmolehpabbehcflhpc), [Skip Ads – Adblocker for YouTube](https://chromewebstore.google.com/detail/skip-ads-adblock-for-yout/lkahpjghmdhpiojknppmlenngmpkkfma), [YouTube Ad Auto-skipper](https://chromewebstore.google.com/detail/youtube-ad-auto-skipper/lokpenepehfdekijkebhpnpcjjpngpnd)

**Explicitly rejected as sources:** `superchargebrowser.com`, `getblockify.com`, `shop.bottegadelsarto.com`, `top5soft.com`, `alibaba.com/product-insights`, `growthscribe.com`, `whoerip.com` — AI-generated SEO content with fabricated technical claims (notably a non-existent "uBlock Origin 2026 Dynamic Filtering Mode").

**Local artifacts read:** `D:\codebase\yt-ad-skipper\.planning\PROJECT.md`, `content.js`, `hide-ads.css`

---
*Feature research for: YouTube-specific ad blocking browser extension (Chrome MV3, desktop watch page)*
*Researched: 2026-08-13*
