# Phase 3: Skip Core - Pattern Map

**Mapped:** 2026-08-14
**Files analyzed:** 10 (2 extended, 8 new)
**Analogs found:** 10 / 10

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|--------------------|------|-----------|-----------------|----------------|
| `src/content/selectors/resolve.ts` (extend) | utility | request-response | itself (Phase 2, pre-existing) | exact — additive edit only |
| `src/content/selectors/registry.ts` (extend) | config | CRUD (static data) | itself (Phase 2, pre-existing) | exact — additive edit only |
| `src/content/videoIdentity.ts` | utility | transform | `content.js` (no direct analog; closest is `src/core/decide.ts`'s pure-function style) | role-match |
| `src/content/settings.ts` | service | request-response (async storage read) | `content.js` lines 13-24, 208-211 (`DEFAULTS`, `chrome.storage.local.get('settings', ...)`) | role-match, shape diverges per D-03 |
| `src/content/context.ts` | utility | event-driven (liveness check) | no existing analog — net-new pattern (Pitfall 9) | no analog |
| `src/content/snapshot.ts` | service | transform (DOM → `PlayerSnapshot`) | `content.js`'s `getPlayer()`/`getVideo()`/`isLive()` (lines 41-57) | role-match |
| `src/content/executor.ts` | service | event-driven (Action → DOM mutation) | `content.js`'s `fastForwardAd()`/`restoreAfterAd()` (lines 72-110) | role-match |
| `src/content/cadence.ts` | service | event-driven (observer/interval orchestration) | `content.js`'s `start()`/`tick()`/`attachObserver()` (lines 129-206) | role-match, cadence shape deliberately diverges |
| `src/content/index.ts` (fill in) | controller (orchestrator) | event-driven | `content.js` as a whole (reference prototype); `src/core/decide.ts` for the `decide()` call contract | role-match |
| `tests/content/*.test.ts` (new suite) | test | — | `tests/content/selectors/resolve.test.ts` (fake `QueryRoot`, `vi.spyOn(console, 'warn')`), `tests/core/decide.test.ts` (`snapshot()` builder helper, state-threading `[state, actions] = decide(...)` style) | exact |

## Pattern Assignments

### `src/content/selectors/resolve.ts` (extend)

**Analog:** itself — `src/content/selectors/resolve.ts` (full file, 37 lines, read in full)

**Current shape to extend, not replace** (lines 22-37):
```typescript
export function resolve(id: SelectorId, root: QueryRoot = document): ResolveResult {
  const { candidates } = SELECTORS[id];

  for (let index = 0; index < candidates.length; index += 1) {
    const element = root.querySelector(candidates[index]);
    if (element !== null) {
      if (index > 0) {
        console.warn(`[selectors] "${id}" matched fallback candidate index ${String(index)}`);
      }
      return { element, matchedIndex: index };
    }
  }

  console.warn(`[selectors] "${id}" matched no candidate`);
  return { element: null, matchedIndex: null };
}
```

**Required additive change** (from RESEARCH.md Pattern 1, verified against this exact source): add a third `options: { silent?: boolean } = {}` parameter, default `silent: false`, guard both `console.warn` calls with `if (!silent)`. This preserves every existing call site (`resolve('player', root)` — 3 call sites in `resolve.test.ts` lines 19, 41, 62 — all pass exactly two args, so default `silent: false` keeps their behavior and assertions unchanged).

**Constraint:** this is the only file in the repo permitted to call `querySelector*` with a selector string (ESLint `no-restricted-properties`, `eslint.config.mjs` lines 100-118, verified). Do not add a second query path anywhere else in Phase 3.

---

### `src/content/selectors/registry.ts` (extend)

**Analog:** itself — `src/content/selectors/registry.ts` (full file, 57 lines, read in full)

**Existing entry shape to copy exactly** (lines 26-40, `player` and `adShowingClass` entries):
```typescript
export const SELECTORS = {
  player: {
    id: 'player',
    description: 'The video player container that carries the ad-showing class',
    candidates: ['#movie_player', '.html5-video-player'],
    criticality: 'critical',
    lastVerified: '2026-08-14',
  },
  adShowingClass: {
    id: 'adShowingClass',
    description: 'CSS class present on the player element while an in-stream ad plays',
    candidates: ['.ad-showing', '.ad-interrupting'],
    criticality: 'critical',
    lastVerified: '2026-08-14',
  },
  // ...
} as const satisfies Record<string, SelectorSpec>;
```

**New entries to add, values sourced verbatim from `content.js`:**
```typescript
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
Note: `content.js` line 56 uses a bare `classList.contains('ytp-live')` check; the registry convention (established for `adShowingClass`) is to store the CSS-class form with leading dot (`'.ytp-live'`) for `querySelector` use via `resolve()`, not the bare class name.

`SelectorId` (`registry.ts` line 56, `export type SelectorId = keyof typeof SELECTORS;`) auto-widens once the two entries above are added — no separate edit needed.

---

### `src/content/videoIdentity.ts` (new)

**Analog:** `src/core/decide.ts` for pure-function style/doc-comment convention (no direct prior analog for URL parsing exists in the repo — this is the closest stylistic match).

**Pattern to copy — top-of-file purity doc comment convention** (`src/core/decide.ts` lines 1-8, `src/core/health.ts` lines 1-6): every pure module in this repo opens with a comment stating exactly what it does NOT touch (no DOM, no chrome.*) and why. Mirror that for `videoIdentity.ts` even though it lives under `src/content/**` (RESEARCH.md Pattern 5 already specifies the implementation — a `string in, string out` function using `URL`/`URLSearchParams` wrapped in try/catch, no `location` reference inside the function body itself).

**Testing pattern to copy:** `tests/core/decide.test.ts`'s flat `describe`/`it` structure with no DOM setup — this file's tests belong in the plain `node` environment tier (no `happy-dom` needed), same as `tests/core/*.test.ts`.

---

### `src/content/settings.ts` (new)

**Analog:** `content.js` lines 13-24 (`DEFAULTS` object) and lines 208-211 (`chrome.storage.local.get('settings', ...)` callback)

**Defaults + mutable module-level object pattern** (`content.js` lines 13-24):
```javascript
const DEFAULTS = {
  enabled: true,
  skipVideoAds: true,
  hideStatic: true,
  blockRequests: true,
  dismissEnforcement: false,
};

let settings = { ...DEFAULTS };
```

**Async storage-read-then-apply pattern** (`content.js` lines 208-211):
```javascript
chrome.storage.local.get('settings', (stored) => {
  settings = { ...DEFAULTS, ...(stored?.settings || {}) };
  applyCssToggles();
});
```

**Required divergence per D-03** (locked decision — do not carry the nested-`settings`-blob shape forward): read individual top-level keys, not one `settings` object:
```typescript
export interface Settings {
  enabled: boolean;
  skipVideoAds: boolean;
}

export const settings: Settings = { enabled: true, skipVideoAds: true };

export function loadSettings(): void {
  chrome.storage.local.get(['enabled', 'skipVideoAds'], (stored) => {
    if (typeof stored.enabled === 'boolean') settings.enabled = stored.enabled;
    if (typeof stored.skipVideoAds === 'boolean') settings.skipVideoAds = stored.skipVideoAds;
  });
}
```
Note also that `content.js` wires `chrome.storage.onChanged` (lines 213-221) for live reactivity — RESEARCH.md Pattern 4 explicitly excludes this from Phase 3 scope (CTRL-06 → Phase 4). Do not copy the `onChanged` listener.

**Testing pattern:** `@webext-core/fake-browser` for a real in-memory `chrome.storage.local` round-trip (per RESEARCH.md Standard Stack) rather than hand-rolled `vi.stubGlobal` spies — mirrors how `resolve.test.ts` prefers a real (if minimal) `QueryRoot` fake object over a bare spy.

---

### `src/content/context.ts` (new)

**No existing analog in this repo** — `content.js` has no context-liveness check at all (it predates this concern being addressed). This is the one genuinely new pattern this phase introduces, per RESEARCH.md's "Don't Hand-Roll" table: `Boolean(chrome.runtime?.id)` wrapped in try/catch, no external library.

```typescript
export function contextAlive(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}
```

**Testing pattern:** `@webext-core/fake-browser`-backed, same as `settings.ts`.

---

### `src/content/snapshot.ts` (new)

**Analog:** `content.js`'s `getPlayer()` / `getVideo()` / `isLive()` (lines 41-57)

**Two-root query fallback pattern to translate into `resolve()` calls** (`content.js` lines 45-50):
```javascript
function getVideo(player) {
  return (
    (player && player.querySelector('video.html5-main-video')) ||
    document.querySelector('video.html5-main-video')
  );
}
```
Translate to (per RESEARCH.md Pattern 2, using the extended `resolve()` with `{ silent: true }` since "no video found under player" is not the common case here but the pattern of scoped-then-document-fallback is what to preserve):
```typescript
const scoped = resolve('video', player, { silent: true });
const video = scoped.element ?? resolve('video', document, { silent: true }).element;
```

**`isLive` pattern** (`content.js` lines 52-57):
```javascript
function isLive(player, video) {
  if (video && !Number.isFinite(video.duration)) return true;
  return !!(player && player.classList.contains('ytp-live'));
}
```
Translate the classList check into `resolve('liveIndicator', player, { silent: true }).element !== null`, OR'd with the `!Number.isFinite(duration)` check, per RESEARCH.md's Architecture Patterns diagram: `isLive: resolve('liveIndicator', player, {silent:true}) OR !Number.isFinite(duration)`.

**Must build:** a `PlayerSnapshot` object matching `src/core/types.ts`'s exact shape (lines 11-19) — `adShowing`, `currentTime`, `duration`, `playbackRate`, `muted`, `isLive`, `videoIdentity`. `videoIdentity` comes from `videoIdentity.ts`'s `deriveVideoIdentity(location.href)`, not from the video element.

**Element-instability rule to enforce here specifically:** re-query `resolve('video', ...)` on every call into this module — never store the returned element in module scope across ticks (Pitfall 2, `content.js` itself does NOT cache the element either — `getVideo()` is called fresh in `tick()` every time, this is one prototype behavior that already carries forward correctly).

---

### `src/content/executor.ts` (new)

**Analog:** `content.js`'s `fastForwardAd()` / `restoreAfterAd()` (lines 72-110)

**Mute-before-seek ordering to preserve** (`content.js` lines 72-76):
```javascript
function fastForwardAd(video, live) {
  if (!video) return;
  if (!video.muted) video.muted = true;
  // ... rate/seek logic follows
}
```
SKIP-05 requires this same ordering — mute must happen before the seek executes, within the same synchronous tick.

**Unconditional restore pattern to preserve** (`content.js` lines 96-110, `restoreAfterAd()`):
```javascript
function restoreAfterAd(video) {
  if (preAdMuted === null) return;
  if (video) {
    if (preAdMuted === false && video.muted) video.muted = false;
    try {
      video.playbackRate = preAdRate;
    } catch (_) {
      /* ignore */
    }
  }
  preAdMuted = null;
}
```
**Required divergence:** `content.js` conditionally checks `preAdMuted === false && video.muted` before unmuting — this is a sentinel-style guard. Phase 3's `decide()` already resolved this correctly at the core level: it emits `restore-mute`/`restore-playback-rate` Actions with an explicit `to` value (`src/core/types.ts` lines 38, 41) captured on the rising edge (`src/core/decide.ts` lines 57-64) — the executor must apply these **unconditionally**, with no guard of its own (Anti-Pattern in RESEARCH.md, and `decide.test.ts`'s "a user who mutes during an ad is restored to muted, not unmuted" test, lines 91-100, already locks this contract).

**Seek pattern — required divergence from `content.js`'s exact-duration seek** (`content.js` lines 84-88 use `video.currentTime = d` exactly): apply `EXEC_SEEK_MARGIN` per RESEARCH.md Pattern 3:
```typescript
const EXEC_SEEK_MARGIN = 0.1;

