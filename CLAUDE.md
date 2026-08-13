<!-- GSD:project-start source:PROJECT.md -->
## Project

**YT Ad Skipper**

A Manifest V3 Chrome extension, written in TypeScript, that removes advertising from the
YouTube desktop watch page. It is built for its author's daily use first, and published to
the Chrome Web Store second — with a GitHub zip release as the fallback distribution path.

The project has a second, equally real purpose: it is a hands-on vehicle for learning MV3
architecture, TypeScript, and extension build tooling properly. Engineering rigor is
justified here even where a shorter path exists.

**Core Value:** A YouTube video plays start to finish without an ad interrupting it — reliably, on the
watch page, every time.

If everything else fails (store listing, diagnostics, polish), that one thing must work.

### Constraints

- **Tech stack**: TypeScript, Manifest V3, Chrome — MV3 is the learning target and the only
  option for a new Web Store submission
- **Tech stack**: TypeScript pinned to 6.0.x — `typescript-eslint` peer-caps below 6.1, so
  TS 7 disables type-aware linting entirely
- **Tech stack**: no `webRequest` blocking API — removed in MV3; `declarativeNetRequest`
  static rules are the only network layer available
- **Compatibility**: Chrome Web Store policy — no remotely hosted code, minimal justified
  permissions, single purpose, privacy disclosure required for the listing
- **Compatibility**: host permissions limited to `*://*.youtube.com/*` — every extra
  permission is a review liability
- **Architecture**: service worker, not a persistent background page — it sleeps, so no
  state may live in module-scope variables; `chrome.storage.local` is the bus
- **Architecture**: ad-decision logic must be pure from the first commit — retrofitting
  testability into DOM-entangled imperative code means rewriting it
- **Performance**: ad detection must react within roughly 300ms — shorter than the shortest
  unskippable bumper
