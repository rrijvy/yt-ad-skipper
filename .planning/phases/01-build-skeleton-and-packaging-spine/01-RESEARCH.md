# Phase 1: Build Skeleton and Packaging Spine - Research

**Researched:** 2026-08-14
**Domain:** Manifest V3 Chrome extension build pipeline — CRXJS + Vite + TypeScript, dual-target packaging (local unpacked + Chrome Web Store zip), build-time policy enforcement
**Confidence:** HIGH on stack versions and CRXJS's documented capabilities (verified live against the registry and the official docs site this session); MEDIUM on the dual-build-target orchestration pattern (no canonical example exists — this is a reasoned synthesis from verified primitives); LOW-MEDIUM on Windows-specific dev-server risk (oldest evidence predates the current pinned versions)

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ENG-01 | The project builds from TypeScript sources to a loadable unpacked extension with one command | §Architecture Patterns Pattern 2 (dual-mode build script) + §Code Examples "package.json build pipeline" |
| ENG-02 | The build type-checks under `strict` with no `any` in first-party code | §Architecture Patterns Pattern 4 (solution-style tsconfig split) + carried-forward ESLint `strictTypeChecked` config from `.planning/research/STACK.md` §6 |
| DIST-02 | The store build requests exactly `storage` and `declarativeNetRequest` permissions and one host permission | §Architecture Patterns Pattern 3 (`verify-dist.mjs`) + settled permission set from `.planning/research/PITFALLS.md` |
| DIST-03 | The store build contains no `key` field; the local build has one so the extension ID is stable | §Architecture Patterns Pattern 1 (`defineManifest` mode branching) + Pattern 2 (dual build targets) |
| DIST-07 | `npm run build` produces the store zip and the local unpacked build from the same sources | §Architecture Patterns Pattern 2 (dual-mode build script) |

Criteria 4 and 5 from the phase goal (empty MAIN-world IIFE entry; zero-outbound-network bundle scan) carry no REQ-ID of their own — they are roadmap-level acceptance criteria for this phase, addressed in §Architecture Patterns Patterns 5 and 6.
</phase_requirements>

## Summary

This phase has one genuinely novel implementation problem that neither `.planning/research/STACK.md` nor `PITFALLS.md` fully resolved: **producing two manifests with different content (`key` present vs. absent) from one `npm run build` invocation.** Both prior documents correctly identified that `defineManifest` must be a function of `env.mode`, but neither worked out the build orchestration that makes "one command, two divergent outputs" actually true. This research closes that gap: the answer is **two chained `vite build` invocations under one npm script**, each with a distinct `--mode` and `--outDir`, sharing one `vite.config.ts` and one `manifest.config.ts`. CRXJS's own packaging guide (verified live this session, HTTP 200) only demonstrates a *single*-mode build producing `dist/` + `release/release.zip` together — it does not cover a manifest that must differ between the two outputs, because CRXJS was not designed with that requirement in mind. The two-invocation pattern below is a reasoned synthesis from verified primitives (`defineManifest(env)`, Vite's documented `--mode`/`--outDir` CLI flags), not a documented CRXJS recipe — treat it as the phase's design decision, not settled fact.

The second major finding corrects a specific claim in `.planning/research/ARCHITECTURE.md`/`STACK.md`: those documents assumed the MAIN-world IIFE entry (phase-goal criterion 4) would need to be built as a **separate process outside CRXJS** (`vite build --watch` in library mode, feeding the output into `web_accessible_resources`) because CRXJS's dynamic-import-based loader calls `chrome.runtime.getURL`, which is undefined in the MAIN world (GitHub issue #695). That assumption is now **out of date**. CRXJS's live docs (`crxjs.dev/concepts/content/`, verified verbatim this session) show first-class, in-plugin support for exactly this case: name the file `*.iife.ts` (or list it in `contentScripts.standaloneFiles`), and CRXJS emits it as a standalone, dependency-inlined bundle with no dynamic import — Chrome runs the file directly, and it works declared inline in `manifest.config.ts`'s `content_scripts` array with `world: 'MAIN'`. This is a strictly simpler, better-supported path than the workaround the prior research proposed, and it should replace that recommendation in the plan.

Everything else in this phase — the permission set, the `key`-field CWS trap, the zero-`.crx`-artifact decision, TypeScript/ESLint/Vite pinning — was already settled with HIGH confidence in `.planning/research/STACK.md` and `PITFALLS.md`. This document does not re-litigate those; it restates them briefly for traceability and spends its budget on the mechanics those documents flagged as open: `verify-dist.mjs`'s concrete shape, the permission-usage lint (confirmed hand-rolled — no tool exists), the zero-network bundle scan (confirmed hand-rolled, with false-positive/negative edges enumerated), and the Windows/Vite-8 dev-server risk (re-checked against current GitHub issues; the STACK.md-era risk is largely stale, but one live risk was found that is specific to how CRXJS entries are declared).

