# Stack Research

**Domain:** Manifest V3 Chrome extension (TypeScript), single-purpose, DOM-manipulating content script + service worker + popup
**Researched:** 2026-08-13
**Confidence:** HIGH on versions and maintenance status (verified against npm registry + GitHub API + official docs on the research date). MEDIUM on the build-tool recommendation (genuinely contested — tiebreaker stated explicitly below).

> **Verification note.** Every version number in this document was read from the live npm registry on 2026-08-13, not from training data. Maintenance claims are backed by GitHub commit-activity API data. Anything I could not verify is marked **[UNVERIFIED]**.

---

## Headline Findings (read these first)

Five things changed since a 2025-era mental model, and all five affect this project:

1. **TypeScript 7.0.2 (Go-native) is GA but you must not use it yet.** `typescript-eslint@8.67.0` declares `peerDependencies.typescript: ">=4.8.4 <6.1.0"`. TS 7 shipped without a stable programmatic API, so ESLint's TS integration cannot run on it. **Pin TypeScript 6.0.3.**
2. **`webextension-polyfill` is archived** (mozilla/webextension-polyfill, archived ~2026-07-30). Chrome 148 shipped the native `browser` namespace. Do not add the polyfill to a new project.
3. **Plasmo is dead.** Zero commits to `main` in the last 52 weeks (last commit 2025-05-17; last npm publish 2025-05-17). Its 633k weekly downloads are legacy installs, not health.
4. **Chrome removed the extension side-loading CLI flags from branded Chrome** — `--load-extension` in Chrome 137, `--disable-extensions-except` in Chrome 139. This breaks the old Playwright recipe that used `channel: 'chrome'`. You must use Playwright's bundled Chromium.
5. **A self-hosted `.crx` cannot be installed on Windows or macOS.** The GitHub-release fallback in PROJECT.md must be a **zip + "Load unpacked"**, not a CRX. This is a v1 deliverable, so it needs to be right.

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **TypeScript** | `6.0.3` | Language + type checking | Last JS-compiled release and the newest version `typescript-eslint` supports. TS 6.0 flips `strict` to **default true** (enables `noImplicitAny`, `strictNullChecks`, `useUnknownInCatchVariables`, +5 more), which directly serves the "no `any` escape hatches" requirement. **Do not use 7.0.2** — see Version Compatibility. |
| **Vite** | `8.2.1` | Bundler + dev server | The substrate every maintained extension tool now builds on. Handles the three things raw `tsc` cannot: bundling the service worker to a single file, extracting content-script CSS, and HMR. |
| **@crxjs/vite-plugin** | `2.7.1` | MV3 build orchestration | Reads a real MV3 manifest, discovers entrypoints from it, bundles the service worker, rewrites content-script paths, wires HMR. Actively maintained (267 commits/52wk; commits landed the day of this research). Explicitly supports Vite 8. |
| **@types/chrome** | `0.2.5` | `chrome.*` API types | The ecosystem's convergence point. See the types section for the evidence — it is not a close call for this project. |
| **Node.js** | `24.19.0` (LTS "Krypton") | Runtime for the toolchain | Satisfies every engine constraint below with margin. Vite 8 needs `^20.19 \|\| >=22.12`; ESLint 10 needs `^20.19 \|\| ^22.13 \|\| >=24`. |

### Testing

| Tool | Version | Purpose | Why Recommended |
|------|---------|---------|-----------------|
| **Vitest** | `4.1.10` | Unit test runner | Reuses your `vite.config.ts` resolve/alias/plugin setup — one config, not two. Native ESM + TS, no `ts-jest`/babel layer. Jest 30.4.2 is fine software but forces a second, divergent transform pipeline in a Vite project. |
| **@webext-core/fake-browser** | `2.0.1` | In-memory `chrome.*` / `browser.*` fake | **This is the current answer.** In-memory implementation with real behaviour (storage actually stores, events actually fire) rather than bare spies. Strongest possible endorsement: WXT — the largest extension framework — depends on it directly. |
| **happy-dom** | `20.11.2` | DOM environment for content-script tests | Faster than jsdom for the DOM-poking this project does. `jsdom@30.0.1` is the conservative swap if you hit an API gap. |
| **Playwright** | `1.62.1` | E2E against real YouTube | Only mainstream runner with a first-class documented MV3 extension recipe **and** a real test runner (fixtures, retries, trace viewer) — the trace viewer matters a lot for the flaky-real-YouTube E2E this project has committed to. |

### Linting / Formatting

| Tool | Version | Purpose | Notes |
|------|---------|---------|-------|
| **ESLint** | `10.8.1` | Linting | Flat config only. `9.39.5` exists on the `maintenance` tag if you need it. |
| **typescript-eslint** | `8.67.0` | TS rules + parser | Peer: `eslint ^8.57 \|\| ^9 \|\| ^10`, `typescript >=4.8.4 <6.1.0`. |
| **@eslint/js** | `10.0.1` | Core recommended ruleset | |
| **Prettier** | `3.9.6` | Formatting | |
| **eslint-config-prettier** | `10.1.8` | Turns off conflicting rules | Last published 2025-07-18 — stale but that is expected; it is a static list of rule names. |
| **globals** | `17.11.0` | Env globals for flat config | Needed for `globals.browser` / `globals.webextensions`. |

### Packaging / Release

| Tool | Version | Purpose | Notes |
|------|---------|---------|-------|
| **vite-plugin-zip-pack** | `1.2.4` | Produce `release/*.zip` | Published 2024-08-13 — stale but ~38k weekly downloads and it is a ~200-line jszip wrapper. This is the tool CRXJS's own packaging guide recommends. Swap for a 20-line `archiver@8.0.0` script if you prefer zero stale deps. |
| **chrome-webstore-upload-cli** | `4.0.1` | CI upload to CWS | Optional. Only worth wiring once the listing exists. |
| **crx3** | `2.0.0` | Sign a CRX3 | **Optional and low-value here** — see the distribution section. Only useful for Linux users. |

---

## Installation

