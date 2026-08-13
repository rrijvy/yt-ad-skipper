# Phase 2: Pure Decision Core and Selector Registry - Research

**Researched:** 2026-08-14
**Domain:** Pure TypeScript state-machine design + ESLint architectural-boundary enforcement, inside an already-scaffolded CRXJS/Vite/TypeScript 6.0.3 MV3 build (Phase 1 complete)
**Confidence:** HIGH on the TypeScript compiler-boundary mechanism and on the reducer/registry shapes (verified against this exact repo's Phase 1 tsconfig precedent and this project's own prior research). MEDIUM on the exact YouTube selector string values (carried forward from research dated one day before this session, not re-verified live this session). LOW-MEDIUM on whether ESLint's `no-restricted-syntax`/`no-restricted-properties` regex boundary will need tuning as new selectors are added in Phase 3+ — flagged as an Open Question, not asserted as settled.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ENG-03 | Ad-decision logic is a pure function with no DOM access and no `chrome.*` imports | §Architecture Patterns Pattern 1 (tsconfig-enforced purity boundary) + Pattern 2 (`decide()` reducer shape) |
| ENG-04 | Every ad-decision branch, including NaN duration, ad pods, element swap, and live streams, has a unit test | §Validation Architecture (Phase Requirements → Test Map) + §Code Examples ("Table-driven branch tests") |
| ENG-05 | DOM selectors are defined in a single registry module that every consumer imports | §Architecture Patterns Pattern 3 (selector registry shape) + Pattern 4 (selector-literal lint boundary) |
| ENG-06 | A selector that stops matching is detectable at runtime, identifying which one broke | §Architecture Patterns Pattern 3 (`resolve()` + health attribution) |
</phase_requirements>

## Summary

This phase has two separable deliverables that the phase title correctly keeps distinct: a **pure decision core** (`src/core/`) that must be structurally incapable of touching the DOM or `chrome.*`, and a **selector registry** (`src/content/selectors/`) that *does* need the DOM (it calls `querySelector`) but must be the only place a YouTube selector string is allowed to appear. Conflating these two boundaries — treating "pure" and "centralized" as the same constraint — is the most likely planning mistake; they need two different enforcement mechanisms, both established in Phase 1's own tsconfig precedent, not a new dependency.

For ENG-03, the primary, strongest boundary is **not** an ESLint rule — it is a dedicated `tsconfig.core.json` that omits `"lib": [...DOM entries]` and sets `"types": []`, exactly the mechanism Phase 1 already used in `tsconfig.mainworld.json` to keep `chrome.*` out of the MAIN-world bundle (verified by reading that file this session: `"types": []` with an explicit `"lib"` array). This makes a stray `document.querySelector(...)` or `chrome.storage.get(...)` inside `src/core/**` a **compiler error**, not a lint warning that can be suppressed with a comment. `no-restricted-globals`, scoped to `files: ['src/core/**/*.ts']` in the existing `eslint.config.mjs`, is the fast-feedback second layer (catches the mistake in-editor, before `tsc --build` runs) — it requires zero new npm dependencies, unlike `eslint-plugin-boundaries` (npm-verified `7.2.0`, published 2026-08-09, peer `eslint >=6.0.0` — actively maintained and would work, but is not needed for a single one-directional boundary and would trigger a fresh package-legitimacy checkpoint for no functional gain). **`eslint-plugin-import`'s `no-restricted-paths` is not a live option regardless of preference** — `npm view eslint-plugin-import peerDependencies` returns `eslint: '^2 || ^3 || ^4 || ^5 || ^6 || ^7.2.0 || ^8 || ^9'`, which does not include `^10`, and this project is pinned to ESLint `10.8.1`.

For ENG-05/ENG-06, the registry follows the shape this project's own prior research (`.planning/research/ARCHITECTURE.md` §6, dated 2026-08-13) already designed in detail: an ordered `candidates` array per named target, a `criticality: 'critical' | 'degraded'` tier, and `lastVerified`. `resolve(id, root)` walks the candidates, returns which index matched (or none), and a **pure** health-transition function in `src/core/health.ts` (zero DOM, testable exactly like `decide()`) turns that result into an attributable state (`ok` / `fallback` / `missing`, by name). Enforcing "every selector string lives in the registry" needs a *second*, independent ESLint mechanism from the core-purity one: a `no-restricted-syntax` rule matching selector-shaped string literals, scoped to exclude only `src/content/selectors/registry.ts`, plus (recommended, stronger) a `no-restricted-properties` rule banning `document.querySelector`/`querySelectorAll`/`getElementById` everywhere except `src/content/selectors/resolve.ts` — the second rule is what actually forces every consumer through the registry rather than just banning literal strings a developer could route around via a differently-shaped call.

**Primary recommendation:** Add `tsconfig.core.json` (`lib: ["ES2022"]`, `types: []`, `include: ["src/core/**/*.ts"]`) as a third reference in the root `tsconfig.json`, alongside a `files: ['src/core/**/*.ts']` block in `eslint.config.mjs` using core ESLint's `no-restricted-globals` (`chrome`, `document`, `window`, `navigator`, `localStorage`, `fetch`, `XMLHttpRequest`) and `no-restricted-imports` (banning imports from `content/`, `background/`, `popup/`, `mainworld/`). Write `decide(state, signal) -> [state, Action[]]` as a hand-rolled discriminated-union reducer — no state-machine library; this project is a few hundred lines and a runtime dependency (XState `5.32.5` [VERIFIED: npm registry], no peer deps) buys nothing a `switch` over a tagged union doesn't already give you, at the cost of a new dependency to audit. Build the selector registry as a plain `as const satisfies Record<...>` data table in `src/content/selectors/registry.ts`, seeded with the selector values this project's own prior research already verified against a live watch-page fetch (candidates below carry a `lastVerified: '2026-08-13'` date one day older than this research — flag for re-verification, not a blocker for this phase).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Ad-decision state machine (`decide()`) | Pure core (`src/core/`, no runtime tier — plain TS, runs in whichever context imports it) | — | Must be importable and unit-testable with zero browser/extension runtime; enforced by omitting DOM lib + chrome types from its own tsconfig |
| Selector-health transition logic | Pure core (`src/core/health.ts`) | — | The *decision* of what health state a resolve-result implies is pure data transformation; only the DOM query itself needs a browser |
| Selector candidate data (`SELECTORS` table) | Neutral/data (`src/content/selectors/registry.ts`) | Pure core (would also satisfy core's purity constraint, but stays under `content/` per this project's established structure) | It is a string-literal data table with zero DOM/chrome calls — it happens to be pure, but its *role* (centralizing DOM-facing strings) is a Browser/Client concern, so it stays colocated with the code that consumes it |
| `resolve(id, root)` — the actual `querySelector` walk | Browser / Client (`src/content/selectors/resolve.ts`) | — | Structurally requires DOM access; cannot live under `core/`'s tsconfig without breaking the very boundary ENG-03 protects |
| Import-boundary and selector-literal enforcement | Build tooling (ESLint flat config + tsconfig project references, lint/typecheck time) | — | Both are static-analysis gates with no runtime component; this phase's entire job is making violations fail before code review, not at runtime |