function applySeek(video: HTMLVideoElement, action: Extract<Action, { type: 'seek' }>): void {
  video.currentTime = Math.max(0, action.to - EXEC_SEEK_MARGIN);
}
```

**Try/catch-and-ignore pattern for rejected rate changes** (`content.js` lines 78-82, `try { video.playbackRate = 16 } catch (_) {}`) — some ad players reject rate writes; wrap `video.playbackRate = ...` writes the same way if the executor implements a rate-based fallback path.

**Input type:** `Action[]` from `src/core/types.ts` lines 36-41 (`mute` / `restore-mute` / `seek` / `set-playback-rate` / `restore-playback-rate`) — a `switch` over `action.type` exhaustively, mirroring `decide.ts`'s own exhaustive `switch` pattern (lines 33-85, note the `_exhaustive: never` idiom at line 82-83 — reuse this idiom in the executor's switch too).

**Testing pattern:** happy-dom (`// @vitest-environment happy-dom` docblock, per RESEARCH.md's Validation Architecture) with a synthetic `<video>` element; assert mute-before-seek call ordering and unconditional-restore behavior directly, mirroring `decide.test.ts`'s assertion style (`expect(actions).toContainEqual({...})` / `.not.toContainEqual({...})`).

---

### `src/content/cadence.ts` (new)