```bash
# Scaffold (gives you vanilla-ts with manifest.config.ts already wired)
npx create-crxjs@latest        # @latest is mandatory; npm caches this package aggressively

# --- or, adding to an existing project ---

# Build
npm i -D vite@8.2.1 @crxjs/vite-plugin@2.7.1 typescript@6.0.3

# Types
npm i -D @types/chrome@0.2.5

# Unit test
npm i -D vitest@4.1.10 @webext-core/fake-browser@2.0.1 happy-dom@20.11.2

# E2E
npm i -D @playwright/test@1.62.1
npx playwright install chromium

# Lint / format
npm i -D eslint@10.8.1 @eslint/js@10.0.1 typescript-eslint@8.67.0 \
         prettier@3.9.6 eslint-config-prettier@10.1.8 globals@17.11.0

# Package
npm i -D vite-plugin-zip-pack@1.2.4
```

---

## 1. Build Tooling

### The real options, scored

| Tool | Latest | Last publish | Commits/52wk | Weekly DL | Verdict |
|------|--------|--------------|--------------|-----------|---------|
| **WXT** | `0.21.4` | 2026-08-11 | **577** | 550k | Healthiest project. **Too abstracted for this project's stated goal.** |
| **@crxjs/vite-plugin** | `2.7.1` | 2026-07-01 | **267** | 413k | **RECOMMENDED.** Active, Vite 8 ready, keeps MV3 visible. |
| **Plasmo** | `0.90.5` | 2025-05-17 | **0** | 633k | **DEAD. Do not use.** |
| **vite-plugin-web-extension** | `4.5.1` | 2026-04-06 | low | 44k | Same author as WXT, effectively superseded by it. Skip. |
| Raw esbuild/rollup | — | — | — | — | You rebuild CRXJS badly. Skip. |
| Plain `tsc` | — | — | — | — | Cannot bundle the SW, cannot extract content-script CSS. Skip. |

### Recommendation: **CRXJS 2.7.1 + Vite 8.2.1**

This is the one genuinely contested call in this document, so here is the reasoning in full.

**On raw health, WXT wins.** More commits, more stars, most active maintainer, built-in `wxt zip`, built-in Firefox output, and it bundles `@webext-core/fake-browser` for you. If PROJECT.md said "ship an extension fast," the answer would be WXT with no hesitation.

**But PROJECT.md says something else.** It says the project "is a hands-on vehicle for learning MV3 architecture" and that "engineering rigor is justified here even where a shorter path exists." That inverts the scoring, because of exactly one property:

> WXT's own docs: *"In WXT, there is no `manifest.json` file in your source code. Instead, WXT generates the manifest from multiple sources."*

With WXT you write `defineContentScript({ matches: [...], main() {} })` and `defineBackground(() => {})` in an `entrypoints/` directory. WXT infers `content_scripts`, `background.service_worker`, `web_accessible_resources`, and injects `tabs` + `scripting` permissions during dev. You never see `manifest_version`, you never reason about why `run_at: "document_start"` matters, and you never hit the `web_accessible_resources` wall that teaches you the MV3 isolation model. **That is precisely the material this project exists to learn.**

CRXJS's model is the opposite: you write a real `manifest.config.ts` containing real MV3 keys, typed against `@types/chrome`, and CRXJS reads it as the source of truth for entrypoint discovery. You get Vite's HMR and bundling without having the platform hidden.

**Secondary reasons CRXJS fits this specific extension:**

- **`declarative_net_request.rule_resources` is a manifest key you author by hand.** With WXT it goes through `wxt.config.ts`'s manifest override, which is a strictly worse place to learn it.
- **Zero framework runtime.** One content script, one SW, one popup, no UI framework. WXT's auto-imports and `defineX` wrappers are pure overhead here.
- **Cross-browser is explicitly out of scope.** WXT's single biggest advantage (first-class Firefox/Safari targets) is worth nothing to this project.
- **The dev/prod manifest split is a feature, not a workaround.** `defineManifest` accepts a function of `ConfigEnv`, which you will need — see the `key` field trap in section 7.

### What CRXJS actually handles

| Capability | CRXJS status | Confidence |
|---|---|---|
| MV3 service worker bundling | Yes. Emits a `service-worker-loader.js` shim and bundles your SW. `type: "module"` supported. | HIGH — verified in shipped `.d.ts` and issue tracker |
| Content-script CSS injection | Yes. CSS imported from a content script is extracted and registered; CRXJS auto-manages `web_accessible_resources` match patterns and exposes `defineDynamicResource()` for dynamic cases. | HIGH — verified in shipped `.d.ts` |
| HMR (content scripts + popup) | Yes, this is CRXJS's headline feature. | HIGH |
| HMR (service worker) | Reload-based rather than true hot-swap. Open issue #1229 tracks reloading the SW without also reloading content-script host pages. | MEDIUM |
| Manifest generation + typing | You author it; `defineManifest()` types it. See section 3. | HIGH |

### CRXJS risks, stated honestly