- **Distribution**: Chrome refuses off-store `.crx` installs on Windows and macOS. The
  fallback is a zip plus Load unpacked, which has no auto-update and suits a technical user
  only
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## Headline Findings (read these first)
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
## Installation
# Scaffold (gives you vanilla-ts with manifest.config.ts already wired)
# --- or, adding to an existing project ---
# Build
# Types
# Unit test
# E2E
# Lint / format
# Package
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
## 2. TypeScript Types for Extension APIs
### Recommendation: **`@types/chrome@0.2.5`**, alone. No polyfill.
| | `@types/chrome@0.2.5` | `chrome-types@0.1.439` |
|---|---|---|
| Source | DefinitelyTyped, hand-curated, 15 contributors | Auto-generated daily from Chromium IDL by Google |
| Published | 2026-07-31 | 2026-08-12 (daily) |
| Weekly downloads | **3,622,754** | 521,026 |
| `storage.get()` signature | `get<T = {[key:string]: unknown}>(...): Promise<T>` | `get(...): Promise<{[name: string]: any}>` |
| `any` occurrences | 28 in 15,166 lines | pervasive; `Rule<C = any, A = any>` |
| Manifest types | **`chrome.runtime.ManifestV3` present** | **absent** (`grep -c ManifestV3` → `0`) |
| Ecosystem alignment | `@wxt-dev/browser` is "based on @types/chrome"; `@webext-core/storage` and `@webext-core/messaging` peer-depend on it | — |
### On `webextension-polyfill`: do not add it
- `mozilla/webextension-polyfill` was **archived** (`archived: true`), final commit 2026-07-30 titled *"Final README update: Chrome supports browser namespace"*.
- Its README: *"Following the adoption of the `browser` namespace by Chrome, this polyfill has served its purpose, and will not receive any further updates."* It also predicts *"in 2027 this library is likely redundant."*
- Last actual release was `0.12.0` on **2024-05-14**. The 1.79M weekly downloads are inertia.
### The `browser` vs `chrome` namespace decision
- **Chrome 148** shipped the `browser` namespace for all extensions except devtools extensions, together with native promise-returning `onMessage` listeners.
- **Chrome 152** extended it to devtools extensions.
- Chrome Stable on the research date is **152.0.7977.42** (released 2026-08-12).
- Chrome's guidance for new extensions: set `"minimum_chrome_version": "148"` and use `browser` unconditionally.
### Typing gotcha: `chrome.storage`
- **You must pass `T` explicitly.** Omitting it gives `Promise<{[k:string]: unknown}>` and every read needs a narrow. The `NoInfer` wrappers deliberately prevent TS from inferring `T` from the `keys` argument.
- **The return type lies about presence.** `get<{enabled: boolean}>('enabled')` types the result as `{enabled: boolean}`, but at runtime `enabled` is `undefined` if it was never written. This is unsound and TypeScript will not warn you.
### Typing gotcha: `chrome.declarativeNetRequest`
## 3. Manifest Typing and Build-Time Validation
### Layer 1 — Author the manifest as typed TypeScript
### Layer 2 — Type the ruleset itself
### Layer 3 — Runtime/build assertion + editor schema
- **Editor:** point VS Code at SchemaStore's `chrome-manifest` schema for any hand-written JSON. Verified live at `https://www.schemastore.org/chrome-manifest.json`; it is JSON Schema draft-07, has explicit `if manifest_version === 3` branches covering `service_worker`, `host_permissions`, `action_v3`, and the `declarativeNetRequest` permissions.
- **Build:** add a ~15-line post-build check in `scripts/verify-dist.mjs` that reads `dist/manifest.json` and asserts the invariants types cannot express: no `key` in the store build, `host_permissions` contains only `*://*.youtube.com/*`, every `rule_resources[].path` exists on disk, and `permissions` has no unjustified entries. This is cheap and it directly protects the store-review risk PROJECT.md flags.
- **Do NOT reach for `web-ext lint`.** `web-ext@10.6.0` is current and maintained, but its linter is `addons-linter` — Firefox's rules. It will emit noise about Chrome-only manifest keys.
## 4. Unit Testing
### Recommendation: **Vitest `4.1.10` + `@webext-core/fake-browser@2.0.1`**
### The `chrome.*` mocking question, settled
| Option | Latest | Last repo push | Weekly DL | Verdict |
|---|---|---|---|---|
| **`@webext-core/fake-browser`** | `2.0.1` (2026-07-26) | 2026-08-08 | 472k | **Use this.** |
| `sinon-chrome` | `3.0.1` (**2019-04-01**) | **2021-07-12** | 29k | **Abandoned. Do not use.** |
| `jest-webextension-mock` | `4.2.0` (2026-06-28) | 2024-06-19 | 20k | Jest-only, thin spies, weak signal. Skip. |
| Hand-rolled `vi.stubGlobal` | — | — | — | Fine as a supplement, not as the base. |
### Coverage gap you will hit
- **Full:** `storage` (all four areas, with events), `tabs`, `windows`
- **Partial:** `runtime` (only `onMessage` auto-fires; other events need manual `.trigger()`), `alarms` (must call `onAlarm.trigger()` yourself)
- **Not implemented:** `declarativeNetRequest`, `scripting`, `action`
### Where the real unit-test value is
## 5. E2E Testing
### Recommendation: **Playwright `1.62.1`**, persistent context, bundled Chromium
### The current correct incantation (verbatim from Playwright's docs source)
### MV3-specific limitations: what is actually true in August 2026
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
### Do NOT use `vitest-environment-web-ext`
## 6. Linting and Formatting
### Recommendation: ESLint `10.8.1` flat config + typescript-eslint `8.67.0`, type-aware
- **`strictTypeChecked` over `recommendedTypeChecked`.** The `no-unsafe-*` family is what actually enforces "no `any`" — `no-explicit-any` alone only catches the keyword, not `any` values flowing in from untyped JSON or `JSON.parse`. This matters because you will be parsing YouTube's DOM.
- **Type-aware linting is slow-ish** but this codebase is a few hundred lines. Non-issue.
- **Optional:** `eslint-plugin-no-unsanitized@4.1.5` (Mozilla). Bans `innerHTML`-style sinks. Relevant if the popup renders anything dynamic — CWS reviewers do look for this, and it is a real XSS class in extensions.
- **Considered and rejected:** `oxlint@1.78.0` and `@biomejs/biome@2.5.8` are both fast and healthy, but neither has typescript-eslint's type-aware rule coverage, which is the entire reason to lint this project. Revisit only if lint speed ever becomes a complaint.
## 7. Packaging and Release
### 7a. Store zip
### 7b. The `key` field trap — this will bite you
### 7c. Self-hosted CRX — the finding that changes the plan
### 7d. CI publishing (optional)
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
- `strict` now defaults to **true** — desirable here, matches the no-`any` requirement.
- `target: "es5"` is deprecated; minimum is ES2015. Irrelevant — target `ES2022` for a Chrome-only extension.
- `baseUrl` is deprecated as a module-resolution root. Use `paths` without it.
- `--ts6-migration` exists as a static-analysis flag for porting existing code. Not needed greenfield.
## Stack Patterns by Variant
- CRXJS + hand-authored `manifest.config.ts`
- Direct `chrome.*` calls, no wrapper library
- Because: you want to hit MV3's real edges — SW lifecycle, `web_accessible_resources`, `run_at` timing, `world: "MAIN"` isolation — not have them papered over.
- WXT `0.21.4`, `wxt zip`, `defineBackground`/`defineContentScript`
- Because: manifest generation, zipping, and browser-launching are all built in; a working skeleton takes minutes.
- Stay on CRXJS. `@types/chrome`'s `content_scripts[].world?: "ISOLATED" | "MAIN"` is already typed, and CRXJS's `defineDynamicResource()` exists precisely for the `web_accessible_resources` gymnastics that MAIN-world injection requires.
- Add `@webext-core/messaging@4.0.0` (peer-depends on `@types/chrome`) if MAIN↔ISOLATED↔SW messaging gets beyond two message types. Not before.
- No stack change. The zip you already build is the GitHub-release artifact. See 7c.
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
## Gaps and Open Questions for Later Phases
## Sources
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
- https://wxt.dev/guide/essentials/config/manifest.html and `/entrypoints.html` — WXT abstraction model
- https://webext-core.aklinker1.io/fake-browser/ — implemented-API coverage, Vitest setup
- https://crxjs.dev/guide/installation/create-crxjs, `/guide/packaging`, `/guide/test/installation`
- Chromium extensions Google Group PSAs — `--load-extension` (Chrome 137), `--disable-extensions-except` (Chrome 139)
- https://developer.chrome.com/docs/extensions/reference/manifest/key — stable extension ID mechanism
- Framework-comparison blog posts (dev.to, optymized.net, extensionbooster.net). **Note: several of these are stale or wrong** — one claimed "CRXJS development slowed in 2025-2026" while the repo had commits the same day I checked. Registry and GitHub API data overrode them throughout.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd:quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd:debug` for investigation and bug fixing
- `/gsd:execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd:profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
