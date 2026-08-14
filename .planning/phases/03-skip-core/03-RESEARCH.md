# Phase 3: Skip Core - Research

**Researched:** 2026-08-14
**Domain:** MV3 content-script wiring — real YouTube DOM detection cadence, execution of a pure decision core's `Action[]` against a live `<video>` element, lifecycle/teardown
**Confidence:** MEDIUM-HIGH

## Summary

Phase 3 has no new external stack to adopt — every production dependency it needs (`decide()`, the selector registry, `resolve()`, `health.ts`) is already built and tested by Phase 2. The work is entirely the impure shell around that pure core: a three-layered detection cadence that builds a `PlayerSnapshot` from the real DOM, feeds it to `decide()`, and translates the returned `Action[]` into real `video.currentTime` / `video.muted` / `video.playbackRate` writes, plus the lifecycle plumbing (`AbortController` teardown, extension-context-invalidation detection, SPA re-attach) that keeps that loop honest across navigations and reloads.

Two findings from reading Phase 2's shipped code this session change what the plan needs to account for, beyond what CONTEXT.md and PITFALLS.md already establish:

1. **`resolve()`'s `console.warn`-on-miss behavior is correct for `player` but wrong for `adShowingClass`, `skipButton`, and the two new selectors this phase adds (`video`, a live-indicator).** Those selectors are *expected* to not match most of the time — "no ad showing" is the steady state, not selector drift. Calling `resolve()` on them from a per-tick or per-mutation hot path as currently implemented will flood the console every tick an ad is not showing, which directly conflicts with SAFE-07's "no console throw" spirit and PITFALLS.md's own "no console spam" table-stakes item. `resolve()` needs a small, additive change (a `{ silent?: boolean }` option, default `false` to preserve Phase 2's existing tests) before Phase 3 can use it in the hot path. This is presented as a concrete recommendation below, not left open.
2. **`PlayerSnapshot.isLive` is required by the type but is not read anywhere in `decide()`'s body.** Confirmed by reading `src/core/decide.ts` in full this session — no `signal.isLive` reference exists. CONTEXT.md already frames live-stream safety as defense-in-depth on top of the `Number.isFinite(duration)` guard; this confirms `isLive` is *purely* defense-in-depth today, not a second, independently-checked gate. Compute it correctly anyway (SAFE-04 still needs it to be correct for any future core change that does read it), but do not design Phase 3 around it doing safety work it currently doesn't do.

**Primary recommendation:** build the content script as five small impure modules (cadence, snapshot, executor, storage-read, teardown/context-liveness) that call into Phase 2's `decide()`/`resolve()`/`health.ts` unchanged, extend `resolve()` with a silent-miss option and the registry with `video`/`liveIndicator` entries, and apply a small local margin (not `decide()`'s exact `signal.duration`) when the executor writes `video.currentTime`.

## User Constraints (from CONTEXT.md)

<user_constraints>

### Locked Decisions

- **D-01 (video identity):** `Signal.videoIdentity` is derived by parsing the `v` query parameter from `location.href` at snapshot time, not from `<video>` DOM-node identity and not from `ytInitialData`. This is a page-level concept, synchronous, available before `ytInitialData` finishes, and matches YouTube's own SPA router's notion of page identity. Never cache a captured `<video>` element reference across ticks — the element gets swapped on quality changes and ad transitions without the video identity changing.
- **D-02 (skip-button click handling):** `clickSkippables()`-equivalent behavior carries into Phase 3, tightened to fire only when the current snapshot's `adShowing` is true (never unconditionally every tick), using exactly the registry's existing `skipButton` candidates via `resolve('skipButton', ...)`. Runs alongside — not instead of — the seek-based `Action`s `decide()` returns, because `Action`'s union has no click variant by design. The registry's `skipButton` candidate list already excludes the survey-answer button; no further trimming needed.
- **D-03 (storage read shape):** Phase 3's initial `chrome.storage.local` read uses individual top-level keys (`chrome.storage.local.get(['enabled', 'skipVideoAds'], ...)`), not a nested `settings` object. Both keys default to `true` when absent — install synchronously with these hardcoded defaults at `document_start`, apply real values once the read resolves; never gate the observer/interval install behind it (top Skip Core pitfall). **Reversibility: costly** — Phase 4's storage writer builds against whichever shape Phase 3's reader assumes.

### Claude's Discretion

Technical wiring the researcher/planner should resolve empirically or by convention, not areas needing a vision call:

- **Detection cadence mechanics** — locked at the ROADMAP level: scoped `MutationObserver` on `#movie_player` / `attributeFilter: ['class']` as primary signal, `<video>` `durationchange`/`loadedmetadata` events for pod boundaries and the ad-flagged-but-duration-unknown window, `yt-navigate-finish` as re-attach trigger, 1s poll as safety net only. This replaces `content.js`'s flat 300ms single-timer design — do not carry that shape forward.
- **Observer callback coalescing** — a dirty-flag + `requestAnimationFrame` (or early-returning when the observed class list hasn't actually changed) is worth doing and is a pure implementation detail.
- **Teardown mechanics** — an `AbortController` covering every registered listener/observer/interval, aborted and rebuilt on `yt-navigate-finish` and on the content script's own reload, is the concrete mechanism behind the `teardown` `Signal` / `torn-down` `DecisionState` Phase 2 already built and tested. Phase 3 needs the real listener plumbing, not new decision logic.
- **Seek target precision (flagged for research, not decided here)** — `decide()`'s `seek` `Action` already carries `to: signal.duration` exactly (Phase 2, locked, tested, out of this phase's scope to change). PITFALLS.md notes an exact-duration seek can be clamped or leave `ended` un-fired on some players, and that `duration - ~0.1s` is the safer community-convention target. Whether the Phase 3 *executor* should apply a small local margin when executing the action is an open question for research to verify against real YouTube — does not require touching `decide()`'s contract either way. **Resolved below** — see "Executor seek-margin recommendation."
- **New registry entries** — Phase 2's `SELECTORS` table covers `player`, `adShowingClass`, `skipButton` only. Phase 3 needs at least a `video` entry (`video.html5-main-video`, matching `content.js`'s `getVideo()`) and a live-indicator entry (`.ytp-live`, matching `content.js`'s `isLive()`). Any new entry goes through the same `registry.ts` + ESLint centralization boundary Phase 2 built — no ad-hoc selectors outside it.
- **Live-stream safety is defense-in-depth, not the only guard** — `decide()`'s existing `Number.isFinite(duration)` check already rejects a seek on `Infinity` duration regardless of `isLive`'s correctness. Compute it correctly anyway; don't treat it as the sole safety mechanism.
- **Never hide `.ytp-paid-content-overlay`** — SURF-04 (Phase 6 scope) requires the disclosure to stay visible; flagged here so no incidental cosmetic touch in this phase copies the prototype's mistake.

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope. The popup/toggle UI and its storage writer (Phase 4), the enforcement dialog (Phase 7), cosmetic CSS / network blocking (Phase 6), and the fixtured DOM harness's test-infrastructure choices beyond "must exist" (ENG-07, this research's call) were all recognized as other phases' scope rather than raised as in-phase questions.

