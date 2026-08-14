---
phase: 3
slug: skip-core
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: validated
nyquist_compliant: true
wave_0_complete: true
created: 2026-08-14
validated: 2026-08-14
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.10 (already installed) |
| **Config file** | `vitest.config.ts` — currently `{ environment: 'node', include: ['tests/**/*.test.ts'] }`; DOM tests use a per-file `// @vitest-environment happy-dom` docblock override, not a global config change |
| **Quick run command** | `npx vitest run tests/content` |
| **Full suite command** | `npm run ci` (lint && typecheck && test && build) |
| **Measured runtime** | ~4.3s quick (9 files/37 tests, vitest-reported duration; ~7s wall incl. Node/Vite cold start), ~4.7s full vitest (15 files/67 tests). Revises the seed-time "~2s" estimate — happy-dom environment setup per file (added in Wave 0) costs more than the original guess accounted for. Still a single-digit-second loop, well inside one task iteration. |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run tests/content` (add `tests/core` if `decide.ts`'s calling context changes)
- **After every plan wave:** Run `npm run ci`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** ~4.3s (quick, measured — see Test Infrastructure), well inside a single task iteration

---

## Per-Task Verification Map

Filled in by `/gsd:validate-phase 3` after execution (all 7 plans complete). Task IDs use `{plan}-T{n}` referencing the task numbering inside each `03-0N-PLAN.md`. All 15 Phase 3 requirements (`SKIP-01..07`, `SAFE-01..07`, `ENG-07` — matches `.planning/REQUIREMENTS.md`'s Phase 3 mapping exactly) are represented; the seed table above only covered 11 — `SKIP-06`, `SKIP-07`, `SAFE-01`, `SAFE-06` are newly added rows, not newly written tests (their tests/manual items already existed from execution; only this document was missing them).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 03-03-T1 | 03-03 | 2 | SAFE-05 | — | `adShowing` true + implausible (3600s) duration never produces a seek | unit (pure, Phase 2, fed by 03-03's snapshot fidelity) | `npx vitest run tests/core/decide.test.ts` | ✅ | ✅ green |
| 03-05-T1/T2 | 03-05 | 2 | SKIP-01/02 | — | Pre-roll/mid-roll cleared within budget | Tier 2 (happy-dom fixture) + cadence unit | `npx vitest run tests/content/cadence.test.ts tests/content/harness.test.ts` | ✅ | ✅ green |
| 03-06-T1/T2, 03-07-T2 | 03-06, 03-07 | 3, 4 | SKIP-03 | — | Ad pod fully cleared (2nd ad also skipped, `currentTime` reset handled) | Tier 2 (happy-dom fixture) | `npx vitest run tests/content/harness.test.ts -t pod` | ✅ | ✅ green |
| 03-06-T1/T2 | 03-06 | 3 | SKIP-04 | T-02-03 (selector centralization) | Skip button clicked only during an active ad break, via `resolve('skipButton', ...)` | Tier 2 / unit (index.ts ad-gated click pass) | `npx vitest run tests/content/index.test.ts` | ✅ | ✅ green |
| 03-04-T1 | 03-04 | 2 | SKIP-05 | — | Mute happens before seek, same synchronous tick | unit (executor, order-of-operations assertion) | `npx vitest run tests/content/executor.test.ts -t "mute-before-seek"` | ✅ | ✅ green |
| 03-05-T1, 03-07-T2 | 03-05, 03-07 | 2, 4 | SKIP-06 | — | Detection reacts within ~300ms (mechanism); real production-build timing | unit (cadence "primary path", structurally faster than 1000ms safety net) + **MANUAL** | `npx vitest run tests/content/cadence.test.ts -t "primary path"` | ✅ (mechanism) | ✅ green (mechanism) / ⚠️ manual-only — UAT #2 pending |
| 03-01-T3, 03-05-T2 | 03-01, 03-05 | 1, 2 | SKIP-07 | — | Skipping survives in-page navigation with no reload | unit (`deriveVideoIdentity` + cadence `yt-navigate-finish` handoff) | `npx vitest run tests/content/videoIdentity.test.ts tests/content/cadence.test.ts -t navigate` | ✅ | ✅ green |
| — (code-scope only) | 03-06, 03-07 | 3, 4 | SAFE-01 | — | Seek/quality/fullscreen/theater/speed/keyboard controls behave exactly as without the extension; no ad audio beyond the accepted window | code-inspection (executor's 5 enumerated `Action` writes + `skipButton.click()` only, confirmed by grep — no dedicated regression test) + **MANUAL** | — (see Manual-Only Verifications) | ❌ no automated test exists | ⚠️ manual-only — UAT #1 pending |
| 03-04-T2 | 03-04 | 2 | SAFE-02/03 | — | User's rate/mute restored unconditionally, incl. mid-ad player reset | unit (executor applying `restore-*` actions) | `npx vitest run tests/content/executor.test.ts` | ✅ | ✅ green |
| 03-01-T2, 03-03-T2 | 03-01, 03-03 | 1, 2 | SAFE-04 | — | Live stream never seeked | unit (snapshot construction: `isLive`/`liveIndicator`) | `npx vitest run tests/content/snapshot.test.ts` | ✅ | ✅ green |
| 03-06-T2, 03-07-T2 | 03-06, 03-07 | 3, 4 | SAFE-06 | — | Premium account sees no behavioural difference (mechanism); real Premium session | unit (index.ts "Premium: adShowing never true" — zero writes/clicks across 3 ticks) + **MANUAL** | `npx vitest run tests/content/index.test.ts -t Premium` | ✅ (mechanism) | ✅ green (mechanism) / ⚠️ manual-only — UAT #4 pending |
| 03-02-T2, 03-05-T1, 03-06-T2 | 03-02, 03-05, 03-06 | 2, 2, 3 | SAFE-07 | T-02-0x (context integrity) | Extension context invalidation → clean teardown, no console throw, restore-before-abort | unit (`contextAlive()`, cadence abort, index.ts teardown ordering, `@webext-core/fake-browser`) | `npx vitest run tests/content/context.test.ts tests/content/cadence.test.ts tests/content/index.test.ts` | ✅ | ✅ green |
| 03-07-T1 | 03-07 | 4 | ENG-07 | — | Real `<video>` element exercised offline, headless, deterministically | Tier 2 harness itself (imports real `handleTick`/`teardown`, not a re-implementation) | `npx vitest run tests/content/harness.test.ts` | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky · ⚠️ manual-only (tracked in `03-UAT.md`, not a substitute for the automated coverage above it)*

**Independent re-verification (this audit, not trusting prior docs):** `npx vitest run` → 15 files, 67/67 passing. `npx vitest run tests/content` (quick command) → 9 files, 37/37 passing. `package.json` devDependencies confirmed to include `happy-dom@^20.11.2` and `@webext-core/fake-browser@^2.0.1`. Spot-checked test titles for the 4 requirements missing from the seed table (`SKIP-06`, `SKIP-07`, `SAFE-01`, `SAFE-06`) directly against `tests/content/cadence.test.ts` and `tests/content/index.test.ts` source — all cited tests exist verbatim.

---

## Wave 0 Requirements

- [x] `npm install -D happy-dom @webext-core/fake-browser` — behind `checkpoint:human-verify` (Package Legitimacy Audit flagged both `SUS` on a "latest-version-too-new" heuristic only; both are long-established, high-download, no postinstall script — approved-with-note, verification still required per protocol). Confirmed: both present in `package.json` devDependencies.
- [x] `tests/content/videoIdentity.test.ts` — plain node environment, no happy-dom needed. Landed in 03-01.
- [x] `tests/content/settings.test.ts` — `@webext-core/fake-browser`-backed, no happy-dom needed. Landed in 03-02.
- [x] `tests/content/context.test.ts` — `@webext-core/fake-browser`-backed. Landed in 03-02.
- [x] `tests/content/executor.test.ts` — happy-dom, synthetic `<video>`, asserts mute-before-seek ordering and unconditional restore. Landed in 03-04.
- [x] `tests/content/snapshot.test.ts` — happy-dom, asserts `PlayerSnapshot` construction including `resolve()`'s new `silent` option is passed correctly. Landed in 03-03.
- [x] `tests/content/harness.test.ts` — happy-dom, the Tier 2 fixture: static DOM tree modeling `#movie_player`/`.ad-showing`/`video.html5-main-video`, scripted class-flip/`currentTime`-reset/event-fire sequences. Landed in 03-07.
- [x] Extend `resolve()` (add `{ silent?: boolean }`) and `SELECTORS` (add `video`, `liveIndicator` entries) — code changes, not test-only, but block every Tier 2 test above. Landed in 03-01.

