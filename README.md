# YT Ad Skipper

<!-- PURPOSE_SENTENCE -->Automatically skips in-stream video ads on YouTube's watch page.<!-- /PURPOSE_SENTENCE -->

> **Status: TypeScript build in active development.** The extension you should install is
> the TypeScript build under `src/`, built with a real build pipeline (Phases 1-3 shipped
> the build pipeline and the core ad-skipping behavior — see `.planning/` for the roadmap).
> The plain-JavaScript files at the repo root (`manifest.json`, `content.js`,
> `background.js`, `hide-ads.css`, `popup.html`/`.css`/`.js`, `rules.json`) are retained only
> as the original reference implementation and are removed in a later phase. Do not load the
> repo root as an unpacked extension — it is not the code this project ships.

## Install

### From the Chrome Web Store

Once the listing is live (Chrome Web Store submission is tracked in this project's Phase 5
plans), the store link will be added here.

### From a GitHub release (no Chrome Web Store account needed)

1. Download the zip from the latest release on this repository's [Releases](../../releases)
   page
2. Unzip it
3. Open `chrome://extensions`
4. Turn on **Developer mode** (top right)
5. Click **Load unpacked** and select the unzipped folder (not this repo's root)

This is the only way to install an off-store build on Windows or macOS — Chrome has refused
external `.crx` installs on Windows since Chrome 33 and on macOS since Chrome 44. This
install path does not auto-update.

## How it works

Three layers, each with its own toggle in the popup:

| Layer | File | What it does |
| --- | --- | --- |
| Behavioral | `content.js` | The one that matters. Watches `#movie_player` for the `ad-showing` class, then mutes and seeks the ad `<video>` to its `duration`. Also clicks skip buttons. |
| Cosmetic | `hide-ads.css` | Hides promoted slots and the companion/product surfaces by selector. |
| Network | `rules.json` | `declarativeNetRequest` rules blocking third-party ad hosts only. |

`background.js` does only what the other two cannot: toggle the DNR ruleset and set the
badge. All state lives in `chrome.storage.local`, because the service worker sleeps.

### Why seeking rather than blocking

In-stream ads use the same `<video>` element, the same player, and the same
`googlevideo.com` hosts as the real video. There is no URL you can block without breaking
playback. Seeking the ad to its end makes the player believe it completed and roll on.

### Why the network layer only blocks third-party hosts

An earlier version of `rules.json` also blocked first-party YouTube paths (`/pagead/`,
`/api/stats/ads`, `/ptracking`, `/youtubei/v1/player/ad_break`). Those rules were removed:

- They block nothing that matters — in-stream ads are unblockable by URL regardless.
- Missing ad requests are reported to be a signal YouTube's anti-adblock detection watches
  for, which works directly against the seek-based strategy.
- Neither uBlock Origin's live filter list nor EasyList ships a single youtube.com-scoped
  rule for any of those paths.

The causal link to the enforcement dialog is inference, not a measured result. It is on the
roadmap as an experiment to actually run.

### Why the enforcement-dialog toggle defaults to off

Dismissing YouTube's "ad blockers violate our Terms" dialog is active cat-and-mouse.
Letting ad requests through and only changing local playback trips detection less often.
Turn it on if the dialog starts showing up.

## Deliberately not blocked

- **`.ytp-paid-content-overlay`** — the "Includes paid promotion" disclosure. It is a
  notice, not an ad. Hiding it withholds information from the viewer for no benefit.
- **Survey answer buttons** — clicking one submits a response to Google on the user's
  behalf. Skip buttons are clicked; answers are not.
- **Live streams** — `duration` is `Infinity` and seeking teleports the viewer to the live
  edge. The extension mutes and otherwise leaves live playback alone.

## Layout

```
manifest.json    MV3 manifest
rules.json       third-party ad host blocking
content.js       ad detection + skip logic
hide-ads.css     cosmetic selectors
background.js    service worker: ruleset toggle, badge
popup.html/.css/.js
icons/
.planning/       GSD project docs — roadmap, requirements, research
```

## Caveats

- YouTube renames player classes and custom element tags regularly. When a skip stops
  working, `SKIP_SELECTORS` in `content.js` and the selector list in `hide-ads.css` are the
  first place to look.
- v1 accepts a brief visible ad frame before the seek lands. It is muted throughout.
  Eliminating the frame entirely needs MAIN-world interception of YouTube's player
  response, which is a v2 milestone.
- Overlay banner ads were discontinued by Google in April 2023. Selectors for them are gone.
- Server-side ad insertion, if YouTube deploys it broadly on desktop web, would defeat both
  the v1 and v2 approaches. That is a re-plan, not a patch.
