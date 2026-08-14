---
phase: 5
slug: first-store-publish-and-github-release
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-08-14
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.10 (already installed) |
| **Config file** | `vitest.config.ts` (`environment: 'node'`, `include: ['tests/**/*.test.ts']`) |
| **Quick run command** | `npx vitest run tests/build/verify-dist.test.ts` |
| **Full suite command** | `npm run ci` (lint && typecheck && test && build) |
| **Estimated runtime** | Single-digit seconds (matches Phase 3's measured ~4.7s full-suite baseline; this phase adds no new heavy test types) |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run tests/build/verify-dist.test.ts`
- **After every plan wave:** Run `npm run ci`
- **Before `/gsd:verify-work`:** Full suite must be green, plus the two manual checkpoints below recorded as UAT items
- **Max feedback latency:** Single-digit seconds — this phase is docs/config, not new runtime code

---

## Per-Task Verification Map

Task IDs are TBD — filled in by the planner (`/gsd:plan-phase 5`, this run) and finalized by `/gsd:validate-phase 5` after execution. The rows below seed the map from `05-RESEARCH.md`'s "Phase Requirements → Test Map" (Validation Architecture section), keyed by requirement until plan/task numbers exist.

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| TBD | TBD | TBD | DIST-04 | unit (extends existing pattern) | `npx vitest run tests/build/verify-dist.test.ts` | ✅ file exists — ❌ new `description` assertion needed, Wave 0 gap | ⬜ pending |
| TBD | TBD | TBD | DIST-04 | unit (new) | Same file, new assertion comparing `README.md`'s purpose line to `manifest.description` | ❌ Wave 0 gap — no extraction helper exists yet | ⬜ pending |
| TBD | TBD | TBD | DIST-05 | unit (already exists, Phase 1) | `npx vitest run tests/build/scan-network.test.ts` | ✅ exists — this phase only references it in privacy-policy prose | ⬜ pending |
| TBD | TBD | TBD | DIST-05 | manual / `checkpoint:human-verify` | Fetch the live GitHub Pages URL after propagation, confirm 200 | ❌ not automatable — external deploy target | ⬜ pending |
| TBD | TBD | TBD | DIST-01 | unit (already exists, Phase 1) | `npm run verify` (verify-dist + scan-network + lint-permissions) | ✅ exists | ⬜ pending |
| TBD | TBD | TBD | DIST-06 | manual / `checkpoint:human-verify` | Second person follows README to a working Load-unpacked install on a clean profile | ❌ not automatable by design — this is the phase's own success criterion | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/build/verify-dist.test.ts` — extend with the new `description` field assertion (DIST-04)
- [ ] A small extraction check (script or test) comparing `README.md`'s purpose line against `manifest.description` (DIST-04) — no such helper exists yet
- [ ] No fixture/mock for "privacy policy page is live" or "GitHub release exists" — these are external-state checks and stay UAT/checkpoint items, not unit tests

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Privacy policy page is live at a working public URL | DIST-05 | GitHub Pages is an external deploy target; reachability can't be asserted from inside this repo's test suite | After publishing, fetch the live URL (browser or `curl -I`) and confirm HTTP 200 and that the rendered page states the no-data-collection claim |
| A second person completes install via the GitHub release zip + README instructions on a clean profile | DIST-06 | Explicitly a human-in-the-loop success criterion — "a second person can follow to a working install" | Have someone other than the author download the release zip, follow only the README steps, and confirm the extension loads and runs on a YouTube watch page |
| Chrome's actual Load-unpacked UI behavior (persistent nag, any auto-disable timing) | RESEARCH.md Common Pitfall #5 / Assumption A1 | No official Chrome doc confirms current Developer-Mode Load-unpacked behavior; community sources conflict and one was already flagged unreliable by this project's own prior research | Load the real release zip via Load unpacked on the author's own current Chrome install and observe firsthand before finalizing README wording — do not assert unverified behavior in the docs |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency acceptable for a docs/config phase
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
