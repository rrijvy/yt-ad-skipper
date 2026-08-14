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

Task IDs finalized by `/gsd:plan-phase 5` (this run); statuses finalized by `/gsd:validate-phase 5` after execution. `workflow.human_verify_mode` defaults to `end-of-phase` in this project's config, so the two manual rows below are `<verify><human-check>` sub-blocks on an `auto` task, not standalone `checkpoint:human-verify` tasks — harvested into this phase's end-of-phase UAT batch.

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 05-01 Task 1 | 05-01 | 1 | DIST-04 | unit (extends existing pattern, TDD tracer) | `npx vitest run tests/build/verify-dist.test.ts` | ✅ extended with `EXPECTED_DESCRIPTION` assertion | ⬜ pending |
| 05-04 Task 1 | 05-04 | 2 | DIST-04 | unit (new, TDD) | `npx vitest run tests/build/purpose-consistency.test.ts` — compares `README.md`'s `PURPOSE_SENTENCE` marker to `manifest.description` | ✅ new file created by this task | ⬜ pending |
| 05-03 Task 2 | 05-03 | 2 | DIST-05 | unit (already exists, Phase 1) + prose reference | `npx vitest run tests/build/scan-network.test.ts` (unchanged; `docs/privacy.html` references it by name) | ✅ exists — this phase only references it in privacy-policy prose | ⬜ pending |
| 05-03 Task 2 (human-check) | 05-03 | 2 | DIST-05 | manual / `<verify><human-check>` | Fetch the live GitHub Pages URL after propagation, confirm 200 | ❌ not automatable — external deploy target | ⬜ pending |
| 05-01 Task 1+2 | 05-01 | 1 | DIST-01 | unit (already exists, Phase 1; extended this phase with icon-existence check) | `npm run verify` (verify-dist + scan-network + lint-permissions) | ✅ exists, extended | ⬜ pending |
| 05-05 Task 1 (human-check) | 05-05 | 3 | DIST-06 | manual / `<verify><human-check>` | Second person follows README to a working Load-unpacked install on a clean profile; author directly observes real Chrome Load-unpacked behavior | ❌ not automatable by design — this is the phase's own success criterion | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `tests/build/verify-dist.test.ts` — extended with the new `description` field assertion (DIST-04) — assigned to 05-01 Task 1 (Wave 1)
- [x] A small extraction check comparing `README.md`'s purpose line against `manifest.description` (DIST-04) — assigned to 05-04 Task 1 (`tests/build/purpose-consistency.test.ts`, Wave 2)
- [x] No fixture/mock for "privacy policy page is live" or "GitHub release exists" — confirmed as external-state checks; captured as `<verify><human-check>` items on 05-03 Task 2 (Wave 2) and 05-05 Task 1 (Wave 3), harvested into the end-of-phase UAT batch rather than a standalone `checkpoint:human-verify` (`workflow.human_verify_mode` defaults to `end-of-phase` in this project's config)

Wave 0 gaps are now covered by planned tasks (not yet executed) — this checklist reflects plan-time assignment, not execution status. Execution flips the per-task Status column in the table above.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions | Plan / Task |
|----------|-------------|------------|-------------------|-------------|
| Privacy policy page is live at a working public URL | DIST-05 | GitHub Pages is an external deploy target; reachability can't be asserted from inside this repo's test suite | After publishing, fetch the live URL (browser or `node -e "fetch(...)"`, since `curl` is unreliable on Windows Git Bash) and confirm HTTP 200 and that the rendered page states the no-data-collection claim | 05-03 Task 2 (`<verify><human-check>`) |
| A second person completes install via the GitHub release zip + README instructions on a clean profile | DIST-06 | Explicitly a human-in-the-loop success criterion — "a second person can follow to a working install" | Have someone other than the author download the release zip, follow only the README steps, and confirm the extension loads and runs on a YouTube watch page | 05-05 Task 1 (`<verify><human-check>`) |
| Chrome's actual Load-unpacked UI behavior (persistent nag, any auto-disable timing) | RESEARCH.md Common Pitfall #5 / Assumption A1 | No official Chrome doc confirms current Developer-Mode Load-unpacked behavior; community sources conflict and one was already flagged unreliable by this project's own prior research | Load the real release zip via Load unpacked on the author's own current Chrome install and observe firsthand; amend README.md only with what was directly observed | 05-05 Task 1 (`<verify><human-check>`) |
| New extension icon does not read as YouTube-affiliated | (supports DIST-01) | Trademark/impersonation-adjacent visual judgment — no automated check can confirm brand non-affiliation | Open icons/icon128.png, icon48.png, icon16.png directly and compare against the pre-redesign icon | 05-02 Task 1 (`<verify><human-check>`) |

All four rows above are `<verify><human-check>` sub-blocks on `auto` tasks (not standalone `checkpoint:human-verify` tasks), harvested by the verifier at end-of-phase into the `human_needed` → `05-UAT.md` batch, per `workflow.human_verify_mode = end-of-phase`.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency acceptable for a docs/config phase
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
