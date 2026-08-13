---
phase: 1
slug: build-skeleton-and-packaging-spine
status: draft
nyquist_compliant: false
wave_0_complete: false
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
| TBD | TBD | TBD | ENG-01 | build-script | `npm run build && test -f dist/local/manifest.json` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | ENG-01 (manual half) | manual | N/A — `checkpoint:human-verify` in Chrome (Load unpacked, no console errors) | N/A, inherently manual | ⬜ pending |
| TBD | TBD | TBD | ENG-02 | type-check + lint | `npm run typecheck && npm run lint` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | DIST-02 | unit (wraps `verify-dist.mjs`) | `npx vitest run tests/build/verify-dist.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | DIST-03 | unit (wraps `verify-dist.mjs`) | `npx vitest run tests/build/verify-dist.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | DIST-07 | build-script | `npm run build && test -d dist/local && test -f release/*.zip` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | Criterion 4 (MAIN-world IIFE, no REQ-ID) | unit (wraps a grep assertion) | `npx vitest run tests/build/mainworld-iife.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | Criterion 5 (zero network, no REQ-ID) | unit (wraps `scan-network.mjs`) | `npx vitest run tests/build/scan-network.test.ts` | ❌ Wave 0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*
*Task ID / Plan / Wave are TBD — this contract is produced before planning; `/gsd:plan-phase` assigns each row to a concrete task when plans are written.*

---

## Wave 0 Requirements

- [ ] `vitest.config.ts` — none exists; needs `environment: 'node'` (this phase's tests exercise build output on disk, not DOM) — lighter than Phase 2's eventual `happy-dom` config
- [ ] `tests/build/verify-dist.test.ts` — wraps `scripts/verify-dist.mjs`'s assertions in `describe`/`it` blocks so `npm test` surfaces DIST-02/DIST-03 failures the same way later phases surface their own
- [ ] `tests/build/scan-network.test.ts` — wraps `scripts/scan-network.mjs`
- [ ] `tests/build/mainworld-iife.test.ts` — asserts the bundled MAIN-world file contains no cross-chunk `import`/`export` token
- [ ] `tests/build/lint-permissions.test.ts` — wraps `scripts/lint-permissions.mjs`
- [ ] Framework install: `npm i -D vitest@4.1.10` — not yet present (greenfield repo, no `package.json` yet)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Local unpacked build loads in Chrome with no errors on the extensions page | ENG-01 | Chrome's extension loader and its error surface are not scriptable from a build-time test | `chrome://extensions` → Developer mode → Load unpacked → select `dist/local/` → confirm no red error banner and no items under "Errors" |
| `npm run dev` HMR works against a real YouTube watch page on Windows | Carried-forward research flag (`.planning/STATE.md`, `.planning/research/STACK.md` §CRXJS risks) | CRXJS's Vite-8 dev-server behavior on Windows has no automated proxy — the risk is dev-loop breakage, not a testable output | Run `npm run dev`, load the unpacked dev build, open a real `youtube.com/watch?v=...` tab, edit a source file, confirm the change appears without a full extension reload |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
