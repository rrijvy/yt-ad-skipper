# YT Ad Skipper

<!-- PURPOSE_SENTENCE -->Automatically skips in-stream video ads on YouTube's watch page.<!-- /PURPOSE_SENTENCE -->

> **Status: reference prototype.** This plain-JavaScript version exists to establish the
> approach and the selector inventory. It is being rewritten in TypeScript with a real build
> pipeline — see `.planning/` for the roadmap. Read this for the technique, not the code
> structure.

## Install

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder
4. Open YouTube and reload the tab

Loading unpacked is the only way to run an off-store extension on Windows. Chrome has
refused external `.crx` installs on Windows since Chrome 33 and on macOS since Chrome 44,
so a "download the CRX from GitHub" flow does not work.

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