</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SKIP-01 | Pre-roll does not delay the real video by more than 1s | Detection-cadence layering (event-driven, not poll-only) + `document_start` synchronous install pattern below |
| SKIP-02 | Mid-roll does not interrupt playback for more than 1s | Same cadence; `<video>` `durationchange`/`loadedmetadata` events close the "ad flagged, duration unknown" window PITFALLS.md identifies |
| SKIP-03 | Ad pod fully cleared, not just first ad | Already handled at the `decide()` level (re-issues seek every tick while `adShowing` stays true, no latch) — Phase 3 only needs to keep feeding fresh snapshots; see "Ad pods" pitfall below |
| SKIP-04 | Skippable ad dismissed with no user click | D-02's ad-gated `resolve('skipButton', ...)` click pass, see Code Examples |
| SKIP-05 | Ad audio never audible | Executor must mute before seek in the same synchronous tick — see Architecture Patterns |
| SKIP-06 | Detection reacts within 300ms | Layered cadence (MutationObserver primary, not the 1s poll) + coalescing pattern below; explicit open question on whether `document_start` clears this budget under CRXJS's dev-mode loader shim |
| SKIP-07 | Skipping still works after in-page navigation | `yt-navigate-finish` re-attach + `AbortController` teardown/rebuild pattern below |
| SAFE-01 | Seek/quality/fullscreen/theater unaffected | Never touch `.ytp-` nodes; scope the observer to `#movie_player`'s `class` attribute only, never `subtree: true` on the whole player |
| SAFE-02 | User's playback rate restored after ad | `decide()` already captures rate on the rising edge and emits `restore-playback-rate` unconditionally — executor must apply it unconditionally too, not gated on current rate |
| SAFE-03 | Extension never unmutes a user-muted video | `decide()` already captures `userMutedBeforeAd` and emits `restore-mute` with that value — executor applies it as-is |
| SAFE-04 | Live stream never seeked | `Number.isFinite(duration)` guard already in `decide()` (verified); new `liveIndicator` registry entry for defense-in-depth, not the sole gate |
| SAFE-05 | No false-positive seek to end | `decide()`'s `MAX_PLAUSIBLE_AD_SECONDS`/`SEEK_EPSILON` guards (verified, quoted below) — Phase 3's job is faithful, high-fidelity `adShowing`/`duration` snapshot construction |
| SAFE-06 | Premium user sees no behavioural difference | No special-case code needed — Premium accounts never set `adShowing`, so `decide()` stays `idle` and emits nothing; cadence cost must stay near-zero when idle (coalescing) |
| SAFE-07 | Survives extension reload with no console throw | `chrome.runtime?.id` liveness check in try/catch at the top of every tick, teardown on failure |
| ENG-07 | Fixtured local DOM harness, real `<video>`, offline | Vitest environment-override pattern (happy-dom, verified current) — see Validation Architecture |

</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Ad detection cadence (observer/events/poll) | Browser/Client (content script, ISOLATED world) | — | Runs entirely in-page against the real DOM; no other tier has access |
| Ad-decision logic (`decide()`) | Browser/Client (pure module, Phase 2, unchanged) | — | Ships inside the content script bundle but has zero DOM/`chrome.*` access — a pure computation tier of its own, already built |
| Action execution (mute/seek/rate on `<video>`) | Browser/Client | — | Only the content script can touch the page's `<video>` element |
| Selector resolution + health attribution | Browser/Client | — | `resolve()`/`health.ts` operate on the same in-page DOM |
| Settings read (hardcoded defaults → real values) | Browser/Client | Database/Storage (`chrome.storage.local`) | Content script is the reader; `chrome.storage.local` is the durable medium, written by Phase 4's popup/service-worker, not this phase |
| Lifecycle/teardown (`AbortController`, context liveness) | Browser/Client | — | Content-script-local; no cross-tier coordination needed |

No capability in this phase touches an "API/Backend", "CDN/Static", or "Frontend Server (SSR)" tier — Phase 3 is single-tier by design, which is consistent with the project's four-process architecture (SUMMARY.md) where the service worker is a peripheral this phase does not need.

## Standard Stack

### Core

No new production runtime dependency. Phase 3 is pure TypeScript + `chrome.*` + DOM APIs, calling into Phase 2's already-installed, already-tested `src/core/**` and `src/content/selectors/**` modules.

### Supporting (test-only)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `happy-dom` | `20.11.2` [VERIFIED: npm registry, `npm view happy-dom version`, 2026-08-14] | DOM environment for the ENG-07 fixtured harness and any content-script unit test that touches `document`/`Element` | Faster than jsdom for the DOM-poking this project's content script does; already the project's chosen stack per CLAUDE.md's Technology Stack section (project instructions) |
| `@webext-core/fake-browser` | `2.0.1` [VERIFIED: npm registry, `npm view @webext-core/fake-browser version`, 2026-08-14] | In-memory `chrome.storage`/`chrome.runtime` fake for unit-testing the D-03 storage-read module and the SAFE-07 context-liveness check without a real browser | Real in-memory behaviour (storage actually round-trips, events actually fire) rather than bare spies; already the project's chosen stack |

Neither package is in `package.json` yet [VERIFIED: package.json, read this session — `devDependencies` lists only `@crxjs/vite-plugin`, `@eslint/js`, `@types/chrome`, `eslint`, `eslint-config-prettier`, `globals`, `prettier`, `typescript`, `typescript-eslint`, `vite`, `vite-plugin-zip-pack`, `vitest`]. Adding both is a Wave 0 prerequisite for ENG-07.

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `happy-dom` | `jsdom@30.0.1` | Only if happy-dom lacks a DOM API the fixture needs (e.g. an obscure `HTMLMediaElement` quirk). Slower, more complete. Not needed unless happy-dom demonstrably fails a specific test. |
| `@webext-core/fake-browser` | Hand-rolled `vi.stubGlobal` mocks | Fine as a narrow supplement for a single call site, wrong as the base — no real storage round-trip, no real event firing, easy to drift from actual `chrome.storage` semantics |
| Extending `resolve()` with a `silent` option | A second parallel query function outside `resolve.ts` | Would violate "the only function permitted to query the DOM with one of these strings" from CONTEXT.md's canonical refs — extend, don't duplicate |

