---
phase: 2
slug: pure-decision-core-and-selector-registry
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-08-14
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest `4.1.10` [VERIFIED: `package.json` devDependencies] |
| **Config file** | `vitest.config.ts` (existing — `environment: 'node'`, `include: ['tests/**/*.test.ts']`) |
| **Quick run command** | `npx vitest run tests/core/decide.test.ts tests/core/health.test.ts` |
| **Full suite command** | `npm test` (= `vitest run`, all of `tests/**/*.test.ts`) |
| **Estimated runtime** | ~2 seconds (Phase 1's full suite ran in ~0.8s for 17 tests) |

The existing `environment: 'node'` setting is itself a useful invariant for this phase: if any
`src/core/**` test ever needed a DOM environment override, that would be a structural signal
the purity boundary had already been violated — no config change should be needed to make
`core/` tests pass.

---

## Sampling Rate

- **After every task commit:** Run the relevant `npx vitest run <file> -t "<name>"` from the
  Per-Task Verification Map below, plus `npx eslint <changed files>` for any lint-boundary task
- **After every plan wave:** `npm test` (full Vitest suite) + `npm run lint` +
  `npx tsc --build tsconfig.json` (now covering the new `tsconfig.core.json` project reference)
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~5 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 02-xx | TBD | W0 | ENG-03 | compile | `npx tsc --build tsconfig.core.json` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | W0 | ENG-03 | lint | `npx eslint src/core` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "NaN"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "live"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "pod"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "swap"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "mutes during"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "playback rate"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "Premium"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "teardown"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-04 | unit | `npx vitest run tests/core/decide.test.ts -t "3600"` | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-05 | lint | `npx eslint src` (deliberately-broken fixture at plan-review time, not committed) | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-05 | lint | `npx eslint src` (raw `querySelector*` outside `resolve.ts`) | ❌ W0 | ⬜ pending |
| 02-xx | TBD | TBD | ENG-06 | unit | `npx vitest run tests/content/selectors/resolve.test.ts tests/core/health.test.ts` | ❌ W0 | ⬜ pending |

*Task IDs and wave numbers are TBD until the planner assigns them — this table's Req ID /
Command columns are authoritative; the planner should fill in Task ID/Plan/Wave when plans
are created.*

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tsconfig.core.json` — new file, referenced from root `tsconfig.json`, mirrors the
      `tsconfig.mainworld.json` no-DOM-lib pattern from Phase 1
- [ ] `eslint.config.mjs` extensions — two new `files`-scoped blocks: one restricting
      `src/core/**` from DOM/`chrome.*` types, one restricting selector literals and raw
      `querySelector*` calls to `src/content/selectors/resolve.ts`
- [ ] `src/core/types.ts`, `src/core/decide.ts`, `src/core/health.ts` — do not exist yet
- [ ] `src/content/selectors/registry.ts`, `src/content/selectors/resolve.ts` — do not exist yet
- [ ] `tests/core/decide.test.ts`, `tests/core/health.test.ts`,
      `tests/content/selectors/resolve.test.ts` — do not exist yet
- [ ] `eslint.config.mjs`'s `projectService.allowDefaultProject` list — needs the new
      test-directory globs added so the new test files aren't silently excluded from linting

*All gaps above are this phase's own deliverables — there is no pre-existing test
infrastructure to inherit for `core/` or `content/selectors/`, since neither directory exists
before this phase.*

---

## Manual-Only Verifications

*None — all phase behaviors have automated verification. This phase is explicitly pure logic
with no DOM access and no `chrome.*` imports (that's the entire point of ENG-03), so nothing
in it requires a browser to verify.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 5s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
