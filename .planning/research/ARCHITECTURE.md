# Architecture Research

**Domain:** Manifest V3 Chrome extension — YouTube desktop watch-page ad suppression
**Researched:** 2026-08-13
**Confidence:** HIGH for MV3 platform behavior (official Chrome docs + MDN BCD + live HTTP verification). MEDIUM for YouTube-internal behavior (verified against uBlock Origin's live filter list dated 2026-08-13 and a live watch-page fetch, but YouTube internals are undocumented and change without notice). LOW for YouTube's private player event API.

---

## Standard Architecture

### System Overview

An MV3 extension of this shape is four processes that share exactly one durable medium (`chrome.storage`) and one volatile medium (the page DOM). Nothing else crosses the boundaries.

```
┌─────────────────────────────────────────────────────────────────────────┐
│  RENDERER PROCESS  —  https://www.youtube.com/watch tab                 │
│                                                                          │
│  ┌────────────────────────────┐      ┌────────────────────────────────┐ │
│  │  MAIN world (page context) │      │  ISOLATED world (extension)    │ │
│  │  ─────────────────────────  │      │  ─────────────────────────────  │ │
│  │  YouTube Polymer app        │      │  content controller            │ │
│  │  #movie_player              │      │   · detector (observe player)  │ │
│  │  window.ytInitialPlayer-    │      │   · actions (mute/seek/click)  │ │
│  │    Response                 │      │   · selector registry          │ │
│  │  window.fetch / XHR         │      │   · settings mirror            │ │
│  │                             │      │                                │ │
│  │  ┌───────────────────────┐  │      │  has: chrome.storage,          │ │
│  │  │ [v2] INTERCEPTOR      │  │      │       chrome.runtime           │ │
│  │  │  world:"MAIN"         │  │      │  cannot see: page JS globals   │ │
│  │  │  run_at:document_start│  │      │                                │ │
│  │  │  hooks fetch/XHR/     │  │      │                                │ │
│  │  │  JSON.parse/          │  │      │                                │ │
│  │  │  ytInitialPlayer-     │  │      │                                │ │
│  │  │  Response             │  │      │                                │ │
│  │  │  no chrome.* access   │  │      │                                │ │
│  │  └───────────┬───────────┘  │      │                                │ │
│  └──────────────┼──────────────┘      └──────────┬─────────────────────┘ │
│                 │                                 │                       │
│                 └──── shared DOM (CustomEvent) ───┘                       │
│                            page-visible                                   │
│                 ┌─────────────────────────────────┐                       │
│                 │ injected CSS (cosmetic layer)   │                       │
│                 └─────────────────────────────────┘                       │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ chrome.runtime.sendMessage (wakes SW)
                                   │ chrome.storage.local (async, cross-context)
┌──────────────────────────────────┴──────────────────────────────────────┐
│  EXTENSION CONTEXTS                                                      │
│  ┌────────────────────────────┐        ┌──────────────────────────────┐ │
│  │  service worker            │        │  popup (action)              │ │
│  │  EPHEMERAL — 30s idle kill │        │  ephemeral, only while open  │ │
│  │   · onInstalled defaults   │        │   · reads/writes storage     │ │
│  │   · DNR ruleset toggle     │        │     DIRECTLY (no SW hop)     │ │
│  │   · badge text             │        │                              │ │
│  │  NO module-scope state     │        │                              │ │
│  └─────────┬──────────────────┘        └──────────┬───────────────────┘ │
└────────────┼───────────────────────────────────────┼─────────────────────┘
             │                                       │
   ┌─────────┴───────────┐              ┌────────────┴───────────┐
   │ declarativeNetRequest│              │ chrome.storage.local   │
   │ engine (browser-side)│              │ ← single source of     │
   │ static rulesets      │              │   truth, the real bus  │
   └──────────────────────┘              └────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| **MAIN-world interceptor** (v2) | Strip `adPlacements` / `playerAds` / `adSlots` from the player response before YouTube's player reads it | Manifest `content_scripts` entry with `world: "MAIN"`, `run_at: "document_start"`. Single self-contained IIFE bundle. Installs `Proxy` wrappers on `fetch` / `XMLHttpRequest` / `JSON.parse` plus a `defineProperty` trap on `window.ytInitialPlayerResponse`. **No `chrome.*` access at all.** |
| **ISOLATED-world controller** (v1) | Detect the ad-showing state, mute + seek, click skip buttons, dismiss enforcement dialog, own the selector registry, mirror settings | Manifest `content_scripts` entry, default `world: "ISOLATED"`, `run_at: "document_start"`. Has `chrome.storage`, `chrome.runtime`. |
| **Cosmetic CSS** | Hide static ad slots declaratively, zero JS cost | `content_scripts[].css`, gated by a class on `<html>` so it can be toggled without re-injection |
| **Service worker** | Install-time defaults, DNR ruleset enable/disable, action badge | `background.service_worker`. Stateless between wakes. Every listener registered synchronously at top level. |
| **Popup** | Settings UI, health/stat display | Reads and writes `chrome.storage.local` directly. Does **not** ask the service worker for data. |
| **DNR static rulesets** | Network layer — third-party ad host blocking | JSON rule files declared in `declarative_net_request.rule_resources`, toggled by the SW |
| **`chrome.storage.local`** | The actual bus and the only durable store | Async KV. `onChanged` fires in every context including a sleeping SW (which it wakes) |

---

## 1. MV3 Component Topology

### What belongs where

| Concern | Home | Why not elsewhere |
|---------|------|-------------------|
| Reading the DOM, seeking the `<video>` | ISOLATED content script | SW has no DOM; popup has a different document |
| Reading/patching page JS globals | MAIN content script | ISOLATED world cannot see `window.ytInitialPlayerResponse` — it's a different V8 context with a different global object |
| `chrome.declarativeNetRequest.updateEnabledRulesets` | Service worker | Not exposed to content scripts |
| `chrome.action.setBadgeText` | Service worker | Not exposed to content scripts |
| Settings persistence | `chrome.storage.local` | Written by popup and content script, read by all |
| Settings UI | Popup | — |
| Ad-skip counter | Content script writes `storage.local` directly | Routing it through the SW wakes the SW on every skip for no benefit |
| Anything at all | **not** an offscreen document | Offscreen exists for DOM APIs the SW lacks (audio playback, clipboard, DOM parsing, WebRTC). This extension needs none of those — every DOM need is already served by a content script running in a real page. Adding one is pure cost. (Offscreen API: Chrome 109+, one document at a time, [docs](https://developer.chrome.com/docs/extensions/reference/api/offscreen)) |

### Service worker lifecycle — verified numbers

From the [official lifecycle documentation](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) (HIGH confidence):

- **30 seconds of inactivity** → terminated. This is the primary timeout.
- **5 minutes** for a single request/event/API call → terminated mid-work.
- **30 seconds** for a `fetch()` response to arrive → terminated.
- "Receiving an event or calling an extension API resets this timer."
- Timer-resetting activities: messages over long-lived ports (Chrome 114+), active WebSockets (Chrome 116+), `connectNative()` (Chrome 105+), messages from offscreen documents (Chrome 109+), extension API calls (Chrome 110+).
- **"Any global variables you set will be lost if the service worker shuts down."**

Chrome 110 changed the model: previously the SW was killed roughly every 5 minutes regardless; now it is a 30s idle timeout that any event resets.

**What breaks when it sleeps, for this extension specifically:**

| State | Breaks on sleep? | Fix |
|-------|------------------|-----|
| `let settings = {...}` at module scope | Yes — silently reverts to defaults on next wake | Read from `chrome.storage.local` inside every handler |
| Skip counter in a module variable | Yes — resets to 0 | `chrome.storage.local` |
| A `setInterval` in the SW | Yes — the interval dies with the worker | `chrome.alarms` (minimum 30s period) — or, better, don't need timers in the SW at all |
| DNR ruleset enabled state | **No** — enabled/disabled state is held by the browser's DNR engine and persists across SW restarts and browser restarts | Still re-assert on `onInstalled` + `onStartup` as a cheap self-heal (the prototype already does this and it is correct) |
| Badge text | **No** — badge state persists on the action, not in the SW | — |
| `chrome.runtime.onMessage` listener | No, *if* registered synchronously at top level. Registering it inside an `await` chain or a callback means the wake-up event is missed. | Top-level, synchronous, first thing in the file |

**The single hardest rule:** every listener must be registered on the synchronous first pass of the service worker script. A `chrome.storage.local.get().then(() => chrome.runtime.onMessage.addListener(...))` pattern will work in development (the SW is warm) and fail intermittently in production (the SW cold-starts *because* of the message, and the listener isn't attached yet when the event is dispatched).

### Messaging patterns

| Pattern | Wakes a sleeping SW? | Keeps SW alive? | Cost per use | Right for |
|---------|---------------------|-----------------|--------------|-----------|
| `chrome.runtime.sendMessage` | Yes | No (single event resets 30s timer) | Cold start of the whole worker if asleep — tens of ms plus script eval | Rare, discrete, request/response events |
| Long-lived port (`chrome.runtime.connect`) | Yes on connect | **Yes** — port messages reset the idle timer (Chrome 114+) | Keeps a worker resident for as long as the tab lives | Streaming state, or when you *want* the SW resident. **Wrong here** — a port held open by every YouTube tab defeats the whole point of an ephemeral worker |
| `chrome.storage.local` write | Yes, if the SW has a top-level `storage.onChanged` listener | No | Async write + a SW wake if listening | Durable settings and counters |
| No message at all | — | — | Zero | Best option when reachable |

**Direct answer to the question — content script fires frequently, receiver may be asleep:**

Do not use `sendMessage` per event, and do not use a port. Both are wrong for different reasons: `sendMessage` cold-starts the worker on every event; a port pins the worker awake for the lifetime of the tab.

The correct pattern is **debounce-and-batch in the content script, then write to storage; and eliminate the service worker from the path entirely where possible.**

For this extension the ad-skip counter needs no service worker at all:

```
BAD:   content script --sendMessage per skip--> SW --> storage.local
                                                 ^ cold start per ad

BETTER: content script --debounced (>= 3s) sendMessage--> SW --> storage
                                                 ^ still a cold start per ad

BEST:  content script --debounced write--> storage.local <--read-- popup
                       (content scripts have storage access by default)
       SW only wakes if it registers storage.onChanged for the badge
```

The prototype's 3-second `lastReport` debounce is directionally right. The remaining improvement is to skip the SW hop and have the content script write the counter itself, with the SW subscribing to `storage.onChanged` **only** if badge text is genuinely wanted. If the badge is dropped, the service worker only ever runs on install, on startup, and on settings change — which is exactly the profile MV3 is designed for.

**One correctness caveat:** `storage.local` read-modify-write of a counter from multiple contexts is not atomic. Two tabs skipping ads simultaneously can lose an increment. For a personal stat counter that is acceptable; note it rather than build a lock.

### Storage areas — verified

From [`chrome.storage` docs](https://developer.chrome.com/docs/extensions/reference/api/storage) (HIGH confidence):

| Area | Quota | Content-script access by default | Survives browser restart |
|------|-------|----------------------------------|--------------------------|
| `local` | 10 MB (5 MB ≤ Chrome 113); `unlimitedStorage` raises it | **Yes** (`TRUSTED_AND_UNTRUSTED_CONTEXTS`) | Yes |
| `session` | 10 MB (1 MB ≤ Chrome 111) | **No** (`TRUSTED_CONTEXTS`) unless you call `setAccessLevel` | No — in-memory |
| `sync` | ~100 KB total, 8 KB/item | Yes | Yes, and syncs |
| `managed` | read-only | Yes | Yes |

Use `local` for settings and counters. `sync` is tempting for settings but 8 KB/item plus sync-conflict semantics buys nothing for a four-boolean settings object; and a synced "extension enabled" flag flipping under you on another machine is a confusing bug. `session` is useful for per-browser-session diagnostics (e.g. "which selector broke this session") if you call `setAccessLevel({accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS'})` from the SW first.

---

## 2. ISOLATED vs MAIN World

### The precise distinction

Both worlds run in the **same renderer process**, against the **same DOM tree**, at the same document. They are **different V8 contexts**: different global object, different `Object`/`Array`/`Function`/`JSON` intrinsics, different prototype chains.

| | ISOLATED world | MAIN world |
|---|---|---|
| Sees the DOM | Yes — same nodes | Yes — same nodes |
| Sees `window.ytInitialPlayerResponse` | **No.** `window` is a different object; page globals are invisible | Yes |
| Sees the page's patched `fetch` | No — has its own pristine `fetch` | Yes, and can patch it |
| Can patch what the page sees | Only the DOM | Yes — everything |
| `chrome.storage`, `chrome.runtime` | **Yes** (a documented subset: `dom`, `i18n`, `storage`, `runtime.connect/getManifest/getURL/id/onConnect/onMessage/sendMessage`) | **No.** Zero extension API access |
| Page can read/tamper with your code | No | **Yes.** Chrome's own docs warn: the host page "can access and interfere with the injected script" |
| CSP applied to code it executes | The extension's CSP (`script-src 'self' 'wasm-unsafe-eval' …`, no `eval`, no remote scripts) | **The page's CSP** |
| DOM events from the page | Received (including `CustomEvent`) | Received |

The one-sentence version: **ISOLATED sees the page's *documents*; MAIN sees the page's *JavaScript*.** The v2 goal — read and rewrite a JSON payload before YouTube's player object receives it — is a JavaScript-level concern, therefore it is structurally impossible from ISOLATED. That is not a preference, it is the world boundary.

### Three routes into the MAIN world

| Route | Chrome version | Timing control | Can be toggled at runtime | Verdict for this project |
|-------|---------------|----------------|---------------------------|--------------------------|
| **Manifest `content_scripts[].world: "MAIN"`** | **111+** (Firefox 128+, Safari 18+ — source: [MDN browser-compat-data](https://github.com/mdn/browser-compat-data/blob/main/webextensions/manifest/content_scripts.json), HIGH confidence) | Deterministic `run_at: "document_start"` — the browser injects before any page script | No (it's static) | **Recommended.** Only route with a hard timing guarantee |
| `chrome.scripting.registerContentScripts({world:'MAIN'})` | 102+ for the `world` param on `RegisteredContentScript` | `runAt: 'document_start'`, but registration is async and must complete before the navigation | Yes — `unregisterContentScripts` | Use only if a hard runtime off-switch is required. Carries a real race |
| `chrome.scripting.executeScript({world:'MAIN'})` | 95+ for the `world` param | Fires from the SW after `tabs.onUpdated` — **always too late** for `document_start` interception | Yes | Not viable for interception |
| `<script>` tag injected from an ISOLATED content script | Legacy | Runs when the browser gets to it, after the injecting script | Yes | Not viable on YouTube today — see CSP below |

**On dynamic registration and the ordering race:** the Chromium extensions list has a [documented report](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/xFqeapnCJYI) that the relative execution order of scripts registered via `registerContentScripts` with `runAt: 'document_start'` and `world: 'MAIN'` **changed across a Chromium update**, and that the API "never gave a guarantee about the order of script execution." Compounding this: the service worker must be awake and must have finished registering the script before the user's first navigation. On a cold browser start, opening a YouTube tab directly from a bookmark can beat the registration. Static manifest declaration has neither problem.

### CSP and timing constraints — verified against live YouTube

`curl -I https://www.youtube.com/watch?v=…` on 2026-08-13 returns **three** `Content-Security-Policy` headers (they intersect — a resource must satisfy all three):

1. `script-src 'unsafe-eval' 'self' 'unsafe-inline' https://www.google.com … https://*.youtube.com …` — a host allowlist. `chrome-extension:` is **not** on it.
2. `require-trusted-types-for 'script'` — **Trusted Types is enforced.**
3. `base-uri 'self'; object-src 'none'; script-src 'report-sample' 'nonce-…' 'unsafe-inline' 'strict-dynamic' https: http: 'unsafe-eval'; report-uri …` — nonce + `strict-dynamic`. When `strict-dynamic` is present, browsers that support it **ignore** host allowlists and `'unsafe-inline'`, leaving nonces and script-created-script propagation.

Consequences for the legacy `<script>`-tag injection technique on YouTube specifically:

- `script.src = chrome.runtime.getURL('inject.js')` — blocked by header 1 (`chrome-extension:` not allowlisted) and would additionally require a `web_accessible_resources` entry. Dead.
- `script.textContent = '…'` — subject to header 3's `strict-dynamic` (needs the nonce) *and* to Trusted Types, which guards script-element text sinks.
- The commonly cited workaround — read the `nonce` off an existing `<script>` in the DOM and copy it — is real (the page's nonce is readable from the DOM) but it is a moving target, breaks whenever YouTube tightens things, and looks exactly like the tampering YouTube's detection is watching for.
- There is a countervailing Chromium behavior worth knowing: **ISOLATED-world content scripts get an isolated-world CSP that exempts them from the page's CSP for DOM they create.** A Chrome DevRel-attended [chromium-extensions thread](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/kZkpKcCNawI) has a developer reporting that setting `textContent` on a script element from the isolated world and appending it "doesn't interact with the host page's CSP," even with `require-trusted-types-for` forced on. **Confidence: MEDIUM** — this is a real-world report plus known Chromium isolated-world behavior, not a spec guarantee, and it is exactly the kind of thing that changes between Chrome versions.

**Recommendation, unambiguous:** declare the interceptor in the manifest with `"world": "MAIN"`. The browser performs the injection itself; the page's CSP does not gate it; there is no nonce to steal, no Trusted Types sink to satisfy, no `web_accessible_resources` entry, and no timing race. Set `minimum_chrome_version: "111"`. Every CSP question above becomes moot.

### Timing — measured, not assumed

Fetching the live watch page today and locating the script tags:

- 51 `<script>` tags in the document; the first begins at byte **212**.
- `</head>` ends at byte **702,319**.
- `var ytInitialPlayerResponse = {…}` is assigned by an inline `<script nonce="…">` that is the **first element in `<body>`**, at byte **702,399** of a 1.26 MB document.

`run_at: "document_start"` injects "after any files from `css`, but before any other DOM is constructed" — i.e. before all 51 of those script tags. So a `document_start` MAIN-world script has the entire `<head>` and 700 KB of document to spare before the initial player response is assigned. The timing margin is comfortable; the risk is not "too late," it is "YouTube changed the delivery mechanism."

### How the two worlds talk

There is **no private channel.** Every mechanism is visible to the page:

| Mechanism | Notes |
|-----------|-------|
| `window.postMessage` | Documented approach. Must check `event.source === window` and `event.origin`. Also received by the page and by any other extension's content scripts |
| `CustomEvent` dispatched on a shared node | Slightly lower noise than `postMessage` (no `message` handler collision). Detail payload crosses the world boundary for structured-clonable values |
| `document.documentElement.dataset` / a hidden attribute | Synchronous read; page-visible; good for a small settings flag |
| Page-origin `localStorage` | **Synchronously readable from both worlds** — the ISOLATED content script shares the page's origin storage. This is the only synchronous channel available at `document_start` |

**Recommended shape:**

- **ISOLATED → MAIN (settings):** ISOLATED mirrors `chrome.storage.local` settings into page `localStorage` under a namespaced key. The MAIN interceptor reads it **synchronously** at `document_start`. This solves the bootstrap problem below. Cost: the key is visible to YouTube, and it is a detection surface — use an innocuous name and a compact value.
- **MAIN → ISOLATED (telemetry only):** a `CustomEvent` with a build-time-randomised name carrying "stripped N ad slots." Keep this channel strictly non-load-bearing: if it fails, ad blocking must still work.
- Never route control decisions through the bridge. The interceptor must be able to do its job with zero messages received.

### The bootstrap problem (call this out in planning)

The MAIN interceptor runs at `document_start` and has no `chrome.storage`. The ISOLATED script has `chrome.storage` but its read is **async** and may resolve after YouTube's first player request. So on the very first paint of a cold tab, the interceptor cannot know whether the user has the extension turned off.

Three resolutions, in order of preference:

1. **Synchronous `localStorage` mirror** (above). ISOLATED writes the mirror whenever settings change; MAIN reads it synchronously on boot. First-ever run has no value → fall back to the default. Clean, no race.
2. **Fail-open-to-blocking**: interceptor always installs and always strips; ISOLATED sends a "disabled" message shortly after which un-installs the hooks. One request window of unwanted behavior when disabled. Acceptable, mildly rude.
3. **Dynamic register/unregister** from the SW: `chrome.scripting.registerContentScripts` when enabled, `unregisterContentScripts` when disabled (registrations persist across sessions by default). Correct semantics, but reintroduces the ordering race described above.

---

## 3. The Two Ad-Skipping Techniques, Compared

### Summary table

| | **(a) DOM/player-level (v1)** | **(b) MAIN-world response interception (v2)** |
|---|---|---|
| Runs in | ISOLATED world content script | MAIN world content script, `document_start` |
| Observes | `#movie_player` class list; the `<video>` element | `window.ytInitialPlayerResponse`; `fetch`/XHR responses from `/youtubei/v1/player` |
| Acts on | The already-playing ad | The ad *metadata*, before the player parses it |
| Reaction latency | ~1 frame minimum; **realistically 100–300 ms** | Zero — the ad never enters the player's state machine |
| Visible ad frames | ≥ 1, usually several | Zero |
| Breaks when | YouTube renames a CSS class or custom element | YouTube changes the response field names, the transport, or moves to SSAI |
| Detection profile | Low — nothing is blocked, the ad request succeeds and is reported | Moderate — the response is modified in-page; YouTube probes for patched globals |
| Failure mode | Degrades to "ad plays normally" | Degrades to "ad plays normally" (if written defensively) |
| Can be unit tested | Partly — the decision function can, the DOM interaction needs fixtures | **Fully** — pruning is a pure `PlayerResponse → PlayerResponse` function |

### (a) DOM/player-level — why zero frames is unreachable

The signal path, and where the milliseconds go:

```
YouTube player decides to play an ad
  → ad media attached to <video>, playback begins
  → player element gains class "ad-showing" / "ad-interrupting"   ← the class flip is a
                                                                     CONSEQUENCE of the ad
                                                                     starting, not a precursor
  → MutationObserver callback queued as a microtask
  → callback runs: read classList, resolve <video>
  → video.muted = true                      (audio suppressed here)
  → video.currentTime = video.duration      (seek requested)
  → browser fires `seeking`, discards buffered frames
  → media pipeline re-seeks; `seeked`; frame decode; compositor paint
  → YouTube's own ad state machine observes `ended`, tears down the ad, loads content
  → content first frame paints
```

The class is added **after** the ad's first frame has been handed to the compositor. Even with a zero-cost observer, the first ad frame is already on screen. The observer microtask itself is sub-millisecond; the expensive parts are the seek round-trip through the media pipeline and, dominating everything, YouTube's own state machine noticing the ad ended and swapping the source back. 100–300 ms is a realistic floor, which is why PROJECT.md's "brief visible ad frame, muted" framing is correct and its ~300 ms detection budget is the right target.

Mute must happen **before** the seek and unconditionally, since it is the only part of the sequence that is instantaneous. The requirement "ad audio is never audible" is satisfiable in v1; "no visible frame" is not.

**Failure modes to design against:**

| Failure | Cause | Mitigation |
|---------|-------|------------|
| `video.duration` is `NaN`/`Infinity` | Ad metadata not loaded yet at the moment the class flips | Guard with `Number.isFinite`; retry on the `durationchange` event rather than only on the next poll tick. (The prototype guards but only retries on the next 300 ms tick.) |
| Seek is ignored / clamped | Some ad formats disallow seeking | Fall back to `playbackRate = 16` (Chrome's hard cap) and to clicking the skip button |
| Ad pods (2–3 ads back to back) | Each ad is a separate media load | The detector must be edge-triggered per ad, not per ad-break. Track `loadstart`/`emptied` on the `<video>` |
| Audio leaks on restore | `muted` restored while the next ad in the pod is still loading | Restore only after the class has been absent for N consecutive checks, not on the first non-ad tick |
| `ad-showing` class renamed | YouTube refactor | Selector registry with fallbacks + a health signal (§6) |
| Player is not `#movie_player` | Miniplayer, theater transitions, SPA re-mount | Re-resolve the player on every `yt-navigate-finish` and on observer re-attach |
| User's own playback rate destroyed | We set 16 and restore a stale value | Capture the user rate on the *rising edge* only, and never capture a value of 16 (the prototype does this correctly) |
| **SSAI** | Ad is stitched into the same stream; `duration` is the whole stitched program | No mitigation at this layer. Seeking to `duration` would skip the video |

### (b) MAIN-world response interception — how it is actually done

**Two delivery paths must both be covered.** This is the single most common implementation mistake: covering one and declaring victory.

| Path | When | What to hook |
|------|------|--------------|
| **Cold load** — inline `<script>` assigns `var ytInitialPlayerResponse = {…}` as the first element in `<body>` | Full page load, direct navigation, refresh | `Object.defineProperty(window, 'ytInitialPlayerResponse', { get, set })` installed at `document_start`. The setter prunes, stores privately, and the getter returns the pruned object. Because it is an **object literal**, hooking `JSON.parse` does **not** catch this path |
| **SPA navigation** — `POST /youtubei/v1/player` | Clicking any video from within YouTube | `fetch` and `XMLHttpRequest`. Both are live: uBlock Origin ships **both** `trusted-replace-fetch-response` and `trusted-replace-xhr-response` rules for `www.youtube.com` today, which is strong evidence YouTube uses both transports |

**Critical subtlety about `JSON.parse`:** `Response.prototype.json()` is implemented natively and does **not** call the patchable global `JSON.parse`. Hooking `JSON.parse` will not intercept a `fetch(...).then(r => r.json())`. The structural evidence: uBlock Origin ships `json-prune` (which hooks `JSON.parse`) and `json-prune-fetch-response` (which proxies `fetch` and calls `response.clone().json()`) as **separate scriptlets** — they would be redundant otherwise. Confidence: MEDIUM-HIGH; worth a five-minute console confirmation in the first v2 task rather than being assumed.

**Concrete hook shapes, taken from uBlock Origin's current source** (`src/js/resources/`, read 2026-08-13):

*fetch — proxy, clone, rewrite, reconstruct:*

```ts
self.fetch = new Proxy(self.fetch, {
  apply(target, thisArg, args) {
    const p = Reflect.apply(target, thisArg, args);
    if (!urlMatches(args)) return p;
    return p.then(before => before.clone().text().then(text => {
      const after = prune(text);
      if (after === text) return before;
      const res = new Response(after, {
        status: before.status,
        statusText: before.statusText,
        headers: before.headers,
      });
      // Response ctor resets these; the player reads them.
      Object.defineProperties(res, {
        ok:         { value: before.ok },
        redirected: { value: before.redirected },
        type:       { value: before.type },
        url:        { value: before.url },
      });
      return res;
    }).catch(() => before)).catch(() => p);
  }
});
```

The `Object.defineProperties` restoring `ok`/`redirected`/`type`/`url` is not optional decoration — a freshly constructed `Response` has `type: "default"` and `url: ""`, and code that checks `response.url` will misbehave. Every `catch` returns the original response: **a hook that throws must never break playback.**

*XHR — subclass and override the getters, not `send`:*

```ts
self.XMLHttpRequest = class extends self.XMLHttpRequest {
  open(method, url, ...rest) { /* record url on a WeakMap */ return super.open(method, url, ...rest); }
  get response()     { /* if matched and string, return pruned, memoised by length */ }
  get responseText() { /* delegate to this.response when it is a string */ }
};
```

uBO memoises on `innerResponse.length` so that progressive/streaming reads re-prune only when the body grows. Copy that.

*Anti-detection — the part most implementations miss:*

uBO's `proxyApplyFn` does two things beyond wrapping. It uses a real `Proxy` (so `fn.length`, `fn.name`, identity checks behave), and it patches `Function.prototype.toString` so that a proxied function stringifies as the **original native source**:

```ts
const proxiedToString = new Proxy(Function.prototype.toString, {
  apply(target, thisArg) {
    let real = thisArg;
    for (;;) { const inner = proxies.get(real); if (inner === undefined) break; real = inner; }
    return nativeToString.call(real);
  }
});
Function.prototype.toString = proxiedToString;
```

Without this, `String(window.fetch)` reveals the patch and a one-line detection script wins.

*YouTube's counter-countermeasure — the "locker script":* multiple independent sources (an [iter.ca writeup dated 2025-06-20](https://iter.ca/post/yt-adblock/), and community reports) describe YouTube deploying `Object.defineProperty` to make `window.fetch`, `window.JSON`, `JSON.parse`, `JSON.stringify`, `window.Array`, `Array.prototype.push`, `Array.prototype.forEach` **non-writable and non-configurable** in an A/B test. Because it is a page script, it runs *after* `document_start`. **Whoever locks first wins.** A `document_start` MAIN-world hook is installed before the locker runs and therefore survives — the locker will lock down the *already-proxied* function. This is another concrete argument for the manifest-declared route over anything later. Confidence: MEDIUM (multiple community sources, no vendor confirmation possible).

### What to strip, and what happens if you strip the wrong thing

**Verified current response shape.** Fetching `https://www.youtube.com/watch?v=jNQXAC9IVRw` today (logged out, no ads served) and parsing `ytInitialPlayerResponse` gives these top-level keys:

```
responseContext  playabilityStatus  streamingData  playbackTracking
captions         videoDetails       annotations    playerConfig
microformat      cards              trackingParams adBreakHeartbeatParams
frameworkUpdates
```

`adPlacements`, `playerAds`, and `adSlots` are **absent** in an ad-free response — confirming they are additive top-level siblings, not nested inside something you must preserve. `playerConfig.daiConfig` (Dynamic Ad Insertion config) is present. A direct `POST /youtubei/v1/player` with a `WEB` client context returns a similar top-level shape.

**`adBreakHeartbeatParams` is present even with zero ads.** Do not treat its presence as an ad marker, and do not strip it blindly — uBO's regex uses it only as a *terminator anchor*, never as a target.

**uBO's live rules for `www.youtube.com`** (from `filters.min.txt`, last modified `Thu, 13 Aug 2026 08:40:34 +0000`):

```
##+js(set, ytInitialPlayerResponse.playerAds,    undefined)
##+js(set, ytInitialPlayerResponse.adPlacements, undefined)
##+js(set, ytInitialPlayerResponse.adSlots,      undefined)
##+js(set, playerResponse.adPlacements,          undefined)
www.youtube.com##+js(trusted-replace-fetch-response, '"adPlacements"', '"no_ads"', player?)
www.youtube.com##+js(trusted-replace-fetch-response, '"adSlots"',      '"no_ads"', player?)
www.youtube.com##+js(trusted-replace-xhr-response,
  /"adPlacements.*?("adSlots"|"adBreakHeartbeatParams")/gms, $1, /\/player(?:\?.+)?$/)
```

Two observations that should shape the implementation:

1. **Rename, don't delete.** `"adPlacements"` → `"no_ads"` keeps the JSON structurally identical and valid; the player simply never finds the key it looks for. It is a byte-level string replace, needs no parse/serialise round trip, and cannot corrupt sibling fields. For an object-level prune (the `defineProperty` path) setting to `undefined` is equivalent.
2. **A greedy regex across `adPlacements…` is the dangerous variant.** uBO's XHR rule is non-greedy (`.*?`) and anchored on a known following key. Getting this wrong produces truncated JSON, which produces "An error occurred. Please try again later." A structured prune (parse → delete keys → re-serialise) is strictly safer and is what this project should do, given it already accepts the parse cost.

**Blast radius of stripping the wrong field:**

| Field | If removed/corrupted |
|-------|----------------------|
| `streamingData` | **No video at all.** This is the format/URL manifest |
| `playabilityStatus` | Player cannot decide whether it may play; error paths break; age/region gates misbehave |
| `playbackTracking` | Watch history and resume position stop working; likely read by YouTube as tampering |
| `responseContext` | Visitor identity / session continuity breaks |
| `videoDetails` | Title, duration, channel metadata missing; some UI paths throw |
| `playerConfig` | Playback-rate, audio and DAI configuration lost |
| `adBreakHeartbeatParams` | Present even without ads — unknown consequences; leave it alone |
| Truncated JSON from a greedy regex | Player error, no playback, and it looks like a YouTube outage rather than an extension bug |

**Guardrail to build in from the start:** validate after pruning. If `streamingData` and `playabilityStatus` are not both still present and structurally intact, **discard the pruned object and return the original.** An ad is a far better outcome than a broken player, and this single check converts an entire class of catastrophic bug into a benign one.

### The durability caveat that belongs in the roadmap

Server-Side Ad Insertion (SSAI) plus the SABR/UMP transport is the strategic threat, widely reported through 2024–2026. When ads are stitched into the media stream server-side, **there is no metadata field to strip and no separate ad request to observe.** v2's technique degrades to nothing, and v1's `currentTime = duration` would skip the actual video. Neither layer in this design survives full SSAI rollout. Plan v2 as "the best technique available for as long as it works," not as an endgame, and keep the layers cleanly separable so one can be disabled without touching the other.

---

## 4. declarativeNetRequest Architecture

### The three rule stores

From the [official API reference](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) (HIGH confidence):

| | Static rulesets | Dynamic rules | Session rules |
|---|---|---|---|
| Declared in | `manifest.declarative_net_request.rule_resources` (JSON files) | `updateDynamicRules()` | `updateSessionRules()` |
| Survives browser restart | Yes | Yes | **No** |
| Survives extension update | Yes (shipped with the package) | Yes | **No** — cleared on new version install |
| Count limits | 100 rulesets max, **50 enabled at once**, ≥30,000 rules guaranteed across enabled rulesets | ≥5,000 unsafe, 30,000 safe | 5,000 |
| Toggle at runtime | `updateEnabledRulesets({enableRulesetIds, disableRulesetIds})` | Add/remove rules | Add/remove rules |

"Safe" rules are `block`, `allow`, `allowAllRequests`, `upgradeScheme` — they get the 30,000 quota. "Unsafe" (`redirect`, `modifyHeaders`) get 5,000.

Regex rules: **≤1,000 of each type**, each must compile to under 2 KB. `regexFilter` uses RE2 — no backreferences, no lookahead/lookbehind. Prefer `urlFilter` (`*` wildcard, `|` anchor, `||` domain anchor, `^` separator) which is cheaper and has no count ceiling.

### Toggling at runtime

```ts
await chrome.declarativeNetRequest.updateEnabledRulesets(
  on ? { enableRulesetIds: [id] } : { disableRulesetIds: [id] }
);
```

The manifest's `"enabled"` field is the **initial** state only. The enabled/disabled state lives in the browser's DNR engine, **persists across service-worker restarts and browser restarts**, and is not something the SW must hold in memory. The prototype's pattern — re-assert on `onInstalled` and `onStartup`, and on `storage.onChanged` — is correct as a self-heal, not as a necessity.

### Matching semantics

> "Chrome picks at most one candidate per request … ordering all matching rules by priority. Rules with the same priority are ordered by action (`allow` or `allowAllRequests` > `block` > `upgradeScheme` > `redirect`)."

One rule wins per request. There is no rule chaining. `initiatorDomains` "matches against the request initiator and not the request url" — the prototype's `requestDomains` (which matches the *target*) is the right choice for the `/pagead/` style rules and would be wrong if the intent were "requests originating from YouTube."

### The limitation that determines this project's architecture

**declarativeNetRequest cannot read or modify response bodies. There is no MV3 equivalent of `webRequest.filterResponseData`, and Chrome has never signalled intent to add one.**

This is why the v2 layer must live in the page. uBlock Origin's own YouTube rules make the split visible: it ships `||www.youtube.com/youtubei/v1/player?$xhr,1p,replace=/"adPlacements"/"no_ads"/` — a network-level response rewrite — which is **Firefox-only**, because Chromium has no mechanism to honour it. On Chromium, uBO falls back to exactly the in-page scriptlets described in §3.

### Safe to block vs. what breaks playback vs. detection risk

| Target | Verdict | Evidence |
|--------|---------|----------|
| `doubleclick.net`, `googlesyndication.com`, `googleadservices.com`, `adservice.google.com` | **Safe.** Third-party, not on the playback path | Generic blocking, uncontroversial. Note: little effect on in-stream ads |
| `ads.youtube.com` | **Safe** | uBO ships `\|\|ads.youtube.com/\|$xhr,3p,redirect=noop.txt` |
| `*.googlevideo.com` | **NEVER.** Serves the real video media | PROJECT.md already flags this; uBO's only googlevideo rules are narrowly scoped to `TVHTML5`/`ctier=L` variants, never blanket |
| `/youtubei/v1/player` | **NEVER.** This *is* the player response | Blocking it means no playback |
| `/generate_204`, `/api/stats/watchtime`, `/api/stats/qoe` | **NEVER.** Core telemetry; failures are a strong tampering signal | — |
| `/pagead/`, `/api/stats/ads`, `/ptracking`, `/youtubei/v1/player/ad_break` (the prototype's rules 5–8) | **Detection-risk zone.** Technically blockable, but these are same-origin requests YouTube expects to succeed | Notable negative finding: I grepped uBlock Origin's live `filters.min.txt` (2026-08-13) and EasyList — **neither ships a single youtube.com-scoped rule for `/pagead/`, `/api/stats/ads`, `/ptracking`, or `/player/ad_break`.** uBO's entire desktop-YouTube strategy is response manipulation, not request blocking. That is a deliberate choice by people who fight this battle daily |

**Architectural recommendation:** split the DNR rules into **two rulesets**.

- `rules/third-party.json` — `enabled: true`, the four third-party ad hosts. Low risk, no detection surface, defensible at store review.
- `rules/youtube-endpoints.json` — `enabled: false`, the same-origin YouTube endpoints. Exposed behind its own popup toggle, off by default.

This makes the detection-risk surface a user decision and, more usefully during development, makes it **bisectable**: when the enforcement dialog starts appearing, you can flip one ruleset and know within one video whether request blocking caused it. PROJECT.md's stated strategy ("avoid detection first, dismiss as fallback, user-toggleable") is exactly this, applied one level lower.

**Permission choice:** `"declarativeNetRequest"` triggers an install-time permission warning but gives implicit access to `block`/`allow`/`allowAllRequests`. `"declarativeNetRequestWithHostAccess"` shows no warning but requires host permissions for the hosts you act on. Since the third-party ruleset blocks `doubleclick.net` etc. and host permissions are (correctly) limited to `*://*.youtube.com/*`, `WithHostAccess` would **not** cover those rules. Use plain `declarativeNetRequest` and accept the warning — or drop third-party blocking entirely and keep only youtube.com-scoped rules under `WithHostAccess`. Worth an explicit decision at roadmap time given the store-review sensitivity. Confidence: MEDIUM on the store-review implications, HIGH on the technical permission semantics.

---

## 5. Change Detection

YouTube is a Polymer SPA; the document is never reloaded between videos. There are five distinct signal sources, and the right answer is a layered detector, not a winner.

| Mechanism | Latency | Cost | Reliability | Role |
|-----------|---------|------|-------------|------|
| **MutationObserver on `#movie_player`, `attributeFilter: ['class']`** | Microtask, sub-millisecond after the class flip | Near zero once scoped | High — until the class is renamed | **Primary ad-start signal** |
| MutationObserver on `document.documentElement`, `subtree: true, attributes: true` | Same | **High** — thousands of callbacks per second while YouTube builds the page | High | **Anti-pattern.** This is what the prototype does; scope it |
| `yt-navigate-finish` / `yt-navigate-start` / `yt-page-data-updated` / `yt-player-updated` (DOM CustomEvents on `document`) | Fires at SPA nav completion | Zero when idle | Undocumented, de-facto; stable for years but not contractual | **Re-attach trigger** — the player element can be re-mounted, so re-resolve and re-observe here |
| `<video>` media events: `loadstart`, `emptied`, `durationchange`, `ratechange` | Immediate, spec-defined | Zero | **Highest** — these are web platform events, not YouTube's naming | **Edge detection between ads in a pod**, and the retry trigger when `duration` was `NaN` |
| `setInterval` poll (300 ms) | Up to 300 ms | One `querySelector` + `classList.contains` per tick, 3.3×/s | Highest — cannot be missed | **Safety net only.** Back off to 1 s or stop when no player is present |
| Internal player API (`#movie_player.getPlayerState()`, `.getAdState()`, `.getPlayerResponse()`, `.addEventListener('onStateChange' \| 'onAdEnd', fn)`) | Event-driven | Zero | **MAIN world only** — these are page JS methods, invisible from ISOLATED | Optional v2 enhancement |
| MAIN-world response interception | Before the ad exists | One parse per player response | Depends on field names | **v2 — makes the whole detector a fallback** |

**On the internal player API.** There is a de-facto (never documented, never supported) player object on `#movie_player` with `getPlayerState()`, `getAdState()`, `getProgressState()`, `getVideoData()`, `getPlayerResponse()`, and an `addEventListener` accepting names like `onStateChange`, `onAdEnd`, `videodatachange`. It is genuinely richer than DOM observation — `getPlayerResponse()` would hand you the ad metadata directly. Three reasons not to build on it as the primary: it is **only reachable from the MAIN world** (so using it means shipping a MAIN-world script anyway, at which point interception is strictly better); `onAdStart` specifically is **not** corroborated in the sources I found (`onAdEnd` is — LOW confidence on the start event); and it is as unstable as the CSS classes, with less community tooling watching for breakage. Treat it as a v2 enhancement inside the interceptor, not a v1 dependency.

**Recommended detector composition (v1):**

```
document_start
  └─ wait for #movie_player (one MutationObserver on <body>, childList only,
     disconnected the moment the player resolves)
        ├─ attach: MutationObserver(player, {attributes:true, attributeFilter:['class']})
        ├─ attach: video.addEventListener('loadstart'|'emptied'|'durationchange')
        ├─ attach: document.addEventListener('yt-navigate-finish')  → re-resolve + re-attach
        └─ start:  setInterval(coarseCheck, 1000)                    → self-heal only

all four sources feed ONE edge-triggered state machine:
  { NO_AD → AD_STARTED → AD_HANDLED → NO_AD }
with the transition decided by a PURE function in core/ (unit-testable)
```

Funnelling everything into one edge-triggered state machine is the point. The prototype's `tick()` is level-triggered and idempotent-by-hope, which is why it needs the `lastReport` debounce and the `adInProgress` flag scattered through it. A single `reduce(state, signal) → [state, actions[]]` function is unit-testable without a browser and satisfies PROJECT.md's "core ad-decision logic is unit tested" requirement directly.

---

## 6. Selector Centralization

The goal is not just "put the strings in one file." It is: **when YouTube changes something, the extension tells you which selector died, and keeps working for everything else.**

### The registry

```ts
// content/selectors/registry.ts — the ONLY place a YouTube selector string may appear
export const SELECTORS = {
  player: {
    id: 'player',
    description: 'The video player container that carries the ad-showing class',
    candidates: ['#movie_player', '.html5-video-player', 'ytd-player #container'],
    criticality: 'critical',      // its absence disables the core value
    lastVerified: '2026-08-13',
  },
  adShowingClass: {
    id: 'adShowingClass',
    description: 'Class present on the player while an in-stream ad plays',
    candidates: ['ad-showing', 'ad-interrupting'],   // matched as classList membership
    criticality: 'critical',
    lastVerified: '2026-08-13',
  },
  skipButton: {
    id: 'skipButton',
    description: 'Clickable "Skip Ad" button',
    candidates: ['.ytp-skip-ad-button', '.ytp-ad-skip-button-modern', '.ytp-ad-skip-button'],
    criticality: 'degraded',      // seek still works without it
    lastVerified: '2026-08-13',
  },
  enforcementDialog: { /* ytd-enforcement-message-view-model, tp-yt-paper-dialog */ },
  // ...
} as const satisfies Record<string, SelectorSpec>;

export type SelectorId = keyof typeof SELECTORS;
```

### Graceful degradation and attribution

```ts
export function resolve(id: SelectorId, root: ParentNode = document): Element | null {
  const spec = SELECTORS[id];
  for (let i = 0; i < spec.candidates.length; i++) {
    const el = root.querySelector(spec.candidates[i]);
    if (el) { health.hit(id, i); return el; }   // i > 0 → "running on a fallback"
  }
  health.miss(id, spec.criticality);            // records first-seen-missing timestamp
  return null;
}
```

`health` maintains a small map in `chrome.storage.local` (or `storage.session` with the access level raised, for per-session diagnostics):

```
{ player:     { state: 'ok',       matchedIndex: 0 },
  skipButton: { state: 'fallback', matchedIndex: 2, since: '2026-08-13T…' },
  overlayAd:  { state: 'missing',  since: '2026-08-11T…' } }
```

The popup renders this. Instead of "the extension stopped working," the report becomes "`skipButton` has been missing since Tuesday, `player` is fine" — which turns a two-hour debugging session into a one-line registry edit.

### Enforcing the rule

- **Lint gate:** an ESLint `no-restricted-syntax` rule that fails on any string literal matching `/\.ytp-|ytd-[a-z-]+|#movie_player|ad-showing/` outside `content/selectors/`. Without this the registry decays within a month.
- **Generate the CSS from the registry at build time.** `hide-ads.css` and the TS selectors will otherwise drift; a build step that emits the cosmetic rules from `SELECTORS` entries flagged `cosmetic: true` makes drift impossible.
- **Fixture tests.** Save a real watch-page HTML snapshot (and an ad-showing snapshot) into `test/fixtures/`. Assert every `critical` selector resolves against it. When a test fails after a fixture refresh, you know exactly what YouTube changed and when.
- **Criticality tiers drive behavior:** a missing `degraded` selector logs and continues; a missing `critical` selector logs, sets the badge to a warning state, and disables that action path rather than throwing on every tick.

For v2, the field names are the equivalent fragile surface and deserve the same treatment: an `AD_FIELDS` registry in `main-world/prune/fields.ts` with the same "which one stopped appearing" telemetry. If `adPlacements` stops appearing in responses entirely, that is the early warning that YouTube changed the schema — and it is worth knowing *before* ads start showing.

---

## Recommended Project Structure

```
src/
├── manifest.config.ts            # manifest generated from TS, so versions/paths can't drift
│
├── core/                         # PURE. no chrome.*, no DOM. 100% unit-test target.
│   ├── decide.ts                 # reduce(state, signal) -> [state, Action[]]
│   ├── settings-schema.ts        # zod/valibot schema + defaults + migrations
│   ├── messages.ts               # discriminated-union message types
│   └── health.ts                 # selector-health model
│
├── content/                      # world: ISOLATED, run_at: document_start
│   ├── index.ts                  # composition root
│   ├── detector/
│   │   ├── observe-player.ts     # scoped MutationObserver
│   │   ├── nav-events.ts         # yt-navigate-finish et al
│   │   ├── media-events.ts       # loadstart / emptied / durationchange
│   │   └── poll.ts               # coarse self-heal timer
│   ├── actions/
│   │   ├── skip.ts               # mute -> seek -> restore
│   │   ├── click.ts              # skip / overlay-close buttons
│   │   └── enforcement.ts        # anti-adblock dialog dismissal
│   ├── selectors/
│   │   ├── registry.ts           # THE selector table
│   │   └── resolve.ts            # fallback walk + health reporting
│   ├── settings.ts               # storage.local mirror -> localStorage mirror for MAIN
│   └── bridge.ts                 # CustomEvent listener for MAIN-world telemetry
│
├── main-world/                   # world: MAIN, run_at: document_start  [v2]
│   ├── index.ts                  # entry — must bundle to ONE self-contained IIFE
│   ├── hooks/
│   │   ├── cloak.ts              # Proxy + Function.prototype.toString patch
│   │   ├── initial-response.ts   # defineProperty trap on ytInitialPlayerResponse
│   │   ├── fetch.ts
│   │   ├── xhr.ts
│   │   └── json-parse.ts
│   ├── prune/
│   │   ├── fields.ts             # AD_FIELDS registry (the v2 "selectors")
│   │   ├── prune.ts              # PURE: PlayerResponse -> PlayerResponse
│   │   └── validate.ts           # post-prune sanity gate; bail to original on doubt
│   └── bridge.ts                 # CustomEvent emit (telemetry only, never control)
│
├── background/                   # service worker
│   ├── index.ts                  # ALL listeners registered synchronously, top level
│   ├── install.ts                # onInstalled / onStartup defaults + migration
│   ├── rulesets.ts               # updateEnabledRulesets
│   └── badge.ts
│
├── popup/                        # reads/writes storage directly, no SW round-trip
│   ├── index.html
│   ├── main.ts
│   └── health-panel.ts
│
├── styles/
│   └── hide-ads.css              # GENERATED from selectors/registry.ts at build time
│
└── rules/
    ├── third-party.json          # enabled: true   — low risk
    └── youtube-endpoints.json    # enabled: false  — detection-risk, user-toggleable
```

### Structure Rationale

- **`core/` exists to be testable.** PROJECT.md requires unit-tested ad-decision logic and no `any`. Anything importing `chrome.*` or touching the DOM cannot be unit tested cheaply. Keeping the state machine, the settings schema, the message types, and the prune function pure means the interesting logic is covered by fast Node tests and the browser-dependent code is thin glue that the Playwright test covers.
- **`main-world/` is a separate top-level directory, not a subfolder of `content/`,** because it has a fundamentally different capability set (no `chrome.*`), a different threat model (the page can read it), and a different bundling constraint (below). Mixing them invites someone to import `chrome.storage` into the interceptor, which fails at runtime, not at compile time, unless the tsconfig for that directory excludes `@types/chrome`. **Do that** — a separate `tsconfig.main-world.json` without Chrome types turns a runtime failure into a compile error.
- **`selectors/registry.ts` is load-bearing enough to warrant its own directory** with a lint rule protecting it.
- **`rules/` split in two** to make detection-risk bisectable (§4).

### Build constraint that bites people

The MAIN-world entry **must bundle to a single self-contained IIFE**: no code splitting, no shared vendor chunks, no ES module `import` at runtime. A MAIN-world content script cannot `import` from a `chrome-extension://` URL (it would need `web_accessible_resources` and would be subject to the page CSP), and dynamic chunk loading at `document_start` would arrive too late anyway. In Vite/Rollup terms this means a second build entry with `format: 'iife'`, `inlineDynamicImports: true`, and no `manualChunks`. Verify this in Phase 0 of the v2 milestone, before writing hook logic — discovering it after is a painful refactor.

---

## Data Flow

### Ad-detection signal path — v1 (DOM/player level)

```
YouTube player starts an ad
        │
        ▼
#movie_player.classList += "ad-showing"        ← the observable moment
        │
        ├──► MutationObserver(player, attributeFilter:['class'])   [primary, ~0ms]
        ├──► setInterval coarse check                              [safety net, ≤1000ms]
        └──► <video> 'loadstart' / 'emptied'                       [pod boundary]
                        │
                        ▼
              signal: { kind: 'AD_MAYBE_STARTED', at: t }
                        │
                        ▼
        core/decide.ts  reduce(state, signal) -> [state', actions]   ← PURE, unit tested
                        │
                        ▼
            actions: [MUTE, SEEK_TO_END, CLICK_SKIP, COUNT]
                        │
        ┌───────────────┼────────────────┬──────────────────┐
        ▼               ▼                ▼                  ▼
   video.muted     currentTime      resolve('skipButton')  debounced
   = true          = duration       -> .click()            storage.local
   (instant)       (~100-300ms)     (if present)           counter write
                                                                  │
                                                                  ▼
                                              storage.onChanged → SW wakes → badge
                                              (drop this hop if the badge isn't wanted)
```

### Ad-suppression path — v2 (MAIN-world interception)

```
document_start
   │
   ├─► ISOLATED content script boots, reads chrome.storage.local (ASYNC)
   │      └─► writes settings mirror to page localStorage
   │
   └─► MAIN interceptor boots
          ├─ reads localStorage mirror  (SYNCHRONOUS — solves the bootstrap race)
          ├─ installs Proxy on fetch, XMLHttpRequest, JSON.parse
          ├─ installs defineProperty trap on window.ytInitialPlayerResponse
          └─ patches Function.prototype.toString to cloak all of the above
                     │
   ══════════════════╪══════════════════════════════════════════════
   YouTube page scripts begin executing (51 script tags)
   YouTube's "locker script" (if in the A/B arm) tries to freeze globals
        → too late; it freezes the ALREADY-PROXIED functions
                     │
   ┌─────────────────┴──────────────────┐
   ▼                                     ▼
COLD LOAD                            SPA NAVIGATION
inline <script> assigns              POST /youtubei/v1/player
ytInitialPlayerResponse = {...}              │
   │                                          ▼
   ▼                                   fetch / XHR proxy fires
setter trap fires                             │
   │                                          ▼
   └──────────────► prune(playerResponse) ◄────┘
                      delete adPlacements
                      delete playerAds
                      delete adSlots
                              │
                              ▼
                    validate(pruned)
                      streamingData present?  ─── NO ──► RETURN ORIGINAL
                      playabilityStatus ok?              (an ad beats a
                              │ YES                       broken player)
                              ▼
                    player receives an ad-free response
                    → no ad-showing class ever appears
                    → v1 detector idles, costs nothing
                              │
                              ▼
                    CustomEvent → ISOLATED (telemetry only)
```

The relationship between the two layers is important for the roadmap: **v2 does not replace v1, it starves it.** When interception works, the v1 detector never fires because the class never appears. When interception fails (schema change, SSAI, a locked global that beat us), v1 catches the ad with a visible frame. They compose as primary/fallback with no coordination code, provided v1 is never disabled when v2 ships.

### State management

```
                     chrome.storage.local
                     (the only durable state)
                              ▲  ▲  ▲
        ┌─────────────────────┘  │  └────────────────────┐
        │ write settings         │ write counter         │ read all
        │                        │ (debounced)           │
     popup                content script            service worker
        │                        │                       │
        └── reads directly ──────┴──── onChanged ────────┘
                                        │
                                        ├─► SW: re-apply DNR ruleset state
                                        ├─► SW: update badge
                                        └─► content: re-read settings,
                                              re-write localStorage mirror
                                              for the MAIN interceptor
```

No component holds authoritative state in memory. Every context re-derives from storage on `onChanged`. The service worker in particular treats every wake as a cold start.

---

## Architectural Patterns

### Pattern 1: Pure decision core, thin effectful shell

**What:** all ad-handling logic is a pure function; the content script only gathers signals and executes returned actions.
**When to use:** always, here — it is the only way to satisfy "core ad-decision logic is unit tested" without a browser in the loop.
**Trade-offs:** one extra indirection; forces you to name your states, which is a benefit disguised as a cost.

```ts
// core/decide.ts — no imports from chrome or the DOM
export type Signal =
  | { kind: 'AD_CLASS_ON';  at: number }
  | { kind: 'AD_CLASS_OFF'; at: number }
  | { kind: 'VIDEO_RELOADED'; duration: number | null }
  | { kind: 'SETTINGS_CHANGED'; settings: Settings };

export type Action =
  | { kind: 'MUTE' }
  | { kind: 'UNMUTE' }
  | { kind: 'SEEK_TO_END' }
  | { kind: 'SET_RATE'; value: number }
  | { kind: 'CLICK'; selector: SelectorId }
  | { kind: 'COUNT_SKIP' };

export function decide(state: AdState, s: Signal): readonly [AdState, readonly Action[]] { … }
```

Every failure mode in §3(a) — pod boundaries, `NaN` duration, the unmute race, rate restoration — becomes a table-driven test case instead of a field bug.

### Pattern 2: Selector registry with attributed degradation

**What:** §6. Ordered candidate lists, criticality tiers, and a health map naming the specific selector that broke.
**When to use:** any extension targeting a site you do not control. Mandatory here.
**Trade-offs:** more ceremony than `document.querySelector('.ytp-ad-skip-button')`. Pays for itself the first time YouTube ships a refactor.

### Pattern 3: Fail-open interception

**What:** every hook is wrapped so that any throw, any unexpected shape, any failed post-prune validation returns the **original, unmodified** value.
**When to use:** all of v2, without exception.
**Trade-offs:** you will silently show ads instead of loudly failing. Mitigate with the health telemetry channel so silence is still observable in the popup.

```ts
function safeHook<T>(original: T, transform: (v: T) => T): T {
  try {
    const out = transform(original);
    return validate(out) ? out : original;
  } catch (e) {
    health.record('prune-threw', String(e));
    return original;                // an ad is always better than a broken player
  }
}
```

### Pattern 4: Storage as the bus, service worker as a peripheral

**What:** the popup and content script both talk to `chrome.storage.local` directly. The SW subscribes to `onChanged` and owns only the two things it uniquely can do (DNR toggling, badge).
**When to use:** whenever the SW would otherwise be a pass-through.
**Trade-offs:** non-atomic counter updates; no central validation point (mitigate with a shared schema in `core/settings-schema.ts` that every writer runs).

### Pattern 5: Two rulesets, one risky and off by default

**What:** §4. Low-risk third-party blocking always on; same-origin YouTube endpoint blocking off by default behind its own toggle.
**When to use:** whenever some blocking is safe and some trips detection.
**Trade-offs:** two files instead of one; a slightly more complex settings model. Buys single-video bisection when the enforcement dialog appears.

---

## Scaling Considerations

"Users" is the wrong axis for a personal-use extension. The axes that actually apply are **session duration**, **tab count**, and **YouTube's change velocity**.

| Load axis | Architecture response |
|-----------|----------------------|
| 1 tab, short session | Anything works. Even the prototype's document-wide observer is survivable |
| 10+ YouTube tabs open for hours | The document-wide `MutationObserver(documentElement, {subtree:true, attributes:true})` plus a 300 ms interval **per tab** becomes measurable. Scope the observer to `#movie_player`; back the poll off to 1 s and pause it when no player exists; set `all_frames: false` |
| Long sessions (many SPA navigations) | Observers must be disconnected and re-attached on `yt-navigate-finish`, or you leak an observer per navigation. Keep a single `AbortController` per navigation and abort it on the next |
| YouTube ships a player refactor | Selector registry limits the blast radius to a registry edit. Health telemetry tells you which entry |
| YouTube ships a response-schema change | `AD_FIELDS` registry + "field stopped appearing" telemetry gives early warning before ads return |
| YouTube rolls out SSAI broadly | **No architectural response exists.** Both layers degrade to zero. Plan for it as a product risk, not an engineering one |

### What breaks first

1. **A selector, essentially guaranteed.** Mitigation is §6, and it is the highest-leverage investment in the project.
2. **The service worker's module-scope state,** if any is ever introduced. Mitigation is a lint rule banning mutable top-level bindings in `background/`.
3. **Observer cost under many tabs.** Mitigation is scoping, already described.
4. **YouTube's anti-adblock detection**, triggered most likely by the same-origin request blocking. Mitigation is the two-ruleset split.

---

## Anti-Patterns

### Anti-Pattern 1: State in service-worker module scope

**What people do:** `let settings = {...}` at the top of `background.js`, populated once on startup.
**Why it's wrong:** the worker is killed after 30 seconds idle. The next wake re-evaluates the module and the variable is back to its initial value. This fails *intermittently* and only in real use, never during development when the worker is warm.
**Do this instead:** read from `chrome.storage.local` inside each handler. If a read is genuinely hot, cache it in `storage.session`, not in a variable.

### Anti-Pattern 2: Service worker as a message relay for high-frequency events

**What people do:** `chrome.runtime.sendMessage` from the content script on every ad skip / every tick, so the SW can update a counter.
**Why it's wrong:** each message cold-starts the entire worker if it is asleep — script evaluation, listener registration, storage reads — to increment a number the content script could have written itself.
**Do this instead:** write to `chrome.storage.local` from the content script, debounced. Have the popup read storage directly. Involve the SW only for things only it can do.

### Anti-Pattern 3: `MutationObserver(document.documentElement, {subtree: true, attributes: true})`

**What people do:** observe everything, filter in the callback (the prototype does exactly this).
**Why it's wrong:** YouTube's Polymer app performs an enormous number of DOM mutations during page construction and during every SPA navigation. The callback fires thousands of times, each doing a `querySelector`. It works, and it costs far more CPU than the thing it replaces.
**Do this instead:** a one-shot `childList` observer to wait for `#movie_player`, then a narrow observer on that element with `attributeFilter: ['class']`. Re-attach on `yt-navigate-finish`.

### Anti-Pattern 4: `<script>`-tag injection to reach the MAIN world

**What people do:** create a `<script>` element from the content script and set `src` or `textContent`.
**Why it's wrong:** on YouTube specifically, `src = chrome.runtime.getURL(...)` is blocked (CSP header 1 has no `chrome-extension:` entry, and it needs a `web_accessible_resources` entry that broadens your attack surface); `textContent` runs into `strict-dynamic` + `require-trusted-types-for 'script'`. Even where Chromium's isolated-world CSP exemption saves you, you are relying on undocumented behavior and the technique injects *later* than `document_start`, which is the one property that matters most.
**Do this instead:** manifest `"world": "MAIN"`, `minimum_chrome_version: "111"`.

### Anti-Pattern 5: Hooks that announce themselves

**What people do:** `const orig = window.fetch; window.fetch = function(...a){...}`.
**Why it's wrong:** `String(window.fetch)` no longer says `[native code]`. `window.fetch.name` and `.length` change. A three-line detection script identifies the extension.
**Do this instead:** use a real `Proxy` and patch `Function.prototype.toString` to return the original native source for proxied functions (uBO's `proxyApplyFn`, quoted in §3).

### Anti-Pattern 6: Greedy regex surgery on the player response

**What people do:** `body.replace(/"adPlacements".*\]/s, '')`.
**Why it's wrong:** a greedy match eats everything through the last `]` in a megabyte of JSON, producing invalid JSON and a dead player. Even uBO's non-greedy version is anchored on a *following known key* precisely because of this.
**Do this instead:** parse, delete the three known keys, re-serialise, then **validate that `streamingData` and `playabilityStatus` survived** — and return the untouched original if they did not.

### Anti-Pattern 7: Blocking anything on the playback path

**What people do:** block `*.googlevideo.com`, or `/youtubei/v1/player`, or broad `/api/stats/*`.
**Why it's wrong:** `googlevideo.com` serves the real media; `/youtubei/v1/player` *is* the video; the stats endpoints are strong tampering signals when they fail.
**Do this instead:** the two-ruleset split in §4. If a request must succeed for the video to play, or if YouTube expects it to succeed and would notice its absence, do not block it — modify what comes back instead.

### Anti-Pattern 8: `all_frames: true` on a watch-page-only extension

**What people do:** copy `all_frames: true` from a tutorial (the prototype has it).
**Why it's wrong:** it multiplies the observer and interval cost across every same-origin iframe on the page, for zero benefit when the target is the watch page's main-frame player.
**Do this instead:** `all_frames: false`, and narrow `matches` to `https://www.youtube.com/*`. Fewer permissions to justify at store review, too.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| YouTube DOM (`#movie_player`, `.ytp-*`, `ytd-*`) | Read-only observation + synthetic clicks, via the selector registry | Undocumented, no stability contract. Highest-churn dependency in the project |
| YouTube `/youtubei/v1/player` | Response mutation in the MAIN world | Undocumented. Verified shape as of 2026-08-13 in §3. Both `fetch` and XHR transports are live |
| YouTube SPA events (`yt-navigate-finish`, …) | `document.addEventListener` from the ISOLATED world | De-facto stable for years, contractually zero |
| Third-party ad hosts | DNR static ruleset | Stable; low value against in-stream ads |
| Chrome Web Store review | Manifest surface — permissions, single purpose, no remote code | `declarativeNetRequest` shows an install warning; `world: "MAIN"` is a reviewer-visible signal worth a clear justification in the listing |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| MAIN ↔ ISOLATED | Page `localStorage` (settings, synchronous) + `CustomEvent` (telemetry, one-way) | **Both are page-visible.** Never send anything sensitive; never make control flow depend on the channel |
| Content script ↔ service worker | `chrome.runtime.sendMessage`, debounced, rare | Every message is a potential SW cold start |
| Popup ↔ service worker | Avoided entirely — popup uses storage directly | Only exception: a "re-apply rulesets now" repair button, if one is wanted |
| Any context ↔ settings | `chrome.storage.local` + `onChanged`, validated against `core/settings-schema.ts` | Single schema, every writer validates |
| Content script ↔ `core/` | Direct function calls; `core/` imports nothing from `chrome` or the DOM | Enforced by a separate tsconfig / lint boundary rule |
| `main-world/` ↔ `@types/chrome` | **Must not compile.** Separate `tsconfig.main-world.json` with Chrome types excluded | Turns a runtime `chrome is not defined` into a build error |

---

## Suggested Build Order

Dependencies are real, not stylistic — each step names what it unblocks and why it cannot come earlier.

| # | Component | Depends on | Why here | Testable at this point? |
|---|-----------|------------|----------|------------------------|
| **0** | Build pipeline: TS → bundles, manifest emitted from `manifest.config.ts`, `load unpacked` smoke test, **plus the MAIN-world IIFE entry proving out** | — | Nothing can be observed until something loads in Chrome. Prove the second (IIFE, no-chunking) entry now even though it stays empty until step 10 — discovering the bundling constraint later forces a refactor | Manual: extension loads, no manifest errors |
| **1** | `core/`: settings schema, message types, `decide()` state machine | 0 | Pure TS. No browser. Defines the vocabulary every other component uses, so writing it first prevents three different ad-hoc state representations | **Yes — unit tests, node only.** This is the "core ad-decision logic is unit tested" requirement, satisfied on day one |
| **2** | Selector registry + `resolve()` + health model | 1 (health type lives in `core/`) | Every DOM-touching component below imports from it. Adding it retroactively means rewriting them all | Yes — jsdom against saved HTML fixtures |
| **3** | ISOLATED content script: detector + skip action | 1, 2 | **First point where the core value is demonstrable.** Everything before this is scaffolding | Manually on a real video; the decision half is already covered by step 1 |
| **4** | Settings plumbing + popup (on/off toggles) | 1 | Can proceed in parallel with 3. Needed before 5 because the SW reacts to settings | Yes — popup writes, content script reads, verified by toggling |
| **5** | Service worker: `onInstalled`/`onStartup` defaults, storage subscription, badge | 4 | Needs the settings shape to exist. Deliberately last among the extension-context components because it does the least | Yes — reload extension, confirm defaults and badge |
| **6** | DNR rulesets (two files) + runtime toggle from the SW | 5 | Toggling requires the SW; the two-file split requires the settings model | Yes — DevTools Network panel; verify the risky ruleset is off by default |
| **7** | Cosmetic CSS, **generated from the selector registry** | 2 | Generating requires the registry to exist. Doing it by hand first guarantees drift | Yes — visual |
| **8** | Enforcement-dialog handling, behind its own toggle | 2, 3, 4 | Needs selectors, the action framework, and its own setting. Also wants step 6 finished so you can bisect whether request blocking is what summons the dialog | Hard — requires actually triggering detection |
| **9** | Playwright E2E against real YouTube | 0 (loadable build) + 3 (behavior to assert) | Nothing to assert before 3. Requires a persistent browser context to load an unpacked extension. Expect flakiness — PROJECT.md already accepts this | Yes, flakily. Assert "no ad-showing class persists >2s", not "zero ads" |
| **10** | **v2 — MAIN-world interceptor** | 0 (IIFE entry), 1 (message types), and a *separate* field registry | Genuinely independent of 2/3/7/8 — it touches no DOM and no selectors. This is why it is a clean milestone boundary rather than a stretch goal. Build order within it: pure `prune()` + `validate()` first (fully unit-testable, no browser), then the `ytInitialPlayerResponse` trap (cold load, easiest to verify), then `fetch`, then XHR, then the `toString` cloak | **The prune function: yes, fully.** The hooks: manually, then via 9 |
| **11** | Health surfacing in the popup | 2, 4 | Needs both the health model and the popup. Deliberately late — but do not cut it. It is what makes step 2's investment pay off | Yes |
| **12** | Packaging: store submission zip + GitHub release artifact | all | PROJECT.md makes both v1 deliverables | Yes |

**Three ordering notes worth carrying into the roadmap:**

- **Step 1 before step 3 is the non-obvious one.** The temptation is to get an ad skipping in the browser on day one and extract the logic later. It never gets extracted, and the unit-test requirement then has nothing pure to bite on.
- **Step 10 does not depend on steps 2–8.** It could theoretically be built first. It should not be — v1 delivers the core value with a technique that is easier to debug, and shipping it establishes the build pipeline, the settings model, and the E2E harness that v2 then reuses. But the *lack* of dependency is exactly what makes the v1/v2 milestone boundary clean.
- **Do not disable v1 when v2 ships.** They compose as fallback/primary at zero coordination cost (§Data Flow). Removing v1 would trade a visible-frame degradation for a total failure whenever YouTube changes a field name.

---

## Confidence Summary

| Claim area | Confidence | Basis |
|-----------|------------|-------|
| Service worker lifecycle timings (30s idle, 5min task, 30s fetch) | HIGH | Official Chrome lifecycle documentation |
| `content_scripts[].world` requires Chrome 111 | HIGH | MDN browser-compat-data (Chrome 111, Firefox 128, Safari 18) |
| `scripting` API world params (95/96/102) | HIGH | Official `chrome.scripting` reference |
| DNR limits, priority ordering, rule-store semantics | HIGH | Official `declarativeNetRequest` reference |
| DNR cannot modify response bodies | HIGH | Official docs + absence of any MV3 `filterResponseData` + uBO's Firefox-only `replace=` rules |
| Storage areas, quotas, content-script access levels | HIGH | Official `chrome.storage` reference |
| YouTube CSP headers include `require-trusted-types-for` + `strict-dynamic` nonce | HIGH | Live `curl -I` against the watch page, 2026-08-13 |
| `ytInitialPlayerResponse` position and player-response top-level shape | HIGH | Live fetch + parse of the watch page and a direct InnerTube POST, 2026-08-13 |
| `adPlacements` / `playerAds` / `adSlots` are the fields to strip | HIGH | uBlock Origin live filter list, last modified 2026-08-13 |
| Both `fetch` and XHR transports are in use for `/youtubei/v1/player` | MEDIUM-HIGH | uBO ships scriptlets for both; not directly observed |
| `Response.prototype.json()` does not call the patchable `JSON.parse` | MEDIUM-HIGH | Spec reasoning + uBO shipping `json-prune` and `json-prune-fetch-response` as separate scriptlets. **Confirm in the console during the first v2 task** |
| YouTube's "locker script" freezes globals via `Object.defineProperty` | MEDIUM | iter.ca writeup (2025-06-20) plus community reports; unverifiable from the vendor |
| ISOLATED-world content scripts bypass page CSP/Trusted Types for DOM they create | MEDIUM | chromium-extensions thread with DevRel participation; not a spec guarantee. Made moot by using `world: "MAIN"` |
| Blocking `/pagead/`, `/api/stats/ads`, `/ptracking` raises detection risk | MEDIUM | Strong negative evidence — neither uBO nor EasyList ships youtube-scoped rules for these. Causation not proven |
| YouTube internal player API (`getAdState`, `onAdEnd`) | LOW-MEDIUM | Community gists only; `onAdStart` specifically **not** corroborated |
| v1 minimum reaction latency of 100–300 ms | MEDIUM | Reasoned from the media-pipeline signal path and consistent with PROJECT.md's own estimate; not measured here |

### Gaps and open questions for phase-level research

1. **Which transport does the desktop web client actually use for `/youtubei/v1/player` today** — `fetch`, XHR, or both depending on the code path? Hooking both is cheap insurance, but knowing the answer changes where to put the primary effort. Resolvable in five minutes with DevTools on a real navigation.
2. **Does `Response.prototype.json()` route through the patchable `JSON.parse` in current Chrome?** One console line settles it and determines whether the `JSON.parse` hook is necessary or redundant.
3. **What does an ad-bearing player response actually look like** — the shape of `adPlacements[]`, `playerAds[]`, `adSlots[]`? A logged-out `curl` returns none. Capture one from a real logged-in session before writing the prune function, so `validate()` is written against reality.
4. **Is YouTube's "locker script" currently active for this user's browser/account?** It is an A/B test. Determines how much cloaking effort v2 warrants.
5. **Store-review posture on `world: "MAIN"` and the `declarativeNetRequest` permission warning.** No authoritative source found; treat as a distribution risk to be discovered, which is precisely why PROJECT.md's GitHub-release fallback is a v1 deliverable.
6. **Playwright + MV3 specifics** — loading an unpacked extension requires a persistent browser context, and service-worker access has its own API surface. Belongs in stack/tooling research, not architecture.

---

## Sources

**Official Chrome documentation (HIGH confidence):**
- [Service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) — idle timeouts, state loss, keepalive triggers
- [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) — isolated worlds, `run_at`, CSP
- [Manifest: content_scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts) — the `world` property
- [chrome.scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting) — `ExecutionWorld`, `registerContentScripts`, `executeScript`
- [chrome.declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) — rule stores, limits, priority, permissions
- [chrome.storage](https://developer.chrome.com/docs/extensions/reference/api/storage) — areas, quotas, access levels
- [chrome.offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen) — reasons, lifetime
- [Message passing](https://developer.chrome.com/docs/extensions/develop/concepts/messaging) — one-time vs. port
- [What's new in Chrome extensions](https://developer.chrome.com/docs/extensions/whatsnew) — Chrome 110 SW lifetime change, Chrome 102 dynamic main-world scripts

**Standards / compatibility (HIGH confidence):**
- [MDN browser-compat-data: `content_scripts`](https://github.com/mdn/browser-compat-data/blob/main/webextensions/manifest/content_scripts.json) — `world`: Chrome 111, Firefox 128, Safari 18
- [MDN: `content_scripts` manifest key](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/content_scripts)

**Live verification performed 2026-08-13:**
- `curl -I https://www.youtube.com/watch?v=…` — three CSP headers captured, including `require-trusted-types-for 'script'` and `strict-dynamic`
- Full watch-page fetch + `ytInitialPlayerResponse` parse — top-level key inventory, script-tag byte offsets
- `POST https://www.youtube.com/youtubei/v1/player` with a `WEB` client context — endpoint confirmed live, top-level shape captured
- [uBlock Origin `filters.min.txt`](https://ublockorigin.github.io/uAssetsCDN/filters/filters.min.txt), last modified `Thu, 13 Aug 2026 08:40:34 +0000` — all current YouTube rules; confirmed absence of `/pagead/`, `/api/stats/ads`, `/ptracking`, `/player/ad_break` youtube-scoped rules and of any `.ytp-ad-*` cosmetic filters
- [EasyList](https://easylist.to/easylist/easylist.txt) — cross-check on the same absences

**uBlock Origin source (HIGH confidence — read directly, `master`, 2026-08-13):**
- [`src/js/resources/scriptlets.js`](https://github.com/gorhill/uBlock/blob/master/src/js/resources/scriptlets.js) — `replaceFetchResponseFn`, `trustedReplaceXhrResponse`
- [`src/js/resources/proxy-apply.js`](https://github.com/gorhill/uBlock/blob/master/src/js/resources/proxy-apply.js) — `Proxy` + `Function.prototype.toString` cloaking
- [`src/js/resources/json-prune.js`](https://github.com/gorhill/uBlock/blob/master/src/js/resources/json-prune.js) — `JSON.parse` hook vs. `fetch`-response hook
- [`src/js/resources/set-constant.js`](https://github.com/gorhill/uBlock/blob/master/src/js/resources/set-constant.js) — `defineProperty` trap pattern

**Community / secondary (MEDIUM–LOW confidence, flagged inline):**
- [iter.ca — YouTube's new anti-adblock measures](https://iter.ca/post/yt-adblock/) (2025-06-20) — SABR backoff, the "locker script", `Object.assign` workaround
- [ZenPrivacy — Introducing detection-free YouTube ad-blocking](https://github.com/ZenPrivacy/zen-desktop/discussions/341) — the two delivery paths, target fields
- [chromium-extensions: content script execution order changes](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/xFqeapnCJYI) — `registerContentScripts` ordering has no guarantee
- [chromium-extensions: Chrome extensions subject to trusted type restrictions?](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/kZkpKcCNawI) — isolated-world CSP exemption report
- [AdGuard — server-side ad insertion](https://adguard.com/en/blog/youtube-server-side-ad-insertion.html) and [BleepingComputer — YouTube tests server-side ad injection](https://www.bleepingcomputer.com/news/google/youtube-tests-harder-to-block-server-side-ad-injection-in-videos/) — SSAI as the strategic threat
- [YouTube internal player API gist](https://gist.github.com/Araxeus/fc574d0f31ba71d62215c0873a7b048e) — `getAdState`, `onAdEnd`, `getPlayerResponse`

---
*Architecture research for: Manifest V3 Chrome extension — YouTube watch-page ad suppression*
*Researched: 2026-08-13*