**Primary recommendation:** Build `manifest.config.ts` as a single `defineManifest(async (env) => ...)` source of truth, branch the `key` field and any dev-only manifest keys on `env.mode`, and drive both output targets from one `npm run build` npm script that chains `vite build --mode local --outDir dist/local` and `vite build --mode store --outDir dist/store` (the latter with the zip plugin active), followed by `scripts/verify-dist.mjs`. Declare the empty MAIN-world entry as `src/mainworld/interceptor.iife.ts` directly in the manifest's `content_scripts` array — no separate build process needed.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Manifest generation (permissions, entrypoints, `key`) | Build tooling (Vite/CRXJS, build-time) | — | Manifest is generated artifact, not hand-authored JSON — CRXJS reads `manifest.config.ts` as source of truth |
| TypeScript type-checking / strictness enforcement | Build tooling (`tsc`, ESLint, build-time) | — | Gate belongs at compile time, not runtime; retrofitting is the documented risk this phase exists to prevent |
| Store-zip vs. local-unpacked divergence (`key` field) | Build tooling (Vite build modes, build-time) | — | Both artifacts are static outputs of the build step; no runtime code decides this |
| MAIN-world IIFE entry (empty in this phase) | Browser / Client (page's own JS realm, `world: "MAIN"`) | Build tooling (CRXJS `.iife` bundling) | Executes inside the host page's JS context, isolated from `chrome.*`; CRXJS only owns how it's *built*, not where it runs |
| Zero-outbound-network invariant | Build tooling (post-build static scan) | — | Must be provable from the shipped artifact, not from source — a build-time gate is the only place this is checkable before Chrome Web Store review sees it |
| Permission-usage cross-check (declared vs. actually used) | Build tooling (custom script, build-time) | — | No runtime component; purely a static analysis of the bundle against the manifest |
| DNR ruleset structure (rule files exist, IDs valid) | Build tooling (`verify-dist.mjs`) | Database / Storage (declarative rules loaded by Chrome's network stack at runtime) | This phase only proves the *files* are well-formed and present; rule *semantics* (Phase 6/7 concern) are out of scope here |

## Standard Stack

Versions below were re-verified against the live npm registry on 2026-08-14 (one day after `STACK.md`'s 2026-08-13 research date) — **zero drift found**; every pin in `.planning/research/STACK.md` is still current. Full rationale for each choice lives in `STACK.md` §1–7; restated here only for the planner's convenience.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| TypeScript | `6.0.3` [VERIFIED: npm registry] | Language + type checking | `typescript-eslint@8.67.0` peer-caps `typescript` at `<6.1.0` — confirmed via `npm view typescript-eslint peerDependencies` this session: `{ typescript: '>=4.8.4 <6.1.0' }`. Do not use 7.0.2 (no stable programmatic API; typescript-eslint closed TS7 support as not-planned). See `STACK.md` §"What NOT to Use". |
| Vite | `8.2.1` [VERIFIED: npm registry] | Bundler + dev server | Pin exactly. `@crxjs/vite-plugin` peer-allows `^3‖^4‖^5‖^6‖^7‖^8`, confirmed current. |
| `@crxjs/vite-plugin` | `2.7.1` [VERIFIED: npm registry] | MV3 build orchestration, manifest generation | Re-verified `npm view @crxjs/vite-plugin version` → `2.7.1`, matches STACK.md. |
| `@types/chrome` | `0.2.5` [VERIFIED: npm registry] | `chrome.*` API types | Re-verified. Not needed on the MAIN-world entry's tsconfig — see Pattern 4. |
| Node.js | `24.12.0` (locally installed) [VERIFIED: `node --version` this session] | Toolchain runtime | Satisfies Vite 8's `^20.19.0 \|\| >=22.12.0` and ESLint 10's `^20.19.0 \|\| ^22.13.0 \|\| >=24`. STACK.md recommended `24.19.0` LTS; the installed `24.12.0` is a slightly older point release on the same major but still clears every floor — no upgrade required for this phase. |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `vite-plugin-zip-pack` | `1.2.4` [VERIFIED: npm registry] | Zips the store build's `dist/store/` into `release/*.zip` | Wired only into the `store`-mode Vite config branch (see Pattern 2) — do not zip the local build. |
| ESLint | `10.8.1` [VERIFIED: npm registry] | Linting, flat config only | |
| `typescript-eslint` | `8.67.0` [VERIFIED: npm registry] | TS rules + parser, `strictTypeChecked` | Peer: `eslint ^8.57.0‖^9.0.0‖^10.0.0`, `typescript >=4.8.4 <6.1.0` — re-confirmed this session. |
| `@eslint/js` | `10.0.1` [VERIFIED: npm registry] | Core recommended ruleset | |
| Prettier | `3.9.6` [VERIFIED: npm registry] | Formatting | |
| `eslint-config-prettier` | `10.1.8` [VERIFIED: npm registry] | Disables conflicting rules | |
| `globals` | `17.11.0` [VERIFIED: npm registry] | `globals.browser`/`globals.webextensions` for flat config | |

### Alternatives Considered
See `STACK.md` §"Alternatives Considered" — not re-litigated here. The one call this phase touches directly: `vite-plugin-zip-pack` vs. a hand-rolled `archiver@8.0.0` script. Recommendation unchanged (`vite-plugin-zip-pack`, it is what CRXJS's own packaging guide demonstrates), but see Pattern 2 for why the guide's demo must be extended, not used verbatim.

**Installation:**
```bash
npm init -y
npm i -D typescript@6.0.3 vite@8.2.1 @crxjs/vite-plugin@2.7.1 @types/chrome@0.2.5
npm i -D vite-plugin-zip-pack@1.2.4
npm i -D eslint@10.8.1 @eslint/js@10.0.1 typescript-eslint@8.67.0 \
         prettier@3.9.6 eslint-config-prettier@10.1.8 globals@17.11.0
npm i -D vitest@4.1.10
```

**Version verification performed this session (2026-08-14):**
```
npm view @crxjs/vite-plugin version   -> 2.7.1
npm view vite version                 -> 8.2.1
npm view typescript@6 version         -> 6.0.3 (latest 6.x)
npm view vite-plugin-zip-pack version -> 1.2.4
npm view eslint version               -> 10.8.1
npm view typescript-eslint version    -> 8.67.0
npm view typescript-eslint peerDependencies -> { eslint: '^8.57.0||^9.0.0||^10.0.0', typescript: '>=4.8.4 <6.1.0' }
npm view @types/chrome version        -> 0.2.5
npm view vitest version               -> 4.1.10
```
No drift from `STACK.md`'s 2026-08-13 figures — the stack is stable enough to plan against directly.

## Package Legitimacy Audit

Ran `gsd_run query package-legitimacy check --ecosystem npm` against every package this phase installs.

| Package | Registry | Published | Weekly Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----------|-------------------|-------------|---------|-------------|
| `typescript` | npm | 2026-07-08 | 260,311,793 | github.com/microsoft/TypeScript | OK | Approved |
| `vite` | npm | 2026-08-06 | 164,321,250 | github.com/vitejs/vite | **SUS** (`too-new`) | Approved — see note below |
| `@crxjs/vite-plugin` | npm | 2026-07-01 | 413,189 | github.com/crxjs/chrome-extension-tools | OK | Approved |
| `@types/chrome` | npm | 2026-07-31 | 3,622,754 | github.com/DefinitelyTyped/DefinitelyTyped | **SUS** (`too-new`) | Approved — see note below |
| `eslint` | npm | 2026-08-07 | 156,253,918 | github.com/eslint/eslint | **SUS** (`too-new`) | Approved — see note below |
| `typescript-eslint` | npm | 2026-08-10 | 87,929,172 | github.com/typescript-eslint/typescript-eslint | **SUS** (`too-new`) | Approved — see note below |
| `@eslint/js` | npm | 2026-02-06 | 138,202,805 | github.com/eslint/eslint | OK | Approved |
| `prettier` | npm | 2026-07-21 | 128,960,127 | github.com/prettier/prettier | **SUS** (`too-new`) | Approved — see note below |
| `eslint-config-prettier` | npm | 2025-07-18 | 64,610,602 | github.com/prettier/eslint-config-prettier | OK | Approved |
| `globals` | npm | 2026-08-12 | 262,605,501 | github.com/sindresorhus/globals | **SUS** (`too-new`) | Approved — see note below |
| `vite-plugin-zip-pack` | npm | 2024-08-13 | 37,979 | github.com/7th-Cyborg/vite-plugin-zip-pack | OK | Approved |

**Note on the six `SUS`/`too-new` verdicts:** the legitimacy seam's only trigger reason for all six is `too-new` — the *specific version string currently on the registry* was published recently. This is expected and benign for `typescript`, `vite`, `eslint`, `typescript-eslint`, `prettier`, and `globals`: these are among the most-downloaded packages in the npm registry (37M–260M weekly downloads each), all resolve to their well-known official GitHub organizations, none carry a `postinstall` script, and none are `deprecated`. A brand-new *version* of an actively-maintained, extremely high-traffic project is exactly what "actively maintained" looks like — it is not the slopsquatting/hallucination signature the gate exists to catch (a genuinely suspicious package pairs `too-new` with *low* downloads and an unfamiliar or absent repo, which none of these do). Per protocol these are kept and tagged `[SUS]` rather than silently upgraded to `[OK]`; the planner should still insert a lightweight `checkpoint:human-verify` before the first `npm install` as the rule requires, but should not expect any real risk to surface there.

**Postinstall script check (Node.js phase):**
```
npm view @crxjs/vite-plugin scripts.postinstall   -> (empty — none)
npm view vite-plugin-zip-pack scripts.postinstall -> (empty — none)
npm view vite-plugin-zip-pack dependencies         -> { jszip: '^3.10.1' }
```
No suspicious `postinstall` hooks found on any package this phase installs.

**Packages removed due to `[SLOP]` verdict:** none.
**Packages flagged as suspicious `[SUS]`:** `vite`, `@types/chrome`, `eslint`, `typescript-eslint`, `prettier`, `globals` — all `too-new` on an otherwise clean, extremely high-download, correctly-sourced package. Planner should add one `checkpoint:human-verify` before the first `npm install` covering the whole dependency list, not six separate checkpoints.

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────┐
│  src/                        │
│  ├── manifest.config.ts      │  (defineManifest, fn of env.mode)
│  ├── background/index.ts     │  (empty SW stub, not wired to logic yet)
│  ├── content/index.ts        │  (ISOLATED world, empty stub)
│  ├── mainworld/               │
│  │   └── interceptor.iife.ts │  (MAIN world, empty stub, .iife naming)
│  ├── popup/index.html         │
│  └── rules/ads.ts → ads.json  │  (typed TS emits JSON at build time)
└──────────────┬────────────────┘
               │  npm run build
               ▼
   ┌───────────────────────────────────────────┐
   │  package.json "build" script (ONE command) │
   │   1. vite build --mode local --outDir      │
   │      dist/local   (manifest: key PRESENT)  │
   │   2. vite build --mode store --outDir      │
   │      dist/store   (manifest: key ABSENT,   │
   │      zip plugin active)                    │
   │   3. node scripts/verify-dist.mjs          │
   │      (gates both outputs; exits non-zero   │
   │      on violation)                          │
   └──────┬───────────────────────┬─────────────┘
          ▼                       ▼
  dist/local/                dist/store/ + release/*.zip
  (Load unpacked;             (Chrome Web Store upload;
   stable ID via key)          no key field)
          │                       │
          ▼                       ▼
   chrome://extensions      CWS developer dashboard
   → "Load unpacked"         → upload zip
```

A reader tracing ENG-01/DIST-07: source in `src/` → one `npm run build` invocation → two Vite builds sharing config but diverging on `mode` → `verify-dist.mjs` gate → two distinct, loadable artifacts. Tracing criterion 4: `mainworld/interceptor.iife.ts` is a manifest-declared `content_scripts[].world: 'MAIN'` entry, bundled by the *same* CRXJS instance as everything else — no separate pipeline.

### Recommended Project Structure
```
yt-ad-skipper/
├── src/
│   ├── manifest.config.ts       # defineManifest(async (env) => ...) — single source of truth
│   ├── background/
│   │   └── index.ts             # empty service worker stub, type: module
│   ├── content/
│   │   └── index.ts             # empty ISOLATED-world content script stub
│   ├── mainworld/
│   │   └── interceptor.iife.ts  # empty MAIN-world stub; .iife naming is load-bearing
│   ├── popup/
│   │   ├── index.html
│   │   └── index.ts
│   └── rules/
│       └── ads.ts               # typed chrome.declarativeNetRequest.Rule[] source
├── scripts/
│   ├── verify-dist.mjs          # manifest + DNR-path assertions, gates the build
│   ├── scan-network.mjs         # zero-outbound-network bundle scan
│   └── lint-permissions.mjs     # declared-permissions vs. used-chrome-APIs cross-check
├── tests/
│   └── build/
│       ├── verify-dist.test.ts     # wraps verify-dist assertions for `npm test`
│       ├── scan-network.test.ts
│       └── lint-permissions.test.ts
├── tsconfig.json                 # solution-style root: references only
├── tsconfig.app.json             # ISOLATED-world + SW + popup; includes @types/chrome
├── tsconfig.mainworld.json       # MAIN-world entry only; excludes @types/chrome
├── vite.config.ts                # single config, mode-branched (Pattern 2)
├── eslint.config.mjs
└── package.json
```

### Pattern 1: `defineManifest` mode branching for the `key`-field trap
**What:** `manifest.config.ts` exports `defineManifest(async (env) => ({ ... }))`, and every dev-only key (`key`, any relaxed CSP) is conditioned on `env.mode`.
**When to use:** Always, from the first commit of this phase — retrofitting a static manifest object into a mode-aware function later touches every field.
**Example:**
```ts
// src/manifest.config.ts
// Source: crxjs.dev official docs example, adapted — [CITED: crxjs.dev/concepts/content/ + STACK.md §3]
import { defineManifest } from '@crxjs/vite-plugin';
import pkg from '../package.json';

// Generate once locally (e.g. `openssl genrsa 2048 | openssl rsa -pubout`
// base64'd per Chrome's `key` field docs) and commit only the PUBLIC key.
const DEV_PUBLIC_KEY = process.env.CRX_DEV_PUBLIC_KEY ?? '';

export default defineManifest(async (env) => ({
  manifest_version: 3,
  name: 'YT Ad Skipper',
  version: pkg.version,
  minimum_chrome_version: '111', // floor for content_scripts[].world: "MAIN", carried from ARCHITECTURE.md (MDN BCD, HIGH)
  permissions: ['storage', 'declarativeNetRequest'],
  host_permissions: ['*://*.youtube.com/*'],
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  content_scripts: [
    {
      matches: ['*://www.youtube.com/watch*'],
      js: ['src/content/index.ts'],
      run_at: 'document_start',
      all_frames: false,
    },
    {
      // Empty in this phase — proven here per SUMMARY.md's "prove it empty" decision.
      matches: ['*://www.youtube.com/watch*'],
      js: ['src/mainworld/interceptor.iife.ts'],
      run_at: 'document_start',
      world: 'MAIN',
    },
  ],
  action: { default_popup: 'src/popup/index.html' },
  declarative_net_request: {
    rule_resources: [{ id: 'ads', enabled: true, path: 'src/rules/ads.json' }],
  },
  ...(env.mode === 'local' && DEV_PUBLIC_KEY ? { key: DEV_PUBLIC_KEY } : {}),
}));
```
`env.mode` here is Vite's mode, set by `--mode local` / `--mode store` on the CLI (Pattern 2) — this is the exact mechanism `defineManifest`'s own docs example uses for `env.mode === 'staging'` branching [CITED: crxjs.dev, official example — `export default defineManifest(async (env) => ({ name: env.mode === 'staging' ? '[INTERNAL] ...' : '...' }))`].

### Pattern 2: One `npm run build`, two `vite build` invocations, two output directories
**What:** The store build and the local build are **not** producible from a single `vite build` call, because they must contain a different manifest (`key` present vs. absent). CRXJS's own packaging guide only demonstrates one `vite build` producing `dist/` + `release/release.zip` *together*, with **identical** manifest content in both — that pattern is insufficient for DIST-03. The fix: chain two `vite build` invocations, each with a distinct `--mode` (read by `defineManifest`, Pattern 1) and a distinct `--outDir` (both are documented Vite CLI flags — `--mode` per `vite build --mode staging` in Vite's own env-and-mode guide; `--outDir` per Vite's build-options CLI reference), under one npm script so `npm run build` remains the single command DIST-07 requires.
**When to use:** This phase, and every subsequent phase that runs a full build.
**Confidence:** [ASSUMED — this is a reasoned design built from two independently-verified primitives (`defineManifest(env)` and Vite's `--mode`/`--outDir` flags), not a documented end-to-end recipe. No canonical "dual manifest content, one command" example was found anywhere in CRXJS's docs, issue tracker, or general web search this session.] Flag this as the one design decision in this phase most worth a second pair of eyes before locking.
**Example:**
```jsonc
// package.json (excerpt)
{
  "scripts": {
    "build:local": "vite build --mode local --outDir dist/local",
    "build:store": "vite build --mode store --outDir dist/store --emptyOutDir",
    "build": "npm run build:local && npm run build:store && node scripts/verify-dist.mjs",
    "verify": "node scripts/verify-dist.mjs && node scripts/scan-network.mjs && node scripts/lint-permissions.mjs"
  }
}
```
```ts
// vite.config.ts — Source: pattern synthesized from CRXJS's official packaging
// guide (crxjs.dev/guide/packaging, verified live this session — single-mode
// example only) extended with mode-conditional zip plugin. [ASSUMED synthesis]
import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import zip from 'vite-plugin-zip-pack';
import manifest from './src/manifest.config';
import pkg from './package.json';

export default defineConfig(({ mode }) => ({
  plugins: [
    crx({ manifest }),
    // Zip only the store build. Zipping dist/local would ship the `key`
    // field to a place a human might upload it by mistake — don't produce
    // a zip that could plausibly be confused with the store artifact.
    ...(mode === 'store'
      ? [zip({ outDir: 'release', outFileName: `yt-ad-skipper-${pkg.version}.zip` })]
      : []),
  ],
  build: {
    sourcemap: mode !== 'store', // no sourcemaps in the artifact reviewers/users receive
  },
  server: {
    cors: { origin: [/chrome-extension:\/\//] }, // required for CRXJS HMR — from official packaging guide
  },
}));
```
CWS rejects the `key` field on a brand-new extension's *first* upload (`STACK.md`/`PITFALLS.md`, MEDIUM confidence on the exact rejection string, HIGH on "omit from store builds is the safe default"). This pattern makes that omission structural rather than a discipline, which is the point of this whole phase.

### Pattern 3: `scripts/verify-dist.mjs` — the manifest assertion gate
**What:** A plain Node script (no test framework needed to *run* it, though Pattern 6 wraps it for `npm test` visibility) that reads the built `manifest.json` from each output directory and throws on any violation.
**When to use:** Runs as the last step of `npm run build`, and again standalone via `npm run verify`.
**Confidence:** [ASSUMED — no dedicated tool exists for this; hand-rolling is the confirmed, only path. Web search this session found no CI action, ESLint plugin, or npm package that performs this exact check.]
**Example:**
```js
// scripts/verify-dist.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const EXPECTED_PERMISSIONS = ['storage', 'declarativeNetRequest'];
const EXPECTED_HOST_PERMISSIONS = ['*://*.youtube.com/*'];

function verify(distDir, { expectKey }) {
  const manifestPath = join(distDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const errors = [];

  const hasKey = 'key' in manifest;
  if (expectKey && !hasKey) errors.push(`${distDir}: expected 'key' field, none found`);
  if (!expectKey && hasKey) errors.push(`${distDir}: 'key' field present in store build — CWS rejects this on first upload`);

  const perms = [...(manifest.permissions ?? [])].sort();
  if (JSON.stringify(perms) !== JSON.stringify([...EXPECTED_PERMISSIONS].sort())) {
    errors.push(`${distDir}: permissions ${JSON.stringify(perms)} !== expected ${JSON.stringify(EXPECTED_PERMISSIONS)}`);
  }

  const hostPerms = [...(manifest.host_permissions ?? [])].sort();
  if (JSON.stringify(hostPerms) !== JSON.stringify([...EXPECTED_HOST_PERMISSIONS].sort())) {
    errors.push(`${distDir}: host_permissions ${JSON.stringify(hostPerms)} !== expected ${JSON.stringify(EXPECTED_HOST_PERMISSIONS)}`);
  }

  const ruleResources = manifest.declarative_net_request?.rule_resources ?? [];
  for (const rule of ruleResources) {
    const rulePath = join(distDir, rule.path);
    if (!existsSync(rulePath)) errors.push(`${distDir}: rule_resources path '${rule.path}' does not exist in build output`);
  }

  return errors;
}

const errors = [
  ...verify('dist/local', { expectKey: true }),
  ...verify('dist/store', { expectKey: false }),
];

if (errors.length > 0) {
  console.error('verify-dist FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log('verify-dist OK');
```

### Pattern 4: Solution-style tsconfig split — MAIN-world entry excludes `@types/chrome`
**What:** A root `tsconfig.json` with no source files of its own, only `references`, plus two leaf configs: `tsconfig.app.json` (everything with `chrome.*` access — SW, ISOLATED content script, popup) and `tsconfig.mainworld.json` (the MAIN-world entry only, which structurally cannot call `chrome.*` — see `ARCHITECTURE.md`'s finding that this should be a build-time error, not a runtime surprise).
**When to use:** From day one — this phase's only MAIN-world file is an empty stub, but the tsconfig boundary must exist before any code is added, or a stray `chrome.storage.local.get()` in that file silently type-checks against the wrong globals if `@types/chrome`'s ambient declaration leaks in globally.
**Confidence:** [CITED: typescript-eslint official monorepo troubleshooting doc, `docs/troubleshooting/typed-linting/Monorepos.mdx`] for the ESLint-side glob-array mechanism; the tsconfig `references`/`exclude` split itself is standard, well-documented TypeScript project-references usage [ASSUMED — general TS knowledge, not fetched fresh this session, but not a contested claim].
**Example:**
```jsonc
// tsconfig.json — root, no files, references only
{
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.mainworld.json" }]
}
```
```jsonc
// tsconfig.app.json — everything with chrome.* access
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "types": ["chrome"],
    "composite": true,
    "outDir": "./dist-types/app"
  },
  "include": ["src/background/**/*.ts", "src/content/**/*.ts", "src/popup/**/*.ts", "src/rules/**/*.ts", "src/manifest.config.ts"]
}
```
```jsonc
// tsconfig.mainworld.json — MAIN-world entry only, NO @types/chrome
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "types": [],
    "composite": true,
    "outDir": "./dist-types/mainworld"
  },
  "include": ["src/mainworld/**/*.ts"]
}
```
```js
// eslint.config.mjs (excerpt) — Source: [CITED: typescript-eslint monorepo
// troubleshooting doc, official glob-array pattern for parserOptions.project]
languageOptions: {
  parserOptions: {
    projectService: true,
    project: ['./tsconfig.app.json', './tsconfig.mainworld.json'],
  },
},
```
With `types: []` and no `@types/chrome` reference in `tsconfig.mainworld.json`, a `chrome.storage.local.get()` call accidentally written in `src/mainworld/interceptor.iife.ts` fails `tsc --noEmit` with "Cannot find name 'chrome'" — a build error, not a `chrome is not defined` thrown at runtime inside a page whose console the extension developer doesn't normally have open. This is exactly the guarantee `ARCHITECTURE.md` called for, and it is now a concretely specified tsconfig shape rather than a stated intent.

### Pattern 5: The MAIN-world empty entry, bundled as a self-contained IIFE
**What:** `src/mainworld/interceptor.iife.ts` — an empty (or near-empty, e.g. a single no-op statement) file, named with the `.iife` marker CRXJS recognizes, declared directly in `manifest.config.ts`'s `content_scripts` array with `world: 'MAIN'`.
**When to use:** This phase, to prove the bundling constraint six phases before v2 needs it (per `STATE.md`'s locked decision).
**This corrects prior research.** `STACK.md`/`ARCHITECTURE.md` (2026-08-13) assumed CRXJS's dynamic-import-based content-script loader is fundamentally incompatible with the MAIN world (citing GitHub issue #695: the loader calls `chrome.runtime.getURL`, undefined in MAIN world) and recommended building this entry as an **out-of-band Vite library-mode process**, feeding its output into `web_accessible_resources` manually. **This is no longer necessary.** CRXJS's live official docs (`crxjs.dev/concepts/content/`, fetched and verified verbatim this session, HTTP 200) now document first-class, in-plugin handling of exactly this case:

> [CITED: crxjs.dev/concepts/content/, verbatim] *"CRXJS normally runs content scripts through an async loader. That loader enables Vite HMR and regular ESM imports, but it can be too late for `document_start` scripts that must patch host page APIs before page code runs. Use an IIFE content script for timing-sensitive work like intercepting `fetch`, `XMLHttpRequest`, DOM events, or globals in the main world. CRXJS emits the script as a standalone bundle with its imports inlined, and Chrome runs that file directly."* ... *"Add `.iife` before the source extension. This works for `.iife.ts`, `.iife.tsx`, `.iife.js`, and `.iife.jsx`."*

The docs' own example is this project's exact shape:
```ts
// manifest.config.ts (excerpt) — Source: [CITED: crxjs.dev/concepts/content/, verbatim example]
content_scripts: [{
  js: ['src/content/interceptor.iife.ts'],
  matches: ['https://example.com/*'],
  run_at: 'document_start',
  world: 'MAIN',
}],
```
```ts
// src/mainworld/interceptor.iife.ts — this phase's deliverable, deliberately empty
export {}; // present only to make this a module for tooling purposes; no runtime behavior yet
```
**Verification, not just trust in config:** after `npm run build`, inspect `dist/local/` (or `dist/store/`) for the emitted file and confirm two things by reading the output, not by assuming: (1) it contains no `import`/`export` statement referencing another chunk, and (2) no other file in the build tree that isn't itself a content script's own asset imports from it. A one-line check in `verify-dist.mjs` or a dedicated assertion — grep the emitted MAIN-world file for `import ` / `export {` tokens referencing a relative path — closes the loop between "the config says IIFE" and "the artifact is actually IIFE." CRXJS's docs state the mechanism produces a standalone bundle; this project's own build-time assertion is what makes that a *proven* invariant rather than an assumed one, consistent with this phase's stated goal ("proven while it is still deliberately empty").
**Known limitation, carried forward honestly:** [CITED: crxjs.dev/concepts/content/] *"IIFE content scripts do not receive in-place Vite HMR. During development CRXJS rebuilds the standalone file, but the updated script only runs after the host page reloads or navigates again."* This is a minor dev-loop cost, not a correctness risk, and is worth noting in the plan so nobody spends time debugging "HMR isn't updating this one file" as if it were a bug.
**Do NOT** manually add this file to `vite.config.ts`'s `build.rollupOptions.input`. A live, still-open CRXJS issue (#865, filed against `2.0.0-beta.23`/Vite 5.1.2, closed "not planned", re-checked this session) documents that extra manually-declared `rollupOptions.input` entries alongside the CRXJS plugin break `vite`'s dev server specifically — TypeScript gets parsed as plain JavaScript and the dev server throws, while `vite build` still works. The fix is exactly what Pattern 5 already does: let CRXJS discover the entry from the manifest's `content_scripts` array rather than hand-declaring it as a Rollup input. [CITED: github.com/crxjs/chrome-extension-tools/issues/865 — confidence LOW on continued relevance to 2.7.1/Vite 8 specifically, since the report predates both, but the mechanism described (manual `rollupOptions.input` fighting CRXJS's own entry discovery) is architecturally still true and costs nothing to simply avoid.]

### Pattern 6: `scripts/scan-network.mjs` — the zero-outbound-network gate
**What:** A static scan of every file under both `dist/local/` and `dist/store/` for the literal tokens `fetch(`, `XMLHttpRequest`, `sendBeacon`, and `new WebSocket(`.
**When to use:** Runs as part of `npm run verify` (Pattern 3's sibling), gating the build. This invariant is what makes DIST-05's privacy disclosure (Phase 5) trivially defensible — `PITFALLS.md` calls it out explicitly and requires it be set here, not retrofitted.
**Confidence:** [ASSUMED — no dedicated extension-bundle network-call scanner tool exists; this is confirmed hand-rolled territory this session via web search, consistent with `PITFALLS.md`'s original recommendation.]
**False-positive / false-negative edges, stated honestly:**
- **False positive:** a comment or an error-message string containing the word "fetch" (e.g. `"failed to fetch selector"`) will trip a naive substring grep. Mitigate by scanning for the token followed by `(` (`fetch(`) to catch call sites specifically, and by keeping an explicit allowlist file for any confirmed-safe string match, reviewed by a human on each addition.
- **False negative — the more dangerous direction:** minification does not rename global identifiers like `fetch`, `XMLHttpRequest`, or `WebSocket` (they are resolved against the global scope, so a minifier cannot safely rename them), so a plain substring scan of minified output is *not* defeated by minification in the common case. It **is** defeated by deliberately obfuscated access such as `window['fe' + 'tch']` or `globalThis['Web' + 'Socket']` — this project has no reason to write code that looks like that, so treat any occurrence of bracket-notation dynamic property access on `window`/`globalThis`/`self` in first-party code as its own lint-time red flag (a `no-restricted-syntax` ESLint rule banning computed member access on those three globals is cheap insurance here).
- **Vendored/transitive dependencies:** none of this phase's dependencies ship runtime code into the extension bundle (`vite-plugin-zip-pack` and its `jszip` dependency run at build time only, never bundled into `dist/`; `@types/chrome` is types-only). If a future phase adds a runtime dependency, the scan must run against the *final* bundle (post-tree-shaking), not against `node_modules` source, so dead code eliminated by Rollup does not produce false alarms.
- **Sourcemaps:** disable sourcemaps in the `store` build (Pattern 2 already does this via `build.sourcemap: mode !== 'store'`) — a sourcemap can embed original source text that references `fetch` even where the compiled output does not, and would otherwise need its own scan pass.

### Pattern 7: `scripts/lint-permissions.mjs` — declared permissions vs. actual usage
**What:** A script that greps the built bundle for `chrome.<namespace>.` call sites and asserts every manifest `permissions` entry has at least one corresponding call site, and — the direction that actually matters for this project — that no `chrome.*` call site exists whose namespace isn't declared.
**When to use:** Part of `npm run verify`.
**Confidence:** [ASSUMED — confirmed via web search this session that no ESLint rule, plugin, or standalone tool performs this cross-reference. `eslint-plugin-security` and `webext-permissions` (an npm package for *displaying* permission names, not linting) were checked and do not cover this case.]
**Why hand-roll rather than skip:** `PITFALLS.md` names this as the single most preventable review-rejection cause (Purple Potassium, excessive permissions). Given the tool doesn't exist off-the-shelf, and given this phase already builds `verify-dist.mjs` and `scan-network.mjs` on the same "grep the artifact" model, this is a small marginal addition, not a new pattern to learn.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| MAIN-world script bundling | A separate out-of-band Vite library-mode build process feeding `web_accessible_resources` manually | CRXJS's built-in `.iife.ts` / `standaloneFiles` handling (Pattern 5) | Now first-class and documented; the workaround was only ever necessary because the prior research (correctly, at the time) read GitHub issue #695 as unresolved |
| Chrome-manifest schema validation | A hand-rolled JSON Schema validator | SchemaStore's `chrome-manifest` schema (`schemastore.org/chrome-manifest.json`) wired into the editor, per `STACK.md` §3 Layer 3 | Already verified live by prior research; catches structural manifest errors before `verify-dist.mjs` even needs to run |
| Manifest linting for policy compliance | `web-ext lint` | Nothing off-the-shelf — the custom `verify-dist.mjs`/`scan-network.mjs`/`lint-permissions.mjs` trio | `web-ext lint` is Firefox's `addons-linter` and will flag valid Chrome-only manifest keys as errors, per `STACK.md`'s explicit warning |
| Zip packaging | A hand-rolled `archiver`/`jszip` script | `vite-plugin-zip-pack` (mode-gated per Pattern 2) | It's what CRXJS's own packaging guide demonstrates; swapping to hand-rolled buys nothing for the extra maintenance |

**Key insight:** every "don't hand-roll" in this phase except zip packaging turns out, on closer investigation, to have **no real off-the-shelf option at all** for the extension-specific checks (permission-usage cross-reference, zero-network scan, manifest invariant assertions). The correct instruction to the planner is not "use library X" for those three — it is "write these three small, single-purpose Node scripts, and do not spend time searching for a library that doesn't exist." That absence-of-a-tool finding is itself the research result for those three items.

## Common Pitfalls

### Pitfall 1: Zipping `dist/local/` by mistake, or zipping before the `key`-stripping build runs
**What goes wrong:** A store submission accidentally contains the `key` field because the zip step ran against the wrong output directory, or ran before `defineManifest`'s mode branch had resolved.
**Why it happens:** With two build invocations sharing one `vite.config.ts`, it's easy to wire the `zip` plugin without gating it on `mode === 'store'`, or to point `outFileName`/`outDir` at the wrong directory during a later edit.
**How to avoid:** Pattern 2's `zip` plugin registration is conditioned on `mode === 'store'` specifically so there is no `zip` plugin instance present during the `local` build at all — not just an `if` that decides whether to emit, but the plugin literally isn't in the plugin array for that mode. `verify-dist.mjs` (Pattern 3) is the second, independent gate: it fails the whole `npm run build` if `dist/store/manifest.json` contains `key`.
**Warning signs:** `release/*.zip` exists after a `local`-only build; the zip file's `manifest.json` (open it, it's a real zip) contains a `key` field.

### Pitfall 2: Extra `rollupOptions.input` entries silently breaking `npm run dev`
**What goes wrong:** A future phase needs another build entry and someone adds it via `vite.config.ts`'s `build.rollupOptions.input` instead of the manifest's `content_scripts`/`background`/`action` fields. `vite build` keeps working; `vite dev` (or `npm run dev`) starts throwing TypeScript-parsed-as-JavaScript errors.
**Why it happens:** GitHub issue #865 (Pattern 5) — CRXJS's own entry-discovery mechanism and hand-declared `rollupOptions.input` entries conflict specifically in dev-server mode, not in production builds, which makes it easy to not notice until someone runs `npm run dev`.
**How to avoid:** Every build entry in this project goes through `manifest.config.ts` — the SW via `background.service_worker`, content scripts via `content_scripts[].js`, the popup via `action.default_popup`. Never add a manual `rollupOptions.input` entry.
**Warning signs:** `npm run dev` throws a parse error mentioning a `.ts` file being parsed as JS, immediately after adding a new build target; `npm run build` succeeds for the same change.

### Pitfall 3: `env.mode` defaulting unexpectedly
**What goes wrong:** Vite's default mode is `development` for `vite dev`/`vite serve` and `production` for `vite build` — **neither of those is `local` or `store`.** If `manifest.config.ts`'s `key` branch checks `env.mode === 'local'` and someone runs plain `vite build` (no `--mode` flag) during local debugging, the manifest silently gets built with **no** `key` field, the extension ID becomes path-derived, and a previously-stable `chrome-extension://<id>/...` URL (relied on by any later Playwright E2E per `STACK.md` §5) breaks without an error.
**Why it happens:** `--mode` is opt-in per invocation; there is no built-in guard against forgetting it.
**How to avoid:** Never document or use bare `vite build` in this project — always `npm run build:local` / `npm run build:store` / `npm run build` (which chains both). Consider a guard at the top of `manifest.config.ts` that throws if `env.mode` is not one of the two recognized values, converting "wrong mode" from a silent divergence into an immediate build failure.
**Warning signs:** a `dist/` (not `dist/local/` or `dist/store/`) directory appears from a stray bare `vite build`; the extension ID in `chrome://extensions` differs from a previous session's for no code reason.

### Pitfall 4: `tsc --noEmit` passing per-leaf-config but the root never being checked as a whole
**What goes wrong:** `tsconfig.app.json` and `tsconfig.mainworld.json` each type-check cleanly in isolation (e.g. via `tsc -p tsconfig.app.json --noEmit`), but nobody runs `tsc --build` against the root `tsconfig.json`'s references, so a file that should belong to neither `include` list (e.g. a new script accidentally placed outside `src/`) silently never gets type-checked at all.
**Why it happens:** Solution-style configs are opt-in per invocation just like Vite's `--mode` (Pitfall 3) — nothing forces the root to be exercised.
**How to avoid:** The `npm run typecheck` script must invoke `tsc --build tsconfig.json` (composite build via the root references), not `tsc --noEmit` against a single leaf config. `typescript-eslint`'s `projectService`/`project` array (Pattern 4) independently covers the ESLint side — the two are not the same coverage and both must run in CI/`npm run verify`.
**Warning signs:** ESLint is clean but `npm run build` surfaces a type error Vite's `tsc`-free transform never caught until bundling; a file exists under `src/` that isn't matched by either leaf config's `include`.

## Code Examples

### package.json build pipeline (complete)
```jsonc
// Source: synthesis of CRXJS's official packaging guide (single-mode
// example, crxjs.dev/guide/packaging) + Vite's documented --mode/--outDir
// CLI flags [CITED: vite.dev env-and-mode guide, vite.dev build-options
// CLI reference] — extended to a dual-mode pipeline. [ASSUMED synthesis]
{
  "scripts": {
    "dev": "vite --mode local",
    "build:local": "vite build --mode local --outDir dist/local",
    "build:store": "vite build --mode store --outDir dist/store --emptyOutDir",
    "build": "npm run build:local && npm run build:store && npm run verify",
    "verify": "node scripts/verify-dist.mjs && node scripts/scan-network.mjs && node scripts/lint-permissions.mjs",
    "typecheck": "tsc --build tsconfig.json",
    "lint": "eslint .",
    "test": "vitest run"
  }
}
```

### ESLint flat config, carried forward from STACK.md and extended for the two-tsconfig split
```js
// eslint.config.mjs — Source: STACK.md §6 (base config, already verified),
// extended per Pattern 4's parserOptions.project array
// [CITED: typescript-eslint monorepo troubleshooting doc]
import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default defineConfig(
  globalIgnores(['dist/**', 'release/**', 'dist-types/**']),
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        project: ['./tsconfig.app.json', './tsconfig.mainworld.json'],
      },
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
    },
  },
  prettier,
);
```

## State of the Art

| Old Approach (as prior research understood it, 2026-08-13) | Current Approach (verified this session, 2026-08-14) | When Changed | Impact |
|--------------------------------------------------------------|--------------------------------------------------------|------|--------|
| MAIN-world content scripts need an out-of-band Vite library-mode build, manually wired into `web_accessible_resources`, because CRXJS's loader breaks in the MAIN world (issue #695) | CRXJS ships first-class `.iife.ts` / `standaloneFiles` support that handles MAIN-world entries entirely in-plugin, declared directly in `manifest.config.ts` | Documented on `crxjs.dev` as of this session; exact ship date not determined, but the docs page is live and current | Removes an entire secondary build pipeline this phase would otherwise have had to design and maintain from day one |
| CRXJS docs site is "partially 404" (`STACK.md`'s finding, 2026-08-13: `/getting-started`, `/guide`, `/docs`, `/guide/content-scripts` all dead) | `/concepts/content/` and `/guide/packaging` both resolve live (HTTP 200, verified via direct `curl` this session, cross-checked against two independent fetches) | Unknown — could be a site restructure between the two research dates, or the specific URLs STACK.md tried are simply different paths than the ones this session found | The docs site is more usable than prior research assumed; the "budget an afternoon of empirical spiking" caveat in `SUMMARY.md` can be partially relaxed for the two mechanics covered by these pages, though the dual-build-target orchestration (Pattern 2) remains genuinely undocumented anywhere |

**Deprecated/outdated:** nothing else in this phase's stack changed since `STACK.md`'s research — every version pin re-verified identical one day later.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The two-`vite build`-invocation, mode-branched, `--outDir`-split pattern is the correct way to produce divergent-manifest dual outputs from one `npm run build` | Pattern 2 | If CRXJS has some undocumented single-pass mechanism for this, the plan does unnecessary work (two full builds instead of one) — not a correctness risk, only a build-time-cost risk. If the pattern has a subtle bug (e.g. Vite caching `manifest.config.ts`'s resolved output between the two invocations), both outputs could silently share manifest state. Mitigate by having `verify-dist.mjs` (Pattern 3) independently re-read and assert each output's `key` state — this catches the failure mode even if the build mechanism itself is wrong. |
| A2 | No existing tool performs permission-usage cross-referencing (Pattern 7) or zero-network bundle scanning (Pattern 6) for Chrome extensions | Don't Hand-Roll, Patterns 6–7 | Low risk — even if a tool is later found, the hand-rolled scripts are small (under 50 lines each) and cost little to replace |
| A3 | GitHub issue #865 (CRXJS `rollupOptions.input` breaking `vite dev`) still applies to the pinned 2.7.1/Vite 8.2.1 combination | Pattern 5, Pitfall 2 | If it was fixed since the beta version it was filed against, Pitfall 2's warning is overcautious but harmless — avoiding manual `rollupOptions.input` entries costs nothing regardless of whether the bug still reproduces |
| A4 | GitHub issue #538 (Windows chokidar watching `C:\` root) is fully resolved and irrelevant to the current stack | Package Legitimacy / environment context | If it silently regressed, `npm run dev` could crash with `EBUSY` on Windows during this phase's own dev-server validation step (which `STATE.md` already flags as a required manual check before committing this phase) — the mitigation is unchanged from `STACK.md`: this is exactly why that manual HMR-on-Windows validation step exists in the plan |
| A5 | `minimum_chrome_version: '111'` is the correct floor for `content_scripts[].world: "MAIN"` support | Pattern 1 code example | This figure is carried forward from `ARCHITECTURE.md` (cited there as MDN BCD, HIGH confidence) and was not independently re-verified against MDN this session; if wrong, the fix is a one-line manifest edit with no architectural consequence |

**If this table is empty:** N/A — five assumptions logged above, all low-to-moderate consequence if wrong, each with a stated mitigation already built into the design (mostly: `verify-dist.mjs` catches the failure mode independently of whether the build mechanism assumption was correct).

## Open Questions

1. **Does `verify-dist.mjs` need to run against `dist/store/` before or after `vite-plugin-zip-pack` reads it?**
   - What we know: `vite-plugin-zip-pack` zips whatever is in the Vite build's output directory at the end of that build's own bundle-close hook, per the plugin's documented `outDir`/`outFileName` options.
   - What's unclear: whether `verify-dist.mjs`, running as a separate script *after* both `vite build` invocations complete, could theoretically catch a violation *after* the zip has already been produced — meaning a bad zip could exist on disk for a moment even though the overall `npm run build` command still exits non-zero.
   - Recommendation: not a correctness problem (the script still fails the command, and no CI/CD step in this phase auto-uploads the zip anywhere), but the planner should have `verify-dist.mjs` also delete `release/*.zip` on failure, so a failed build never leaves a superficially-valid-looking zip artifact sitting in the working tree.

2. **Is Node `24.12.0` (installed) vs. `24.19.0` (STACK.md's LTS recommendation) worth an explicit upgrade task in this phase?**
   - What we know: `24.12.0` clears every documented engine floor for this phase's dependencies (Vite 8, ESLint 10) — verified this session.
   - What's unclear: whether some patch between `24.12.0` and `24.19.0` fixes a Windows-specific Node bug relevant to the dev-server validation this phase already requires.
   - Recommendation: do not block this phase on a Node upgrade; note it as a fast, free thing to do opportunistically if the Windows HMR validation step (already required by `STATE.md`) hits any unexplained issue.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Entire toolchain | ✓ | 24.12.0 | — (clears every floor; see Open Question 2) |
| npm | Package install, script running | ✓ | 11.6.2 | — |
| git | Version control, GSD commit flow | ✓ | 2.47.1.windows.2 | — |
| Google Chrome (stable channel) | Manual "Load unpacked" verification (phase success criterion 1) | ✓ | Installed at `C:\Program Files\Google\Chrome\Application\chrome.exe` | — |
| `package.json` / existing toolchain | N/A — confirms greenfield state | ✗ (does not exist) | — | Expected; this phase creates it. Not a blocker, a starting condition. |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** none — `package.json`'s absence is the expected starting state for a phase whose job is to create it, not a gap.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest `4.1.10` (project-wide pin per `STACK.md`; this phase installs it but Phase 2 authors the first ad-decision-logic tests) |
| Config file | none yet — created in this phase's Wave 0 (see below) |
| Quick run command | `npm test` (`vitest run`) |
| Full suite command | `npm test` (same — this phase has no slow/E2E tier; Playwright doesn't enter until Phase 9 per `SUMMARY.md`'s roadmap) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ENG-01 | `npm run build` produces a loadable `dist/local/` | build-script | `npm run build && test -f dist/local/manifest.json` | ❌ Wave 0 |
| ENG-01 (manual half) | Extension actually loads via Load unpacked with no console errors | manual | N/A — `checkpoint:human-verify` in Chrome | N/A, inherently manual |
| ENG-02 | Build fails on `strict` violation or `any` | type-check + lint | `npm run typecheck && npm run lint` | ❌ Wave 0 |
| DIST-02 | Exact permission set in both outputs | unit (wraps `verify-dist.mjs`) | `npx vitest run tests/build/verify-dist.test.ts` | ❌ Wave 0 |
| DIST-03 | `key` present in local, absent in store | unit (wraps `verify-dist.mjs`) | `npx vitest run tests/build/verify-dist.test.ts` | ❌ Wave 0 |
| DIST-07 | Both artifacts exist from one `npm run build` | build-script | `npm run build && test -d dist/local && test -f release/*.zip` | ❌ Wave 0 |
| Criterion 4 (MAIN-world IIFE) | Emitted MAIN-world file has no `import`/`export` referencing another chunk | unit (wraps a grep assertion) | `npx vitest run tests/build/mainworld-iife.test.ts` | ❌ Wave 0 |
| Criterion 5 (zero network) | No `fetch`/`XHR`/`sendBeacon`/`WebSocket` token in either `dist/` tree | unit (wraps `scan-network.mjs`) | `npx vitest run tests/build/scan-network.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `npm run typecheck && npm run lint` (fast, seconds)
- **Per wave merge:** `npm run build` (runs the full dual-build + `verify-dist.mjs` + `scan-network.mjs` + `lint-permissions.mjs` chain) plus `npm test`
- **Phase gate:** Full `npm run build` green, `npm test` green, and the manual Load-unpacked + Windows HMR spike (both already required by `STATE.md`'s carried-forward research flag) completed before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `vitest.config.ts` — none exists; needs `environment: 'node'` (this phase's tests exercise build output on disk, not DOM) — a lighter setup than Phase 2's eventual `happy-dom` config
- [ ] `tests/build/verify-dist.test.ts` — wraps Pattern 3's assertions in `describe`/`it` blocks so `npm test` surfaces DIST-02/DIST-03 failures the same way it will surface Phase 2's ad-decision-logic failures
- [ ] `tests/build/scan-network.test.ts` — wraps Pattern 6
- [ ] `tests/build/mainworld-iife.test.ts` — asserts the bundled MAIN-world file contains no cross-chunk `import`/`export` token (Pattern 5's "verification, not just trust in config" requirement)
- [ ] `tests/build/lint-permissions.test.ts` — wraps Pattern 7
- [ ] Framework install: `npm i -D vitest@4.1.10` — not yet present (greenfield)

## Security Domain

`security_enforcement` is absent from `.planning/config.json` — treated as enabled per protocol.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No user-facing auth surface in this extension |
| V3 Session Management | No | No sessions; `chrome.storage.local` only, out of ASVS's web-session scope |
| V4 Access Control | Yes | Manifest permission minimization (Pattern 3's `verify-dist.mjs`) is this phase's access-control control — the extension's "access control" *is* its permission set |
| V5 Input Validation | Partial | `declarative_net_request.rule_resources[].path` existence checks (Pattern 3) are the only input this phase validates; the DNR rule *content* itself is Phase 6/7's concern |
| V6 Cryptography | No | The `key` field (Pattern 1) is a Chrome-generated RSA keypair used only for extension-ID derivation, not application cryptography — no hand-rolled crypto in this phase |
| V10 Malicious Code | Yes | The zero-outbound-network bundle scan (Pattern 6) and the package legitimacy audit (above) are this phase's malicious-code controls — directly relevant given this project ships to the Chrome Web Store, where "remotely hosted code"/RHC is a named rejection category (`PITFALLS.md`, HIGH confidence) |
| V14 Configuration | Yes | The entire dual-build-target design (Pattern 2) *is* a configuration-security control: it structurally prevents a debug-only manifest key (`key`) from leaking into the artifact end users and reviewers receive |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Excess permission grant (reviewer or user unknowingly grants more access than the extension needs) | Elevation of Privilege | `verify-dist.mjs`'s exact-match permission assertion (Pattern 3) — this is a build gate, not a review-time hope |
| `key` field leaking into a store submission, letting a third party derive/spoof the intended extension ID relationship | Spoofing | Pattern 2's mode-gated build split + Pattern 3's independent re-check |
| A dependency (present or future) silently phoning home, undermining the "no telemetry" privacy claim | Information Disclosure | Pattern 6's zero-network bundle scan, run against the actual shipped artifact, not against source |
| A build script (`verify-dist.mjs` et al.) with a supply-chain-compromised dependency | Tampering | These scripts are hand-written with zero runtime npm dependencies (only Node built-ins: `node:fs`, `node:path`) — deliberately, to avoid adding a new supply-chain surface to the phase whose entire job is closing supply-chain-adjacent risk (RHC, permission scope) |

## Sources

### Primary (HIGH confidence)
- Live npm registry reads, 2026-08-14 (`npm view` for every package's version, peer dependencies, and `postinstall` script) — zero drift found from `STACK.md`'s 2026-08-13 figures
- `gsd_run query package-legitimacy check --ecosystem npm` — full verdict table for all 11 phase-1 dependencies

### Secondary (MEDIUM confidence)
- `crxjs.dev/concepts/content/` — fetched live this session, HTTP 200 confirmed via direct `curl`, cross-checked against two independent `WebFetch` extractions with matching content — `.iife` naming convention and `world: 'MAIN'` example quoted verbatim
- `crxjs.dev/guide/packaging` — fetched live this session, HTTP 200, verbatim text extracted via raw-HTML parse — confirms one-config, one-command, two-output (`dist/` + `release.zip`) pattern for the *single-mode* case
- CRXJS official `defineManifest` docs example (via Context7, `/crxjs/chrome-extension-tools`) — `env.mode` branching pattern, quoted
- typescript-eslint official monorepo troubleshooting doc (via Context7, `/typescript-eslint/typescript-eslint`) — `parserOptions.project` glob-array pattern for multiple tsconfigs
- Vite official docs (via Context7, `/vitejs/vite`) — `vite build --mode staging` documented; `--outDir` CLI flag confirmed via `vite.dev/config/build-options` (web search, cross-referenced)
- GitHub issue `crxjs/chrome-extension-tools#865` (rollupOptions.input breaking dev server) and `#538` (Windows chokidar root-watching) — fetched via `WebFetch`, both read directly from the issue tracker

### Tertiary (LOW confidence)
- General web search results on "chrome extension build script validate manifest.json" and "eslint plugin unused chrome permissions" — used only to confirm the *absence* of an off-the-shelf tool, not as a source of a positive recommendation
- GitHub issue #695 (MAIN-world `chrome.runtime.getURL` failure) — content summarized via `WebFetch`, not independently re-verified against the linked PR #1080's actual resolution; superseded in practice by the live docs findings (Pattern 5), which are the higher-confidence source

## Metadata

**Confidence breakdown:**
- Standard stack (versions, pins): HIGH — every figure re-verified live against npm registry this session, zero drift from prior research
- Dual-build-target architecture (Pattern 2): MEDIUM — built from two independently-verified primitives, but the end-to-end combination has no documented precedent and should be treated as this phase's own design decision, not settled fact
- MAIN-world IIFE bundling (Pattern 5): HIGH — corrects prior research with a verbatim, live-verified official docs finding
- Build-time validation scripts (Patterns 3, 6, 7): MEDIUM — the *need* and *shape* are well-reasoned and consistent with `PITFALLS.md`; the *absence of an existing tool* is confirmed by search, which is itself the useful finding
- Windows/dev-server risk: LOW-MEDIUM — most negative evidence found (issues #538, #865) predates the current pinned versions by years; treat as historical risk context for the required manual HMR-on-Windows validation step, not as an active, current bug report

**Research date:** 2026-08-14
**Valid until:** 7 days for the dual-build-target pattern and any CRXJS-issue-tracker claims (fast-moving, unverified against a canonical source); 30 days for the pinned package versions (STACK.md's own stability track record: zero drift in 24 hours suggests this stack is not currently in a period of rapid churn)