**Analog:** `content.js`'s `start()` (lines 174-206) for the *shape* of listener registration; explicitly NOT for the *timing* mechanism (flat 300ms single timer — deliberately not carried forward per CONTEXT.md D-01 discussion / Claude's Discretion).

**Scoped-observer pattern to preserve** (`content.js` lines 181-186):
```javascript
function attachObserver() {
  const player = getPlayer();
  if (!player || observer) return;
  observer = new MutationObserver(tick);
  observer.observe(player, { attributes: true, attributeFilter: ['class'] });
}
```
Preserve the `attributeFilter: ['class']` scoping (Anti-Pattern warning: never `subtree: true` on the whole player or `document.documentElement`) but coalesce the callback via a dirty-flag + `requestAnimationFrame`, per RESEARCH.md Pattern (not present in `content.js`, which calls `tick()` directly and unconditionally from the observer callback).

**`yt-navigate-finish` re-attach pattern to preserve** (`content.js` lines 195-200):
```javascript
document.addEventListener('yt-navigate-finish', () => {
  observer?.disconnect();
  observer = null;
  attachObserver();
  tick();
}, true);
```
**Required divergence:** replace ad-hoc `observer?.disconnect()` with a full `AbortController.abort()` covering every registered listener/observer/interval (not just the `MutationObserver`), then construct a fresh `AbortController` and re-run the entire install sequence — per RESEARCH.md's teardown pattern and Pitfall 6. Also call `decide(state, {type:'teardown'})` once before aborting, to restore mute/rate on the outgoing video if an ad was mid-flight (RESEARCH.md Architecture Patterns diagram, "yt-navigate-finish fires" section).

