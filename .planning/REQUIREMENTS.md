# Requirements: YT Ad Skipper

**Defined:** 2026-08-13
**Core Value:** A YouTube video plays start to finish without an ad interrupting it — reliably, on the watch page, every time.

Scope was settled during questioning and then corrected against `.planning/research/SUMMARY.md`. Read that file's "Corrections to PROJECT.md" section before planning any phase.

## v1 Requirements

### Ad Suppression

- [x] **SKIP-01**: A pre-roll ad on the watch page does not delay the real video by more than one second
- [x] **SKIP-02**: A mid-roll ad does not interrupt playback for more than one second
- [x] **SKIP-03**: An ad pod (several ads back to back) is fully cleared, not just its first ad
- [x] **SKIP-04**: A skippable ad is dismissed without the user clicking the skip button
- [x] **SKIP-05**: Ad audio is never audible, including during the brief visible frame v1 permits
- [x] **SKIP-06**: Ad detection reacts within 300ms of the player entering an ad break
- [x] **SKIP-07**: Skipping still works after in-page navigation to another video, with no page reload

### Ad Surfaces

- [ ] **SURF-01**: The player product shelf and suggested-action chips are removed
- [ ] **SURF-02**: The companion ad slot beside the player is removed
- [ ] **SURF-03**: Promoted slots in the watch-page right rail are removed, leaving no empty gap
- [ ] **SURF-04**: The "Includes paid promotion" disclosure remains visible
- [ ] **SURF-05**: Requests to third-party ad hosts are blocked, and no first-party youtube.com path is blocked

### Not Breaking Things

- [x] **SAFE-01**: Seek, quality, fullscreen, and theater controls behave exactly as they do without the extension
- [x] **SAFE-02**: A playback rate the user set before an ad break is restored after it
- [x] **SAFE-03**: A user who muted the video themselves stays muted; the extension never unmutes on their behalf
- [x] **SAFE-04**: A live stream is detected and never seeked
- [x] **SAFE-05**: The extension never seeks a real video to its end on a false-positive ad detection
- [x] **SAFE-06**: A YouTube Premium user, who is served no ads, sees no behavioural difference
- [x] **SAFE-07**: The extension survives being reloaded while a YouTube tab is open, without throwing into the page console
- [ ] **SAFE-08**: YouTube's anti-adblock dialog never leaves playback permanently blocked

### User Control

- [ ] **CTRL-01**: User can turn the whole extension off from the popup and see YouTube behave normally without reinstalling
- [ ] **CTRL-02**: User can toggle video ad skipping independently of the cosmetic and network layers
- [ ] **CTRL-03**: User can toggle enforcement-dialog dismissal separately from ad skipping
- [ ] **CTRL-04**: Enforcement-dialog dismissal is off on a fresh install
- [ ] **CTRL-05**: Settings survive a browser restart
- [ ] **CTRL-06**: A settings change takes effect on an already-open YouTube tab

### Engineering

- [x] **ENG-01**: The project builds from TypeScript sources to a loadable unpacked extension with one command
- [x] **ENG-02**: The build type-checks under `strict` with no `any` in first-party code
- [x] **ENG-03**: Ad-decision logic is a pure function with no DOM access and no `chrome.*` imports
- [x] **ENG-04**: Every ad-decision branch, including NaN duration, ad pods, element swap, and live streams, has a unit test
- [x] **ENG-05**: DOM selectors are defined in a single registry module that every consumer imports
- [x] **ENG-06**: A selector that stops matching is detectable at runtime, identifying which one broke
- [x] **ENG-07**: A fixtured local DOM harness exercises the content script against a real `<video>` element with no network access
- [ ] **ENG-08**: One Playwright test loads the built extension against real YouTube and is excluded from the merge gate by configuration

### Distribution

- [x] **DIST-01**: The extension is published as a Chrome Web Store listing
- [x] **DIST-02**: The store build requests exactly `storage` and `declarativeNetRequest` permissions and one host permission
- [x] **DIST-03**: The store build contains no `key` field; the local build has one so the extension ID is stable
- [x] **DIST-04**: The listing description states a single purpose matching what the extension does
- [x] **DIST-05**: A privacy disclosure states that no user data is collected or transmitted
- [ ] **DIST-06**: A GitHub release provides an installable zip and Load-unpacked instructions
- [x] **DIST-07**: `npm run build` produces the store zip and the local unpacked build from the same sources

### Experiments

- [ ] **EXPR-01**: The relationship between first-party endpoint blocking and enforcement-dialog appearances is measured over real use, and the result is recorded in PROJECT.md

## v2 Requirements

Deferred. Tracked but not in the current roadmap.

### Zero-Frame Interception

- **ZERO-01**: No ad frame is ever painted, because ad slots are stripped from YouTube's player response before the player sees them
- **ZERO-02**: Both the initial `ytInitialPlayerResponse` assignment and subsequent `POST /youtubei/v1/player` responses are intercepted — one alone leaves ads on SPA navigation
- **ZERO-03**: The v1 seek layer remains in place as the fallback and is not removed

### Visibility

- **VIS-01**: User can see how many ads were skipped
- **VIS-02**: User can see which selectors are currently matching and which have gone stale

## Out of Scope