## Standard Stack

**No new npm packages are required for this phase.** Every tool needed (TypeScript 6.0.3, ESLint 10.8.1 flat config, `typescript-eslint` 8.67.0 `strictTypeChecked`, Vitest 4.1.10) is already installed and pinned from Phase 1 — confirmed by reading `package.json` this session. The only changes are new **config files** (`tsconfig.core.json`, an extended `eslint.config.mjs`) and new **source files** under `src/core/` and `src/content/selectors/`.

### Considered and rejected as unnecessary dependencies

| Instead of | Could use | Why rejected for this phase |
|------------|-----------|------------------------------|
| Hand-rolled `switch`-based reducer | `xstate@5.32.5` [VERIFIED: npm registry — `npm view xstate version`] | No peer-dependency friction, genuinely fine software — but the phase's own state space (idle / ad-active / torn-down, plus per-signal branching) is small enough that a discriminated-union `switch` is both the simpler code and the more directly unit-testable shape (`decide(state, signal) -> [state, Action[]]` is already XState's own core idea, minus the runtime). Revisit only if the state graph grows past what a `switch` can express clearly — not expected in this project's scope. |
| Hand-rolled `no-restricted-globals`/`no-restricted-imports` boundary | `eslint-plugin-boundaries@7.2.0` [VERIFIED: npm registry — published 2026-08-09, peer `eslint: '>=6.0.0'`] | Actively maintained and would work (declarative "element type" + "allowed dependencies" model scales better if this project grows more than the ~5 directories it has). Not adopted here because it is a *new* dependency requiring its own package-legitimacy checkpoint for a single one-directional boundary (`core` depends on nothing) that two built-in ESLint rules already express in ~10 lines. Reconsider if a third or fourth pure-vs-impure boundary appears later in the roadmap. |
| — | `eslint-plugin-import@2.32.0` [VERIFIED: npm registry] `no-restricted-paths` | **Not viable regardless of preference** — its peer range `eslint: '^2 \|\| ^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7.2.0 \|\| ^8 \|\| ^9'` does not include ESLint `10`, which this project is pinned to. Confirmed via `npm view eslint-plugin-import peerDependencies` this session. |

**Version verification performed this session (2026-08-14):**
```
npm view eslint-plugin-boundaries versions --json  -> ... "7.2.0" (latest)
npm view eslint-plugin-boundaries peerDependencies -> { eslint: '>=6.0.0' }
npm view eslint-plugin-boundaries time.modified     -> 2026-08-09T18:46:08.766Z
npm view eslint-plugin-import version               -> 2.32.0
npm view eslint-plugin-import peerDependencies       -> { eslint: '^2||^3||^4||^5||^6||^7.2.0||^8||^9' }
npm view xstate version                              -> 5.32.5
npm view vitest version                              -> 4.1.10  (already installed, unchanged)
```

## Package Legitimacy Audit

No new packages are installed by this phase — the audit gate is not applicable. If the planner later decides `eslint-plugin-boundaries` is warranted after all, it must go through the standard legitimacy gate before being added (`gsd_run query package-legitimacy check --ecosystem npm eslint-plugin-boundaries`), not be added on this research's say-so alone.

## Architecture Patterns

### System Architecture Diagram

```
                    ┌─────────────────────────────────────────────┐
                    │  src/core/  — PURE, no DOM, no chrome.*      │
                    │  enforced by tsconfig.core.json's            │
                    │  lib:["ES2022"] (no DOM) + types:[]          │
                    │  (no @types/chrome)                          │
                    │                                               │
   PlayerSnapshot   │   ┌───────────────┐      ┌─────────────────┐ │
   (or 'teardown')  │   │  decide()     │      │  health.ts       │ │
  ─────────────────▶│   │  state,signal │      │  recordHit()     │ │
                    │   │  -> [state,   │      │  recordMiss()    │ │
                    │   │     Action[]] │      │  (pure state     │ │
                    │   └───────┬───────┘      │   transitions)   │ │
                    │           │               └────────▲─────────┘ │
                    └───────────┼────────────────────────┼───────────┘
                                │ Action[]                │ (matchedIndex | null, criticality)
                                ▼                          │
                    ┌─────────────────────────────────────┼───────────┐
                    │  src/content/selectors/  — DOM-facing, allowed  │
                    │                                       │           │
                    │   ┌───────────────┐      ┌───────────┴────────┐  │
                    │   │  registry.ts  │◀─────│  resolve(id, root) │  │
                    │   │  SELECTORS =  │ reads │  walks candidates,│  │
                    │   │  {candidates, │       │  calls             │  │
                    │   │   criticality,│       │  root.querySelector│  │
                    │   │   lastVerified}│       │  returns match +   │  │
                    │   └───────────────┘       │  index or null     │  │
                    │  (Phase 2 delivers this;   └────────────────────┘  │
                    │   consumers wired in        ▲                      │
                    │   Phase 3+)                 │ every selector       │
                    └──────────────────────────────┼──────────────────────┘
                                                     │
                                     ESLint boundary: no selector-shaped
                                     string literal, and no raw
                                     querySelector call, outside this dir
```