**Required divergence — cadence layering:** do not carry forward `content.js`'s flat `setInterval(..., 300)` as the *primary* signal. Instead: `MutationObserver` (primary), `<video>` `durationchange`/`loadedmetadata` events added with `{ signal: controller.signal }` for `AbortController`-scoped cleanup, `yt-navigate-finish`, and a `setInterval(tick, 1000)` demoted to safety-net-only role.

---

### `src/content/index.ts` (fill in — currently `export {}`)

**Analog:** `content.js` as a whole (orchestration shape) + `src/core/decide.ts` (the `decide()` call contract to wire against)

**Install-synchronously-with-defaults pattern** (`content.js` lines 172-211, `start()` called before the async storage read, not after):
```javascript
// Watching starts immediately with defaults rather than waiting on the async
// storage read — at document_start that read can lose the race to a pre-roll.
function start() { /* ... */ }
start();
chrome.storage.local.get('settings', (stored) => { /* ... */ });
```
This exact ordering — cadence install call, then (not awaited) the storage read call — is the concrete embodiment of D-03 and Pitfall 1; copy the ordering precisely, adapted to call `loadSettings()` from `settings.ts` instead of the inline callback.

**decide() call-site contract to copy** (`src/core/decide.ts` lines 33, `tests/core/decide.test.ts` lines 23-29 for usage shape):
```typescript
const [nextState, actions] = decide(state, signal);
state = nextState;
for (const action of actions) {
  applyAction(video, action); // executor.ts
}
```

**Gating pattern** — `content.js` line 130 (`if (!settings.enabled) return;`) and line 139 (`if (isAd && settings.skipVideoAds)`) — gate the whole `decide()`/executor pass on `settings.enabled && settings.skipVideoAds`, per RESEARCH.md Pattern 4.