| Feature | Reason |
|---------|--------|
| YouTube Shorts ads | Different DOM and skip mechanics; the watch page is where the author watches |
| Homepage and search feed ad slots | Cosmetic only, they interrupt nothing. Watch-page right rail is in scope; the rest of the site is not |
| music.youtube.com | Separate app and DOM tree, extra host permission to justify at review, no core-value gain |
| `youtube-nocookie.com` embeds | A second host permission for an out-of-scope surface |
| Sponsor segment skipping | A different product; needs a third-party crowdsourced API and breaks single-purpose framing |
| Firefox and Safari ports | Chrome MV3 is the learning target |
| Signing and hosting a `.crx` | Chrome refuses off-store CRX installs on Windows and macOS; it would not install on the author's own machine |
| Remote selector or filter updates | MV3 permits remote data, but AdGuard was rejected five times over adjacent ground |
| Telemetry of any kind | Nothing leaves the machine; also the cleanest possible privacy disclosure |
| Seeking past ads on live streams | `duration` is `Infinity`; seeking teleports the viewer to the live edge. Mute-only is the accepted degraded behaviour |
| Blocking `googlevideo.com` | Also serves the real video; blocking it breaks playback |
| Blocking first-party YouTube ad endpoints | Blocks nothing that matters and is reported to be what detection watches for |
| General web ad blocking, tracker blocking, filter list subscriptions | Would break the single-purpose framing that makes store review straightforward |

## Traceability

Phase mappings from `.planning/ROADMAP.md` (v1 milestone, 7 phases).

| Requirement | Phase | Status |
|-------------|-------|--------|
| SKIP-01 | Phase 3 | Complete |
| SKIP-02 | Phase 3 | Complete |
| SKIP-03 | Phase 3 | Complete |
| SKIP-04 | Phase 3 | Complete |
| SKIP-05 | Phase 3 | Complete |
| SKIP-06 | Phase 3 | Complete |
| SKIP-07 | Phase 3 | Complete |
| SURF-01 | Phase 6 | Pending |
| SURF-02 | Phase 6 | Pending |
| SURF-03 | Phase 6 | Pending |
| SURF-04 | Phase 6 | Pending |
| SURF-05 | Phase 6 | Pending |
| SAFE-01 | Phase 3 | Complete |
| SAFE-02 | Phase 3 | Complete |
| SAFE-03 | Phase 3 | Complete |
| SAFE-04 | Phase 3 | Complete |
| SAFE-05 | Phase 3 | Complete |
| SAFE-06 | Phase 3 | Complete |
| SAFE-07 | Phase 3 | Complete |
| SAFE-08 | Phase 7 | Pending |
| CTRL-01 | Phase 4 | Pending |
| CTRL-02 | Phase 4 | Pending |
| CTRL-03 | Phase 7 | Pending |
| CTRL-04 | Phase 7 | Pending |
| CTRL-05 | Phase 4 | Pending |
| CTRL-06 | Phase 4 | Pending |
| ENG-01 | Phase 1 | Complete |
| ENG-02 | Phase 1 | Complete |
| ENG-03 | Phase 2 | Complete |
| ENG-04 | Phase 2 | Complete |
| ENG-05 | Phase 2 | Complete |
| ENG-06 | Phase 2 | Complete |
| ENG-07 | Phase 3 | Complete |
| ENG-08 | Phase 7 | Pending |
| DIST-01 | Phase 5 | Complete |
| DIST-02 | Phase 1 | Complete |
| DIST-03 | Phase 1 | Complete |
| DIST-04 | Phase 5 | Complete |
| DIST-05 | Phase 5 | Complete |
| DIST-06 | Phase 5 | Pending |
| DIST-07 | Phase 1 | Complete |
| EXPR-01 | Phase 7 | Pending |

**Coverage:**

- v1 requirements: 42 total
- Mapped to phases: 42
- Unmapped: 0

*Count corrected during roadmap creation: this section previously said 45. Counting the
actual REQ-IDs gives 42 (SKIP 7, SURF 5, SAFE 8, CTRL 6, ENG 8, DIST 7, EXPR 1). No
requirement text was added or removed.*

**By phase:**

| Phase | Requirements | Count |
|-------|--------------|-------|
| 1. Build Skeleton and Packaging Spine | ENG-01, ENG-02, DIST-02, DIST-03, DIST-07 | 5 |
| 2. Pure Decision Core and Selector Registry | ENG-03, ENG-04, ENG-05, ENG-06 | 4 |
| 3. Skip Core | SKIP-01..07, SAFE-01..07, ENG-07 | 15 |
| 4. Settings, Popup, and Service Worker | CTRL-01, CTRL-02, CTRL-05, CTRL-06 | 4 |
| 5. First Store Publish and GitHub Release | DIST-01, DIST-04, DIST-05, DIST-06 | 4 |
| 6. Network and Cosmetic Layers | SURF-01..05 | 5 |
| 7. Enforcement Dialog, Detection Experiment, v1 Close-out | SAFE-08, CTRL-03, CTRL-04, EXPR-01, ENG-08 | 5 |

v2 requirements (ZERO-01, ZERO-02, ZERO-03, VIS-01, VIS-02) are deliberately unmapped —
they belong to a later milestone.

---
*Requirements defined: 2026-08-13*
*Last updated: 2026-08-13 after roadmap creation*