- **Bus factor.** `jacksteamdev` 685 commits (original author, less active), `Toumash` 270 (current driver). WXT is `aklinker1` 1249 — also bus-factor-1, so this is a wash rather than a CRXJS-specific problem.
- **Vite 8 is very fresh.** Open issues #1218 (`crx:manifest-post` crashes with Vite 8.1 experimental bundled dev mode) and #1231 (`server.hmr` → `server.ws` deprecation). **Mitigation: pin Vite to `8.2.1` exactly and do not opt into Vite's experimental bundled dev mode.**
- **Windows.** You are on Windows 10. CRXJS did explicit Windows hardening in 2025–2026 (`feat: make the project build and test on windows`, `fix: sanitize colons from output filenames on Windows`, Windows CI added). One Windows issue is open (#1223, overlong `/@fs/` vendor filenames) but it is specific to pnpm-workspace + Vue SFC style modules and will not affect a single-package vanilla-TS extension. Mild counter-signal: they closed "Remove Windows lint job from Vite plugin CI" in June 2026. **Rated: not a blocker, but the first thing to suspect if the dev server misbehaves.**

### Tiebreaker, stated plainly

**If the learning goal ever loses to shipping speed, switch to WXT `0.21.4` and do not feel bad about it.** It is the healthier project, it has `wxt zip` built in, and it bundles the same fake-browser you would use anyway. The migration cost is roughly one afternoon: move `manifest.config.ts` keys into `wxt.config.ts` and wrap the two entrypoints in `defineBackground`/`defineContentScript`.

---

## 2. TypeScript Types for Extension APIs

### Recommendation: **`@types/chrome@0.2.5`**, alone. No polyfill.

The search-engine consensus on this question is *wrong* — several sources still recommend `chrome-types` because its npm description says "MV3+". I downloaded and read both packages. Here is what is actually in them.

| | `@types/chrome@0.2.5` | `chrome-types@0.1.439` |
|---|---|---|
| Source | DefinitelyTyped, hand-curated, 15 contributors | Auto-generated daily from Chromium IDL by Google |
| Published | 2026-07-31 | 2026-08-12 (daily) |
| Weekly downloads | **3,622,754** | 521,026 |
| `storage.get()` signature | `get<T = {[key:string]: unknown}>(...): Promise<T>` | `get(...): Promise<{[name: string]: any}>` |
| `any` occurrences | 28 in 15,166 lines | pervasive; `Rule<C = any, A = any>` |
| Manifest types | **`chrome.runtime.ManifestV3` present** | **absent** (`grep -c ManifestV3` → `0`) |
| Ecosystem alignment | `@wxt-dev/browser` is "based on @types/chrome"; `@webext-core/storage` and `@webext-core/messaging` peer-depend on it | — |

For a project whose requirements literally say **"no `any` escape hatches"**, `chrome-types` is disqualified on its own terms: `chrome.storage.local.get()` returning `Promise<{[k: string]: any}>` injects `any` into the exact code path this extension's settings toggles run through. And the absence of `ManifestV3` kills the manifest-typing story in section 3.

`chrome-types` earns its keep in one narrow case: a brand-new Chrome API that DefinitelyTyped has not picked up yet. Nothing this project needs falls in that gap.

### On `webextension-polyfill`: do not add it

- `mozilla/webextension-polyfill` was **archived** (`archived: true`), final commit 2026-07-30 titled *"Final README update: Chrome supports browser namespace"*.
- Its README: *"Following the adoption of the `browser` namespace by Chrome, this polyfill has served its purpose, and will not receive any further updates."* It also predicts *"in 2027 this library is likely redundant."*
- Last actual release was `0.12.0` on **2024-05-14**. The 1.79M weekly downloads are inertia.

### The `browser` vs `chrome` namespace decision

Verified against Chrome's own migration doc:

- **Chrome 148** shipped the `browser` namespace for all extensions except devtools extensions, together with native promise-returning `onMessage` listeners.
- **Chrome 152** extended it to devtools extensions.
- Chrome Stable on the research date is **152.0.7977.42** (released 2026-08-12).
- Chrome's guidance for new extensions: set `"minimum_chrome_version": "148"` and use `browser` unconditionally.

**Recommendation: use `chrome.*` anyway.** Reasons specific to this project:

1. Firefox/Safari ports are explicitly out of scope, so the *only* reason to prefer `browser` (cross-browser source compatibility) does not apply.
2. `minimum_chrome_version: "148"` needlessly excludes users on 137–147 for a personal-use extension.
3. Every Chrome sample, every MDN Chrome page, and every Stack Overflow answer you will hit while learning MV3 uses `chrome.*`. Matching them reduces friction against the learning goal.
4. `@types/chrome` types the `chrome.*` global; using `browser` would mean adding `@wxt-dev/browser` for no gain.

`chrome.*` returns promises for all modern APIs, so you are not giving up async ergonomics.

### Typing gotcha: `chrome.storage`

The v0.2.x signature is generic with `NoInfer` guards:

```ts
get<T = { [key: string]: unknown }>(
  keys?: NoInfer<keyof T> | Array<NoInfer<keyof T>> | Partial<NoInfer<T>> | null,
): Promise<T>;
```

Two consequences:

- **You must pass `T` explicitly.** Omitting it gives `Promise<{[k:string]: unknown}>` and every read needs a narrow. The `NoInfer` wrappers deliberately prevent TS from inferring `T` from the `keys` argument.
- **The return type lies about presence.** `get<{enabled: boolean}>('enabled')` types the result as `{enabled: boolean}`, but at runtime `enabled` is `undefined` if it was never written. This is unsound and TypeScript will not warn you.

Given PROJECT.md's constraint that *"no state may live in module-scope variables; `chrome.storage` is the only durable store"*, every settings read hits this. **Mitigation: wrap storage once, model the type as `Partial<Settings>`, and apply defaults at the boundary.**

```ts
// The type parameter is the honest shape, not the optimistic one.
const raw = await chrome.storage.local.get<Partial<Settings>>(null);
const settings: Settings = { ...DEFAULT_SETTINGS, ...raw };
```

### Typing gotcha: `chrome.declarativeNetRequest`

Better news than expected. The types are solid:

```ts
interface Rule {
  action: RuleAction;
  condition: RuleCondition;
  id: number;          // mandatory, >= 1
  priority?: number;   // defaults to 1, >= 1
}

interface RuleAction {
  type: `${RuleActionType}`;   // <- template literal, not the bare enum
  redirect?: Redirect;
  requestHeaders?: ModifyHeaderInfo[];
  responseHeaders?: ModifyHeaderInfo[];
}

enum RuleActionType { BLOCK = "block", REDIRECT = "redirect", ALLOW = "allow", ... }
```

**The important detail: `type` is `` `${RuleActionType}` ``, not `RuleActionType`.** The template-literal wrapper collapses the enum to the string union `"block" | "redirect" | "allow" | "upgradeScheme" | "modifyHeaders" | "allowAllRequests"`. This means **plain string literals typecheck** — you can type your `rules.json` contents directly without importing enum *values* into a JSON-shaped module. Same treatment for `condition.domainType` (`` `${DomainType}` ``) and `resourceTypes`. This is a relatively recent DefinitelyTyped improvement and it is exactly what you want.

Two remaining traps:

1. **Name collision.** `chrome.events.Rule` also exists and is garbage-typed (`conditions: any[]; actions: any[]`). If you `import type { Rule }` carelessly or let an IDE auto-import fire, you can silently bind to the wrong `Rule` and lose all type safety on your ruleset. **Always write the fully qualified `chrome.declarativeNetRequest.Rule`.**
2. **The manifest key is separately typed.** `chrome.runtime.ManifestBase` declares:
   ```ts
   declarative_net_request?: { rule_resources: declarativeNetRequest.Ruleset[] };
   ```
   So the manifest side is covered, but the *contents* of `rules.json` are not checked against the manifest by anything. See the next section for how to close that.

---

## 3. Manifest Typing and Build-Time Validation

Yes, there is a good way, and it is a three-layer defence.

### Layer 1 — Author the manifest as typed TypeScript

CRXJS ships `defineManifest`, and I verified how it is typed:

```ts
type ManifestOptions<T extends string> = Omit<ManifestV3, keyof FilePathFields<string>> & FilePathFields<T>;
declare const defineManifest: <T extends string>(manifest: ManifestV3Options<T>) => ManifestV3Export;
```

CRXJS's local `ManifestV3` interface composes `@types/chrome` (`icons?: chrome.runtime.ManifestIcons`, `permissions?: chrome.runtime.ManifestPermissions[]`, etc.), so you get DefinitelyTyped's curated permission unions — a typo in `"declarativeNetRequest"` is a compile error. The `FilePathFields<T>` generic additionally constrains file-path fields to literal strings so CRXJS can resolve them as entrypoints.

```ts
// manifest.config.ts
import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json';

export default defineManifest(async (env) => ({
  manifest_version: 3,
  name: 'YT Ad Skipper',
  version: pkg.version,
  minimum_chrome_version: '116',   // dNR ruleset APIs are comfortably below this
  permissions: ['storage', 'declarativeNetRequest'],
  host_permissions: ['*://*.youtube.com/*'],
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  content_scripts: [{
    matches: ['*://*.youtube.com/watch*'],
    js: ['src/content/index.ts'],
    run_at: 'document_start',
  }],
  action: { default_popup: 'src/popup/index.html' },
  declarative_net_request: {
    rule_resources: [{ id: 'ads', enabled: true, path: 'src/rules/ads.json' }],
  },
  // env.mode === 'development' ? { key: DEV_KEY } : {}   <- see section 7
}));
```

### Layer 2 — Type the ruleset itself

`rules.json` is not covered by the manifest type. Author it as TS and emit JSON at build time:

```ts
// src/rules/ads.ts
const rules: chrome.declarativeNetRequest.Rule[] = [
  {
    id: 1,
    priority: 1,
    action: { type: 'block' },                    // string literal typechecks
    condition: {
      urlFilter: '||doubleclick.net',
      resourceTypes: ['xmlhttprequest', 'script', 'image'],
    },
  },
];
export default rules;
```

This buys you: mandatory unique `id`, `id >= 1` documented, correct `resourceTypes` spelling, and a compile error the moment you mistype an action type. Given PROJECT.md's constraint that *"blocking `googlevideo.com`... breaks playback and is the classic naive mistake"*, having the ruleset in reviewable, greppable TS rather than opaque JSON is worth real money.

### Layer 3 — Runtime/build assertion + editor schema

- **Editor:** point VS Code at SchemaStore's `chrome-manifest` schema for any hand-written JSON. Verified live at `https://www.schemastore.org/chrome-manifest.json`; it is JSON Schema draft-07, has explicit `if manifest_version === 3` branches covering `service_worker`, `host_permissions`, `action_v3`, and the `declarativeNetRequest` permissions.
- **Build:** add a ~15-line post-build check in `scripts/verify-dist.mjs` that reads `dist/manifest.json` and asserts the invariants types cannot express: no `key` in the store build, `host_permissions` contains only `*://*.youtube.com/*`, every `rule_resources[].path` exists on disk, and `permissions` has no unjustified entries. This is cheap and it directly protects the store-review risk PROJECT.md flags.
- **Do NOT reach for `web-ext lint`.** `web-ext@10.6.0` is current and maintained, but its linter is `addons-linter` — Firefox's rules. It will emit noise about Chrome-only manifest keys.

---

## 4. Unit Testing

### Recommendation: **Vitest `4.1.10` + `@webext-core/fake-browser@2.0.1`**

**Vitest over Jest** for one decisive structural reason: Vitest reads your `vite.config.ts`. In a CRXJS project your aliases, `define` replacements, and TS resolution already live there. Jest 30.4.2 is a perfectly healthy project, but choosing it means maintaining a second transform pipeline that can drift from the one that actually produces `dist/`. For a project whose whole point is a coherent build pipeline, that is the wrong trade.

Vitest 4.1.10 peers: `vite ^6 || ^7 || ^8` — compatible with the pinned Vite 8.2.1. (Vitest 5.0 is at `rc.1`; do not use it yet.)

### The `chrome.*` mocking question, settled

| Option | Latest | Last repo push | Weekly DL | Verdict |
|---|---|---|---|---|
| **`@webext-core/fake-browser`** | `2.0.1` (2026-07-26) | 2026-08-08 | 472k | **Use this.** |
| `sinon-chrome` | `3.0.1` (**2019-04-01**) | **2021-07-12** | 29k | **Abandoned. Do not use.** |
| `jest-webextension-mock` | `4.2.0` (2026-06-28) | 2024-06-19 | 20k | Jest-only, thin spies, weak signal. Skip. |
| Hand-rolled `vi.stubGlobal` | — | — | — | Fine as a supplement, not as the base. |

`sinon-chrome` is the trap here: it still appears at the top of older tutorials and its npm page looks plausible, but the last publish was **seven years ago** and the repo has not been pushed to in five. It also predates MV3 entirely.

`@webext-core/fake-browser` is an *in-memory implementation*, not a spy library — `storage.local.set()` then `storage.local.get()` actually round-trips, and storage events actually fire. That is a materially better fit for testing this project's settings-toggle logic than assertion-on-spy-calls. Its 472k weekly downloads are heavily driven by WXT depending on it, which is itself the endorsement.

**Setup:**

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    setupFiles: ['@webext-core/fake-browser/auto', './tests/setup.ts'],
  },
});
```

```ts
// tests/setup.ts
import { fakeBrowser } from '@webext-core/fake-browser';
import { beforeEach } from 'vitest';