### Recommended Project Structure
```
src/
├── core/                          # tsconfig.core.json: lib ES2022 only, types: []
│   ├── decide.ts                  # decide(state, signal) -> [state, Action[]]
│   ├── types.ts                   # PlayerSnapshot, DecisionState, Action, Signal
│   └── health.ts                  # pure SelectorHealth transitions (recordHit/recordMiss)
│
├── content/
│   └── selectors/                 # tsconfig.app.json (already includes src/content/**)
│       ├── registry.ts            # THE selector data table — only file selector strings live in
│       └── resolve.ts             # resolve(id, root) -> {element, matchedIndex}; only file allowed to call querySelector*
│
tests/
├── core/
│   ├── decide.test.ts             # table-driven, one row per branch in ENG-04's list
│   └── health.test.ts
└── content/
    └── selectors/
        └── resolve.test.ts        # uses a hand-rolled QueryRoot fake, NOT happy-dom (see Pitfall below)
```

### Pattern 1: tsconfig-enforced purity boundary (ENG-03's primary mechanism)

**What:** A dedicated, minimal `tsconfig.core.json` that structurally cannot see `document`, `window`, `chrome`, or any other host global.
**When to use:** Any module that must be provably free of a whole category of API (this project already uses the identical technique for the opposite problem — banning `chrome.*` from the MAIN-world bundle).

**Example** — read directly from this repo's existing `tsconfig.mainworld.json` this session (the pattern to replicate for `core`, inverted on the `lib` axis):
```jsonc
// tsconfig.mainworld.json — EXISTING FILE, read this session, verbatim
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "skipLibCheck": true,
    "lib": ["ES2022", "DOM"],   // <- MAIN-world NEEDS DOM (it patches fetch/JSON), just not chrome
    "types": [],                // <- this is the line that keeps `chrome` out
    "composite": true,
    "outDir": "./dist-types/mainworld"
  },
  "include": ["src/mainworld/**/*.ts"]
}
```