**Installation:**
```bash
npm install -D happy-dom @webext-core/fake-browser
```

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `happy-dom` | npm | package created 2019-09-15 [VERIFIED: `npm view happy-dom time.created`]; latest version published 2026-08-07 | 14.1M/wk | `github.com/capricorn86/happy-dom` | `SUS` (seam reason: `too-new`, based on latest-version publish date, not project age) | Approved with note — the automated "too-new" signal is a false positive on a long-established (6+ year), high-download, actively-maintained package with no postinstall script. Planner should still add a `checkpoint:human-verify` task before install per protocol, but this is a low-risk verification, not a real red flag. |
| `@webext-core/fake-browser` | npm | latest version published 2026-07-26 | 472K/wk | `github.com/aklinker1/webext-core` | `SUS` (seam reason: `too-new`, same latest-publish-date heuristic) | Approved with note — same reasoning: real GitHub org, no postinstall script, already the project's chosen stack per CLAUDE.md project instructions (not a fresh discovery this session). Planner should add the same `checkpoint:human-verify` gate. |

**Packages removed due to `[SLOP]` verdict:** none
**Packages flagged as suspicious `[SUS]`:** `happy-dom`, `@webext-core/fake-browser` — both flagged solely by the "latest version published recently" heuristic, which does not distinguish a young/abandoned package from a mature package with a normal release cadence. `npm view <pkg> scripts.postinstall` returned empty for both [VERIFIED: `npm view happy-dom scripts.postinstall`, `npm view @webext-core/fake-browser scripts.postinstall`, both empty]. The planner should still insert `checkpoint:human-verify` before either `npm install`, per protocol — but can note in that checkpoint that this research already checked repo identity, download volume, and postinstall scripts.

## Architecture Patterns

### System Architecture Diagram

```
[document_start, page load]
        |
        v
install cadence synchronously, with hardcoded defaults (enabled=true, skipVideoAds=true)
        |                                   \
        |                                    \--> chrome.storage.local.get(['enabled','skipVideoAds'], cb)  (async,
        |                                          applies real values into the in-memory settings object once resolved;
        |                                          never blocks the line above — D-03)
        v
+-------------------------------- DETECTION CADENCE (event-driven, poll = safety net only) --------------------------------+
|  MutationObserver(player, {attributeFilter:['class']})  -> dirty flag -> requestAnimationFrame -> tick()                  |
|  <video>.addEventListener('durationchange'|'loadedmetadata', tick, {signal})  -> tick() immediately (pod / late duration) |
|  document.addEventListener('yt-navigate-finish', onNavigate, {capture:true, signal: topController.signal})               |
|  setInterval(tick, 1000)  -- safety net only, cheap because tick() is cheap when idle                                    |
+-----------------------------------------------------+---------------------------------------------------------------------+
                                                        v
                                    tick(): context-liveness check (chrome.runtime?.id, try/catch)
                                            -> if dead: teardown(), stop
                                            -> if alive: build PlayerSnapshot (snapshot.ts, impure)
                                               adShowing:   resolve('adShowingClass', player, {silent:true}).element !== null
                                               videoIdentity: parse `v` param from location.href (pure helper, DOM-free)
                                               currentTime/duration/playbackRate/muted: read from the freshly re-queried <video>
                                               isLive: resolve('liveIndicator', player, {silent:true}) OR !Number.isFinite(duration)
                                                        v
                                    decide(prevState, {type:'snapshot', ...snapshot})   <- src/core/decide.ts (Phase 2, pure, unchanged)
                                                        v
                                              [nextState, Action[]]
                                                        v
                                    executor.ts: for each Action, mutate the *freshly re-queried* <video> element
                                       mute            -> video.muted = true          (before seek, same tick)
                                       seek             -> video.currentTime = action.to - EXEC_SEEK_MARGIN (see below)
                                       set-playback-rate -> video.playbackRate = action.rate (only if "seek failed" fallback path taken)
                                       restore-mute      -> video.muted = action.to   (unconditional)
                                       restore-playback-rate -> video.playbackRate = action.to (unconditional)
                                                        v
                                    if snapshot.adShowing: resolve('skipButton', player, {silent:true}) -> click if found (D-02)
                                                        v
                                          settings.enabled && settings.skipVideoAds gates whether
                                          decide()/executor run at all (see "Settings gating" pattern below)

[yt-navigate-finish fires]
        |
        v
decide(state, {type:'teardown'}) once (restores mute/rate on the *outgoing* video/state if an ad was active)
        |
        v
sessionController.abort()  -> disconnects observer, clears interval, removes video-element listeners
        |
        v
new sessionController = new AbortController(); state = {phase:'idle'}; re-run "install cadence" from the top
```

### Recommended Project Structure

```
src/content/
├── index.ts              # orchestrator: wires cadence -> snapshot -> decide -> executor -> click pass
├── cadence.ts             # MutationObserver + video-element events + yt-navigate-finish + poll, all AbortController-scoped
├── snapshot.ts             # builds PlayerSnapshot from real DOM; owns video-element re-query and identity-swap detection
├── videoIdentity.ts        # deriveVideoIdentity(href: string): string — DOM-free, pure, testable without happy-dom
├── executor.ts             # Action[] -> real <video> mutations; owns the seek-margin constant
├── settings.ts             # D-03 storage read: hardcoded defaults + chrome.storage.local.get(['enabled','skipVideoAds'])
├── context.ts              # contextAlive(): boolean liveness check (chrome.runtime?.id in try/catch)
└── selectors/
    ├── registry.ts          # extend: add `video` and `liveIndicator` entries (Phase 2 file, this phase edits it)
    └── resolve.ts            # extend: add `{ silent?: boolean }` option (Phase 2 file, this phase edits it)
```

### Pattern 1: Extend `resolve()` with a silent-miss option instead of bypassing it

**What:** Add an optional third parameter to `resolve()` that suppresses the `console.warn` calls for selectors whose steady state is "not currently present" (as opposed to `player`, whose steady state on a watch page is "always present").

**When to use:** Any selector this phase queries from a per-tick or per-mutation hot path where "not found" is the expected, common case: `adShowingClass`, `skipButton`, `liveIndicator`. Not for `player` or `video`, which should be found on every watch page and whose absence is a real drift signal worth the existing warning.

**Why this is necessary, not optional:** `resolve()`'s current behavior — verified by reading `src/content/selectors/resolve.ts` this session — calls `console.warn` on *every* call where `matchedIndex` is not `0`, including `null` (no candidate matched at all):