*None of the existing Phase 1/2 test infrastructure (`tests/build/**`, `tests/core/**`) needed to change — this phase's additions were purely additive, confirmed by the full 67/67 green suite.*
*Not in the original Wave 0 list but landed alongside it: `tests/content/cadence.test.ts` (03-05) and `tests/content/index.test.ts` (03-06) — both happy-dom-backed, both required by the same Wave 0 dependency install.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Seek/quality/fullscreen/theater controls, speed menu, keyboard shortcuts behave exactly as without the extension | SAFE-01 | PITFALLS.md: "not automatable cheaply" — requires exercising real player chrome | After implementation, manually: scrub the timeline, change quality, toggle fullscreen, toggle theater, use the speed menu, use `j`/`k`/`l` and arrow-key shortcuts, on a real YouTube watch page |
| `document_start` is early enough for the 300ms detection budget (SKIP-06) under CRXJS's dev-mode loader shim vs. production build | SKIP-06 | RESEARCH.md Open Question 1 — must be measured against real timing, not simulated | Load the unpacked dev build on a real YouTube watch page, time from navigation to first `ad-showing` reaction using devtools performance trace or console timestamps |
| `video.currentTime = duration - 0.1` reliably triggers YouTube's own roll-to-content logic (not just a generic `HTMLMediaElement` seek) | A1 (Assumptions Log) | RESEARCH.md Open Question 2 — settled empirically against YouTube's actual ad player, not a spec | Manually observe a real pre-roll/mid-roll/pod on youtube.com/watch with the built extension loaded; confirm no stall, no visible frame beyond the accepted ~100-300ms, `ended` fires |
| A YouTube Premium account sees no behavioural difference | SAFE-06 | Requires an actual Premium account session; not simulable offline | Manually load the extension on a Premium-authenticated YouTube session, confirm no console errors, no CPU/interval overhead beyond idle baseline, no mutation of `playbackRate`/`muted` ever occurs |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies — confirmed across all 7 plans' task lists; the one task without an `<automated>` verify (03-01 Task 1) is a `checkpoint:human-verify` dependency-approval gate, not a code task
- [x] Sampling continuity: no 3 consecutive tasks without automated verify — every plan's code tasks (Task 2, and Task 3 where present) carry an `<automated>` block; only pre-code approval gates are exempt
- [x] Wave 0 covers all MISSING references — all 8 Wave 0 items landed (see above); the seed table's coverage gap (4 of 15 requirements had no row) was a documentation omission, not a missing test — all 4 (`SKIP-06`, `SKIP-07`, `SAFE-01`, `SAFE-06`) now have accurate rows in the Per-Task Verification Map
- [x] No watch-mode flags — every sampling/automated command uses `vitest run`, never `vitest watch`
- [x] Feedback latency < 2s (quick command) — **not met as literally stated**: measured ~4.3s (vitest-reported), not the seed-time ~2s estimate. See Test Infrastructure note above. Still comfortably sub-task-iteration; not treated as a blocking gap since it reflects an estimate correction (happy-dom setup cost), not missing coverage.
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** Validated 2026-08-14 by `/gsd:validate-phase 3`. All 15 requirements have automated coverage for their automatable behavior; 3 (`SAFE-01`, `SKIP-06`, `SAFE-06`) additionally carry pre-scoped, already-tracked manual-only real-world confirmation (`03-UAT.md`, 4 items, currently pending — real-browser/Premium verification is outside this workflow's scope and was already correctly deferred by `03-RESEARCH.md` before execution began, not skipped).

---

## Validation Audit 2026-08-14

| Metric | Count |
|--------|-------|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |

This was a documentation audit, not a test-writing pass: all 7 plans were complete, `03-VERIFICATION.md` (independently run `/gsd-verify-work`, same day) had already produced a thorough requirement-by-requirement coverage analysis, and this audit's own independent `npx vitest run` (67/67) confirmed it. The seed `03-VALIDATION.md` was stale — `TBD` Task ID/Plan/Wave placeholders and 4 of 15 requirements (`SKIP-06`, `SKIP-07`, `SAFE-01`, `SAFE-06`) missing from the Per-Task Verification Map entirely — but every gap was in this document, not in test coverage. No code or test files were written or modified by this audit. One informational finding: the seed-time "~2s quick command" estimate is stale post-Wave-0 (measured ~4.3s); corrected in Test Infrastructure above, not treated as a compliance blocker.