```jsonc
// tsconfig.core.json — NEW FILE for this phase, mirrors the mainworld precedent
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "skipLibCheck": true,
    "lib": ["ES2022"],          // <- no "DOM" entry: document/window/HTMLElement etc. do not exist
    "types": [],                 // <- no @types/chrome auto-pickup (would happen by default otherwise)
    "composite": true,
    "outDir": "./dist-types/core"
  },
  "include": ["src/core/**/*.ts"]
}
```
Add it as a third reference in the root `tsconfig.json` (currently `{ "files": [], "references": [{"path": "./tsconfig.app.json"}, {"path": "./tsconfig.mainworld.json"}] }` — read this session):
```jsonc
{ "files": [], "references": [
  { "path": "./tsconfig.app.json" },
  { "path": "./tsconfig.mainworld.json" },
  { "path": "./tsconfig.core.json" }
] }
```
**Why `types: []` matters even without an explicit `lib.DOM` exclusion for `chrome`:** if `types` is omitted, TypeScript auto-includes every `@types/*` package found under `node_modules/@types` — including `@types/chrome`, silently reintroducing the global `chrome` namespace regardless of what `lib` says. [CITED: TypeScript compiler-options reference — `types` controls `@types/*` auto-inclusion, `lib` controls built-in ambient globals; these are independently-controlled axes, confirmed via web search this session against Microsoft's own compiler-options documentation]. `eslint-plugin-import`'s docs and TypeScript's own handbook agree these are separate settings — do not assume omitting `lib.DOM` alone is sufficient.

### Pattern 2: `decide(state, signal) -> [state, Action[]]` as a hand-rolled discriminated-union reducer

**What:** No state-machine library. A plain function over tagged unions, following exactly the shape this project's own prior research already specified in `.planning/research/ARCHITECTURE.md` (§5, §6) and `.planning/research/SUMMARY.md` (Testing Strategy section) [CITED: .planning/research/ARCHITECTURE.md, .planning/research/SUMMARY.md — both read this session].
**When to use:** Small, fixed state spaces with a hard "must be independently unit-testable, zero runtime deps" constraint — exactly this project's stated architecture requirement (CLAUDE.md: "ad-decision logic must be pure from the first commit").

```typescript
// src/core/types.ts
export interface PlayerSnapshot {
  adShowing: boolean;
  currentTime: number;
  duration: number;        // may be NaN (metadata pending) or Infinity (live stream)
  playbackRate: number;
  muted: boolean;
  isLive: boolean;
  videoIdentity: string;   // opaque identity token distinguishing one <video> instance from another
}

export type Signal = PlayerSnapshot | { type: 'teardown' };

export type DecisionState =
  | { phase: 'idle' }
  | {
      phase: 'ad-active';
      videoIdentity: string;
      userRateBeforeAd: number;
      userMutedBeforeAd: boolean;
    }
  | { phase: 'torn-down' };

export type Action =
  | { type: 'mute' }
  | { type: 'restore-mute'; to: boolean }
  | { type: 'seek'; to: number }
  | { type: 'set-playback-rate'; rate: number }
  | { type: 'restore-playback-rate'; to: number };
```

```typescript
// src/core/decide.ts — sketch, not the full branch table (that's the plan's job)
import type { DecisionState, Signal, Action } from './types';

export function decide(state: DecisionState, signal: Signal): [DecisionState, Action[]] {
  if (signal.type === undefined) {
    // signal is a PlayerSnapshot (discriminated by absence of `.type`) — see Pitfall below
    // on picking a real discriminant instead of shape-sniffing.
  }
  switch (signal.type) {
    case 'teardown':
      return [{ phase: 'torn-down' }, [/* restore actions, unconditionally */]];
    default:
      return decideFromSnapshot(state, signal);
  }
}
```
**Exhaustiveness discipline:** every `switch` over `DecisionState['phase']` or `Signal['type']` must end in a `default` branch that assigns the unmatched value to a `never`-typed variable (`const _exhaustive: never = signal;`), so adding a new state/signal variant without updating every switch is a **compile error**, not a silently-wrong runtime branch. `strictTypeChecked` does not do this for you automatically — it is a manual discipline the plan should call out as a requirement, not an automatic guarantee of `strict: true`.

**Note the sketch's `signal.type === undefined` line is deliberately wrong** — see "Common Pitfalls" below (discriminant design) before the plan locks a shape.

### Pattern 3: Selector registry with attributed degradation

**What:** Ordered candidate lists per named target, a criticality tier, and a `resolve()` that reports which candidate index matched — so a break is reported by name, not as a generic failure (ENG-06). [CITED: .planning/research/ARCHITECTURE.md §6 — this exact shape, including the code sketch below adapted from it]

```typescript
// src/content/selectors/registry.ts — the ONLY file a YouTube selector string may appear in
export interface SelectorSpec {
  readonly id: string;
  readonly description: string;
  readonly candidates: readonly string[];
  readonly criticality: 'critical' | 'degraded';
  readonly lastVerified: string; // ISO date
  readonly cosmetic?: boolean;   // flagged true = also consumed by Phase 6's CSS generator
}

export const SELECTORS = {
  player: {
    id: 'player',
    description: 'The video player container that carries the ad-showing class',
    candidates: ['#movie_player', '.html5-video-player', 'ytd-player #container'],
    criticality: 'critical',
    lastVerified: '2026-08-13',
  },
  adShowingClass: {
    id: 'adShowingClass',
    description: 'Class present on the player while an in-stream ad plays',
    candidates: ['ad-showing', 'ad-interrupting'],
    criticality: 'critical',
    lastVerified: '2026-08-13',
  },
  skipButton: {
    id: 'skipButton',
    description: 'Clickable "Skip Ad" button',
    candidates: ['.ytp-skip-ad-button', '.ytp-ad-skip-button-modern', '.ytp-ad-skip-button'],
    criticality: 'degraded',
    lastVerified: '2026-08-13',
  },
} as const satisfies Record<string, SelectorSpec>;

export type SelectorId = keyof typeof SELECTORS;
```
[MEDIUM confidence — these three candidate rows carry forward the exact values `.planning/research/ARCHITECTURE.md` recorded from a live watch-page fetch dated 2026-08-13, one day before this research session. They were not independently re-fetched this session. Flag for the plan: either accept as-is (low risk over a 1-day gap) or add a `checkpoint:human-verify` task to spot-check `#movie_player` and `.ad-showing` against a live tab before locking `lastVerified`.]

```typescript
// src/core/health.ts — PURE, lives under core/, no DOM
export interface HealthEntry {
  state: 'ok' | 'fallback' | 'missing';
  matchedIndex: number | null;
  since?: string; // ISO date, set on transition into 'fallback' or 'missing'
}
export type SelectorHealth = Record<string, HealthEntry>;

export function recordHit(health: SelectorHealth, id: string, matchedIndex: number, now: string): SelectorHealth {
  return { ...health, [id]: { state: matchedIndex === 0 ? 'ok' : 'fallback', matchedIndex, since: matchedIndex === 0 ? undefined : now } };
}
export function recordMiss(health: SelectorHealth, id: string, now: string): SelectorHealth {
  return { ...health, [id]: { state: 'missing', matchedIndex: null, since: now } };
}
```

```typescript
// src/content/selectors/resolve.ts — DOM-facing, the only file allowed to call querySelector*
import { SELECTORS, type SelectorId } from './registry';

// Narrow structural type instead of the full DOM ParentNode — see "Don't Hand-Roll" below
// for why this keeps resolve() unit-testable without installing happy-dom in this phase.
export interface QueryRoot {
  querySelector(selector: string): Element | null;
}

export interface ResolveResult {
  element: Element | null;
  matchedIndex: number | null;
}

export function resolve(id: SelectorId, root: QueryRoot = document): ResolveResult {
  const spec = SELECTORS[id];
  for (let i = 0; i < spec.candidates.length; i++) {
    const el = root.querySelector(spec.candidates[i]);
    if (el) return { element: el, matchedIndex: i };
  }
  return { element: null, matchedIndex: null };
}
```

### Pattern 4: Two independent lint boundaries in one `eslint.config.mjs`

**What:** ENG-03's boundary (core is pure) and ENG-05/06's boundary (selectors are centralized) are unrelated constraints on unrelated directories — do not try to express both with one rule.

```javascript
// eslint.config.mjs additions — sketch, illustrating the two independent blocks
export default defineConfig(
  globalIgnores([ /* existing entries, unchanged */ ]),
  { /* existing files: ['**/*.ts'] block, unchanged */ },

  // Boundary 1 (ENG-03): core/ must not reference DOM or chrome globals, and must not
  // import from any DOM/chrome-facing directory. This is the fast-feedback layer;
  // tsconfig.core.json (Pattern 1) is the strong, non-bypassable layer.
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'chrome', message: 'src/core/ must stay pure — see ENG-03' },
        { name: 'document', message: 'src/core/ must stay pure — see ENG-03' },
        { name: 'window', message: 'src/core/ must stay pure — see ENG-03' },
        { name: 'navigator', message: 'src/core/ must stay pure — see ENG-03' },
        { name: 'localStorage', message: 'src/core/ must stay pure — see ENG-03' },
        { name: 'fetch', message: 'src/core/ must stay pure — see ENG-03' },
        { name: 'XMLHttpRequest', message: 'src/core/ must stay pure — see ENG-03' },
      ],
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/content/**', '**/background/**', '**/popup/**', '**/mainworld/**'], message: 'src/core/ must not depend on any browser-facing module' }] },
      ],
    },
  },

  // Boundary 2 (ENG-05/06): no YouTube-selector-shaped string literal, and no raw
  // querySelector*/getElementById call, outside the registry directory.
  {
    files: ['**/*.ts'],
    ignores: ['src/content/selectors/registry.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "Literal[value=/\\.ytp-|ytd-[a-z-]+|#movie_player|ad-showing|ad-interrupting/]",
          message: 'YouTube selector strings may only live in src/content/selectors/registry.ts — see ENG-05',
        },
      ],
    },
  },
  {
    files: ['**/*.ts'],
    ignores: ['src/content/selectors/resolve.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'document', property: 'querySelector', message: 'Use resolve() from src/content/selectors/resolve.ts — see ENG-05/ENG-06' },
        { object: 'document', property: 'querySelectorAll', message: 'Use resolve() from src/content/selectors/resolve.ts — see ENG-05/ENG-06' },
        { object: 'document', property: 'getElementById', message: 'Use resolve() from src/content/selectors/resolve.ts — see ENG-05/ENG-06' },
      ],
    },
  },
  prettier,
);
```
The `no-restricted-syntax` regex is a **known-maintenance item, not a one-time artifact** — every new selector family introduced in Phase 3+ (enforcement-dialog selectors, companion-slot selectors, etc.) must either match the existing pattern or extend it. Flag this in the plan as a recurring task, not a Phase 2 one-off (see Open Questions).

### Anti-Patterns to Avoid
- **Shape-sniffing the `Signal` union instead of a real discriminant.** `Signal = PlayerSnapshot | { type: 'teardown' }` as sketched above forces callers to check `'type' in signal` or similar, which is exactly the kind of ambiguity `strictTypeChecked`'s exhaustiveness checking cannot help with. Give `PlayerSnapshot` its own literal discriminant (e.g. `{ type: 'snapshot'; ...fields }`) before the plan locks the type — see the Common Pitfall below.
- **Putting `chrome.storage` calls inside `health.ts`.** The whole reason `health.ts` is pure is so its ~9 transition cases are as cheap to test as `decide()`'s. Persisting `SelectorHealth` to `chrome.storage.local` is a Phase 3+/4+ concern (needs a content-script or popup consumer that doesn't exist yet) — keep the write-to-storage wrapper thin and outside `core/`.
- **Typing `resolve()`'s `root` parameter as the full DOM `ParentNode`.** It only needs `querySelector`; typing it narrowly (a two-line `QueryRoot` interface) is what makes `resolve.test.ts` possible without installing a DOM emulation library in this phase — see "Don't Hand-Roll" below.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|--------------|-----|
| Exhaustive union matching | A manual `if/else if` chain with a final `else { throw }` | `switch` + a `never`-typed exhaustiveness assertion in the default case | The `throw` version fails at runtime the first time a new signal ships without a handler; the `never` version fails at `tsc --build` time, before the code is even committed — strictly better given this phase's zero-`any`, `strict: true` constraint |
| DOM-fixture testing for `resolve()` in *this* phase | Installing `happy-dom`/`jsdom` now to give `resolve.test.ts` a real `document` | A structurally-typed `QueryRoot` fake object (`{ querySelector: (sel) => fakeElements[sel] ?? null }`) | ENG-07 ("fixtured local DOM harness exercises the content script against a real `<video>` element") is explicitly Phase 3's requirement, not Phase 2's. Reaching for a DOM-emulation dependency here duplicates that later investment and adds a new package to audit for a test that can be a plain object. Confirmed: `package.json`'s current `devDependencies` (read this session) contain no `happy-dom`/`jsdom` — Phase 1 never installed one |
| Selector-string drift detection | A hand-maintained comment saying "keep this in sync with hide-ads.css" | The `cosmetic?: boolean` field already reserved on `SelectorSpec` (Pattern 3) | `.planning/research/ARCHITECTURE.md` §6 [CITED] specifically calls out generating `hide-ads.css` from registry entries flagged `cosmetic: true` at build time in Phase 6 — reserving the field now (even if unused until then) avoids a breaking schema change to the registry mid-project |