beforeEach(() => { fakeBrowser.reset(); });   // in-memory state persists otherwise
```

The `/auto` entry assigns both `globalThis.chrome` and `globalThis.browser`, so `chrome.*` call sites work unchanged.

### Coverage gap you will hit

I checked the implemented-APIs list. Coverage is:

- **Full:** `storage` (all four areas, with events), `tabs`, `windows`
- **Partial:** `runtime` (only `onMessage` auto-fires; other events need manual `.trigger()`), `alarms` (must call `onAlarm.trigger()` yourself)
- **Not implemented:** `declarativeNetRequest`, `scripting`, `action`

**So `chrome.declarativeNetRequest` is not faked.** Practical consequence for this project: do not try to unit-test the network layer. Unit-test the *ruleset data* (assert IDs are unique and ascending, assert no rule's `urlFilter` matches `googlevideo.com` — that last one is a genuinely valuable regression test given PROJECT.md's stated naive-mistake risk) and leave dNR *behaviour* to the E2E.

### Where the real unit-test value is

PROJECT.md says "core ad-decision logic is unit tested." That logic is a pure function over DOM state. **Structure the content script so the decision is extractable:**

```ts
// pure, trivially testable, no chrome.* at all
export function decideAdAction(player: PlayerState): AdAction { ... }
```

Then `happy-dom` + a fixture of YouTube's player markup gives you fast, non-flaky tests of the layer that actually delivers the core value — and it makes the "selector fragility is the standing risk" concern testable rather than aspirational.

---

## 5. E2E Testing

### Recommendation: **Playwright `1.62.1`**, persistent context, bundled Chromium

**The single most important change:** Playwright's docs now carry this warning, and it invalidates every pre-2026 tutorial:

> *"Google Chrome and Microsoft Edge [removed the command-line flags needed to side-load extensions](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/FxMU1TvxWWg/m/daZVTYNlBQAJ), so use Chromium that comes bundled with Playwright."*

Corroborated against Chrome's own PSAs: `--load-extension` was removed from branded Chrome builds in **Chrome 137**; `--disable-extensions-except` and `--extensions-on-chrome-urls` in **Chrome 139**. Both still work in Chromium and Chrome for Testing.

**Therefore: `channel: 'chromium'`, never `channel: 'chrome'`.**

### The current correct incantation (verbatim from Playwright's docs source)

```ts
// tests/fixtures.ts
import { test as base, chromium, type BrowserContext } from '@playwright/test';
import path from 'path';

