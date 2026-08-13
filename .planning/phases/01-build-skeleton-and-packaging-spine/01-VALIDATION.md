---
phase: 1
slug: build-skeleton-and-packaging-spine
status: ready
nyquist_compliant: true
wave_0_complete: true
created: 2026-08-14
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest `4.1.10` (project-wide pin per `.planning/research/STACK.md`; this phase installs it, Phase 2 authors the first ad-decision-logic tests) |
| **Config file** | none yet — created in this phase's Wave 0 |
| **Quick run command** | `npm test` (`vitest run`) |
| **Full suite command** | `npm test` (same — this phase has no slow/E2E tier; Playwright doesn't enter until a much later phase) |
| **Estimated runtime** | ~5 seconds (build-artifact assertions only, no DOM/browser tier this phase) |

---

## Sampling Rate

- **After every task commit:** Run `npm run typecheck && npm run lint`
- **After every plan wave:** Run `npm run build` (chains `build:local` → `build:store` → `verify-dist.mjs` → `scan-network.mjs` → `lint-permissions.mjs`) plus `npm test`
- **Before `/gsd:verify-work`:** Full suite green, plus the manual Load-unpacked check and the Windows HMR spike (both required by `.planning/STATE.md`'s carried-forward research flag)
- **Max feedback latency:** ~30 seconds (dual `vite build` + verification scripts)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 01-02-01 | 01-02 | 2 | ENG-01 | build-script | `npm run build && test -f dist/local/manifest.json` | ✅ Wave 2 | ⬜ pending |
| 01-06-01 | 01-06 | 5 | ENG-01 (manual half) | manual | N/A — `checkpoint:human-verify` in Chrome (Load unpacked, no console errors) | N/A, inherently manual | ⬜ pending |
| 01-05-01 | 01-05 | 4 | ENG-02 | type-check + lint | `npm run typecheck && npm run lint` | ✅ Wave 4 | ⬜ pending |
| 01-03-01 | 01-03 | 3 | DIST-02 | unit (wraps `verify-dist.mjs`) | `npx vitest run tests/build/verify-dist.test.ts` | ✅ Wave 3 | ⬜ pending |
| 01-03-01 | 01-03 | 3 | DIST-03 | unit (wraps `verify-dist.mjs`) | `npx vitest run tests/build/verify-dist.test.ts` | ✅ Wave 3 | ⬜ pending |
| 01-05-02 | 01-05 | 4 | DIST-07 | build-script | `npm run build && test -d dist/local && test -f release/*.zip` | ✅ Wave 4 | ⬜ pending |
| 01-04-02 | 01-04 | 3 | Criterion 4 (MAIN-world IIFE, no REQ-ID) | unit (wraps a grep assertion) | `npx vitest run tests/build/mainworld-iife.test.ts` | ✅ Wave 3 | ⬜ pending |
| 01-04-01 | 01-04 | 3 | Criterion 5 (zero network, no REQ-ID) | unit (wraps `scan-network.mjs`) | `npx vitest run tests/build/scan-network.test.ts` | ✅ Wave 3 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*
*Synced 2026-08-14 after `/gsd:plan-phase 1` produced plans 01-01..01-06 (see gsd-plan-checker's coverage audit). Status column stays ⬜ until `/gsd:execute-phase 1` actually runs these commands.*

---

## Wave 0 Requirements

- [x] `vitest.config.ts` — assigned to Plan 01-02 (tracer scaffold)
- [x] `tests/build/verify-dist.test.ts` — assigned to Plan 01-03, Task 01-03-01
- [x] `tests/build/scan-network.test.ts` — assigned to Plan 01-04, Task 01-04-01
- [x] `tests/build/mainworld-iife.test.ts` — assigned to Plan 01-04, Task 01-04-02
- [x] `tests/build/lint-permissions.test.ts` — assigned to Plan 01-03, Task 01-03-02
- [x] Framework install: `npm i -D vitest@4.1.10` — assigned to Plan 01-02, gated behind Plan 01-01's package-legitimacy checkpoint

All Wave 0 gaps are closed by concrete plan tasks — none remain unassigned.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Local unpacked build loads in Chrome with no errors on the extensions page | ENG-01 | Chrome's extension loader and its error surface are not scriptable from a build-time test | `chrome://extensions` → Developer mode → Load unpacked → select `dist/local/` → confirm no red error banner and no items under "Errors" |
| `npm run dev` HMR works against a real YouTube watch page on Windows | Carried-forward research flag (`.planning/STATE.md`, `.planning/research/STACK.md` §CRXJS risks) | CRXJS's Vite-8 dev-server behavior on Windows has no automated proxy — the risk is dev-loop breakage, not a testable output | Run `npm run dev`, load the unpacked dev build, open a real `youtube.com/watch?v=...` tab, edit a source file, confirm the change appears without a full extension reload |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-08-14 (gsd-plan-checker, Dimension 8: Nyquist Compliance — PASS)