**Key insight:** every "don't hand-roll" item above is really the same lesson stated three ways — this phase's job is to build the two *smallest* correct primitives (`decide()`, `resolve()`) that later phases can compose against, not to anticipate later phases' full feature sets (storage persistence, CSS generation, real DOM fixtures) inside Phase 2's own scope.

## Common Pitfalls

### Pitfall 1: The `Signal` union has no real discriminant
**What goes wrong:** `Signal = PlayerSnapshot | { type: 'teardown' }` cannot be exhaustively `switch`ed on `.type` because `PlayerSnapshot` has no `.type` field at all — TypeScript will not narrow it the way `strictTypeChecked`'s exhaustiveness pattern needs, and every call site ends up hand-rolling an `if ('adShowing' in signal)` shape check instead of a real discriminant match.
**Why it happens:** `PlayerSnapshot` was designed independently (as the Tier-1 test input shape from `.planning/research/SUMMARY.md`) before it needed to compose into a tagged union with a `teardown` signal.
**How to avoid:** Give `PlayerSnapshot` an explicit literal tag before locking the type, e.g. `{ type: 'snapshot' } & PlayerSnapshotFields`, so `Signal = ({ type: 'snapshot' } & PlayerSnapshotFields) | { type: 'teardown' }` is a real discriminated union `decide()` can `switch` on directly.
**Warning signs:** any `'fieldName' in signal` narrowing check anywhere in `decide.ts`; a `switch` with only two cases where one is `default` catching everything else.

### Pitfall 2: The 3600-second "ad" — this phase's actual safety-critical branch
**What goes wrong:** `decide()` treats `adShowing === true` as sufficient license to seek `currentTime -> duration`, without sanity-checking that `duration` is plausibly an ad's length. `.planning/research/PITFALLS.md` [CITED] names exactly this as *"the single most important safety requirement in the project"*: if `ad-showing` (or its equivalent flag) is ever true on the *real* video due to a false positive or a selector coincidence, seeking to `duration` destroys the user's session.
**Why it happens:** The guard is easy to omit because every other test case (`NaN`, `Infinity`, pod resets) is about *not seeking when you can't*, while this one is about *not seeking even when you technically could* (a finite, large `duration` is seekable).
**How to avoid:** `decide()` must have an explicit branch: `adShowing && Number.isFinite(duration) && duration > SOME_MAX_PLAUSIBLE_AD_SECONDS` produces **no seek action** (fall back to mute-only, or no action at all) rather than treating "finite and positive" as sufficient. `.planning/research/PITFALLS.md` suggests ads are realistically ≤ ~90s; this phase's own stated test case uses 3600s as the example, so any threshold well below that (the plan should pick a specific number, e.g. 120s, and justify it) satisfies both.
**Warning signs:** a `decide()` implementation where the *only* guard on the seek branch is `Number.isFinite(duration)` — that guard alone passes a 3600-second value.