export const test = base.extend<{
  context: BrowserContext;
  extensionId: string;
}>({
  context: async ({ }, use) => {
    const pathToExtension = path.join(__dirname, 'my-extension');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`,
      ],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    // for manifest v3:
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker)
      serviceWorker = await context.waitForEvent('serviceworker');

    const extensionId = serviceWorker.url().split('/')[2];
    await use(extensionId);
  },
});
export const expect = test.expect;
```

### MV3-specific limitations: what is actually true in August 2026

The old folklore ("extensions require headed mode", "`context.serviceWorkers()` is empty", "the SW handle dies on suspend") is **mostly resolved**. Verified state:

| Concern | Status | Evidence |
|---|---|---|
| Persistent context required | **Still true, non-negotiable.** `browser.newContext()` cannot load extensions. | Playwright docs |
| Headless support | **Works**, via `channel: 'chromium'` (Chrome's new headless). Headed still available. | Playwright docs |
| `context.serviceWorkers()` empty on startup | **Race, not a bug.** The documented pattern handles it: check the array, fall back to `waitForEvent('serviceworker')`. | Playwright docs |
| SW suspends after ~30s idle | **Handled.** Playwright keeps the **same `Worker` object alive** across restart; no new `'serviceworker'` event fires. New `evaluate()` calls stall until the SW is back, then resume. | Playwright docs, "Service worker idle suspension (MV3)" section |
| Calls in-flight at the moment of suspension | **Still throws.** `"Service worker restarted"`. Retry at the test level. | Playwright docs (explicit `:::note`) |
| Extension ID is unstable | True by default — derived from the unpacked path. **Fix it with a `key` in the dev manifest** (section 7) so `chrome-extension://<id>/popup.html` is a constant in your tests. | Chrome manifest `key` docs |
| MV2 extensions | **No longer loadable at all.** Irrelevant here, but it means MV2-era tutorials are entirely dead. | Corroborated across sources — MEDIUM confidence |

### Puppeteer: better API, worse harness

`puppeteer@25.6.0` (published 2026-08-11, very actively maintained) has a genuinely nicer extension API:

```js
const browser = await puppeteer.launch({ enableExtensions: [pathToExtension] });
const extensionId = await browser.installExtension(pathToExtension);   // runtime install!
const list = await browser.extensions();
```

`enableExtensions` and runtime `installExtension()` are cleaner than juggling two CLI flags, and `browser.extensions()` beats parsing an ID out of a service worker URL. Its SW-acquisition pattern is worse, though — the documented approach matches on `target.url().endsWith('background.js')`, which the docs themselves caveat as assuming a single SW with a known filename.

**Still recommend Playwright**, because the API surface is not where this project's difficulty lives. PROJECT.md commits to *"a real-YouTube Playwright E2E, accepting flakiness."* Managing that flakiness is a **test-runner** problem — per-test retries, `trace: 'on-first-retry'`, video on failure, the trace viewer for post-mortem on a CI failure you cannot reproduce locally. Puppeteer gives you a browser driver and leaves the runner to you. **Tiebreaker: if you were building a scraper rather than a test suite, Puppeteer would win.**

### Do NOT use `vitest-environment-web-ext`

CRXJS's own docs recommend it, so flagging it explicitly. **It is `0.0.3`, published 2026-02-26, with 76 weekly downloads.** That is a hobby-stage package. Use `@playwright/test` directly.

---

## 6. Linting and Formatting

### Recommendation: ESLint `10.8.1` flat config + typescript-eslint `8.67.0`, type-aware

Two things are newer than a 2025 mental model:

1. **`defineConfig` from `eslint/config` has replaced `tseslint.config()`** as the recommended wrapper. typescript-eslint's own getting-started page now uses it.
2. **`projectService: true` has replaced `project: './tsconfig.json'`** for type-aware linting, and `tsconfigRootDir` is no longer needed in flat config (it was an `.eslintrc` requirement).

```js
// eslint.config.mjs
// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default defineConfig(
  globalIgnores(['dist/**', 'release/**', 'test-results/**', 'playwright-report/**']),
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,     // stricter than recommendedTypeChecked
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: { projectService: true },
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      // Enforce the PROJECT.md "no `any` escape hatches" requirement as an error.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      // Service worker sleeps: forbid top-level mutable state.
      // (no built-in rule; enforce via review or a no-restricted-syntax rule)
    },
  },
  prettier,   // must be last
);
```

`globals.webextensions` gives you `chrome`/`browser` without a manual `no-undef` exemption.

**Notes:**

- **`strictTypeChecked` over `recommendedTypeChecked`.** The `no-unsafe-*` family is what actually enforces "no `any`" — `no-explicit-any` alone only catches the keyword, not `any` values flowing in from untyped JSON or `JSON.parse`. This matters because you will be parsing YouTube's DOM.
- **Type-aware linting is slow-ish** but this codebase is a few hundred lines. Non-issue.
- **Optional:** `eslint-plugin-no-unsanitized@4.1.5` (Mozilla). Bans `innerHTML`-style sinks. Relevant if the popup renders anything dynamic — CWS reviewers do look for this, and it is a real XSS class in extensions.
- **Considered and rejected:** `oxlint@1.78.0` and `@biomejs/biome@2.5.8` are both fast and healthy, but neither has typescript-eslint's type-aware rule coverage, which is the entire reason to lint this project. Revisit only if lint speed ever becomes a complaint.

---

## 7. Packaging and Release

### 7a. Store zip

```ts
// vite.config.ts
import zip from 'vite-plugin-zip-pack';
export default defineConfig({
  plugins: [
    crx({ manifest }),
    zip({ outDir: 'release', outFileName: `yt-ad-skipper-${pkg.version}.zip` }),
  ],
});
```

Zip the **contents** of `dist/`, not a folder containing `dist/`. CWS rejects an archive whose root does not contain `manifest.json`.

**Ship the production build only.** CRXJS dev builds inject an HMR websocket client and loosen CSP. Uploading a dev build to CWS is a "remotely hosted code" policy violation, which PROJECT.md already lists as a constraint.

### 7b. The `key` field trap — this will bite you

You need a stable extension ID for the Playwright E2E (`chrome-extension://<id>/popup.html`). The way to get one on an unpacked build is a `key` field in the manifest: Chrome base64-decodes it, SHA-256s it, and derives the ID from the first 32 hex chars. Without it, the ID is derived from the unpacked directory path.

**But: the Chrome Web Store rejects a `key` field on the *first* upload of a new extension** ("key field not allowed in manifest"). It becomes optional-and-allowed on subsequent updates.

This is exactly why `defineManifest` taking a function of `ConfigEnv` matters:

```ts
export default defineManifest(({ mode }) => ({
  ...base,
  ...(mode === 'development' ? { key: DEV_PUBLIC_KEY } : {}),
}));
```

Add the "no `key` in the store build" assertion to `scripts/verify-dist.mjs`.

Confidence: HIGH on the mechanism, **MEDIUM on the exact current CWS error string** — sourced from community reports, not from a Google doc I could fetch. The safe play regardless is to strip `key` from the store build.

### 7c. Self-hosted CRX — the finding that changes the plan

**PROJECT.md's "GitHub release with an installable build" deliverable cannot be a `.crx` file.** From Chrome's official alternative-installation-methods doc:

> *"As of Chrome 33, no external installs are allowed from a path to a local CRX file on Windows... As of Chrome 44, no external installs are allowed from a path to a local CRX file on Mac OS"*

On Windows and macOS, `update_url` must point at the Chrome Web Store. Personally-hosted extensions with a custom `update_url` → update-manifest XML → `.crx` are **Linux only** for ordinary users. Everyone else needs enterprise policy (`ExtensionSettings` / `force_install`, requiring a managed device) — not applicable to a public GitHub release.

You are on Windows 10. A `.crx` you build would not install on your own machine.

**Recommended GitHub release contents:**

1. `yt-ad-skipper-<version>.zip` — the same artifact as the store upload.
2. README instructions: unzip → `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the unzipped folder.
3. Note that Chrome shows a persistent "Disable developer mode extensions" nag on each launch. This is expected and unavoidable off-store. **[UNVERIFIED for Chrome 152 specifically — the nag has existed for years but I did not confirm its exact current wording/behaviour.]**
4. *Optional, low priority:* a signed `.crx` + `updates.xml` for Linux users only, via `crx3@2.0.0` (published 2025-11-23, 86k weekly downloads — the maintained CRX3 packer; **do not use `crx@5.0.1`, last published 2019-07-22**).

**Roadmap consequence:** the GitHub-release phase is smaller and simpler than a CRX-signing path would be — no key management, no update-manifest hosting, no signing in CI. It is mostly a docs task. Budget accordingly, and do not let a phase get written around "sign and host a CRX."

### 7d. CI publishing (optional)

`chrome-webstore-upload-cli@4.0.1` for automated CWS uploads. Defer until the listing exists — you need a client ID, client secret, and refresh token from the Google API console first, and you cannot get an extension ID before the first manual upload anyway.

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| CRXJS + Vite | **WXT `0.21.4`** | The moment shipping speed outranks learning, or if Firefox/Safari re-enter scope. It is the objectively healthier project (577 vs 267 commits/52wk) and has `wxt zip` built in. Real, live option — not a consolation prize. |
| CRXJS + Vite | `vite-plugin-web-extension@4.5.1` | Basically never. Same author as WXT, who moved on. Only if you need a Vite plugin that reads a literal `manifest.json` and CRXJS has broken on your Vite version. |
| `@types/chrome` | `chrome-types@0.1.439` | Only if you need a Chrome API so new that DefinitelyTyped has not shipped it. Add it *alongside*, scoped to one file — never as the primary. |
| `chrome.*` | `browser.*` (Chrome 148+ native) | If a Firefox port is ever reconsidered. Requires `minimum_chrome_version: "148"`. |
| Vitest | `jest@30.4.2` | Only if you inherit a Jest suite. Never for greenfield in a Vite project. |
| happy-dom | `jsdom@30.0.1` | If happy-dom lacks a DOM API YouTube's markup needs. Slower but more complete. |
| Playwright | `puppeteer@25.6.0` | If you outgrow testing and want a scraping/automation harness. Nicer extension API (`enableExtensions`, `installExtension`), worse test ergonomics. |
| `vite-plugin-zip-pack` | `archiver@8.0.0` in a 20-line script | If a 2024-vintage dependency bothers you. Equivalent outcome. |
| ESLint + typescript-eslint | `oxlint` / Biome | Only if lint speed becomes painful. You lose type-aware rules, which are the point here. |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| **`typescript@7.0.2`** | GA'd 2026-07-08 with the Go-native compiler, but **no stable programmatic API** (targeted for 7.1). `typescript-eslint@8.67.0` peer-caps at `<6.1.0` and closed the TS7-support request as *not planned* on GA day. Type-aware linting simply will not run. | `typescript@6.0.3`. If you must have 7's speed for `tsc`, the community pattern is dual-pinning with Microsoft's `@typescript/typescript6` compat package (`6.0.2`, provides a `tsc6` binary) — added complexity with no payoff on a few-hundred-line codebase. |
| **Plasmo** | **Zero commits to `main` in 52 weeks.** Last commit and last npm publish both 2025-05-17. 633k weekly downloads are legacy installs. Also Parcel-based, so slower than the Vite options. | CRXJS or WXT. |
| **`webextension-polyfill`** | Repo **archived**. Last real release `0.12.0`, **2024-05-14**. README: *"has served its purpose, and will not receive any further updates."* Chrome 148 made it a no-op. | Nothing. Use `chrome.*` directly. |
| **`sinon-chrome`** | Last publish **2019-04-01**, last repo push **2021-07-12**. Predates MV3 entirely. Still ranks high in search results — that is the trap. | `@webext-core/fake-browser@2.0.1` |
| **`jest-webextension-mock`** | Repo last pushed 2024-06-19, 20k weekly DL, Jest-only, thin spies rather than a real fake. | `@webext-core/fake-browser@2.0.1` |
| **`crx@5.0.1`** | Last published **2019-07-22**. CRX2-era. | `crx3@2.0.0` — and see 7c on why you probably want neither. |
| **`vitest-environment-web-ext`** | Version `0.0.3`, **76 weekly downloads**. Recommended by CRXJS's own docs, which is why it needs an explicit warning. | `@playwright/test@1.62.1` directly. |
| **`channel: 'chrome'` in Playwright** | Chrome 137 removed `--load-extension`; Chrome 139 removed `--disable-extensions-except`. Extension loading is broken in branded Chrome. Every pre-2026 tutorial gets this wrong. | `channel: 'chromium'` (Playwright's bundled build). |
| **A `.crx` as the GitHub-release artifact** | Chrome blocks off-store CRX installs on Windows (since Chrome 33) and macOS (since Chrome 44). It would not install on your own Windows machine. | A `.zip` + "Load unpacked" instructions. |
| **`web-ext lint` for manifest validation** | `web-ext@10.6.0` is healthy but its linter is Firefox's `addons-linter`. It will flag valid Chrome-only keys. | SchemaStore `chrome-manifest` schema in the editor + a custom `verify-dist.mjs` assertion. |
| **`@typescript-eslint/parser` + `-plugin` installed separately** | Superseded packaging. | The single `typescript-eslint` package. |
| **`tseslint.config()`** | Superseded by `defineConfig` from `eslint/config`. Still functional, but the docs have moved. | `import { defineConfig } from 'eslint/config'` |
| **`parserOptions.project`** | Superseded for flat config. | `parserOptions.projectService: true` |

---

## Version Compatibility

| Package | Constraint | Notes |
|---|---|---|
| `typescript-eslint@8.67.0` | `typescript >=4.8.4 <6.1.0` | **The binding constraint on the whole stack.** Hard-caps TypeScript at 6.0.x. |
| `typescript-eslint@8.67.0` | `eslint ^8.57.0 \|\| ^9 \|\| ^10` | ESLint 10.8.1 ✓ |
| `@crxjs/vite-plugin@2.7.1` | `vite ^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7 \|\| ^8` | Vite 8.2.1 ✓. Pin exactly — Vite 8 support is new and issues #1218/#1231 are open. |
| `vitest@4.1.10` | `vite ^6 \|\| ^7 \|\| ^8` | Vite 8.2.1 ✓ |
| `vitest@4.1.10` | `@types/node ^20 \|\| ^22 \|\| >=24` | |
| `vite@8.2.1` | `node ^20.19.0 \|\| >=22.12.0` | Node 24.19.0 LTS ✓ |
| `eslint@10.8.1` | `node ^20.19.0 \|\| ^22.13.0 \|\| >=24` | Node 24.19.0 LTS ✓ |
| `playwright@1.62.1` | `node >=20` | Node 24.19.0 LTS ✓ |
| `wxt@0.21.4` (if you switch) | `node >=22`, `vite ^6.3.4 \|\| ^7 \|\| ^8`, `typescript >=5.4` | Compatible with the pins above. |
| Chrome runtime | Stable is `152.0.7977.42` (2026-08-12) | `browser` namespace = 148+. `--load-extension` gone from branded Chrome = 137+. |

**TS 6.0 migration notes** (you are starting greenfield, so these are mostly free):
- `strict` now defaults to **true** — desirable here, matches the no-`any` requirement.
- `target: "es5"` is deprecated; minimum is ES2015. Irrelevant — target `ES2022` for a Chrome-only extension.
- `baseUrl` is deprecated as a module-resolution root. Use `paths` without it.
- `--ts6-migration` exists as a static-analysis flag for porting existing code. Not needed greenfield.

---

## Stack Patterns by Variant

**If the learning goal stays primary (the assumed default):**
- CRXJS + hand-authored `manifest.config.ts`
- Direct `chrome.*` calls, no wrapper library
- Because: you want to hit MV3's real edges — SW lifecycle, `web_accessible_resources`, `run_at` timing, `world: "MAIN"` isolation — not have them papered over.

**If shipping speed becomes primary:**
- WXT `0.21.4`, `wxt zip`, `defineBackground`/`defineContentScript`
- Because: manifest generation, zipping, and browser-launching are all built in; a working skeleton takes minutes.

**If v2's MAIN-world player-response interception lands (per PROJECT.md's roadmap):**
- Stay on CRXJS. `@types/chrome`'s `content_scripts[].world?: "ISOLATED" | "MAIN"` is already typed, and CRXJS's `defineDynamicResource()` exists precisely for the `web_accessible_resources` gymnastics that MAIN-world injection requires.
- Add `@webext-core/messaging@4.0.0` (peer-depends on `@types/chrome`) if MAIN↔ISOLATED↔SW messaging gets beyond two message types. Not before.

**If the Chrome Web Store rejects the extension:**
- No stack change. The zip you already build is the GitHub-release artifact. See 7c.

---

## Confidence Summary

| Claim | Confidence | Basis |
|---|---|---|
| All version numbers in this document | **HIGH** | Live npm registry reads, 2026-08-13 |
| Plasmo is unmaintained | **HIGH** | GitHub `stats/participation`: 0 commits/52wk; last publish 2025-05-17 |
| `webextension-polyfill` is archived | **HIGH** | GitHub API `archived: true`; README deprecation text quoted |
| TS 7 breaks typescript-eslint | **HIGH** | Registry peer-dep `<6.1.0`; corroborated by issue #10940 / #12518 |
| `@types/chrome` > `chrome-types` here | **HIGH** | Read both tarballs; signatures quoted verbatim |
| Playwright incantation | **HIGH** | Playwright docs source (`docs/src/chrome-extensions-js-python.md`), quoted verbatim |
| Chrome flag removals (137/139) | **HIGH** | Chromium PSAs, linked from Playwright docs |
| No off-store CRX on Windows/macOS | **HIGH** | developer.chrome.com, quoted verbatim |
| CRXJS is the right pick over WXT | **MEDIUM** | Genuinely contested; rests on interpreting PROJECT.md's learning goal. Tiebreaker documented. |
| CRXJS content-script CSS/HMR specifics | **MEDIUM** | Read the shipped `.d.ts` and issue tracker; docs site partially inaccessible (several 404s) |
| CWS "key field not allowed" exact string | **MEDIUM** | Community reports, not a Google doc |
| Developer-mode nag behaviour in Chrome 152 | **LOW / UNVERIFIED** | Longstanding behaviour, current wording unconfirmed |
| CWS review outcome for a YouTube ad blocker | **NOT RESEARCHED** | Out of stack scope; PROJECT.md already treats it as a live risk |

---

## Gaps and Open Questions for Later Phases

1. **CRXJS docs site is partially broken.** `/getting-started`, `/guide`, `/docs`, `/guide/content-scripts` all 404; `sitemap.xml` is empty. Only `/guide/installation/*`, `/guide/loading`, `/guide/packaging`, `/guide/test/*`, `/guide/introduction` resolved. Some CRXJS behaviour was inferred from the shipped `.d.ts` rather than prose docs. **Budget an afternoon of empirical spiking in the build-setup phase.**
2. **CRXJS + Vite 8 in anger, on Windows.** Two open Vite-8 issues and a removed Windows CI lint job. Validate `npm run dev` with HMR on a real YouTube page before committing the phase.
3. **`declarativeNetRequest` has no unit-test fake.** The network layer is E2E-only. Decide early whether that is acceptable or whether the dNR layer should be validated by asserting on `chrome.declarativeNetRequest.getMatchedRules()` inside a Playwright `serviceWorker.evaluate()`.
4. **Whether `run_at: "document_start"` is early enough** for the ~300ms detection budget in PROJECT.md, given CRXJS's dev-mode loader shim adds an indirection. Untested. This is a v1 core-value risk, not a stack risk, but the build tool touches it.
5. **`minimum_chrome_version`.** I suggested `"116"` as a conservative dNR-safe floor but did not verify the exact minimum Chrome version for every API this project uses. Pin it deliberately during implementation.

---

## Sources

**Primary (HIGH confidence)**
- npm registry API (`registry.npmjs.org`) — all version numbers, publish dates, peer dependencies, engines; read 2026-08-13
- npm downloads API (`api.npmjs.org/downloads`) — all weekly download figures
- GitHub REST API — `archived` flags, `stats/participation` commit counts, contributor distribution, open issues
- Package tarballs read directly: `@types/chrome@0.2.5`, `chrome-types@0.1.439`, `@crxjs/vite-plugin@2.7.1` — all type signatures quoted from source
- `microsoft/playwright` → `docs/src/chrome-extensions-js-python.md` — extension recipe quoted verbatim
- `mozilla/webextension-polyfill` README — deprecation notice quoted verbatim
- https://developer.chrome.com/docs/extensions/develop/concepts/browser-namespace — Chrome 148/152 namespace rollout
- https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions — Windows/macOS CRX restrictions, quoted verbatim
- https://developer.chrome.com/blog/cws-policy-updates-2026 — Aug 1 2026 policy enforcement
- https://typescript-eslint.io/getting-started/ and `/typed-linting/` — current flat config shape
- https://www.schemastore.org/chrome-manifest.json — MV3 schema verified live
- https://chromiumdash.appspot.com — Chrome Stable 152.0.7977.42
- https://nodejs.org/dist/index.json — Node 24.19.0 LTS

**Secondary (MEDIUM confidence, cross-checked)**
- https://wxt.dev/guide/essentials/config/manifest.html and `/entrypoints.html` — WXT abstraction model
- https://webext-core.aklinker1.io/fake-browser/ — implemented-API coverage, Vitest setup
- https://crxjs.dev/guide/installation/create-crxjs, `/guide/packaging`, `/guide/test/installation`
- Chromium extensions Google Group PSAs — `--load-extension` (Chrome 137), `--disable-extensions-except` (Chrome 139)
- https://developer.chrome.com/docs/extensions/reference/manifest/key — stable extension ID mechanism

**Tertiary (LOW confidence, used only for orientation, not for any load-bearing claim)**
- Framework-comparison blog posts (dev.to, optymized.net, extensionbooster.net). **Note: several of these are stale or wrong** — one claimed "CRXJS development slowed in 2025-2026" while the repo had commits the same day I checked. Registry and GitHub API data overrode them throughout.

---
*Stack research for: Manifest V3 Chrome extension (TypeScript), single-purpose YouTube watch-page ad skipper*
*Researched: 2026-08-13*