```ts
// src/content/selectors/resolve.ts, lines 33-36 [VERIFIED: src/content/selectors/resolve.ts:33-36]
  console.warn(`[selectors] "${id}" matched no candidate`);
  return { element: null, matchedIndex: null };
```

If Phase 3 calls `resolve('adShowingClass')` from every `tick()` invocation as currently written, this fires on every tick where no ad is showing — the overwhelming majority of ticks during normal viewing. That is exactly the "same log line appearing several times per event" / "CPU usage climbing" symptom PITFALLS.md's Performance Traps table warns about, and it directly works against SAFE-07's "no console throw" spirit even though a `console.warn` is not a throw.

**Example (the additive change):**
```ts
// src/content/selectors/resolve.ts — extend, do not duplicate
export interface ResolveOptions {
  /** Suppress console.warn on fallback/miss. Use for selectors whose steady state is "not present". */
  silent?: boolean;
}

export function resolve(id: SelectorId, root: QueryRoot = document, options: ResolveOptions = {}): ResolveResult {
  const { candidates } = SELECTORS[id];
  const { silent = false } = options;

  for (let index = 0; index < candidates.length; index += 1) {
    const element = root.querySelector(candidates[index]);
    if (element !== null) {
      if (index > 0 && !silent) {
        console.warn(`[selectors] "${id}" matched fallback candidate index ${String(index)}`);
      }
      return { element, matchedIndex: index };
    }
  }

  if (!silent) {
    console.warn(`[selectors] "${id}" matched no candidate`);
  }
  return { element: null, matchedIndex: null };
}
```

This preserves every existing Phase 2 test (all three call `resolve('player', root)` with no third argument, default `silent: false`, identical behavior) [VERIFIED: tests/content/selectors/resolve.test.ts:19,41,62 — all three call sites use exactly `resolve('player', root)`]. Feed the `matchedIndex`/miss result into `recordHit`/`recordMiss` from `src/core/health.ts` (unchanged, already pure) so the miss is still tracked for future diagnostics surfacing, just without the console side effect on every tick.

### Pattern 2: New registry entries — `video` and `liveIndicator`

**What:** Two additions to `SELECTORS` in `src/content/selectors/registry.ts`, sourced directly from `content.js`.

**Values, quoted verbatim from the source read this session:**
- Video selector string: `'video.html5-main-video'` [VERIFIED: content.js:47 — `(player && player.querySelector('video.html5-main-video')) ||`]
- Live-indicator class: `'ytp-live'`, checked via `classList.contains` in the prototype [VERIFIED: content.js:56 — `return !!(player && player.classList.contains('ytp-live'));`]. Per the existing Phase 2 convention (STATE.md decision log: *"adShowingClass registry candidates keep the leading dot ('.ad-showing', '.ad-interrupting') as CSS class selectors, distinct from content.js's bare classList.contains check values"*), store it in the registry as a CSS class selector with the leading dot — `'.ytp-live'` — for consistent `resolve()`/`querySelector` use, not as the bare `content.js` value.

```ts
// src/content/selectors/registry.ts — additions
video: {
  id: 'video',
  description: 'The shared <video> element carrying both real content and in-stream ad media',
  candidates: ['video.html5-main-video'],
  criticality: 'critical',
  lastVerified: '2026-08-14',
},
liveIndicator: {
  id: 'liveIndicator',
  description: 'CSS class present on the player during a live broadcast',
  candidates: ['.ytp-live'],
  criticality: 'degraded',
  lastVerified: '2026-08-14',
},
```

**Two-root query for `video`, matching `content.js`'s scoped-then-unscoped fallback:** `content.js`'s `getVideo()` tries `player.querySelector(...)` first, falling back to `document.querySelector(...)` [VERIFIED: content.js:45-50]. This is a caller-side two-call pattern with `resolve()`, not a registry-candidate-list concern:
```ts
const scoped = resolve('video', player, { silent: true });
const video = scoped.element ?? resolve('video', document, { silent: true }).element;
```

### Pattern 3: Executor seek-margin recommendation (resolves the open question)

**The question, as CONTEXT.md frames it:** `decide()` emits `{ type: 'seek', to: signal.duration }` — exact duration, locked, out of scope to change. Should the *executor* apply a local margin when translating that into `video.currentTime = ...`?

**Finding:** No authoritative source (MDN, WHATWG HTML spec discussion, or browser vendor documentation) settles whether assigning `currentTime` to exactly `duration` reliably fires `ended` across engines — this matches PITFALLS.md's own LOW-confidence tag on the same question [confirmed via WebSearch this session across MDN, WHATWG mailing list threads, and W3C issue trackers — no page states a definitive answer either way]. The `duration - ~0.1s` convention is real but attested only as community practice in ad-skip userscripts, not specified behavior.

**Recommendation:** apply a small, fixed local margin in the executor, distinct from `decide()`'s own `SEEK_EPSILON`:

```ts
// src/content/executor.ts
/** Distinct from decide()'s SEEK_EPSILON (0.25s, which gates re-issuing a seek action).
 *  This is the execution-layer margin applied when writing to the real element, chosen so
 *  that after landing, currentTime is still comfortably past (duration - SEEK_EPSILON) and
 *  decide() will not re-issue a redundant seek on the next tick. */
const EXEC_SEEK_MARGIN = 0.1;

function applySeek(video: HTMLVideoElement, action: Extract<Action, { type: 'seek' }>): void {
  video.currentTime = Math.max(0, action.to - EXEC_SEEK_MARGIN);
}
```

**Why 0.1 is consistent with the existing core, not just a guess:** `decide.ts`'s own `SEEK_EPSILON = 0.25` [VERIFIED: src/core/decide.ts:14, quoted: `const SEEK_EPSILON = 0.25;`] guards `signal.currentTime < signal.duration - SEEK_EPSILON` before emitting another seek. Landing at `duration - 0.1` puts `currentTime` past `duration - 0.25`, so the next snapshot will *not* trigger a redundant re-seek — the margin and the re-issue guard compose cleanly. This reasoning is sound engineering, not an authoritative citation; log it as `[ASSUMED]` and verify empirically against real YouTube during this phase's manual QA (does `ended` fire reliably at `duration - 0.1`? does the player accept the roll-forward to content without a stutter?).

### Pattern 4: Settings gating — Phase 3's narrow slice of D-03

