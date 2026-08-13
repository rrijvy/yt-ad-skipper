# Pitfalls Research

**Domain:** Manifest V3 Chrome extension that removes YouTube in-stream ads on the desktop watch page, distributed via Chrome Web Store with a GitHub release fallback
**Researched:** 2026-08-13
**Confidence:** MEDIUM-HIGH overall — store policy and MV3 platform behaviour are HIGH (official docs, verified 2026-08-13); YouTube internals and detection heuristics are MEDIUM-LOW (no official docs exist, community sources only, and the surface changes weekly)

## How to read this document

Every claim carries a confidence tag:

- **[HIGH]** — official Chrome/Google documentation, verified today at the linked URL
- **[MEDIUM]** — multiple credible secondary sources agree, or official docs plus corroboration
- **[LOW]** — single source, community report, or stale content
- **[INFERENCE]** — my reasoning from verified primitives, not a sourced claim. Treat as a hypothesis to test, not a fact.

Phases are named, not numbered, so the roadmap can renumber freely. The phase vocabulary used here:

| Phase label | What it covers |
|---|---|
| **Build/Skeleton** | TypeScript toolchain, bundler, manifest generation, packaging script |
| **Skip Core** | Behavioral layer — ad detection state machine and the seek |
| **Network+Cosmetic** | declarativeNetRequest static rules and the CSS layer |
| **Settings/State** | Popup, chrome.storage, toggles, service worker |
| **Enforcement** | Anti-adblock dialog handling |
| **Testing** | Unit tests, DOM fixtures, Playwright harness |
| **Distribution** | Store submission, privacy policy, GitHub release |

---

# Part 1 — Chrome Web Store review

## The headline finding, first

**A YouTube-specific ad blocker is not categorically banned from the Chrome Web Store, and there is no documented policy or enforcement pattern of Google removing ad blockers for blocking ads.** [MEDIUM]

Two specific things I checked, because the project charter assumes store rejection is "likely":