**Ad-gated click pass** (`content.js`'s `clickSkippables()`, lines 59-70, called unconditionally in `tick()` at line 154) — **required divergence per D-02**: gate this call on `snapshot.adShowing === true` (never unconditional), and query via `resolve('skipButton', player, { silent: true })` rather than `content.js`'s raw `document.querySelectorAll(sel)` loop:
```javascript
// content.js's unconditional click loop (lines 59-70) — pattern to adapt, not copy verbatim:
function clickSkippables() {
  for (const sel of SKIP_SELECTORS) {
    for (const el of document.querySelectorAll(sel)) {
      if (el.getAttribute('aria-hidden') === 'true') continue;
      try {
        el.click();
      } catch (_) {
        /* element detached mid-click */
      }
    }
  }
}
```
Preserve the `aria-hidden` skip check and the try/catch-around-`.click()` (element may detach mid-click), but gate entry on `adShowing` and route the query through `resolve('skipButton', ...)`.

**Explicitly do NOT copy:** `applyCssToggles()` (lines 163-170, cosmetic — Phase 6 scope) and `dismissEnforcementDialog()` (lines 112-127, Phase 7 scope) and the `dismissEnforcement`/`hideStatic`/`blockRequests` settings keys (not part of D-03's two-key scope for this phase).

---

### `tests/content/*.test.ts` (new suite)

**Analog A — fake-object-over-DOM pattern:** `tests/content/selectors/resolve.test.ts` (full file, 73 lines, read in full). Pattern: construct a minimal object literal satisfying the narrow interface (`QueryRoot`) rather than a real DOM node wherever a happy-dom element isn't strictly required; use `vi.spyOn(console, 'warn').mockImplementation(() => undefined)` / `.mockRestore()` bracketing for any test touching `resolve()`'s non-silent path.

**Analog B — state-threading builder-function pattern:** `tests/core/decide.test.ts` (full file, 127 lines, read in full). The `snapshot(overrides)` helper (lines 5-17) that returns a full `Signal` with sensible defaults, overridable per test, is the pattern to replicate for constructing test `PlayerSnapshot`/`Signal` fixtures in `tests/content/snapshot.test.ts` and `tests/content/executor.test.ts`. The `[state1, actions1] = decide(idle, snapshot({...}))` chaining style (lines 20-30, 53-67) is the pattern for asserting cadence/executor behavior across multiple ticks.

**Environment override convention (new to this phase, no prior analog exists — first happy-dom usage in repo):** per-file `// @vitest-environment happy-dom` docblock at the top of `executor.test.ts`, `snapshot.test.ts`, `harness.test.ts`; leave `videoIdentity.test.ts`, `settings.test.ts`, `context.test.ts` on the global `node` environment (`vitest.config.ts`'s existing `{ environment: 'node' }` — read this session, unchanged).

## Shared Patterns

### Purity-boundary doc comment (apply to every new `src/core/**`-adjacent pure file)
**Source:** `src/core/decide.ts` lines 1-8, `src/core/health.ts` lines 1-6
**Apply to:** `videoIdentity.ts` (DOM-free-by-argument-shape, even though it physically lives under `src/content/**`)
```typescript
/**
 * Pure ad-decision core types.
 * This module lives under src/core/**, which tsconfig.core.json compiles with
 * lib: ["ES2022"] (no "DOM") and types: [] (no @types/chrome ambient global).
 * Any reference to document, window, HTMLElement, or chrome here is a compile
 * error, not a convention — see tsconfig.core.json.
 */
```

### Selector-centralization boundary
**Source:** `src/content/selectors/registry.ts` lines 1-11 (file header comment), `eslint.config.mjs` lines 100-118
**Apply to:** all of `snapshot.ts`, `cadence.ts`, `index.ts` — every DOM query must route through `resolve(id, root, options)`; raw `document.querySelector*`/`getElementById` calls outside `resolve.ts` are an ESLint error, not a style preference.

### Try/catch-and-ignore around fallible player-DOM writes
**Source:** `content.js` lines 78-82 (`try { video.playbackRate = 16 } catch (_) {}`), lines 63-67 (`try { el.click() } catch (_) {}`)
**Apply to:** `executor.ts` (rate/seek writes on a possibly-detached element) and the skip-click pass in `index.ts` — YouTube's ad players can reject property writes or the element can detach mid-operation; never let this throw uncaught (SAFE-07's "no console throw" spirit).

### Exhaustive `switch` with `never`-check idiom
**Source:** `src/core/decide.ts` lines 81-84
```typescript
default: {
  const _exhaustive: never = signal;
  return _exhaustive;
}
```
**Apply to:** `executor.ts`'s `Action`-type switch — ensures a future addition to `Action`'s union (`src/core/types.ts` lines 36-41) fails the build in the executor if not handled, exactly as `decide.ts` already guards for `Signal`.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/content/context.ts` | utility | event-driven | No context-liveness check exists anywhere in the repo yet (`content.js` predates this concern); build per RESEARCH.md's documented community pattern (`Boolean(chrome.runtime?.id)` in try/catch), not from an existing analog. |
| `tests/content/harness.test.ts` (Tier 2 fixtured DOM harness itself) | test | — | ENG-07's fixture is new infrastructure; no existing `tests/**` file builds a scripted, stateful DOM fixture tree (`tests/build/**` tests operate on static file fixtures, not live DOM). Nearest structural analog is the `tests/fixtures/*-samples/*` directory convention (static input files consumed by a test) but the *scripted, event-driven* nature of the harness itself has no precedent. |

## Metadata

**Analog search scope:** `src/**`, `tests/**`, `content.js` (repo root reference prototype), `eslint.config.mjs`, `tsconfig.core.json` — all read in full or by targeted excerpt this session.
**Files scanned:** 10 source files (all of `src/**`), 3 test files directly relevant (`resolve.test.ts`, `decide.test.ts`, `health.ts` read for context), `content.js` (221 lines, read in full).
**Pattern extraction date:** 2026-08-14