D-03 requires reading two individual keys with hardcoded `true` defaults, applied once storage resolves, never gating the cadence install. What Phase 3 does **not** need to build: live `chrome.storage.onChanged` reactivity on an already-open tab — that is CTRL-06, explicitly mapped to Phase 4 in REQUIREMENTS.md's traceability table [VERIFIED: .planning/REQUIREMENTS.md:137, CTRL-06 → Phase 4]. Phase 3's settings module is a one-shot: read once at content-script load, apply the resolved value into a local mutable object, and gate whether `decide()`/`executor` run per tick on `settings.enabled && settings.skipVideoAds`. Building live reactivity now would be scope creep into Phase 4's requirement and adds an `onChanged` self-triggering-loop risk (PITFALLS.md, "chrome.storage read-modify-write races") for no in-phase payoff.

```ts
// src/content/settings.ts
export interface Settings {
  enabled: boolean;
  skipVideoAds: boolean;
}

export const settings: Settings = { enabled: true, skipVideoAds: true }; // D-03 hardcoded defaults

export function loadSettings(): void {
  chrome.storage.local.get(['enabled', 'skipVideoAds'], (stored) => {
    if (typeof stored.enabled === 'boolean') settings.enabled = stored.enabled;
    if (typeof stored.skipVideoAds === 'boolean') settings.skipVideoAds = stored.skipVideoAds;
  });
}
```

Note the read is fire-and-forget from the cadence's perspective — `loadSettings()` is called once, alongside (not before) the synchronous cadence install, exactly matching D-03's "install synchronously... apply real values once the read resolves" requirement.

### Pattern 5: `videoIdentity` as a DOM-free helper (minimizes what needs the DOM harness)

**What:** Extract the `v`-param parsing D-01 specifies into its own pure function, kept in `src/content/**` (not `src/core/**` — it is a content-script concern, not ad-decision logic, and mixing it into `core/` would blur that boundary without benefit) but written with zero DOM dependency — it takes a `string`, not `location`.

```ts
// src/content/videoIdentity.ts
/** Pure by argument shape (string in, string out) even though it lives in src/content/**
 *  alongside the DOM-touching modules — testable with plain node-environment Vitest,
 *  no happy-dom required. */
export function deriveVideoIdentity(href: string): string {
  try {
    return new URL(href).searchParams.get('v') ?? '';
  } catch {
    return '';
  }
}
```

Caller: `deriveVideoIdentity(location.href)`. This is the recommended shape specifically because it keeps one more piece of Phase 3 in the fast, zero-DOM Vitest tier rather than requiring the happy-dom-backed harness — the same "pure core wherever possible" discipline that made Phase 2's `decide()` cheap to test applies recursively to as much of the impure shell as can tolerate it.

**Edge case to test:** the `v` parameter briefly absent or a different value during a SPA-navigation transition window. If `deriveVideoIdentity` returns `''` momentarily and then the real id, `decide()` will see a `videoIdentity` change and treat it as a rising edge (per `isRisingEdge = state.phase === 'idle' || state.videoIdentity !== signal.videoIdentity` [VERIFIED: src/core/decide.ts:55]), re-capturing rate/mute. This is self-correcting and low-impact (it just means a possibly-spurious re-capture, not a false seek — the `adShowing` gate still applies), but write a fixture test for it since PITFALLS.md's "Looks Done But Isn't" checklist calls out SPA-navigation timing races as an under-tested class generally.

### Anti-Patterns to Avoid

- **Calling `resolve('adShowingClass')` (or the new `liveIndicator`/`video` entries) without `{ silent: true }` from the hot path.** Floods the console; see Pattern 1.
- **Subtree `MutationObserver` on `document.documentElement` or even on the whole player element.** Scope strictly to `attributeFilter: ['class']` on the player node itself, per the ROADMAP-locked cadence.
- **A "we already skipped this break" latch.** PITFALLS.md is explicit this is the classic wrong optimization that breaks ad pods (SKIP-03) — let `decide()`'s own idempotent re-seek-while-`adShowing` behavior do the work.
- **Gating the observer/interval install behind the async storage read.** The single most important timing mistake in this domain per PITFALLS.md and D-03 — install with hardcoded defaults first.
- **Caching a `<video>` element reference across ticks.** Re-query every tick via `resolve('video', ...)`; compare against the previous reference to detect a swap and treat it as a state reset (see Pitfall: element instability, below).
- **Restoring mute/rate only when the *current* value equals a sentinel (e.g. `playbackRate === 16`).** `decide()` already avoids this by capturing on the rising edge and restoring unconditionally — do not add a conditional guard around applying `restore-mute`/`restore-playback-rate` in the executor; apply them unconditionally, exactly as `decide()`'s emitted `to` value says.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Ad-decision state machine (rising/falling edge, pod re-arm, safety guards) | A new decision function in the content script | `decide()` from `src/core/decide.ts`, unchanged | Already built, exhaustively unit tested (Phase 2, ENG-04), and the whole point of the pure-core architecture is that this phase never reinvents it |
| DOM selector querying with fallback | Inline `document.querySelector` calls in the content script | `resolve()` from `src/content/selectors/resolve.ts`, extended per Pattern 1 | ESLint's `no-restricted-properties` rule already bans `document.querySelector*` outside `resolve.ts` [VERIFIED: eslint.config.mjs:100-118] — there is no working alternative that passes lint |
| Selector-health tracking | A new health/diagnostics data structure | `recordHit`/`recordMiss` from `src/core/health.ts`, unchanged | Already pure, already built; Phase 3 just needs to call it from the impure shell |
| Extension-context-invalidation detection | Anything beyond the standard community pattern | `Boolean(chrome.runtime?.id)` wrapped in try/catch | `chrome.runtime` is lazily initialized and this is the widely-used, documented-by-consensus pattern [MEDIUM confidence, community pattern not an official guarantee — confirmed via WebSearch this session against the same GitHub issues PITFALLS.md already cites] — no library exists or is warranted for a two-line check |

**Key insight:** Phase 3's entire "don't hand-roll" surface was already built in Phase 2. The discipline here is resisting the temptation to duplicate or bypass `decide()`/`resolve()`/`health.ts` rather than adopting a new external library — the risk in this phase is architectural erosion of Phase 2's boundaries, not missing tooling.

## Common Pitfalls

> Consolidated from `.planning/research/PITFALLS.md` Parts 3-4 (project-level research, already read in full this session) and this session's direct reading of Phase 2's shipped code. Confidence tags below are carried from PITFALLS.md where the claim originates there.

### Pitfall 1: Content script gated behind an async storage read at `document_start`
**What goes wrong:** Missing the pre-roll on a cold page load — the single most important case.
**Why it happens:** Waiting for `chrome.storage.local.get`'s callback before installing the observer throws away `document_start`'s entire timing advantage.
**How to avoid:** Install synchronously with hardcoded defaults (D-03); apply real settings only once resolved (Pattern 4 above).
**Warning signs:** Ads slipping through on hard refresh but never on SPA navigation; behavior differing between a warm and cold profile.