1. **The Ads program policy does not prohibit ad blocking.** I read the [Ads policy](https://developer.chrome.com/docs/webstore/program-policies/ads) directly. All eight clauses govern ads *your extension displays*. The frequently-quoted "may not interfere with any ads on a third-party website" clause is clause 8, and its subject is ads your product shows alongside a third-party site — it is an anti-ad-injection rule, not an anti-ad-blocking rule. There is no clause prohibiting removal of a site's ads. [HIGH]
2. **Multiple YouTube-specific ad blockers are live in the store today** — "Adblock for Youtube™", "Youtube Ad Blocker", "Adblocker for Youtube™", "Adblock for Youtube - skip ads" all returned as active store listings in searches run 2026-08-13. [MEDIUM — I saw store URLs in search results, I did not individually verify each listing is currently installable]

**The uBlock Origin removal was not an ad-blocking-policy action.** uBlock Origin was pulled from the Chrome Web Store in late 2024 as part of the Manifest V2 deprecation, not because of what it did. Chrome 138 (2025-07-24) disabled all remaining MV2 extensions; the store removed remaining MV2 listings on 2026-08-31. An MV3 extension is not affected by this. [MEDIUM]

**The AdNauseam removal (2017) is the case people cite, and it is not analogous.** Google removed AdNauseam citing single purpose, but AdNauseam did not merely block ads — it *clicked* every blocked ad to poison tracking profiles. That is a second, adversarial purpose. [MEDIUM, and it is nine years stale]

**Conclusion for the roadmap:** the GitHub fallback remains worth building — it is cheap and it de-risks a real if unquantified tail — but the store-rejection probability should be re-estimated *downward* from "likely". The realistic rejection causes are mundane and preventable (permissions, privacy disclosure, RHC, description mismatch), and every one of them is under the author's control. Rejection because "it blocks YouTube ads" is not a documented pattern. Plan for compliance work, not for martyrdom.

---

## Critical Pitfall: Requesting one permission more than you use

**What goes wrong:** The extension is rejected under **Purple Potassium** (unused/excessive permissions) or falls into the slow manual-review track and sits for three weeks. [HIGH]

**Why it happens:** Developers add permissions defensively during development (`tabs`, `scripting`, `activeTab`, `declarativeNetRequestFeedback`) and never strip them. Chrome's own guidance is explicit: *"Request access to the narrowest permissions necessary to implement your Product's features or services"* and *"We assume your extension utilizes each of the permissions it requests. Excessive permissions unrelated to your extension's single purpose will be viewed as enabling unrelated functionalities, resulting in a policy violation."* [HIGH — [program policies](https://developer.chrome.com/docs/webstore/program-policies/policies), [quality guidelines FAQ](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq)]

Broad host permissions specifically slow you down: the review-process doc lists *"broad host permissions (like `*://*/*`)"*, *"dangerous permission requests"*, *"new developers"* and *"new extensions"* as the signals that route a submission to deeper review. This project is a new extension from a new developer — two of four already. Do not add the third. [HIGH — [review process](https://developer.chrome.com/docs/webstore/review-process)]

**The minimum viable permission set for this project:**

```jsonc
{
  "permissions": ["storage", "declarativeNetRequest"],
  "host_permissions": ["*://*.youtube.com/*"],
  "content_scripts": [{ "matches": ["*://www.youtube.com/*"], ... }]
}
```

That is it. Notes on each:

- `storage` — needed for the toggles. Justify as "stores the user's on/off preferences locally."
- `declarativeNetRequest` — static rules only. Do **not** use `declarativeNetRequestWithHostAccess` (implies host access to everything the rules touch) and do **not** ship `declarativeNetRequestFeedback` (a debug-only permission; in Chrome the feedback APIs are unpacked-only anyway, so it buys you nothing in a store build). [HIGH — [MDN declarativeNetRequest](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/declarativeNetRequest)]
- `host_permissions` for `*://*.youtube.com/*` — required for the content script to run. Note that **content_script `matches` are treated as host access for review purposes**, so narrowing `host_permissions` while leaving `matches` broad achieves nothing. [MEDIUM]
- Do **not** request `tabs`. The popup can get the active tab's URL through `activeTab` or, better, not need it at all.
- Do **not** request `scripting`. Static `content_scripts` declarations cover v1. You only need `scripting` for the v2 MAIN-world injection, and you should add it *in the v2 submission with a written justification*, not pre-emptively in v1.

**Concrete finding against the existing prototype:** `manifest.json` requests `*://*.youtube-nocookie.com/*` in both `host_permissions` and `content_scripts.matches`. `youtube-nocookie.com` is the embed domain. Embeds are out of scope per PROJECT.md, and this is a *second host* a reviewer will ask you to justify against a single-purpose claim of "the YouTube watch page." **Delete it.** It buys nothing and costs review surface.

**Warning signs:**
- Any permission in the manifest you cannot point at a specific line of code that uses it
- A permission added "for the v2 feature"
- The store dashboard's permission-justification form asking you to explain something and you find yourself writing "in case we need it"

**Prevention:**
- Add a lint step in the build that cross-references declared permissions against actual `chrome.*` API usage in the bundle, and fails the build on an unused permission. This is a genuinely useful learning-project exercise and it prevents the whole class.
- Generate `manifest.json` from a TypeScript source of truth with two build targets (`store` and `local`) so debug-only permissions can never leak into the store zip.
- Write the permission justification text *before* submitting, one sentence per permission. If a sentence is hard to write, remove the permission.

**Phase to address:** Build/Skeleton (manifest generation + permission lint), verified again at Distribution.

---

## Critical Pitfall: The single-purpose description trap

**What goes wrong:** Rejection under one of the single-purpose codes (Red Magnesium / Red Copper / Red Lithium / Red Argon) because the *listing description* claims more than one purpose, even though the code does one thing. [HIGH]

**Why it happens:** The policy is *"An extension must have a single purpose that is narrow and easy to understand."* Reviewers evaluate the stated purpose against the code **and** the listing copy. A description reading "skips ads, hides banners, blocks trackers, and shows you how many ads you've skipped" reads as four purposes even though it is one coherent product. [HIGH]

The three-layer architecture is a specific hazard here. Network blocking + cosmetic hiding + behavioral skipping are three *mechanisms*; write them as three *features* and you have manufactured a single-purpose problem out of nothing.

**Prevention:**
- Pick one sentence and never deviate from it across the manifest description, the store listing, the README, and the privacy policy: **"Removes advertising from the YouTube watch page."** Everything else in the copy is a sub-bullet of that sentence.
- Never describe the DNR rules as "blocks trackers" or "improves privacy" — that is a second purpose, and it also drags you into the privacy-claims disclosure regime. They block *ad* hosts. Say that.
- The skip counter is a hazard. A badge counting skipped ads reads as an "analytics/stats" feature. Either frame it strictly as feedback on the single purpose ("shows the extension is working"), or cut it from v1. It carries no core value.
- The enforcement-dialog toggle is fine — it is plainly part of "remove ads from YouTube."

**Warning signs:**
- Your store description has a bulleted feature list with more than three bullets
- Any bullet uses the words "also", "plus", or "bonus"
- The word "privacy" or "tracker" appears in copy for an ad-blocking extension

**Phase to address:** Distribution (copy), but decided at project scoping — the roadmap should carry the one-sentence purpose statement as a fixed artifact from the start.

---

## Critical Pitfall: Remotely hosted code — and the exact line between code and data

**What goes wrong:** Rejection under **Blue Argon** ("including remotely hosted code in a Manifest V3 item"). [HIGH]

**Where the line actually sits** [HIGH — [Deal with remote hosted code violations](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code), [Improve extension security](https://developer.chrome.com/docs/extensions/develop/migrate/improve-security)]:

| Thing | Verdict | Source wording |
|---|---|---|
| `<script src="https://...">` in an extension page | **Prohibited** | Named as a common violation |
| `eval()` / `new Function()` on a fetched string | **Prohibited** | Named as a common violation |
| Fetching a remote JSON config to toggle features | **Allowed** | *"Fetching a remote configuration file for A/B testing or determining enabled features is allowed"* — with the caveat *"where all logic for the functionality is contained within the extension package"* |
| Fetching images / CSS / data | **Allowed** | *"It does not include data or things like JSON or CSS"* |
| Fetching a list of "commands" and interpreting them | **Prohibited** | *"building an interpreter to run complex commands fetched from a remote source, even if those commands are fetched as data, is prohibited"* |

The governing sentence in the program policies is: *"the full functionality of an extension must be easily discernible from its submitted code."* That is the test a reviewer applies. [HIGH]

**Where this project will be tempted to cross the line:** selector fragility. PROJECT.md correctly names selectors as the standing risk, and the obvious mitigation is "fetch the selector list from a GitHub raw URL so I can fix breakage without a store review round-trip." Community projects do exactly this — one of the YouTube adblock userscripts I found advertises "remote filter lists" as a feature.

**My reading:** a remote list of CSS selectors applied via `insertCSS`, or a remote list of DNR rules loaded via `updateDynamicRules`, is *arguably* data. But it is exactly the shape of thing that fails "full functionality discernible from submitted code," because a reviewer looking at your package cannot see what will be hidden or blocked. [INFERENCE — plausible but genuinely uncertain; I found no authoritative ruling either way]

**Prevention — and this is a strong recommendation:** **ship zero network fetches in v1.** Every selector, every rule, bundled. This is not a compromise; it eliminates an entire uncertain risk category for the cost of a store update per breakage fix. The store update path is fast for a clean, narrow-permission extension (see review timeline below), and the GitHub release path can carry a hotfix build immediately regardless.

If a remote selector list becomes necessary later, do it as a deliberate, separately-planned change with an appeal-ready justification — not as an unremarked convenience.

**Warning signs:**
- `fetch()` appearing anywhere in the extension outside of tests
- A `host_permissions` entry for a non-YouTube domain (e.g. `raw.githubusercontent.com`) — this is the tell
- Any config shaped like `{ "action": "...", "target": "..." }` — that is an instruction set, not config

**Phase to address:** Build/Skeleton (architectural decision: selectors are a compiled-in module), enforced by a build-time check at Distribution.

---

## Critical Pitfall: Privacy disclosure under the August 2026 Limited Use rules

**What goes wrong:** Rejection under **Purple Lithium** (privacy policy) or a post-publication enforcement action under the policy update that **began enforcement on 2026-08-01 — twelve days ago as of this research.** [HIGH — [CWS policy updates 2026](https://developer.chrome.com/blog/cws-policy-updates-2026)]

**What changed on 2026-08-01** [HIGH]:
1. **Limited Use tightened** — data collection must be *"strictly necessary to the extension's disclosed single purpose."* No secondary collection at all.
2. **Prominent disclosure required upfront** for all data gathering.
3. **Proactive notification required** if data-handling practices change after installation.

This is brand-new enforcement. Reviewers will be applying it aggressively and inconsistently for the next few months, and secondary guidance about it is thin. Treat any specific claim about how it is applied as [LOW].

**The good news for this project:** it should collect nothing. Settings and a counter in `chrome.storage.local` that never leave the device are not "collection" in the sense the policy targets.

**The trap:** you must still *fill in the privacy fields correctly*, and "we collect nothing" has to be true in the code, not just in the form. A single analytics ping, a single error-reporting call, a single `fetch` to check for updates, converts a clean disclosure into a false one — and a **false disclosure is worse than a broad one**, because it is a deceptive-behaviour finding rather than a paperwork finding.

**Prevention:**
- Declare and hold a hard invariant: **the extension makes zero outbound network requests.** Assert it in a test that scans the bundle for `fetch`/`XMLHttpRequest`/`navigator.sendBeacon`/`WebSocket`. This makes the privacy answer trivially defensible.
- Publish a privacy policy anyway even though a zero-data extension arguably does not need one. It costs one static page and removes a whole rejection code. Sources agree Google recommends one regardless. [MEDIUM]
- The privacy policy must be at a **working, publicly reachable URL** in the dedicated dashboard field. Putting it in the description does not count. A GitHub Pages page or the repo's `PRIVACY.md` rendered on GitHub both work. [HIGH]
- Keep the privacy policy's stated purpose identical to the single-purpose sentence.

**Warning signs:**
- Anyone proposing "just a little telemetry to see if the skip works"
- A crash reporter or Sentry SDK in dependencies
- The privacy policy URL 404s or redirects (reviewers do click it)

**Phase to address:** Distribution — but the zero-network invariant must be set in Build/Skeleton, because retrofitting it means ripping out dependencies.

---

## Pitfall: Misunderstanding what a rejection actually costs

**What goes wrong:** The author treats submission as a one-shot, high-stakes event and either over-prepares or avoids it. [INFERENCE about this project specifically]

**The actual mechanics** [HIGH — [review process](https://developer.chrome.com/docs/webstore/review-process)]:

- **Review time:** *"For most extensions, review is completed within a few days, but it can take up to a few weeks."* If pending >3 weeks, contact developer support. Secondary sources report clean, narrow-permission MV3 extensions clearing in under an hour, and permission-heavy ones sitting for three weeks. [MEDIUM] As of April 2026 there was a reported submission surge extending times. [LOW]
- **A rejected update does not harm the live listing.** Verbatim: *"The extension's listing in the Chrome Web Store is not affected; the description text, image assets, privacy disclosures, and published CRX all remain unchanged."* The currently published version stays downloadable and keeps updating existing users. [HIGH] **This is the single most reassuring fact in this document** — once v1 is published, a rejected v1.1 costs you nothing but time.
- **Appeals** go through an Appeal button on the item detail page; you get a ticket ID within minutes and *"it may take up to three days to receive a reply."* [HIGH]
- **A takedown is different from a rejection.** A removed extension stays installed on existing users' machines but stops receiving updates, and Chrome may disable it if removal was for abuse. [MEDIUM]

**Prevention / how to use this:**
- **Submit early, submit small.** Get a minimal, obviously-compliant v1 published *before* the feature set is complete. Once you hold a published listing, every subsequent rejection is free. This argues for putting Distribution *earlier* in the roadmap than instinct suggests — right after Skip Core works, not at the end.
- Do not batch six changes into one submission. Small diffs review faster and a rejection tells you which change caused it.

**Phase to address:** Distribution — and the roadmap should consider splitting it: an early "first publish" milestone and a later "release polish" one.

---

## Pitfall: DMCA takedown as an attack vector on the listing

**What goes wrong:** A third party files a DMCA notice against the store listing and Google removes it fast, ask-questions-later. There is a documented case of a Twitch ad-blocking extension being taken down on what its developer described as a fake DMCA notice. [MEDIUM — Google Chrome Community thread, developer's own account, one side of the story]

I looked for evidence of a 2025-2026 wave of DMCA takedowns against YouTube ad-blocking repos on GitHub and **could not substantiate it.** [LOW/unverified — one secondary source asserted it in passing; I found no primary evidence] The well-documented GitHub case is youtube-dl (2020, RIAA, §1201), which GitHub **reinstated** after EFF intervention and then overhauled its 1201 review process and funded a developer defence fund. [HIGH]

**Prevention:**
- Do not use "YouTube" as the leading word in the extension name, do not use the YouTube logo, wordmark, or red-play-button motif in the icon or screenshots. Trademark is the easier claim to make against you than copyright. This is cheap insurance.
- Keep the GitHub release path genuinely independent — the store listing and the repo should not be single points of failure for each other.
- Do not mirror any YouTube code, assets, or player CSS into the repo.

**Warning signs:** N/A — this arrives without warning. It is a resilience concern, not a detection concern.

**Phase to address:** Distribution (naming and branding decisions must be made before the first submission, since renaming a published listing is friction).

---

# Part 2 — Self-hosted distribution

## Critical Pitfall: Assuming "just ship a .crx on GitHub" is a working fallback

**It is not, on Windows, for a normal user. This is the most important finding in this section.**

**What goes wrong:**

1. **Drag-and-drop CRX install is blocked.** Modern Chrome refuses to install a `.crx` dropped onto `chrome://extensions`. You get `CRX_REQUIRED_PROOF_MISSING` — Chrome requires a signature proof that only the Chrome Web Store can issue. This has been enforced for years and is still enforced in 2026. [HIGH — multiple sources incl. Chromium extensions group, Plasmo, Jane Street engineering blog]
2. **Off-store force-install on Windows requires domain management.** Google's own enterprise documentation: *"On Microsoft Windows instances, apps and extensions from outside the Chrome Web Store can only be forced installed if the instance is joined to a Microsoft Active Directory domain, joined to Microsoft Azure Active Directory or enrolled in Chrome Enterprise Core."* [HIGH — [Set Chrome app and extension policies (Windows)](https://support.google.com/chrome/a/answer/7532015)] A personal, unmanaged Windows PC — which is the target user — cannot do this.
3. **`update_url` self-hosting is an enterprise mechanism, not a consumer one.** It works, but only alongside the policy machinery above, and it has sharp edges: the `update_url` in `ExtensionSettings` must point at an XML update manifest, not the CRX; the `gupdate` element's `xmlns` must be exactly `http://www.google.com/update2/response` (http, not https) or it silently fails; and the whole path still hits `CRX_REQUIRED_PROOF_MISSING` outside a managed context. [MEDIUM — community reports, consistently reproduced, contradicting parts of Google's own docs]
4. **Sideloaded and developer-mode extensions get disabled.** Chrome auto-disables extensions installed from outside `chromewebstore.google.com`, and treats unpacked/developer-mode extensions as lower-trust — they may be disabled on update or profile reload, and the classic "Disable developer mode extensions" nag persists. Behaviour has tightened progressively since 2024 through Chrome 149 (stable 2026-06-02). [MEDIUM — secondary source with version specifics; the general behaviour is long-standing and well-attested, the 2026 specifics are single-source]

**So what actually works for a normal user in 2026?**

**Load unpacked is realistically the only self-host path**, and it is a degraded one:

| Property | Load unpacked |
|---|---|
| Works on unmanaged Windows | Yes |
| Survives Chrome restart | Yes (the extension persists), but subject to the developer-mode nag and possible disabling |
| Auto-updates | **No.** User must re-download and reload manually, every time |
| Extension ID | Derived from the folder path unless you set `key` — so it changes if the user moves the folder |
| Requires Developer mode toggle | Yes |
| Realistic for a non-technical user | **No** |

**Prevention / what to actually build:**

- **Ship a `.zip`, not a `.crx`.** A CRX creates a false expectation of installability. A zip with a `README` saying "unzip, go to chrome://extensions, enable Developer mode, Load unpacked, select this folder" is honest and works.
- **Set a `key` in the manifest for the self-hosted build** so the extension ID is stable regardless of where the user unzips it. Generate a keypair once, commit the *public* key as `manifest.key`, keep the private key out of the repo. [HIGH — [manifest key reference](https://developer.chrome.com/docs/extensions/reference/manifest/key)]
- **But strip `key` from the store build.** The store rejects `key` in a *first* upload ("key field is not allowed in manifest"); the guidance is to omit it initially and optionally add the store-issued public key on later uploads to keep local and store IDs identical. The safe rule: two build targets, `key` present only in `local`. [MEDIUM — Chromium extensions group threads; the exact current behaviour on subsequent uploads is contested, so treat "omit from store builds" as the safe default]
- **Manage the private key like a secret from day one.** Losing it means you can never publish an update to the same self-hosted ID; leaking it means someone else can sign an impostor build with your ID. Keep it out of git, back it up outside the repo.
- **Consider Chrome Web Store "Unlisted" as the real middle path.** Unlisted extensions are installable by anyone with the URL and get real auto-updates. Be clear-eyed though: *"All visibility settings have the same policy requirements and will go through the same review process."* [HIGH — [distribution setup](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)] Unlisted solves "I don't want a public listing"; it does **not** solve "review rejected me."

**Warning signs:**
- The release checklist says "attach `.crx`"
- Install instructions that have never been executed by someone other than the author on a clean profile
- The extension ID in your notes differs from the one in `chrome://extensions`

**Phase to address:** Distribution, but the `key`/build-target split belongs in Build/Skeleton because it is a packaging-pipeline concern, and retrofitting a stable ID after users have installed is disruptive.

---

# Part 3 — Manifest V3 traps

## Critical Pitfall: Service worker termination mid-operation

**What goes wrong:** State held in module-scope variables in the service worker vanishes; an in-flight async operation is cut off partway.

**The exact rules** [HIGH — [service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)]:

| Trigger | Limit |
|---|---|
| Idle | Terminated after **30 seconds** of inactivity. Receiving an event or calling an extension API resets the timer. |
| Single operation | Terminated if one event/API call takes longer than **5 minutes** |
| `fetch()` | Terminated if the response takes more than **30 seconds** |

Things that reset the timer: events, extension API calls, active WebSockets (Chrome 116+), offscreen-document messages (109+), long-lived ports (114+), native messaging (105+). `chrome.alarms` minimum period is **30s** as of Chrome 120, aligned to the SW lifecycle.

The official doc *does not* state what happens to already-in-progress operations on termination — so assume the worst: they are killed without a completion callback.

**Concrete bug in the existing prototype:**

```js
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'ad-skipped') {
    chrome.storage.local.get('skipped').then(({ skipped = 0 }) =>
      chrome.storage.local.set({ skipped: skipped + 1 })   // fire-and-forget
    );
  }
  sendResponse({ ok: true });
  return false;    // <-- tells Chrome the handler is done
});
```

`return false` signals the handler is synchronously complete, then the storage write continues unawaited. The SW may go idle before `set()` lands. Counts are silently lost.

**Prevention:**
- **No module-scope mutable state in the service worker, ever.** The prototype's `DEFAULTS` const is fine (immutable); anything that changes must round-trip through `chrome.storage`.
- Every async handler must keep the SW alive for its own duration: return `true` from `onMessage` and call `sendResponse` after the await, or use an async wrapper that does this correctly.
- Treat `onInstalled`/`onStartup` as the *only* initialization hooks and make them idempotent — the SW restarts constantly and cold-start code runs far more often than you expect.
- **Better still for this project: consider not needing the service worker at all for the hot path.** The DNR static ruleset is declarative and works with the SW asleep. The skip logic runs entirely in the content script. If the SW exists only to toggle a ruleset and maintain a badge count, most of this risk evaporates by cutting the badge count.

**Warning signs:**
- A `let` at module scope in the background script
- Counters that drift downward or reset
- Behaviour that works right after a reload and breaks after a few minutes idle
- `console.log` output appearing only sometimes

**Phase to address:** Settings/State.

---

## Critical Pitfall: `chrome.storage` read-modify-write races

**What goes wrong:** Two concurrent handlers read the same value, both increment, both write — one update is lost. Or a settings object written by the popup clobbers a field written concurrently by the service worker.

**Why it happens:** *"The Storage API is a relatively simple asynchronous key-value store that wasn't designed to be ACID compliant and doesn't support transactions."* There is no compare-and-swap, no atomic increment. [MEDIUM — Chromium extensions group discussions, consistent across sources]

**Concrete bugs in the existing prototype:**

1. The skip counter above is a textbook lost update. The content script fires `ad-skipped` from a 300ms tick, so bursts are guaranteed.
2. `background.js` `applyRuleset()` runs from `chrome.storage.onChanged` **and** from `init()`. Two `updateEnabledRulesets` calls can interleave.
3. `init()` does `chrome.storage.local.set({ settings })` with a merged default object on every `onStartup`, which itself fires `onChanged`, which re-runs `applyRuleset` — a self-triggering loop that happens to terminate only because the value is unchanged after the first pass. [INFERENCE — I read the code, I did not run it]

**Prevention:**
- **Serialize all writes to a given key through a single promise chain.** A tiny module-level `let queue = Promise.resolve(); const withLock = fn => (queue = queue.then(fn, fn));` is enough — but note this only serializes *within one JS context*, so it does not protect popup-vs-SW races.
- **Cross-context: designate one owner per key.** Only the service worker writes `settings` and `skipped`; the popup and content script send messages and read. This is the actually-correct fix and it is simple.
- **Store settings as separate keys, not one blob.** `chrome.storage.local.set({ enabled: true })` does not clobber `skipVideoAds`. A single `settings` object makes every partial write a full-object read-modify-write.
- **Guard `onChanged` handlers against self-triggered loops** — compare old and new values and bail if unchanged.
- Counters: if you keep the skip counter, accept that it is approximate and say so in the UI, or drop it. Do not spend engineering on exactness for a vanity number.

**Warning signs:**
- Any `storage.get` followed by `storage.set` of a derived value
- A settings object stored under one key
- `onChanged` handlers that write storage
- Toggles that "sometimes don't stick"

**Phase to address:** Settings/State.

---

## Critical Pitfall: Content script gated behind an async storage read at `document_start`

**What goes wrong:** The extension misses the pre-roll on a cold page load, which is the single most important case.

**Concrete bug in the existing prototype:**

```js
chrome.storage.local.get('settings', (stored) => {
  settings = { ...DEFAULTS, ...(stored.settings || {}) };
  start();     // MutationObserver + interval installed only HERE
});
```

The script is declared `run_at: "document_start"`, which buys you execution before the page's own scripts — and then immediately throws that advantage away by waiting for an async storage round-trip before installing the observer. On a cold profile, that read competes with page load. If YouTube's player initializes and flips `ad-showing` before the callback fires, the first pre-roll plays. [INFERENCE — the mechanism is certain; whether it loses the race in practice depends on timing]

**Prevention:**
- **Install the observer synchronously at `document_start` with defaults**, then apply real settings when storage resolves. Optimistic-default, correct-later.
- Better: keep a synchronously-readable mirror. There is no sync storage API in MV3, but you can inject a `<style>` for the cosmetic layer via the manifest's static `css` (which *is* applied synchronously) and default it to on, then remove it if the user has disabled it.
- Note the prototype's CSS toggle has the inverse problem: `hide-ads.css` is scoped to `html:not(.ytskip-off)`, and `.ytskip-off` is added by JS. So cosmetic hiding is **on by default until JS says otherwise** — which is correct for the common case but means a disabled extension briefly hides ads on every page load. Whether that is acceptable is a product call, but it should be a deliberate one.
- Do not use `document_idle` for the ad path. It is far too late.

**Warning signs:**
- Ads slipping through on hard refresh but never on SPA navigation
- Behaviour that differs between a warm and a cold profile
- The Playwright test failing only on first navigation

**Phase to address:** Skip Core.

---

## Pitfall: `all_frames: true` on YouTube

**What goes wrong:** The content script and CSS are injected into every frame on the page. YouTube's watch page carries a number of internal iframes (and `about:blank` frames). Each gets its own copy of the 300ms interval and its own `MutationObserver` on `document.documentElement` with `subtree: true`. On a page with N frames you pay N times.

**Concrete issue in the prototype:** `all_frames: true` is combined with a `MutationObserver` on the entire document subtree *and* a 300ms `setInterval`, in every frame. [INFERENCE — I read the manifest and the script; I did not profile it]

**The relevant nuance:** the in-stream video ad plays in the *main* frame's `<video>` element — the same element as the content. It is not in an iframe. `all_frames` buys you nothing for the core value. It matters only for embeds (`youtube-nocookie.com`), which are out of scope. [MEDIUM — consistent with the prototype's own architecture note that the ad shares the main `<video>`]

**Prevention:**
- Set `all_frames: false` for v1. Narrow `matches` to `*://www.youtube.com/watch*` if the roadmap holds to watch-page-only scope — this also reinforces the single-purpose story at review.
- If a later phase needs frames, add a *separate* content script entry scoped to just what it needs, rather than widening the main one.
- Guard against double-injection regardless: a `window.__ytAdSkipperLoaded` sentinel, since `chrome.scripting` injections and manifest injections can both land.

**Warning signs:**
- The same log line appearing several times per event
- CPU usage climbing on the watch page
- `document.querySelectorAll` in a hot path with no frame check

**Phase to address:** Build/Skeleton (manifest) and Skip Core (observer design).

---

## Pitfall: declarativeNetRequest rules silently not matching

**What goes wrong:** You write eight static rules, ship them, and never notice that three of them never fire. DNR fails silently by design — there is no error for "this rule matched nothing."

**How to actually debug it** [HIGH — [chrome.declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest), [MDN](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/declarativeNetRequest)]:

- `declarativeNetRequest.testMatchOutcome()` — asks "would any of my rules match this hypothetical request?" This is the unit-testable one.
- `onRuleMatchedDebug` — fires per match.
- `getMatchedRules()` — retrospective.
- **All three require the `declarativeNetRequestFeedback` permission, and in Chrome they only work for unpacked extensions.** So they are a development tool only, which is fine — but it means you cannot diagnose a production install remotely.

**Specific traps for this ruleset:**

- **Static rulesets must be declared in `declarative_net_request.rule_resources` AND be enabled.** A ruleset with `"enabled": false` plus a forgotten `updateEnabledRulesets` call is a silent no-op. The prototype toggles the ruleset from the service worker, which means a failed/awaited-away toggle leaves it in an unknown state.
- **Rule IDs must be unique across all static rulesets** and are 1-based integers.
- **`requestDomains` matches the request's domain, not the initiator.** The prototype's rules 5-8 use `requestDomains: ["youtube.com", "www.youtube.com", ...]` — verify each of those endpoints is actually served from those hosts and not from `googlevideo.com` or a regional CDN. `initiatorDomains` is the field for "requests *from* YouTube."
- **`resourceTypes` omissions silently drop matches.** Rule 6 for `/api/stats/ads` omits `"script"` and `"sub_frame"`; if YouTube ever sends that beacon as a different resource type the rule stops working with no signal.
- **Static rule count limits** apply (the guaranteed minimum for enabled static rules is small); this ruleset is nowhere near, but a future remote-list temptation would hit it.

**Prevention:**
- Write a **unit test per DNR rule** using `testMatchOutcome` in a Playwright/unpacked harness, asserting both a positive URL that must match and a negative URL that must not. This is exactly the kind of rigor the project charter asks for and it is genuinely cheap.
- Include a **"must not match" test for `googlevideo.com`** — PROJECT.md already flags blocking that host as the classic fatal mistake, and a test locks it in permanently.
- Enable the ruleset statically (`"enabled": true` in the manifest) and only *disable* it via API on user opt-out. Fail-open toward "working extension" rather than fail-closed toward "silently inert."

**Warning signs:**
- A rule you have never seen fire
- Network tab shows a request you believe you are blocking
- The toggle appears to do nothing

**Phase to address:** Network+Cosmetic, with the tests landing in Testing.

---

## Pitfall: "Extension context invalidated" in a long-lived content script

**What goes wrong:** You reload the extension (which you will do hundreds of times during development, and which Chrome does on every auto-update in production). Content scripts already injected into open tabs **keep running**, but their `chrome.*` bridge is severed. Every `chrome.runtime.sendMessage` throws `Extension context invalidated`. The orphaned script keeps its intervals and observers running forever, mutating the page with stale logic, until the tab is reloaded. [HIGH — [chrome.runtime reference](https://developer.chrome.com/docs/extensions/reference/api/runtime), corroborated by crxjs issue #673 and w3c/webextensions issue #138]

**Why it matters more here than usual:** this extension's content script has a `setInterval(tick, 300)` and a document-wide `MutationObserver`. An orphaned copy is not inert — it keeps clicking buttons and seeking the video, with the *previous* version's selectors and logic, alongside the new copy. During an active YouTube session across an auto-update, a user could have two generations of skip logic fighting each other on the same `<video>`.

**Prevention — detection:**

```ts
const contextAlive = () => {
  try { return Boolean(chrome.runtime?.id); } catch { return false; }
};
```

`chrome.runtime` is lazily initialized and `chrome.runtime.id` becomes `undefined` when the context dies. Use optional chaining and a try/catch — both are needed. [MEDIUM — widely-used community pattern, not in official docs as a documented guarantee]

**Prevention — teardown:**
- Build a single `teardown()` that clears the interval, disconnects the observer, and aborts an `AbortController` that every `addEventListener` was registered against. Call it the moment `contextAlive()` returns false.
- Check `contextAlive()` at the top of `tick()`, not just around `sendMessage`. The prototype wraps only `reportSkip` in a try/catch with a comment acknowledging the case — that suppresses the error but leaves the zombie running.
- Register a long-lived `chrome.runtime.connect()` port and tear down on its `onDisconnect`. This is more immediate than polling. Note the tradeoff: long-lived ports keep the service worker alive (Chrome 114+), which is usually undesirable — so use a port that connects, listens for disconnect, and does not carry traffic, or accept the polling approach.
- Listen for `chrome.runtime.onUpdateAvailable` in the service worker and broadcast a cleanup message to content scripts *before* calling `chrome.runtime.reload()`, so teardown happens cleanly on planned updates.
- **Restore state on teardown.** If the extension dies mid-ad with `video.muted = true` and `playbackRate = 16`, the user is left with a silent 16x video and no way to know why. Teardown must un-mute and reset rate.

**Warning signs:**
- `Extension context invalidated` in the page console
- Behaviour changing after an extension reload without a page refresh
- Duplicate log lines with different formats (old and new versions)
- Users reporting a "stuck fast video" after an update

**Phase to address:** Skip Core (the teardown contract is part of the content script's architecture, not a bolt-on).

---

# Part 4 — YouTube-specific traps

## Critical Pitfall: The `<video>` element is not stable

**What goes wrong:** You capture `const video = document.querySelector('video')` once and hold it. YouTube replaces or re-creates the element — across SPA navigation, on quality changes, on some ad transitions, on player re-init — and your reference points at a detached node. Mutations to it do nothing, and the state you recorded on it (the user's `playbackRate`, whether *you* muted it) is now attached to the wrong object. [MEDIUM — universally reported behaviour in the YouTube-userscript community; no official documentation exists]

**Why it happens:** YouTube's player is a long-lived Polymer/custom-element app. The `<video>` is an implementation detail it feels free to swap.

**Prevention:**
- **Re-query the video on every tick.** The prototype already does this (`getVideo(getPlayer())` inside `tick`) — keep that. It costs nothing.
- **Never store state *on* the video element.** Store "did we mute it" and "what was the user's rate" in the content script's own state object, keyed by nothing — there is one player.
- **Detect element identity change explicitly.** Keep a `WeakRef` or a simple `lastVideo !== video` comparison, and on change, treat it as a state reset: drop `adInProgress`, drop `mutedByUs`, re-read the user's rate.
- Guard against `video.isConnected === false` before mutating.

**Warning signs:**
- Mute/rate restoration working on the first video of a session and not the second
- `video.currentTime = x` having no effect
- State flags stuck true

**Phase to address:** Skip Core.

---

## Critical Pitfall: `duration` is `NaN`, `Infinity`, or stale when you need it

**What goes wrong:** `video.currentTime = video.duration` is the whole strategy, and `duration` is unreliable at exactly the moment you want it:

- **`NaN`** before metadata loads — and an ad's metadata loads *after* the `ad-showing` class flips, so there is a window where you know it is an ad and cannot seek yet.
- **`Infinity`** on live streams. Setting `currentTime = Infinity` on a live stream either throws or jumps you to the live edge, which is a visible, jarring, user-hostile behaviour on a stream the user was deliberately watching behind live.
- **Stale** — MSE-driven playback can report the *previous* media's duration briefly after a source switch.
- Assigning `currentTime` a non-finite value throws or is ignored depending on the path.

**The prototype gets the guard right** — `Number.isFinite(d) && d > 0 && video.currentTime < d - 0.15` — and this is the correct shape. Two gaps remain:

1. The fallback when duration is unknown is `if (video.paused) video.play()`, which just lets the ad run. Correct as a last resort, but there is a better intermediate: listen for `loadedmetadata`/`durationchange` on the current video and seek the instant duration becomes finite, rather than waiting up to 300ms for the next tick.
2. It seeks to `d`, exactly. Seeking to exactly `duration` can be clamped or can leave the element in a state where `ended` does not fire. `d - 0.1` is the safer target and is what most working userscripts use. [LOW — community convention, I found no authoritative explanation]

**Prevention:**
- Explicit branch on stream type: `if (!Number.isFinite(duration)) { /* live or not-ready */ }`. Do not conflate "live" and "metadata pending" — check for a live indicator (the player exposes live-badge DOM and the `.ytp-live` class) and **bail out entirely on live streams for v1**, rather than seeking.
- Drive the seek off `durationchange`/`loadedmetadata` events, not only the polling tick, so you react in the low tens of milliseconds rather than up to 300ms. This directly serves the ≤300ms requirement in PROJECT.md.
- Assert the seek worked: after setting `currentTime`, re-read it on the next tick. If it did not move, you are in a "seek rejected" state and should fall back (mute + rate) rather than silently retrying forever.

**Warning signs:**
- Uncaught exceptions on live streams
- Ads skipped on some videos and not others with no selector difference
- A visible ad frame much longer than the claimed 100-300ms

**Phase to address:** Skip Core.

---

## Critical Pitfall: Live streams, and seeking during a live ad break

**What goes wrong:** Live streams have `duration === Infinity`, a seekable range that moves, and different ad mechanics. Seeking during a live ad break either does nothing, throws, or teleports the user to the live edge — destroying their position in a stream they were deliberately watching behind live. [MEDIUM]

There is also a documented industry mechanism called **snapback** in Google Ad Manager's dynamic ad insertion: *"return[ing] them to the start of the ad break if they seek past it."* This is a server-side/SDK feature of Google's own DAI product. [HIGH that the feature exists in GAM DAI — [snapback docs](https://developers.google.com/ad-manager/dynamic-ad-insertion/sdk/html5/snapback); UNVERIFIED whether YouTube's consumer player uses it]

**Prevention:**
- **Detect live and do nothing.** Check `!Number.isFinite(video.duration)` and the player's live state, and disable the seek path. Mute-only is an acceptable degraded behaviour there.
- Put live streams explicitly in the out-of-scope list in PROJECT.md so it becomes a documented non-goal rather than a bug report.
- If snapback ever appears on YouTube, "seek past the ad" stops working and the whole layer-3 strategy needs rethinking. Treat this as the highest-impact strategic risk after SSAI.

**Warning signs:** the ad restarting from the beginning immediately after your seek. That is snapback, and it is the signal to stop and re-plan rather than iterate.

**Phase to address:** Skip Core (guard), roadmap risk register (strategic).

---

## Critical Pitfall: `playbackRate` — clobbering the user's setting

**What goes wrong:** You set `playbackRate = 16` during the ad, then restore it wrong, and the user's carefully-chosen 1.5x becomes 1x — or worse, they get stuck at 16x on real content.

**The mechanics:**
- Chrome throws for rates above 16. [MEDIUM — widely reported; the prototype's comment says the same]
- YouTube's own player UI caps at 2x and the player **resets `playbackRate`** on media transitions and reasserts its own value. So your 16x can be silently undone mid-ad, and — more damagingly — your restore-to-user-rate can be undone by the player, or the player's reset can make your restore logic think there is nothing to restore. [MEDIUM]
- Rate changes on the same element the player controls will desync the player's speed menu UI.

**Concrete bugs in the prototype:**

```js
if (video && video.playbackRate !== 16) userRate = video.playbackRate;   // capture
...
if (video.playbackRate === 16) { video.playbackRate = userRate || 1; }   // restore
```

- If YouTube resets the rate to 1 mid-ad, the restore guard `=== 16` is false and **the user's 1.5x is never restored.** Silent, permanent-feeling regression.
- If an ad starts while the rate is already 16 (double-tick, or a leftover from a torn-down previous instance), `userRate` keeps its stale value, and the user's real rate is lost.
- `userRate` and `mutedByUs` are module-scope globals in the content script, so a page-level teardown loses them entirely.

**Prevention:**
- **Question whether you need the rate change at all.** If the seek works, the ad is over in one frame and 16x is irrelevant. If the seek does not work, 16x is a fallback. Making it conditional on "seek failed" removes it from the happy path entirely, and with it the whole clobbering risk class.
- Capture the user's rate **once, on the `ad-showing` false→true edge**, not on every tick, and only if the current rate is not one you set.
- Restore unconditionally on the true→false edge — do not gate the restore on the current rate being your value.
- Restore on teardown too (context invalidation, extension disable, tab close is fine).
- Same discipline for mute: capture `wasMutedByUser` on the entering edge; on exit, restore to that captured value rather than blanket-unmuting. **The prototype's `mutedByUs` flag protects the "user already muted" case but not the "user mutes during the ad" case** — mute during an ad and the extension unmutes you when content starts.
- Prefer the player's API over the element where one exists (`player.setPlaybackRate`), because it keeps the UI in sync — but note that is a MAIN-world call and therefore a v2 concern.

**Warning signs:**
- Speed menu showing 1x while playback is clearly faster (or vice versa)
- Users reporting "my speed keeps resetting"
- Audio appearing where it should not, or silence persisting into content

**Phase to address:** Skip Core.

---

## Critical Pitfall: SPA navigation leaves stale observers and leaked intervals

**What goes wrong:** YouTube never does a full page load. The content script's `document_start` code runs once per hard navigation, and every subsequent video is an in-place DOM swap. Any per-video listener, observer, or interval registered on navigation accumulates. After twenty videos you have twenty observers.

**Community-attested fix pattern** [MEDIUM — multiple extension projects converge on this]:
- Detect navigation on **three independent layers**: the `yt-navigate-finish` event, a URL poll, and a `MutationObserver` on `<title>` as a lightweight fallback. `yt-navigate-finish` alone is not reliable — it is an internal event and YouTube has changed it.
- Register every global listener against a **per-session `AbortController`**, and call `controller.abort()` in `teardown()` on each navigation. One project explicitly documented this as the fix for accumulating listeners.

**The prototype's shape is actually mostly safe** — it uses one singleton interval and one singleton observer installed at `start()`, with no per-video registration. That is a defensible design. But it has the opposite problem: the observer watches `document.documentElement` with `subtree: true, childList: true, attributes: true` and calls `tick()` on **every mutation with no coalescing.** YouTube's DOM churns constantly. This is a hot loop firing hundreds of times per second, each invocation running eight `querySelectorAll` calls across the whole document. [INFERENCE — I read the code, did not profile]

**Prevention:**
- **Coalesce observer callbacks into a single `requestAnimationFrame`.** Set a dirty flag in the observer, do the work once per frame. This alone probably cuts CPU by two orders of magnitude and costs five lines.
- **Scope the observer.** Watch `#movie_player`'s `class` attribute specifically (`attributeFilter: ['class']` on that node), not the whole document. Re-attach when the player node is replaced. The `ad-showing` class flip on the player is the actual signal.
- Keep the 300ms interval as the stated safety net, but make `tick()` cheap enough that it does not matter — early-return if the player class has not changed since last tick.
- Adopt the AbortController + `teardown()` pattern anyway, because you need it for context invalidation regardless.

**Warning signs:**
- Fan spin-up on the watch page
- Chrome task manager showing the tab's CPU climbing over a session
- Performance profile dominated by `querySelectorAll`
- The extension getting slower the longer the tab is open

**Phase to address:** Skip Core.

---

## Pitfall: Ad pods — skipping one ad reveals another

**What goes wrong:** YouTube serves **ad pods** — clusters of ads back to back, explicitly modelled on linear TV. Two back-to-back ads occur on long-form videos (5+ minutes). [HIGH — [YouTube advertising formats](https://support.google.com/youtube/answer/2467968)] Your state machine sees `ad-showing` go true, seeks, sees it stay true (because ad 2 started), and — if it debounces on "already handled this ad" — does nothing for ad 2.

2026 context: YouTube has increased ad load, with more unskippable inventory, and offers advertisers 6s bumper, 15s standard, and 30s formats. [MEDIUM] More ads per pod is the direction of travel, not less.

**Prevention:**
- **The state machine must key on the ad instance, not on the `ad-showing` boolean.** Detect a new ad within a pod by watching for `currentTime` resetting toward 0 while `ad-showing` remains true, or by the ad-counter DOM ("Ad 1 of 2"), or simply by re-running the seek on every tick while `ad-showing` is true and letting the `currentTime < duration - 0.15` guard make it idempotent. The prototype's design happens to do the last of these correctly — preserve that property under any refactor.
- Do not add a "we already skipped this break" latch. It is the obvious optimization and it is wrong.
- Test with a fixture that flips `ad-showing` true, resets `currentTime`, and stays true — that is the pod case, and it is cheap to fixture.

**Warning signs:** first ad skipped, second ad plays in full. This is the classic symptom and it is easy to miss because it looks like intermittent failure.

**Phase to address:** Skip Core, with an explicit unit test in Testing.

---

## Pitfall: Clicking things you should not click

**What goes wrong:** A tick-driven "click everything that looks dismissible" loop fires outside ad breaks and dismisses UI the user wanted, or clicks a survey answer, or interacts with something YouTube can attribute to automation.

**Concrete issue in the prototype:** `clickSkippables()` is called on **every tick, including when no ad is showing**, and the selector list includes `.ytp-ad-survey-answer-button` and `.ytp-suggested-action-badge-dismiss-button-icon`. Clicking a survey answer submits a response on the user's behalf. Dismissing "suggested action" badges removes non-ad YouTube features. [INFERENCE about impact — I read the selector list; I did not verify each element's current behaviour]

**Prevention:**
- Only click inside an ad break. Overlay close buttons are the one legitimate exception, and they should be their own narrowly-scoped pass.
- Never click anything that submits data (surveys). Hide it with CSS instead.
- Prefer CSS hiding over clicking for anything cosmetic. Clicking is a state change; hiding is not. Hiding is also invisible to any behavioural detection.
- Rate-limit clicks. The prototype clicks the same selector set 3+ times per second while an ad shows; a real user clicks once.
- **Do not hide `.ytp-paid-content-overlay`.** That is the "includes paid promotion" disclosure — a regulatory disclosure, not an ad. Hiding it is both a bad-citizen move and a plausible review finding under deceptive behaviour. It is currently in the prototype's CSS. Remove it. [INFERENCE on the review risk; the disclosure's nature is factual]
- `ytmusic-mealbar-promo-renderer` in the CSS targets music.youtube.com, which PROJECT.md places out of scope. Remove — dead selectors are review surface with no benefit.

**Warning signs:** users reporting that YouTube features "disappeared"; unexplained survey responses in a Google account.

**Phase to address:** Network+Cosmetic (CSS audit) and Skip Core (click gating).

---

## Pitfall: Breaking things for YouTube Premium users

**What goes wrong:** A Premium user installs the extension, gets no ads anyway, and your code still runs its full tick loop, mutates `playbackRate`, and possibly misfires on a false-positive `ad-showing`. Best case it is wasted CPU; worst case it breaks playback for someone who is paying not to have this problem.

**Prevention:**
- Add a cheap Premium/no-ads detection and go fully dormant: if no ad has been observed in the session and the account shows Premium indicators, stop the interval and rely on the observer alone.
- Even without detection, make the idle path near-free (see the coalescing/scoping fixes above) so a Premium user pays nothing.
- Never mutate `playbackRate` or `muted` unless `ad-showing` is genuinely true and a video ad is genuinely playing.
- **False positives are the real risk.** `ad-interrupting` and `ad-showing` are also used in contexts other than a playing video ad. The prototype treats `ad-showing || ad-interrupting` as "seek to end" — if either class appears without an ad in the `<video>`, **you seek the user's actual video to its end.** That is the worst possible failure mode and it is one class-name change away. [INFERENCE — high-impact, worth an explicit guard]
- **Guard the seek with a sanity check:** only seek if the current `duration` is short (ads are ≤ ~90s; a real video is usually longer) *and* the ad UI is present *and* the duration differs from the duration you recorded for the content video. Belt and braces on the one operation that can destroy the user's session.

**Warning signs:** anyone reporting "it skipped to the end of my video." Treat this as a P0 and ship a fix same-day.

**Phase to address:** Skip Core — the seek guard is arguably the single most important safety requirement in the project.

---

## Pitfall: Breaking seek / quality / fullscreen / theater controls

**What goes wrong:** Aggressive CSS hiding catches player chrome; a `MutationObserver` that removes nodes fights the player's own rendering; direct element mutation desyncs the player's control state.

**Prevention:**
- Never `display: none` anything matching `.ytp-` outside a tightly-audited allowlist — `.ytp-` is the player's own control namespace, not an ad namespace.
- Prefer `remove()` on YouTube's ad *renderer* custom elements (`ytd-*-ad-*-renderer`) and CSS hiding on overlays. Do not remove nodes the player owns.
- After every change to the selector list, manually exercise: scrub the timeline, change quality, toggle fullscreen, toggle theater, use the speed menu, use `j`/`k`/`l` and arrow-key shortcuts. Put this in a written manual-QA checklist because it is not automatable cheaply.
- **Never remove nodes on a MutationObserver callback triggered by your own removal.** Infinite loop; the observer fires on your mutation.

**Warning signs:** fullscreen exiting immediately; the scrubber not responding; the settings gear doing nothing.

**Phase to address:** Network+Cosmetic, with the manual checklist owned by Testing.

---

# Part 5 — Detection and the arms race

## What YouTube actually detects [MEDIUM — no official documentation exists; this is the consensus across ad-blocker vendor blogs and community sources, all of which are inferring]

The reported signals, in rough order of how directly they are attested:

1. **Ad network requests that do not complete.** YouTube checks whether ad-related requests loaded correctly. The named endpoints across sources: `/pagead/`, `/api/stats/ads`, `/youtubei/v1/player/ad_break`, plus `doubleclick.net` and `googlesyndication.com`.
2. **Missing DOM elements.** The player verifies ad elements rendered; absence is read as a blocker.
3. **Missing playback beacons.** Ad playback progress pings that never fire.
4. **Altered playback behaviour** — sources describe monitoring "delivery paths" and playback behaviour, which is the vaguer and more concerning category for a seek-based approach.

**Enforcement**: a modal ("Ad blockers are not allowed on YouTube" / "Ad blockers violate YouTube's Terms of Service"), then playback pausing or blocking. There are also reports of **deliberate playback delay** — a black screen for roughly the length of a pre-roll — served to suspected blocker users. [MEDIUM]

## The specific finding that matters most for this project

**The prototype's DNR ruleset actively works against the project's own stated detection strategy.**

PROJECT.md's strategy is: *"Because layer 3 lets the ad request through and only changes local playback, it trips YouTube's anti-adblock detection less often than hard request blocking does."* That reasoning is sound. But `rules.json` then blocks:

- Rule 6: `/api/stats/ads` — the ad playback telemetry beacon
- Rule 8: `/youtubei/v1/player/ad_break` — an ad-break endpoint
- Rule 5: `/pagead/` on youtube.com
- Rule 7: `/ptracking`

Three of these are exactly the endpoints community sources name as anti-adblock detection signals. **Blocking the beacon that reports "the ad played" is the loudest possible statement that an ad blocker is present**, and it is far louder than seeking the video locally would be. Rules 5-8 plausibly *cause* the enforcement dialog that layer 3 was designed to avoid provoking. [INFERENCE — this is reasoning from verified premises, not a measured result. It is the single highest-value experiment in the project.]

**Recommended experiment, early:** run three profiles for a week each — (a) all layers, (b) layers 2+3 only with all same-origin youtube.com DNR rules removed (keep only the third-party hosts: doubleclick, googlesyndication, googleadservices, adservice.google), (c) layer 3 only. Record enforcement-dialog frequency. If (b) or (c) sees fewer dialogs, the network layer is a net negative on youtube.com origins and should be trimmed to third-party hosts only. This also shrinks the ruleset, which helps at review.

## Fragile vs durable, ranked

| Approach | Durability | Why |
|---|---|---|
| Seek the `<video>` when the player says an ad is showing | **Most durable of the available options** | Depends on one class name and standard HTMLMediaElement behaviour. Nothing to block. But see SSAI below. |
| CSS hiding by selector | Fragile | Every YouTube renderer rename breaks it. High churn, zero risk. |
| Blocking third-party ad hosts via DNR | Moderately durable | Hosts change slowly. Low detection value to YouTube since these are shared with the wider ad ecosystem. |
| Blocking same-origin youtube.com ad endpoints | **Fragile and actively counterproductive** | Endpoint paths change, and blocking them is the detection signal. |
| Clicking skip buttons | Fragile | Selector churn plus a behavioural signature. |
| Removing the enforcement dialog DOM | **Most fragile and most adversarial** | See below. |
| MAIN-world player-response interception (v2) | Powerful but highest maintenance | Depends on undocumented internal response shapes that change without notice. |

## What has actually been patched, historically

The clearest documented data point: **RemoveAdblockThing**, the best-known userscript for removing YouTube's anti-adblock popup, was **archived read-only on 2024-12-24**. Its README describes *"having a fun battle against youtube to the point were youtube was aware of this project and actively taking measures against it and then we would find ways around it."* The author's closing advice is telling — they now recommend using a normal ad blocker instead, on the grounds that *"these adblockers used to be blocked, now they work just fine on youtube."* [HIGH — read the repo directly, 2026-08-13]

Two lessons:
1. YouTube demonstrably targeted a specific popup-removal project by name-recognizable behaviour, and it became an unsustainable maintenance burden for a solo maintainer. That is precisely this project's shape.
2. The pressure eased afterward. The arms race is cyclical, not monotonic.

## The risk profile of dismissing the enforcement dialog

**Concrete risks, in order:**

1. **Maintenance burden.** The dialog's DOM (`ytd-enforcement-message-view-model`, `tp-yt-paper-dialog`, `tp-yt-iron-overlay-backdrop`) is renameable at will. This will break more often than anything else in the codebase.
2. **Escalation.** Removing the dialog is the one behaviour that is unambiguously adversarial rather than merely local. The historical record shows YouTube responding to exactly this.
3. **Breakage-under-change.** The prototype's `dismissEnforcementDialog()` removes the dialog and calls `video.play()`. If YouTube changes the enforcement to pause the video *and* invalidate the stream, force-playing produces a black screen loop rather than working playback. The prototype's approach assumes the dialog is purely cosmetic; that assumption has a shelf life.
4. **A wrong-toggle bug, today.** `dismissEnforcementDialog()` is gated on `settings.hideStatic`. PROJECT.md requires *"User can toggle enforcement-dialog dismissal separately from ad skipping."* It is currently wired to the cosmetic-hiding toggle. Fix in Settings/State.

**Prevention:**
- Keep the dialog dismissal **off by default** and behind its own toggle, as PROJECT.md already specifies. Default-off is materially different from default-on both in maintenance cost and in how a reviewer reads the extension.
- Prefer **avoidance over dismissal** — the trimmed DNR ruleset experiment above is avoidance, and it is strictly better.
- Instrument it: count dialog appearances locally (in memory, not transmitted) so you can tell whether avoidance is working before you reach for dismissal.
- Have a documented kill decision: if the dialog handler needs fixing more than once a month, turn the feature off rather than maintaining it.

## The strategic threat: server-side ad insertion

**SSAI stitches the ad into the video stream server-side, so ad and content arrive as one indistinguishable stream.** YouTube was reported testing this in 2024, and 2026 sources describe it as a live cause of ad blockers failing. It breaks SponsorBlock because all timestamps shift by the ad duration. [MEDIUM — widely reported by AdGuard, Ghostery, and news outlets; I could not verify the current deployment percentage on desktop web, and sources do not agree on how broadly it is rolled out]

**What it means for this project specifically:**
- The DNR layer becomes fully useless against in-stream ads (it already is).
- The CSS layer is unaffected.
- **The seek layer's fate depends on whether the player still exposes `ad-showing` and still permits seeking through the stitched segment.** If YouTube marks the ad segment in the player (which it must, to render the "Ad" badge and skip button), a client-side seek may still work. If it applies snapback, it does not.
- This is not something to design around now. It is something to **write into the risk register with a defined trigger**: "if `ad-showing` stops appearing, or a seek gets snapped back, the layer-3 strategy is dead and the project needs re-planning, not patching."

---

# Part 6 — Testing traps

## Critical Pitfall: Building the Playwright E2E against real YouTube as a gate

**What goes wrong:** The E2E suite becomes the bottleneck. It fails for reasons unrelated to the code, and the team either spends its time nursing it or starts ignoring red builds — which is worse than not having the test.

**Why real-YouTube E2E is structurally flaky, specifically:**

1. **YouTube does not reliably serve ads to fresh automated profiles.** This is the fundamental problem, and it is not solvable by better test code. No ad means the assertion "the ad was skipped" has nothing to assert against. A passing test and a broken extension are indistinguishable.
2. **Bot detection.** Playwright drives Chromium over CDP, and anti-bot systems detect CDP-related runtime objects and CDP timing anomalies directly. Headless has its own fingerprint on top. [MEDIUM]
3. **Consent and sign-in interstitials.** Cookie/consent dialogs (region-dependent), "sign in to confirm you're not a bot" walls, and age gates all appear non-deterministically.
4. **DOM churn.** The selectors under test are the ones YouTube renames — so the test breaks for the same reason production breaks, but with no user impact to justify the emergency.
5. **Extension loading constraints.** `launchPersistentContext` with `--load-extension` and `--disable-extensions-except` is mandatory. Playwright dropped MV2 support; MV3 service workers are reachable via `context.serviceWorkers()`. But **headed mode remains the reliable configuration** — Chrome's newer headless can load extensions in some configurations, but it is not dependable. Headed in CI means xvfb or a Windows runner with a desktop session. [MEDIUM — [Playwright Chrome extensions docs](https://playwright.dev/docs/chrome-extensions) plus 2026 secondary guides]
6. **Service worker suspension in tests.** MV3 SWs suspend after ~30s idle and restart, but Playwright keeps the same `Worker` object and does not emit a new `serviceworker` event — so a test that waits for the event after a suspension hangs. [MEDIUM — single secondary source, but consistent with the documented lifecycle]

**What to actually build — a three-tier pyramid:**

**Tier 1 — Pure unit tests (the bulk, and where the rigor belongs).**
Extract the ad decision into a pure state machine with no DOM access:

```ts
type PlayerSnapshot = {
  adShowing: boolean;
  currentTime: number;
  duration: number;      // may be NaN or Infinity
  playbackRate: number;
  muted: boolean;
  isLive: boolean;
  videoIdentity: number; // increments when the element is replaced
};
type Action =
  | { kind: 'seek'; to: number }
  | { kind: 'setRate'; to: number }
  | { kind: 'setMuted'; to: boolean }
  | { kind: 'none' };

function decide(prev: State, snap: PlayerSnapshot): [State, Action[]];
```

This makes every pitfall in Part 4 a fast, deterministic test: `duration = NaN`, `duration = Infinity`, ad pod (`currentTime` resets while `adShowing` stays true), element swap mid-ad, user mutes during ad, user rate 1.5x, Premium (never `adShowing`), context teardown mid-ad. Run in milliseconds, never flaky. **This is where the "core ad-decision logic is unit tested" requirement is genuinely satisfied**, and it is a better learning artifact than a flaky browser test.

**Tier 2 — Fixtured DOM harness (the missing middle, and the highest-leverage thing to build).**
A static HTML page served locally that reproduces the parts of YouTube the extension touches: a `#movie_player` div whose `class` you can flip to `ad-showing`, a real `<video class="html5-main-video">` playing a local sample file, the skip-button DOM, the enforcement-dialog DOM. Load the real extension against it with Playwright.

This tests the *real content script* against a *real video element* with *real seek semantics* — deterministically, offline, in headless, in CI, in under a second. You script the ad: flip the class, swap the source, reset `currentTime`, fire `durationchange`. Every scenario is reproducible, including ones real YouTube would never hand you on demand.

Capture the fixtures from real YouTube (save the player subtree DOM as a snapshot) and refresh them periodically. The fixture-refresh step doubles as your early warning system for selector drift.

**Tier 3 — One real-YouTube smoke test, non-blocking.**
Exactly one test, run headed, tagged `@smoke`, **excluded from the merge gate** and run on a schedule (nightly) with alerting rather than build-failing. It should assert only things that are stable:

- the extension loads and the service worker is reachable
- navigating to a known watch page produces no uncaught errors from the extension
- the video's `currentTime` advances (i.e. we did not break playback)
- the extension's own state reports "player detected"

It should **not** assert "an ad was skipped" — you cannot guarantee an ad. Log ad-skip observations as telemetry-for-you, not as an assertion.

Practical settings for this test: `launchPersistentContext` with a **committed, pre-warmed user-data-dir** (consent already accepted, some watch history) rather than a fresh profile — this materially improves both the ad-serving rate and the bot-detection profile. Set `retries: 2`. Set a generous timeout. Handle the consent dialog explicitly rather than hoping.

**On bot detection specifically:** do not go down the stealth-plugin route. Sources are clear that stealth is a losing arms race in 2026, and it also puts you in an adversarial posture with Google using an account you presumably care about. If real-YouTube testing is being detected, that is a signal to lean harder on Tier 2, not to escalate.

**Is real-YouTube E2E viable at all?** Yes, as a *canary*, not as a *gate*. The honest recommendation: build Tier 1 and Tier 2 properly, build exactly one Tier 3 test because the project charter asks for it and it is a legitimate learning exercise, and never let Tier 3 block a merge.

**Warning signs:**
- The E2E test has a `retry: 5`
- Anyone has added `test.skip()` with a "flaky" comment
- The suite passes on a day you know the extension is broken
- CI runtime dominated by one test

**Phase to address:** Testing — and Tier 1 requires that Skip Core was *designed* as a pure function from the start. If Skip Core ships as DOM-entangled imperative code, Tier 1 is not retrofittable without a rewrite. **This is the strongest architectural constraint in this document.**

---

# Part 7 — Legal and ToS framing

Kept factual and brief, as requested.

**Ad blocking is legal, and ad blockers are mainstream software.** Ad blockers are distributed openly on the Chrome Web Store, including YouTube-specific ones, and there is no clause in Chrome Web Store policy prohibiting ad blocking. [HIGH]

**The active legal question is in Germany, and it is unresolved.** In *Axel Springer v. Eyeo*, Springer argues that an ad blocker's modification of the browser's DOM and CSSOM infringes its copyright in a computer program under §69a UrhG. The Hamburg Higher Regional Court found for Eyeo in 2022. On **2025-07-31 the German Federal Court of Justice (BGH) set that aside and referred the case back to Hamburg**, holding that the appeals court erred in concluding no infringement of the right to modify a computer program, and that bytecode from which browser VMs generate object code may itself be protected. The case is pending. [HIGH — [Norton Rose Fulbright](https://www.insidetechlaw.com/blog/2025/08/german-federal-court-refers-ad-blocker-case-back-to-hamburg-higher-regional-court), [heise](https://www.heise.de/en/news/Copyright-Springer-vs-Adblock-Plus-enters-another-round-10505898.html), [The Register](https://www.theregister.com/2025/08/15/german_court_ruling_ad_blocking/)] This concerns commercial ad blockers and German copyright law; it is not a criminal matter and it does not affect an individual user.

**YouTube's ToS position:** YouTube states that ad blocking violates its Terms of Service and surfaces this in the enforcement dialog. YouTube's ToS provides that accounts which repeatedly or aggressively violate its policies may be suspended. [HIGH that YouTube asserts this]

**What has actually been reported to happen, versus what has not:**

| Reported and attested | Status |
|---|---|
| Enforcement modal blocking playback | Widely reported [HIGH] |
| Three-strike flow before playback is blocked | Reported from YouTube's own 2023 statements [MEDIUM] |
| Playback delay / black screen for suspected blocker users | Reported 2025-2026 [MEDIUM] |
| Videos refusing to play until the blocker is disabled | Widely reported [HIGH] |
| **Account suspensions or bans for ad blocking** | **No confirmed cases.** One 2026 source states such measures "have yet to be enforced" while noting Google appears to be signalling the possibility. Reporting on "ad blocker bans" refers to playback blocking, not account termination. [MEDIUM — a negative claim, so hold it loosely; absence of reports is not proof of absence] |

**Practical implications for the roadmap:**
- Do not make claims in the store listing or README about legality, ToS, or Google's intentions.
- Do state plainly in the README that YouTube considers ad blocking a ToS violation, so users make an informed choice. This is an honesty measure, not a legal one.
- Consider testing with a secondary Google account rather than a primary one. This is cheap and hedges a low-probability, high-annoyance outcome. Not alarm — just not using your main account as the test subject.
- The German case is worth a calendar reminder, not a design change.

---

# Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|---|---|---|---|
| Selectors scattered across content script, CSS, and DNR rules | Faster to write each layer | Every YouTube rename is a hunt across three file types; nothing is testable | **Never** — PROJECT.md already identifies centralization as the mitigation. Make it one typed module that generates the CSS and exports the query strings. |
| Skip logic written imperatively against the DOM | Ships fastest | Tier 1 unit tests become impossible; the "core logic is unit tested" requirement cannot be met without a rewrite | **Never** — this is the load-bearing architectural decision |
| Single `settings` blob in `chrome.storage` | One read, one write | Every partial update is a read-modify-write race | Acceptable if exactly one context ever writes it; otherwise split into keys |
| `setInterval` polling as the primary detection mechanism | Trivially correct | CPU cost, and a 300ms floor on reaction time that fights the ≤300ms requirement | Acceptable as a **safety net** behind event-driven detection, which is how PROJECT.md frames it. Not acceptable as the primary. |
| Skip counter / badge | Visible feedback that it works | Store single-purpose surface, a storage race, and a reason for the service worker to exist at all | Acceptable in v1 only if it is framed strictly as "the extension is working" and implemented as an in-memory session count with no persistence |
| Blocking same-origin youtube.com ad endpoints via DNR | Feels thorough | Plausibly *causes* the enforcement dialog the project is trying to avoid; brittle paths | Only after the A/B experiment in Part 5 shows it does not increase dialog frequency |
| Dismissing the enforcement dialog by DOM removal | Unblocks playback today | Highest-churn code in the project; escalation risk; assumes the dialog is cosmetic | Acceptable as a **default-off, separately-toggled** fallback, exactly as PROJECT.md specifies |
| `all_frames: true` | "Covers everything" | N× CPU on a page with many frames, for zero core-value gain | Never for v1 |
| Fetching selectors from a remote URL | Fix breakage without a store round-trip | Uncertain RHC compliance; a non-YouTube host permission; store review surface | Not in v1. Revisit only with a written justification and an appeal plan. |
| Shipping a `.crx` on GitHub | Looks like a real installer | Does not install; generates support burden and erodes trust | **Never** — ship a zip with load-unpacked instructions |

---

# Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|---|---|---|
| Chrome Web Store review | Batching many changes into one submission and treating rejection as catastrophic | Publish a minimal compliant v1 early; iterate in small diffs. A rejected update leaves the live listing untouched. [HIGH] |
| CWS permission justification | Writing the justification after submitting, from the manifest | Write one sentence per permission first; delete any permission whose sentence is hard to write |
| CWS privacy fields | Declaring "no data collected" while a dependency phones home | Enforce a zero-outbound-request invariant with a bundle-scanning test |
| `declarativeNetRequest` | Assuming a rule works because it looks right | Test every rule with `testMatchOutcome`, including negative cases (especially `googlevideo.com`) |
| `chrome.storage` | `get` then `set` of a derived value | One writer per key; separate keys per setting; message-pass from other contexts |
| MV3 service worker | Module-scope state; unawaited async after `sendResponse` | All state in storage; `return true` and respond after the await |
| Content script ↔ service worker | Assuming the SW is alive | Every `sendMessage` guarded by a context-alive check and a catch; the SW must be able to cold-start into a correct state |
| YouTube DOM | Caching element references | Re-query every tick; detect element identity change as a state reset |
| YouTube SPA router | Relying on `yt-navigate-finish` alone | Three layers: the event, a URL poll, and a `<title>` observer |
| HTMLMediaElement | `currentTime = duration` without guards | `Number.isFinite(duration) && duration > 0`, seek to `duration - 0.1`, verify the seek landed |
| Playwright + MV3 | `chromium.launch()` and headless by default | `launchPersistentContext` + `--load-extension` + `--disable-extensions-except`; headed for the real-site test; SW via `context.serviceWorkers()` |
| Self-hosted distribution | `.crx` + `update_url` for consumers | Zip + load-unpacked; `key` in the local build only; reserve `update_url` for enterprise contexts |

---

# Performance Traps

Scale here means "time on a single tab", not users.

| Trap | Symptoms | Prevention | When it breaks |
|---|---|---|---|
| Uncoalesced `MutationObserver` on `document.documentElement` with `subtree: true` | Fan noise; tab CPU 10-30%; profile dominated by `querySelectorAll` | Set a dirty flag, do work once per `requestAnimationFrame`; scope the observer to `#movie_player`'s `class` attribute | Immediately on any watch page — YouTube's DOM churns constantly |
| 8× `querySelectorAll` over the whole document per tick | Same as above, plus a 300ms floor of constant work | Early-return if the player class is unchanged; scope queries to the player subtree | Immediately |
| `all_frames: true` multiplying the above by frame count | CPU scales with iframe count | `all_frames: false` | Immediately on the watch page |
| Leaked observers/listeners across SPA navigation | CPU climbs steadily over a session; memory grows | Per-session `AbortController` + `teardown()` on every navigation | After ~10-20 video navigations |
| Orphaned content script after extension reload | Two generations of logic on one `<video>`; erratic behaviour | `chrome.runtime?.id` liveness check + teardown | Every extension auto-update with tabs open |
| Service worker cold-starting on every message | 50-200ms latency on the skip counter path | Do not put anything latency-sensitive in the SW; the skip path should never touch it | Constantly, after 30s idle |
| DNR ruleset re-enabled/disabled repeatedly from `onChanged` | Ruleset flapping; requests intermittently unblocked | Debounce; compare before writing; single owner | On rapid toggling |

---

# Security Mistakes

Domain-specific, beyond general web security.

| Mistake | Risk | Prevention |
|---|---|---|
| Committing the extension's private signing key | Anyone can sign an impostor build with your extension ID and distribute it | Keep the `.pem` out of git from the first commit; `.gitignore` it before generating it; back it up outside the repo |
| Running the content script in the MAIN world (v2) | You lose the isolated-world boundary; page script can see and tamper with your code, and your code runs with page privileges | Keep v1 fully in the isolated world. For v2, inject the narrowest possible MAIN-world shim and pass data back via `CustomEvent`, never expose extension APIs |
| Trusting DOM content read from YouTube | Text/attributes from the page are attacker-controllable in principle | Never `innerHTML` anything derived from page content; `textContent` only |
| A remote selector/rule list | A compromised host can make your extension hide or block arbitrary things for every user, silently | No remote fetch in v1. If ever added: pin, sign, and validate against a strict schema |
| Over-broad host permissions | A future compromise of the extension (or of a dependency) reaches every site the user visits | `*://*.youtube.com/*` only; narrow content script `matches` to `/watch*` if scope allows |
| `eval` / `new Function` anywhere, including in a bundled dependency | MV3 CSP violation and an automatic RHC rejection | Bundle with a config that fails the build on `eval`; audit the dependency tree before submission |
| Supply chain in the build tooling | A malicious dev dependency injecting code into the shipped bundle — this has happened to real ad blockers (a 10M-install Chrome ad blocker was found with dormant script-injection capability in June 2026) [MEDIUM] | Lockfile committed; minimal dependency count; review the built bundle before submission; `npm ci` in CI |

---

# UX Pitfalls

| Pitfall | User impact | Better approach |
|---|---|---|
| Unmuting a video the user muted themselves during an ad | Sudden loud audio | Capture the mute state on the ad-start edge; restore to the captured value, and re-capture if the user changes it mid-ad |
| Losing the user's playback speed | Their 1.5x silently becomes 1x, permanently-feeling | Restore unconditionally on the ad-end edge; better, avoid touching rate on the happy path |
| Seeking a real video to its end on a false positive | Catastrophic — destroys their session | Guard the seek with a duration sanity check and require positive ad evidence |
| Leaving the video at 16x after a crash or reload | Unwatchable, and the user has no idea why | Restore on teardown, including context invalidation |
| A toggle that requires a page reload to take effect | Feels broken | `chrome.storage.onChanged` in the content script applying live — the prototype does this, keep it |
| The toggle appearing not to work because CSS is manifest-injected | User turns it off and ads are still hidden until reload | Toggle a class on `<html>` (as the prototype does) and make sure it applies immediately in both directions |
| An extension that silently does nothing after YouTube renames a class | The user does not know it is broken; they assume YouTube changed | A visible health indicator in the popup: "player detected / ad detection active / last skip 2 min ago" |
| Fighting a Premium user's ad-free playback | Breaks something that already worked | Detect and go dormant |
| A badge counter that is obviously wrong | Erodes trust in everything else | Either make it right or remove it |
| Install instructions that only the author can follow | The GitHub fallback is useless in practice | Have someone else follow the written steps on a clean profile before release |

---

# "Looks Done But Isn't" Checklist

- [ ] **Pre-roll skipping:** Often tested only on SPA navigation. Verify on a **hard reload** of a watch URL and on a **cold profile**, where the storage read races page load.
- [ ] **Ad skipping:** Often tested against a single ad. Verify against an **ad pod** — skip one, confirm the second is also skipped.
- [ ] **Mute restoration:** Often tested with the default unmuted state. Verify: user mutes *during* the ad; user had already muted before the ad; extension reloads mid-ad.
- [ ] **Playback rate:** Often tested at 1x. Verify at 1.5x, and verify after YouTube resets the rate mid-ad.
- [ ] **Live streams:** Often untested entirely. Verify the extension does not seek, does not throw, and does not jump the user to the live edge.
- [ ] **Premium:** Often untested. Verify the extension is inert and cheap when no ads are served.
- [ ] **Toggles:** Often tested one-way. Verify off→on and on→off, both taking effect without a reload, and surviving a browser restart.
- [ ] **Enforcement toggle:** Verify it is wired to its **own** setting, not to `hideStatic`. (Currently a real bug in the prototype.)
- [ ] **Player controls:** Verify scrub, quality menu, fullscreen, theater, speed menu, and `j`/`k`/`l` shortcuts after every selector-list change.
- [ ] **DNR rules:** Often assumed to work. Verify each rule fires with `testMatchOutcome`, and verify `googlevideo.com` does **not** match.
- [ ] **Extension reload:** Verify a tab open across an extension reload does not end up with a stuck fast/muted video.
- [ ] **Permissions:** Verify every declared permission maps to real code. Verify `youtube-nocookie.com` is gone.
- [ ] **Zero network:** Verify the built bundle contains no `fetch`/`XHR`/`sendBeacon`/`WebSocket`.
- [ ] **Privacy policy:** Verify the URL loads in an incognito window (reviewers click it).
- [ ] **Store copy:** Verify the description, manifest description, README, and privacy policy all state the same single purpose.
- [ ] **GitHub release:** Verify the zip, verify the instructions on a clean profile, verify the extension ID is stable across a folder move (i.e. `key` is present in the local build).
- [ ] **Store zip:** Verify `key` is **absent** from the store build and debug permissions are stripped.

---

# Recovery Strategies

| Pitfall | Recovery cost | Recovery steps |
|---|---|---|
| Store update rejected | **LOW** | The live listing is untouched. Read the violation code, fix, resubmit. Appeal if you disagree — ticket within minutes, reply in up to 3 days. [HIGH] |
| Store listing removed (policy) | HIGH | Existing installs keep working but stop updating. Appeal immediately; in parallel, push the GitHub zip and post the notice in the README. Prepare for a fresh submission under corrected framing. |
| Store listing removed (DMCA) | HIGH | Counter-notice through the store process; rebrand away from the disputed mark if trademark-based. Keep the GitHub path independent so it survives. |
| YouTube renames the ad class | **LOW** if selectors are centralized, HIGH if not | Update one module; ship a GitHub hotfix same-day; submit the store update. This is the argument for centralization made concrete. |
| Enforcement dialog handler breaks | LOW | The toggle is default-off; turn it off and ship. Do not emergency-patch an adversarial feature. |
| Detection escalates (dialog on every video) | MEDIUM | Trim the DNR ruleset to third-party hosts only; disable dialog dismissal; re-run the A/B. If the dialog persists with layer 3 alone, the strategy needs re-planning. |
| Snapback or SSAI kills the seek | **HIGH — project-level** | This is a re-plan trigger, not a patch. Stop, reassess whether v2 MAIN-world interception is viable, and be willing to conclude the project's core value is no longer achievable client-side. |
| Private signing key lost | MEDIUM | You can never update the self-hosted ID. Generate a new key, publish under a new ID, tell users to reinstall. The store ID is unaffected (Google holds that key). |
| Private signing key leaked | HIGH | Rotate immediately; new ID; notify users; the old ID is permanently untrustworthy. |
| Users stuck at 16x after a bad release | MEDIUM | Ship a patch whose first action on load is to reset `playbackRate` to 1 and `muted` to false once. Note this itself clobbers legitimate user settings, so gate it on a one-shot version flag. |
| Playwright suite unmaintainable | LOW | Demote the real-YouTube test to nightly non-blocking. Do this *before* it costs a week, not after. |

---

# Pitfall-to-Phase Mapping

| Pitfall | Prevention phase | Verification |
|---|---|---|
| Excess permissions | Build/Skeleton | Build-time lint cross-referencing declared permissions against API usage; fails the build |
| `youtube-nocookie.com` host | Build/Skeleton | Manifest diff review; grep the built manifest |
| Remotely hosted code | Build/Skeleton | Bundle scan for `fetch`/`eval`/`new Function`; zero non-YouTube host permissions |
| Zero-network privacy invariant | Build/Skeleton | Bundle scan test in CI |
| Store vs local build divergence (`key`, debug perms) | Build/Skeleton | Two build targets; a test asserting the store zip's manifest has no `key` and no `declarativeNetRequestFeedback` |
| Skip logic not unit-testable | **Skip Core (architectural)** | The decision function has zero DOM imports; Tier 1 tests exist and run in <1s |
| `duration` NaN/Infinity | Skip Core | Unit tests for both values |
| Live stream seeking | Skip Core | Unit test with `isLive: true` asserting no seek action |
| Ad pods | Skip Core | Unit test: `currentTime` resets while `adShowing` stays true → a second seek is emitted |
| `<video>` element replacement | Skip Core | Unit test: `videoIdentity` increments mid-ad → state resets cleanly |
| `playbackRate` clobbering | Skip Core | Unit tests: rate 1.5x preserved; player resets rate mid-ad and 1.5x is still restored |
| Mute clobbering | Skip Core | Unit tests: user mutes during ad; user pre-muted |
| False-positive seek on real content | **Skip Core (safety-critical)** | Unit test: `adShowing` true with a 3600s duration → **no seek** |
| `document_start` async gating | Skip Core | Observer installed synchronously; Tier 2 fixture test with an ad at t=0 |
| Uncoalesced observer / CPU | Skip Core | Tier 2 harness with a mutation-count assertion, or a manual profile with a documented budget |
| SPA navigation leaks | Skip Core | Tier 2 harness: 20 simulated navigations, assert observer/listener count is constant |
| Extension context invalidation | Skip Core | Manual: reload the extension with a tab open mid-ad; assert no stuck fast/muted video |
| `all_frames` | Skip Core / Build | `all_frames: false` in the manifest; log-count check on a real watch page |
| DNR rules not matching | Network+Cosmetic | `testMatchOutcome` test per rule, positive and negative, including `googlevideo.com` must-not-match |
| DNR endpoints increasing detection | Network+Cosmetic | The three-profile A/B experiment; record dialog frequency |
| CSS hiding player controls / disclosures | Network+Cosmetic | Manual player-controls checklist; remove `.ytp-paid-content-overlay` and the music.youtube selectors |
| Clicking surveys / non-ad UI | Network+Cosmetic + Skip Core | Click pass gated to ad breaks; survey selectors removed |
| `chrome.storage` races | Settings/State | Single-writer-per-key rule; separate keys; a test that fires 50 concurrent updates and asserts no lost writes |
| Service worker state loss | Settings/State | No module-scope `let` in the SW; a test that forces SW restart and asserts recovered state |
| Enforcement toggle wired to the wrong setting | Settings/State | A test asserting dialog dismissal is controlled by its own key and defaults to **off** |
| Premium users | Settings/State or Skip Core | Manual test on a Premium account; assert dormancy |
| Flaky E2E blocking the build | Testing | Tier 3 is tagged and excluded from the merge gate by configuration, not by convention |
| Real-YouTube test asserting the unassertable | Testing | Review the assertions: no "an ad was skipped" assertion in the gated suite |
| Single-purpose description drift | Distribution | One sentence, four places, checked in a release checklist |
| Privacy policy / data disclosure | Distribution | Policy URL loads in incognito; dashboard fields match the zero-collection reality |
| `.crx` on GitHub | Distribution | The release artifact is a `.zip`; instructions executed by a second person on a clean profile |
| Trademark exposure | Distribution | Name and icon reviewed before the first submission (renaming a live listing is friction) |
| Selector fragility | All phases | One typed selectors module; CSS generated from it; a fixture-refresh job that diffs against live YouTube and alerts on drift |

---

# Sources

**Official Chrome documentation (verified 2026-08-13, HIGH confidence):**
- [Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies) — single purpose, minimum permissions, RHC, privacy policy, limited use
- [Chrome Web Store Ads policy](https://developer.chrome.com/docs/webstore/program-policies/ads) — confirms the ads policy governs ads the extension *displays*, not ad blocking
- [Extensions quality guidelines FAQ](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq) — single-purpose interpretation, permission assumptions
- [Troubleshooting Chrome Web Store violations](https://developer.chrome.com/docs/webstore/troubleshooting) — violation codes (Purple Potassium, Blue Argon, Purple Lithium, Red/Yellow families)
- [Chrome Web Store review process](https://developer.chrome.com/docs/webstore/review-process) — review times, escalation signals, **rejected update does not affect the live listing**, appeal timeline
- [CWS policy updates 2026](https://developer.chrome.com/blog/cws-policy-updates-2026) — Limited Use, disclosure, enforcement from 2026-08-01
- [Deal with remote hosted code violations](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code) — the code/data line
- [Improve extension security](https://developer.chrome.com/docs/extensions/develop/migrate/improve-security)
- [Extension service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) — 30s idle, 5min operation, 30s fetch, alarm minimums
- [chrome.declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)
- [chrome.runtime](https://developer.chrome.com/docs/extensions/reference/api/runtime)
- [Manifest `key`](https://developer.chrome.com/docs/extensions/reference/manifest/key)
- [Prepare to publish: set up distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution) — public/unlisted/private all get the same review
- [Set Chrome app and extension policies (Windows)](https://support.google.com/chrome/a/answer/7532015) — off-store force-install requires AD / Entra ID / Chrome Enterprise Core
- [YouTube advertising formats](https://support.google.com/youtube/answer/2467968) — ad pods
- [Google Ad Manager DAI snapback](https://developers.google.com/ad-manager/dynamic-ad-insertion/sdk/html5/snapback)
- [MDN declarativeNetRequest](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/declarativeNetRequest) — feedback APIs are unpacked-only in Chrome
- [Playwright Chrome extensions](https://playwright.dev/docs/chrome-extensions)

**Community and secondary (MEDIUM/LOW confidence):**
- [RemoveAdblockThing](https://github.com/TheRealJoelmatic/RemoveAdblockThing) — archived 2024-12-24; the author's own account of the arms race. Read directly.
- [crxjs issue #673 — "Extension context invalidated"](https://github.com/crxjs/chrome-extension-tools/issues/673)
- [w3c/webextensions issue #138](https://github.com/w3c/webextensions/issues/138) — content script lifecycle on extension reload
- Chromium-extensions Google Group: [concurrent chrome.storage.local updates](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/y5hxPcavRfU), [remotely-hosted code](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/ks--r5hDNQ0), [`key` field not allowed](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/x_NBS6_-NKs), [self-hosted distribution](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/hx00nL6tA10)
- [Plasmo — Fixing CRX_REQUIRED_PROOF_MISSING](https://www.plasmo.com/blog/posts/crx-required-proof-missing)
- [Jane Street — Chrome extensions: Finding the missing proof](https://blog.janestreet.com/chrome-extensions-finding-the-missing-proof/)
- [AdGuard — YouTube server-side ad insertion](https://adguard.com/en/blog/youtube-server-side-ad-insertion.html)
- [9to5Google — YouTube testing server-side ad injection](https://9to5google.com/2024/06/12/youtube-ad-injection/) (2024, dated)
- [Ghostery — What's happening with YouTube ads and adblock use](https://www.ghostery.com/blog/whats-happening-with-youtube-ads)
- [Chrome ad blocker with 10M+ installs found with dormant script injection](https://thehackernews.com/2026/06/chrome-ad-blocker-with-10m-installs.html)
- [The Register — German court revives ad blocker case](https://www.theregister.com/2025/08/15/german_court_ruling_ad_blocking/), [Norton Rose Fulbright analysis](https://www.insidetechlaw.com/blog/2025/08/german-federal-court-refers-ad-blocker-case-back-to-hamburg-higher-regional-court), [heise](https://www.heise.de/en/news/Copyright-Springer-vs-Adblock-Plus-enters-another-round-10505898.html)
- [EFF — GitHub reinstates youtube-dl](https://www.eff.org/deeplinks/2020/11/github-reinstates-youtube-dl-after-riaas-abuse-dmca)
- [The Register — AdNauseam expelled from Chrome Web Store](https://www.theregister.com/2017/01/05/adnauseam_expelled_from_chrome_web_store/) (2017, dated)
- [qaskills.sh — Playwright Chrome Extension Testing MV3 2026](https://qaskills.sh/blog/playwright-chrome-extension-testing-manifest-v3-2026) (single source for the SW-suspension-in-Playwright detail)

**Direct code reading:** the plain-JS prototype in the repo root (`manifest.json`, `rules.json`, `content.js`, `background.js`, `hide-ads.css`), read 2026-08-13. Specific defects called out above were identified by reading, not by execution — each is marked [INFERENCE] where behaviour was not observed.

# Gaps and open questions

Things I could not resolve, flagged honestly for later phase-specific research:

1. **Actual SSAI deployment on YouTube desktop web in 2026.** Sources agree it exists and is a problem; none give a current rollout percentage or confirm whether the desktop watch page uses it by default. The uBlock discussion I tried to read is from 2021. **This is the single biggest unknown affecting whether the project's core strategy works at all**, and it is cheaply answerable by direct observation before committing to the architecture.
2. **Whether blocking `/api/stats/ads` and `/youtubei/v1/player/ad_break` actually increases enforcement-dialog frequency.** My reasoning says yes; I have no measurement. The A/B experiment in Part 5 resolves it.
3. **Whether YouTube's consumer player applies snapback to client-side seeks through an ad segment.** Snapback exists as a Google Ad Manager DAI feature; whether it is wired into youtube.com is unverified.
4. **The exact current behaviour of the CWS on a `key` field in a non-first upload.** Sources contradict each other. The safe rule (omit from store builds) sidesteps it.
5. **How the 2026-08-01 Limited Use enforcement is being applied in practice.** Twelve days old at time of research. No case reports exist yet.
6. **Whether load-unpacked extensions are being auto-disabled more aggressively in Chrome 149+.** One secondary source asserts progressive tightening with version numbers; I could not corroborate against Chromium release notes. Worth verifying before writing the GitHub install instructions.
7. **Whether a 2025-2026 wave of DMCA takedowns against YouTube-adblock GitHub repos actually occurred.** One source asserted it in passing; I found no primary evidence. Treat as unsubstantiated.

---
*Pitfalls research for: MV3 Chrome extension removing YouTube watch-page ads, dual-distributed via Chrome Web Store and GitHub*
*Researched: 2026-08-13*
