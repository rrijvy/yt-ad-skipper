---
phase: 3
slug: skip-core
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-08-14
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
| **Estimated runtime** | ~2s quick (vitest only); ~30-60s full (`npm run ci` includes typecheck + local/store builds) |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run tests/content` (add `tests/core` if `decide.ts`'s calling context changes)
- **After every plan wave:** Run `npm run ci`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** ~2s (quick), well inside a single task iteration

---

## Per-Task Verification Map

Task IDs are assigned by the planner (not yet created at VALIDATION.md seed time). This table is seeded at requirement granularity from `03-RESEARCH.md`'s Phase Requirements → Test Map; the planner fills in Task ID / Plan / Wave as plans are written.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | TBD | TBD | SAFE-05 | — | `adShowing` true + implausible (3600s) duration never produces a seek | unit (pure, already exists) | `npx vitest run tests/core/decide.test.ts` | ✅ (Phase 2) | ⬜ pending |
| TBD | TBD | TBD | SKIP-01/02 | — | Pre-roll/mid-roll cleared within budget | Tier 2 (happy-dom fixture) | `npx vitest run tests/content/cadence.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | SKIP-03 | — | Ad pod fully cleared (2nd ad also skipped, `currentTime` reset handled) | Tier 2 (happy-dom fixture) | `npx vitest run tests/content/harness.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | SKIP-04 | T-02-03 (selector centralization) | Skip button clicked only during an active ad break, via `resolve('skipButton', ...)` | Tier 2 / unit (executor) | `npx vitest run tests/content/executor.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | SKIP-05 | — | Mute happens before seek, same synchronous tick | unit (executor, order-of-operations assertion) | `npx vitest run tests/content/executor.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | SAFE-02/03 | — | User's rate/mute restored unconditionally, incl. mid-ad player reset | unit (executor applying `restore-*` actions) | `npx vitest run tests/content/executor.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | SAFE-04 | — | Live stream never seeked | unit (snapshot construction: `isLive`/`liveIndicator`) | `npx vitest run tests/content/snapshot.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | SAFE-07 | T-02-0x (context integrity) | Extension context invalidation → clean teardown, no console throw | unit (`contextAlive()` + teardown, `@webext-core/fake-browser`) | `npx vitest run tests/content/context.test.ts` | ❌ Wave 0 | ⬜ pending |
| TBD | TBD | TBD | ENG-07 | — | Real `<video>` element exercised offline, headless, deterministically | Tier 2 harness itself | `npx vitest run tests/content/harness.test.ts` | ❌ Wave 0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `npm install -D happy-dom @webext-core/fake-browser` — behind `checkpoint:human-verify` (Package Legitimacy Audit flagged both `SUS` on a "latest-version-too-new" heuristic only; both are long-established, high-download, no postinstall script — approved-with-note, verification still required per protocol)
- [ ] `tests/content/videoIdentity.test.ts` — plain node environment, no happy-dom needed
- [ ] `tests/content/settings.test.ts` — `@webext-core/fake-browser`-backed, no happy-dom needed
- [ ] `tests/content/context.test.ts` — `@webext-core/fake-browser`-backed
- [ ] `tests/content/executor.test.ts` — happy-dom, synthetic `<video>`, asserts mute-before-seek ordering and unconditional restore
- [ ] `tests/content/snapshot.test.ts` — happy-dom, asserts `PlayerSnapshot` construction including `resolve()`'s new `silent` option is passed correctly
- [ ] `tests/content/harness.test.ts` — happy-dom, the Tier 2 fixture: static DOM tree modeling `#movie_player`/`.ad-showing`/`video.html5-main-video`, scripted class-flip/`currentTime`-reset/event-fire sequences
- [ ] Extend `resolve()` (add `{ silent?: boolean }`) and `SELECTORS` (add `video`, `liveIndicator` entries) — code changes, not test-only, but block every Tier 2 test above

*None of the existing Phase 1/2 test infrastructure (`tests/build/**`, `tests/core/**`) needs to change — this phase's gaps are additive.*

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

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 2s (quick command)
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