### Pitfall 2: The `<video>` element is not stable
**What goes wrong:** A cached element reference points at a detached node after YouTube swaps it (quality change, ad transition, player re-init); mutations do nothing, and state recorded on the element itself is now attached to the wrong object. [MEDIUM — universally reported in the YouTube-userscript community, no official docs]
**How to avoid:** Re-query via `resolve('video', ...)` every tick (costs nothing); never store state *on* the video element — `decide()`'s `DecisionState` already carries `videoIdentity`, `userRateBeforeAd`, `userMutedBeforeAd` as its own state, not element properties.
**Warning signs:** Mute/rate restoration working on the first video of a session and not the second; `video.currentTime = x` having no visible effect.

### Pitfall 3: `duration` is `NaN`, `Infinity`, or stale exactly when needed
**What goes wrong:** `NaN` before ad metadata loads (which happens *after* the ad-showing class flips — a window where you know it's an ad and cannot yet seek); `Infinity` on live streams; occasionally stale immediately after an MSE source switch.
**How to avoid:** Drive the seek off `durationchange`/`loadedmetadata` events on the current video (not only the 1s poll) so the reaction happens in tens of milliseconds once duration becomes known — this is what actually meets SKIP-06's 300ms budget. `decide()`'s own `Number.isFinite`/`> 0`/`<= 120` guard already rejects the unknown-duration and live cases from emitting a seek.
**Warning signs:** Uncaught exceptions on live streams; ads skipped on some videos and not others with no selector difference.

### Pitfall 4: Live streams and seeking during a live ad break
**What goes wrong:** `duration === Infinity`; a client-side seek either does nothing, throws, or teleports the user to the live edge. [MEDIUM] Google Ad Manager DAI has a documented "snapback" feature that returns viewers to the start of an ad break on seek [HIGH that the feature exists in GAM DAI; UNVERIFIED whether YouTube's consumer player uses it].
**How to avoid:** `decide()`'s `Number.isFinite(duration)` guard already prevents a seek attempt; compute `liveIndicator` correctly for defense-in-depth (Pattern 2) but understand it is not currently read by `decide()` (confirmed this session).
**Warning signs:** the ad restarting immediately after a seek — that's snapback, and per PITFALLS.md/STATE.md's blocker log, it is a **re-plan trigger, not a patch trigger** if ever observed.

### Pitfall 5: `playbackRate` clobbering the user's setting
**What goes wrong:** Gating the restore on a sentinel value (e.g. `playbackRate === 16`) fails silently once YouTube's own player resets the rate mid-ad, permanently losing the user's real rate.
**How to avoid:** `decide()` already captures the rate on the rising edge only and emits `restore-playback-rate` unconditionally on the falling edge and on teardown — the executor must apply that action unconditionally, with no conditional guard of its own (Anti-Pattern above). Consider making the 16x fallback (if built at all) conditional on "seek failed" so it never runs on the happy path — CONTEXT.md and ROADMAP notes both favor this.
**Warning signs:** speed menu showing 1x while playback is clearly faster or vice versa.

### Pitfall 6: SPA navigation leaves stale observers and leaked intervals
**What goes wrong:** Per-video listeners/observers/intervals accumulate across YouTube's in-place DOM swaps (no full page load between videos).
**How to avoid:** Register everything against a per-session `AbortController`; `abort()` and rebuild on `yt-navigate-finish`. Coalesce the `MutationObserver` callback via a dirty flag + `requestAnimationFrame` rather than acting on every mutation record.
**Warning signs:** Chrome task manager CPU climbing on the tab over a session; `querySelectorAll` dominating a performance profile.

### Pitfall 7: Ad pods — skipping one ad reveals another
**What goes wrong:** A "we already handled this ad break" latch causes the second ad in a pod to play in full.
**How to avoid:** Already solved at the `decide()` level — it re-evaluates and re-issues a seek on every snapshot while `adShowing` stays true, with the `currentTime < duration - SEEK_EPSILON` guard making repeat calls idempotent (verified in `decide.ts`). Phase 3 must not add a latch on top of this; just keep feeding fresh snapshots.
**Warning signs:** first ad skipped, second ad plays in full — the classic, easy-to-miss symptom.

### Pitfall 8: Clicking things you should not click
**What goes wrong:** Clicking outside an ad break, or clicking a survey-answer button, submits data on the user's behalf or dismisses non-ad UI.
**How to avoid:** D-02 already gates the click pass on `adShowing === true`; the registry's `skipButton` candidate list already excludes the survey-answer button (verified against `content.js`'s selector list, which the registry was built from).
**Warning signs:** users reporting YouTube features "disappeared"; unexplained survey responses.

### Pitfall 9: Extension context invalidation leaves a zombie content script
**What goes wrong:** After a reload/auto-update, the already-injected script keeps running with the *previous* version's logic — potentially two generations fighting over one `<video>`.
**How to avoid:** `Boolean(chrome.runtime?.id)` in try/catch at the top of every `tick()`; on failure, run `teardown()` (disconnect observer, clear interval/listeners via `AbortController.abort()`, and — critically — restore mute/rate via the same `restoreActions()` shape `decide()`'s `teardown` signal already produces) and stop making any further `chrome.*` calls.
**Warning signs:** `Extension context invalidated` in the page console; a "stuck fast/muted video" after an update.

### Pitfall 10 (new this session): `resolve()`'s console.warn noise on expected-absent selectors
**What goes wrong:** Calling `resolve('adShowingClass')`, `resolve('skipButton')`, or the new `resolve('liveIndicator')` from the hot path without suppressing the miss-warning floods the console on every tick where the selector is legitimately absent (the common case).
**Why it happens:** `resolve()` was built in Phase 2 against `player`, a selector expected to always match; its warn-on-miss semantics do not generalize to selectors whose steady state is absence.
**How to avoid:** Pattern 1 above — extend `resolve()` with a `{ silent?: boolean }` option, default `false` (preserves all three existing Phase 2 tests unchanged), pass `{ silent: true }` from every Phase 3 call site querying `adShowingClass`/`skipButton`/`liveIndicator`.
**Warning signs:** dozens of `[selectors] "adShowingClass" matched no candidate` lines per second in the console during normal (non-ad) playback.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest `4.1.10` [VERIFIED: package.json — already installed] |
| Config file | `vitest.config.ts` — currently `{ environment: 'node', include: ['tests/**/*.test.ts'] }` [VERIFIED: vitest.config.ts:1-5, read this session] |
| Quick run command | `npx vitest run tests/content` |
| Full suite command | `npm run ci` (lint && typecheck && test && build) [VERIFIED: package.json scripts] |

Per-file environment override, not a global config change: Vitest 4 supports a `// @vitest-environment happy-dom` (or `/** @vitest-environment happy-dom */` docblock) comment at the top of any test file to run only that file under happy-dom, leaving `vitest.config.ts`'s global `environment: 'node'` untouched for every other test [VERIFIED via Context7, `/vitest-dev/vitest`, `docs/config/environment.md`, current as of this session]. This is the lower-friction option versus converting to `test.projects` (also documented and viable, but changes the global config shape for a currently-single-package repo with no other reason to split into projects yet).

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SAFE-05 | `adShowing` true with implausible duration (3600s) → no seek | unit (pure, already exists) | `npx vitest run tests/core/decide.test.ts` | ✅ (Phase 2) |
| SKIP-01/02 | Pre-roll/mid-roll cleared within budget | Tier 2 (fixtured DOM harness, happy-dom) | `npx vitest run tests/content/cadence.test.ts` | ❌ Wave 0 |
| SKIP-03 | Ad pod fully cleared (2nd ad also skipped) | Tier 2 (fixture: flip class, reset `currentTime`, keep `adShowing` true) | `npx vitest run tests/content/harness.test.ts` | ❌ Wave 0 |
| SKIP-04 | Skip button clicked only during ad break | Tier 2 or unit (executor + `resolve('skipButton', ..., {silent:true})`) | `npx vitest run tests/content/executor.test.ts` | ❌ Wave 0 |
| SKIP-05 | Mute happens before seek, same tick | unit (executor, order-of-operations assertion) | `npx vitest run tests/content/executor.test.ts` | ❌ Wave 0 |
| SAFE-02/03 | Rate/mute restored unconditionally, incl. mid-ad player reset | unit (executor applying `restore-*` actions) | `npx vitest run tests/content/executor.test.ts` | ❌ Wave 0 |
| SAFE-04 | Live stream never seeked | unit (already covered at `decide()` level; add a snapshot-construction test for `isLive`/`liveIndicator` correctness) | `npx vitest run tests/content/snapshot.test.ts` | ❌ Wave 0 |
| SAFE-07 | Context invalidation → teardown, no throw | unit (`contextAlive()` + teardown, with `@webext-core/fake-browser`) | `npx vitest run tests/content/context.test.ts` | ❌ Wave 0 |
| ENG-07 | Real `<video>` element, offline, deterministic | Tier 2 harness itself | `npx vitest run tests/content/harness.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run tests/content` (and `tests/core` if `decide.ts` context changes)
- **Per wave merge:** `npm run ci`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `npm install -D happy-dom @webext-core/fake-browser` (behind `checkpoint:human-verify` per the Package Legitimacy Audit)
- [ ] `tests/content/videoIdentity.test.ts` — plain node environment, no happy-dom needed (Pattern 5)
- [ ] `tests/content/settings.test.ts` — `@webext-core/fake-browser`-backed, no happy-dom needed
- [ ] `tests/content/context.test.ts` — `@webext-core/fake-browser`-backed
- [ ] `tests/content/executor.test.ts` — happy-dom (`// @vitest-environment happy-dom`), a synthetic `<video>` element, asserting mute-before-seek ordering and unconditional restore
- [ ] `tests/content/snapshot.test.ts` — happy-dom, asserting `PlayerSnapshot` construction including `resolve()`'s new `silent` option is actually passed
- [ ] `tests/content/harness.test.ts` — happy-dom, the Tier 2 fixture: a static DOM tree modeling `#movie_player`/`.ad-showing`/`video.html5-main-video`, scripted class-flip/`currentTime`-reset/event-fire sequences reproducing pre-roll, mid-roll, and pod scenarios
- [ ] Extend `resolve()` (Pattern 1) and `SELECTORS` (Pattern 2) — code changes, not test-only, but block every Tier 2 test above

*None of the existing Phase 1/2 test infrastructure (`tests/build/**`, `tests/core/**`) needs to change — this phase's gaps are additive.*

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No auth surface in this phase |
| V3 Session Management | No | No session concept in this phase |
| V4 Access Control | No | Single-user, single-origin content script; no access-control boundary within the phase |
| V5 Input Validation | Yes | `location.href`'s `v` parameter (Pattern 5) and every DOM read (class lists, `<video>` properties) are values from an untrusted, adversarial page (YouTube's own markup, which this extension does not control and which could theoretically be manipulated by a malicious page script sharing the origin). Validate with `URL`/`URLSearchParams` (throws-safe, wrapped in try/catch, never regex-parsed) and `Number.isFinite` checks (already in `decide()`) rather than trusting DOM-read numbers as pre-validated. |
| V6 Cryptography | No | No cryptographic operation in this phase |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Reading `textContent`/attributes from page-controlled DOM and rendering it back (e.g. any future debug overlay showing a selector's matched element text) | Tampering / Information Disclosure | `textContent` only, never `innerHTML`, for anything derived from page content — carried forward from PITFALLS.md's Security Mistakes table; not directly exercised by Phase 3's scope (no rendering happens yet) but the constraint applies to any diagnostics surfacing later phases build on top of `health.ts` |
| A page script forging DOM state (e.g. adding a fake `.ad-showing` class to trigger an unwanted seek) | Spoofing | `decide()`'s own `MAX_PLAUSIBLE_AD_SECONDS`/`SEEK_EPSILON`/positive-evidence guards are the actual mitigation — Phase 3 must not weaken snapshot fidelity in a way that makes spoofing cheaper (e.g. don't short-circuit `adShowing` detection to a single, easily-forged class name if the registry's fallback list exists precisely to reduce false-negatives from real drift, not to be treated as a single trusted signal) |
| Extension-context-invalidation exploited by a page racing to re-trigger stale zombie logic | Tampering | Pitfall 9's `contextAlive()` check, checked before every `chrome.*` call, is both a correctness and a hardening measure |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | A `duration - 0.1s` local executor margin is the correct/safe seek target, distinct from `decide()`'s exact `signal.duration`, and composes cleanly with `decide()`'s `SEEK_EPSILON = 0.25` | Architecture Patterns, Pattern 3 | If wrong, either the seek is clamped/`ended` doesn't fire (visible stall) or the margin is too small/large and interacts badly with the re-issue guard (redundant seeks or a visible frame before roll-forward). Cheap to verify empirically in this phase's manual QA against real YouTube; not a `decide()`-contract change either way. |
| A2 | `chrome.runtime?.id` in try/catch is a sufficient, sole context-liveness check | Don't Hand-Roll, Pitfall 9 | MEDIUM confidence per PITFALLS.md's own tag — community pattern, not an official Chrome guarantee. If a future Chrome version changes lazy-init behavior, this check could give a false-alive read; low likelihood, would surface as a resurfaced "Extension context invalidated" bug report. |
| A3 | `happy-dom`'s `HTMLMediaElement`/`Element` implementation is sufficient for the ENG-07 Tier 2 harness (scripted class-flip, `currentTime` assignment, synthetic `durationchange`/`loadedmetadata` event dispatch) without needing real media decode | Validation Architecture, Wave 0 Gaps | If happy-dom's `HTMLVideoElement` stub lacks a property/event the harness needs (e.g. rejects an out-of-range `currentTime` assignment differently than a real browser), the harness gives false confidence. The Tier 2 harness per PITFALLS.md's own design only needs scripted property/event simulation, not real decode, so this is a reasonable fit — but confirm on the first harness test written, and fall back to `jsdom@30.0.1` per the Alternatives table if a specific gap surfaces. |
| A4 | Extending `resolve()`/`SELECTORS` (Patterns 1-2) rather than adding a second query path is within the "extend the registry, never bypass it" boundary CONTEXT.md's canonical refs set | Architecture Patterns, Pattern 1-2 | Low risk — this is a direct, literal reading of CONTEXT.md's own wording ("`registry.ts`, `resolve.ts` — the only sanctioned DOM-query path; extend the registry, never bypass it"), not an inference. Flagged only because it changes two files a prior phase shipped as "done." |

## Open Questions

1. **Does `document_start` clear the SKIP-06 300ms detection budget given CRXJS's dev-mode loader shim?**
   - What we know: ROADMAP.md's own Phase 3 notes flag this as unmeasured: *"Measure here whether `document_start` is early enough for the 300ms budget given CRXJS's dev-mode loader shim."*
   - What's unclear: the loader shim's actual indirection cost in dev mode vs. the production build (which has no shim).
   - Recommendation: measure against the production build (`dist/local`), not `npm run dev`, since that is what ships; treat any dev-mode-only slowness as a non-issue.

2. **Does `video.currentTime = duration - 0.1` reliably fire `ended` (or otherwise trigger YouTube's own roll-to-content logic) on real YouTube specifically**, as opposed to generic `HTMLMediaElement` behavior?
   - What we know: the community-convention margin, `decide()`'s compatible `SEEK_EPSILON`.
   - What's unclear: YouTube's own player-level state machine reaction to the seek, which is undocumented and player-version-dependent.
   - Recommendation: this is exactly what Phase 3's manual QA pass against real YouTube (already required per ROADMAP's success criteria) settles empirically — treat A1 as provisional until observed.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js / npm toolchain | Building/testing the extension | ✓ (already used by Phases 1-2) | per Phase 1 pins | — |
| `happy-dom` | ENG-07 fixtured harness | ✗ (not yet installed) | `20.11.2` current on npm | Install per Wave 0 gap; `jsdom@30.0.1` if a specific API gap surfaces |
| `@webext-core/fake-browser` | SAFE-07 / D-03 unit tests | ✗ (not yet installed) | `2.0.1` current on npm | Hand-rolled `vi.stubGlobal` for a narrow single call site only, not as the base |
| Real Chrome browser (manual QA against real YouTube) | Manual verification of SKIP-01..07, SAFE-01..07 | ✓ (author's Windows 10 daily-driver machine, per project context) | — | — |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** `happy-dom`, `@webext-core/fake-browser` — both have a stated fallback above but neither fallback is preferred; install both as devDependencies (Wave 0).

## Sources

### Primary (HIGH confidence)
- `src/core/types.ts`, `src/core/decide.ts`, `src/core/health.ts`, `src/content/selectors/registry.ts`, `src/content/selectors/resolve.ts`, `src/content/index.ts`, `src/manifest.config.ts`, `tests/content/selectors/resolve.test.ts`, `eslint.config.mjs`, `tsconfig.core.json`, `vitest.config.ts`, `package.json` — all read directly this session, quoted verbatim where cited by line number
- `content.js` (repo root reference prototype) — read directly this session, quoted verbatim for `getVideo()`/`isLive()`/`SKIP_SELECTORS` values
- `.planning/phases/03-skip-core/03-CONTEXT.md`, `.planning/REQUIREMENTS.md`, `.planning/STATE.md`, `.planning/ROADMAP.md` (Phase 3/4 sections) — read directly this session
- `.planning/research/PITFALLS.md`, `.planning/research/SUMMARY.md` — project-level research, read in full this session; every claim in "Common Pitfalls" above carries the confidence tag PITFALLS.md itself assigned
- Context7, `/vitest-dev/vitest`, `docs/config/environment.md` and `docs/guide/projects.md` — per-file environment override and `test.projects` syntax, current as of this session
- npm registry (`npm view happy-dom version`, `npm view @webext-core/fake-browser version`, `npm view <pkg> time.created`, `npm view <pkg> scripts.postinstall`) — read live this session, 2026-08-14

### Secondary (MEDIUM confidence)
- WebSearch, "Chrome extension context invalidated detect chrome.runtime.id content script pattern" — corroborates PITFALLS.md's already-cited `chrome.runtime?.id` pattern and GitHub issues (`crxjs/chrome-extension-tools#673`, `w3c/webextensions#138`)
- WebSearch, "MutationObserver coalesce callback requestAnimationFrame dirty flag pattern" — corroborates the dirty-flag + rAF coalescing pattern as a standard technique, no single authoritative spec source

### Tertiary (LOW confidence)
- WebSearch, "HTMLMediaElement currentTime set to duration ended event reliability" — no authoritative source found either confirming or denying that assigning exactly `duration` reliably fires `ended`; this is why Pattern 3's seek-margin recommendation is logged as `[ASSUMED]` (A1) rather than cited as fact

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new production dependency; the two test-only additions were version-verified live against the npm registry this session and match the project's own already-established STACK.md recommendations
- Architecture: MEDIUM-HIGH — built directly on Phase 2 code read in full this session, with two original findings (resolve() silent-miss gap, isLive's current no-op status in decide()) verified by direct code reading rather than inference
- Pitfalls: MEDIUM-HIGH — inherited from the project's own PITFALLS.md (itself MEDIUM-HIGH: HIGH on platform/store mechanics, MEDIUM-LOW on YouTube-specific detection heuristics since no official documentation exists there)

**Research date:** 2026-08-14
**Valid until:** 30 days, or immediately if `src/core/decide.ts`, `src/content/selectors/registry.ts`, or `src/content/selectors/resolve.ts` change in a way this research didn't anticipate — this research is tightly coupled to those files' exact current shape, quoted verbatim throughout.