### Pitfall 3: `toBe(NaN)` in tests is always false
**What goes wrong:** `expect(decide(...)[0].something).toBe(NaN)` never passes, because `NaN !== NaN` in JavaScript and most assertion libraries' `toBe`/`toEqual` use `Object.is`-adjacent comparison that inherits this.
**Why it happens:** It is the single most common mistake writing the "NaN duration" branch test ENG-04 explicitly requires.
**How to avoid:** Vitest ships `expect(x).toBeNaN()` specifically for this. Use it for any assertion on a `NaN`-carrying value; use `Number.isNaN()` inside `decide()`'s own guard logic (never `=== NaN`, which is always `false`).
**Warning signs:** a test titled "NaN duration" that is green for the wrong reason (asserting on a *different* field than the one that's actually `NaN`).

### Pitfall 4: Vitest never type-checks `tests/**` via `tsc --build`
**What goes wrong:** `npm run typecheck` (`tsc --build tsconfig.json`) only builds the three referenced projects (`tsconfig.app.json`, `tsconfig.mainworld.json`, and this phase's new `tsconfig.core.json`) — none of which include `tests/**`. Test files are covered only by Vitest's own esbuild transpile (no type errors surfaced at all) and by ESLint's `projectService.allowDefaultProject` fallback (`['*.ts', 'tests/build/*.ts']`, confirmed by reading `eslint.config.mjs` this session), which does **not** currently include `tests/core/**` or `tests/content/**` — the new directories this phase introduces.
**Why it happens:** Phase 1 only anticipated `tests/build/*.ts` because that was the only test directory that existed at the time.
**How to avoid:** Extend `projectService.allowDefaultProject` to include the new test globs (e.g. `'tests/core/*.test.ts'`, `'tests/content/selectors/*.test.ts'`) so type-aware lint rules (which do catch most, not all, type errors) actually run against them — `allowDefaultProject` explicitly rejects a `'**'` glob (confirmed by Phase 1's own documented deviation), so this must be an explicit small list, not a broad pattern.
**Warning signs:** a test file with a genuine type error (e.g., a `PlayerSnapshot` fixture missing a required field) that neither `npm run lint` nor `npm run typecheck` catches, only discovered when the test itself fails at runtime for an unrelated reason.

### Pitfall 5: "Fails the build" needs a concrete owner
**What goes wrong:** The phase's stated success criterion — "an import-boundary lint rule fails the build if either creeps in" — is easy to satisfy technically (the ESLint rule exists and would fire) while never actually running as part of anything called "the build." `package.json`'s `build` script (read this session) chains `build:local && build:store && verify` — it does **not** run `npm run lint` or `npm run typecheck` at all; those are separate scripts.
**Why it happens:** Phase 1 correctly scoped `npm run build`'s gates to manifest/permission/network invariants (things that can only be checked against the *built artifact*). Lint and typecheck are pre-build source-level gates by design, and were left as separate commands.
**How to avoid:** The plan must explicitly decide what "the build" means for this success criterion — either (a) document that `npm run lint && npm run typecheck` is the actual gate this criterion refers to (a process/CI decision, not a code change), or (b) add a `precheck`/`ci` npm script that chains `lint`, `typecheck`, `test`, and `build` together, and treat *that* as the enforced gate. Either is defensible; leaving it undecided is not — a reviewer testing "does the build fail" by running only `npm run build` would find it does not, even with a correct ESLint rule in place.
**Warning signs:** a verification step that runs `npm run build` and calls it sufficient evidence the import-boundary rule "fails the build."

## Code Examples

### Table-driven branch tests (recommended shape for ENG-04's ~9 cases)

```typescript
// tests/core/decide.test.ts — sketch
import { describe, it, expect } from 'vitest';
import { decide } from '../../src/core/decide';
import type { DecisionState, Signal } from '../../src/core/types';

const idle: DecisionState = { phase: 'idle' };
const snapshot = (overrides: Partial<PlayerSnapshotFields> = {}): Signal => ({
  type: 'snapshot',
  adShowing: false,
  currentTime: 0,
  duration: 120,
  playbackRate: 1,
  muted: false,
  isLive: false,
  videoIdentity: 'v1',
  ...overrides,
});

describe('decide', () => {
  it('does not seek when duration is NaN (metadata pending)', () => {
    const [, actions] = decide(idle, snapshot({ adShowing: true, duration: NaN }));
    expect(actions.find((a) => a.type === 'seek')).toBeUndefined();
  });

  it('does not seek on a live stream (duration Infinity)', () => {
    const [, actions] = decide(idle, snapshot({ adShowing: true, duration: Infinity, isLive: true }));
    expect(actions.find((a) => a.type === 'seek')).toBeUndefined();
  });

  it('does not seek when the flagged "ad" duration is implausibly large (3600s)', () => {
    const [, actions] = decide(idle, snapshot({ adShowing: true, duration: 3600 }));
    expect(actions.find((a) => a.type === 'seek')).toBeUndefined();
  });

  it('re-arms for a second ad in a pod when currentTime resets while adShowing stays true', () => {
    const [midState] = decide(idle, snapshot({ adShowing: true, duration: 15, videoIdentity: 'v1' }));
    const [, actions] = decide(midState, snapshot({ adShowing: true, duration: 20, currentTime: 0, videoIdentity: 'v1' }));
    expect(actions.some((a) => a.type === 'seek')).toBe(true);
  });

  // ... element swap mid-ad, user mutes during ad, user's own playback rate,
  // Premium (adShowing never true), teardown mid-ad — same table-driven shape.
});
```
`PlayerSnapshotFields` in the sketch above is the field set from Pattern 2 minus the `type` tag — introduce it as its own exported type so the `snapshot()` builder's `Partial<...>` stays precise under `strictTypeChecked`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The three seed selector candidate rows (`player`, `adShowingClass`, `skipButton`) are still accurate against live YouTube | Pattern 3 | Low — carried from research one day old, not this session's own verification. Wrong candidates just mean `resolve()` falls through to a lower-priority candidate or `matchedIndex: null`; nothing breaks structurally, but the registry's seed data would need a follow-up commit. Recommend a `checkpoint:human-verify` in the plan rather than treating these as locked |
| A2 | A single `no-restricted-syntax` regex is an adequate long-term mechanism for "no selector literal outside the registry" | Pattern 4 | Medium — the regex is necessarily a snapshot of *known* selector shapes; a genuinely new class of YouTube selector (e.g., a custom-element tag not matching `ytd-[a-z-]+`) could slip through undetected until Phase 3+ adds it. The `no-restricted-properties` ban on raw `querySelector*` calls (also in Pattern 4) is the stronger, shape-independent backstop — the plan should treat both as required, not either/or |
| A3 | 120 seconds (or a similar figure well under 3600s) is a defensible "implausible ad duration" threshold | Pitfall 2 | Low-Medium — `.planning/research/PITFALLS.md` suggests ads are realistically ≤ ~90s but does not cite an authoritative maximum. An overly generous threshold weakens the false-positive guard; an overly strict one could reject a legitimate long-form ad format. The plan should pick and justify a specific number rather than leaving it as "some large threshold" |

**All three assumptions above trace to this project's own prior research documents, not to this session's independent verification — none are fabricated, but none were re-checked against a live source this session either.**

## Open Questions

1. **Where does `SelectorHealth` actually get surfaced at runtime for ENG-06?**
   - What we know: the *pure* health-transition logic (`recordHit`/`recordMiss`) can and should live in `core/` and be fully unit-tested in this phase.
   - What's unclear: whether "detectable at runtime, identifying which one broke" requires this phase to also wire a `console.warn` (or similar minimal surface) inside `resolve()`, or whether that wiring is deferred to whichever phase first builds a content-script consumer that calls `resolve()` in anger (Phase 3, per the roadmap).
   - Recommendation: scope this phase to making the *information* available and correctly attributed (pure functions, fully tested) without requiring a specific runtime sink; let the plan decide whether a trivial `console.warn` inside `resolve()` itself is worth adding now as a cheap, immediately-visible instance of "detectable," separate from the eventual `chrome.storage`-backed popup surface (out of scope here — that's VIS-02, explicitly deferred to v2 per REQUIREMENTS.md).

2. **Does the `no-restricted-syntax` selector regex need to be a project convention documented outside this phase's code?**
   - What we know: Phase 3 (Skip Core) and Phase 6 (Network and Cosmetic Layers) will both introduce new selector-shaped strings (enforcement dialog, companion slot, product shelf) that must either already match the existing regex or require extending it.
   - What's unclear: whether to document the regex-maintenance obligation in this phase's own code comments (cheap, easy to miss) or as an explicit carry-forward note in STATE.md's Decisions log (more durable, per this project's own pattern of recording carry-forward Decisions there).
   - Recommendation: do both — a comment at the rule site pointing at STATE.md, and a STATE.md Decision entry noting the regex is a living pattern, not a one-time artifact.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest `4.1.10` [VERIFIED: `package.json` devDependencies, read this session] |
| Config file | `vitest.config.ts` (existing — `environment: 'node'`, `include: ['tests/**/*.test.ts']`, read this session) |
| Quick run command | `npx vitest run tests/core/decide.test.ts tests/core/health.test.ts` |
| Full suite command | `npm test` (= `vitest run`, all of `tests/**/*.test.ts`) |

The existing `environment: 'node'` setting is itself a useful invariant for this phase: if any `src/core/**` test ever needed a DOM environment override, that would be a structural signal the purity boundary had already been violated — no config change should be needed to make `core/` tests pass.

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|--------------------|-------------|
| ENG-03 | `decide()` compiles under `tsconfig.core.json` (no DOM/chrome types reachable) | unit (compile-time) | `npx tsc --build tsconfig.core.json` | ❌ Wave 0 — `tsconfig.core.json` does not exist yet |
| ENG-03 | ESLint flags a `document.`/`chrome.` reference inside `src/core/**` | lint | `npx eslint src/core` | ❌ Wave 0 — boundary rules not yet in `eslint.config.mjs` |
| ENG-04 | NaN duration -> no seek | unit | `npx vitest run tests/core/decide.test.ts -t "NaN"` | ❌ Wave 0 |
| ENG-04 | Infinity/live duration -> no seek | unit | `npx vitest run tests/core/decide.test.ts -t "live"` | ❌ Wave 0 |
| ENG-04 | Ad pod (`currentTime` resets, `adShowing` stays true) -> re-arms | unit | `npx vitest run tests/core/decide.test.ts -t "pod"` | ❌ Wave 0 |
| ENG-04 | Element swap mid-ad -> state reset, not stale restoration | unit | `npx vitest run tests/core/decide.test.ts -t "swap"` | ❌ Wave 0 |
| ENG-04 | User mutes during an ad -> extension does not unmute on content resume | unit | `npx vitest run tests/core/decide.test.ts -t "mutes during"` | ❌ Wave 0 |
| ENG-04 | User's own playback rate restored correctly | unit | `npx vitest run tests/core/decide.test.ts -t "playback rate"` | ❌ Wave 0 |
| ENG-04 | Premium (adShowing never true) -> no actions ever | unit | `npx vitest run tests/core/decide.test.ts -t "Premium"` | ❌ Wave 0 |
| ENG-04 | Teardown mid-ad -> restore actions emitted | unit | `npx vitest run tests/core/decide.test.ts -t "teardown"` | ❌ Wave 0 |
| ENG-04 | 3600s "ad" duration -> no seek (Pitfall 2) | unit | `npx vitest run tests/core/decide.test.ts -t "3600"` | ❌ Wave 0 |
| ENG-05 | Selector literal outside registry -> lint error | lint | `npx eslint src` (with a deliberately-broken fixture during plan review, not committed) | ❌ Wave 0 |
| ENG-05 | Raw `querySelector*` call outside `resolve.ts` -> lint error | lint | `npx eslint src` | ❌ Wave 0 |
| ENG-06 | `resolve()` reports matched candidate index; `recordHit`/`recordMiss` attribute health by name | unit | `npx vitest run tests/content/selectors/resolve.test.ts tests/core/health.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** the relevant `npx vitest run <file> -t "<name>"` from the table above, plus `npx eslint <changed files>` for any lint-boundary task
- **Per wave merge:** `npm test` (full Vitest suite) + `npm run lint` + `npx tsc --build tsconfig.json` (now covering three referenced projects)
- **Phase gate:** full suite green, per Pitfall 5's resolution of what "the build" means for this phase's success criteria, before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `tsconfig.core.json` — new file, referenced from root `tsconfig.json`
- [ ] `eslint.config.mjs` extensions — two new `files`-scoped blocks (Pattern 4)
- [ ] `src/core/types.ts`, `src/core/decide.ts`, `src/core/health.ts` — do not exist yet
- [ ] `src/content/selectors/registry.ts`, `src/content/selectors/resolve.ts` — do not exist yet
- [ ] `tests/core/decide.test.ts`, `tests/core/health.test.ts`, `tests/content/selectors/resolve.test.ts` — do not exist yet
- [ ] `eslint.config.mjs`'s `projectService.allowDefaultProject` list — needs the new test-directory globs added (Pitfall 4)

*All gaps above are this phase's own deliverables — there is no pre-existing test infrastructure to inherit for `core/` or `content/selectors/`, since neither directory exists before this phase.*

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-------------------|
| V1 Architecture, Design and Threat Modeling | Yes | The tsconfig + ESLint dual-layer boundary (Patterns 1 and 4) *is* the ASVS V1 control here — a documented, enforced trust boundary between "logic that can be reasoned about in isolation" and "logic that touches an environment YouTube controls" |
| V5 Input Validation | Yes | `decide()`'s job is fundamentally input validation: every `PlayerSnapshot` field (`NaN`, `Infinity`, an implausible `duration`) is untrusted data read from a page this extension does not control, and Pitfall 2's guard is the concrete instance of "validate before acting on untrusted input" |
| V2 Authentication / V3 Session Management / V4 Access Control / V6 Cryptography | No | This phase has no user identity, no session, no secret material — it is pure decision logic over player telemetry |

### Known Threat Patterns for this phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|-----------------------|
| A malformed/adversarial-shaped `PlayerSnapshot` (from a compromised or unusual YouTube DOM state) causes `decide()` to emit a destructive action (seek on the real video) | Tampering (of input) leading to a Denial-of-Service-like outcome on the user's own session | Pitfall 2's duration-plausibility guard, plus exhaustive branch coverage (ENG-04) so every input shape has a defined, tested output rather than falling through to an untested default |
| A future contributor bypasses the registry by calling `document.querySelector` directly with a hardcoded string, silently reintroducing the selector-fragility risk this phase exists to prevent | Tampering (of the codebase's own invariants over time) | The `no-restricted-properties` ban on raw DOM query methods outside `resolve.ts` (Pattern 4) — this is a code-integrity control, not a runtime security control, but it is the correct ASVS-adjacent framing for "prevent an architectural invariant from silently decaying" |

Nothing in this phase touches secrets, network requests, or cross-origin data — the zero-outbound-network invariant established in Phase 1 (`scan-network.mjs`) is unaffected and needs no new coverage here.

## Sources

### Primary (HIGH confidence)
- `D:\codebase\yt-ad-skipper\tsconfig.mainworld.json` — read this session in full; source of the `lib`/`types` purity-boundary pattern this research recommends replicating
- `D:\codebase\yt-ad-skipper\tsconfig.app.json`, `tsconfig.json`, `eslint.config.mjs`, `package.json`, `vitest.config.ts` — all read this session in full; source of the current build-chain, dependency set, and existing lint config this research extends
- npm registry, read live this session — `eslint-plugin-boundaries` (`7.2.0`, peer `eslint >=6.0.0`, published 2026-08-09), `eslint-plugin-import` (`2.32.0`, peer caps at `eslint ^9`, **not** ESLint 10 compatible), `xstate` (`5.32.5`)

### Secondary (MEDIUM confidence)
- `.planning/research/ARCHITECTURE.md` §6 "Selector Centralization" and §"Recommended Project Structure" — this project's own prior research, dated 2026-08-13, one day before this session; selector registry shape and `core/` directory layout adopted from here, not independently re-derived
- `.planning/research/SUMMARY.md` "Testing Strategy" and "Phase 2: Pure decision core" sections — `PlayerSnapshot` field list and the nine ENG-04 test-case names sourced from here
- `.planning/research/PITFALLS.md` "False-positive seek on the real video" and "`duration` is `NaN`, `Infinity`, or stale" sections — basis for Pitfall 2's guard and the `duration - 0.1` seek-target convention (not used directly in this phase's pure logic, but informs the `Action` shape's `seek.to` field)
- TypeScript compiler-options documentation on `lib` vs. `types` — confirmed via web search this session against Microsoft's compiler-options reference; not fetched from the primary URL directly, treated as MEDIUM rather than HIGH accordingly

### Tertiary (LOW confidence)
- None used as load-bearing claims — the selector candidate seed values (Pattern 3) are the one MEDIUM-confidence-tagged data point in this document and are flagged explicitly in the Assumptions Log rather than presented as settled.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages, all versions read live from `package.json` and the npm registry this session
- Architecture (purity boundary, registry shape): HIGH on the mechanism (verified against this repo's own existing files), MEDIUM on the exact selector seed values (one-day-old carry-forward research, not re-verified live)
- Pitfalls: HIGH on the structural ones (Signal discriminant, `tsc --build` coverage gap, "fails the build" ambiguity — all directly observed by reading this repo's actual config this session); MEDIUM on the safety-guard threshold (Pitfall 2's specific number is a judgment call, not a verified fact)

**Research date:** 2026-08-14
**Valid until:** ~30 days for the mechanism/pattern content (stable TypeScript/ESLint behavior); ~7 days for the selector seed values in Pattern 3 (YouTube DOM changes without notice — this is the exact fragility the registry exists to manage)
