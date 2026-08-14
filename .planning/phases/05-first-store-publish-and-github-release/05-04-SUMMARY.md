---
phase: 05-first-store-publish-and-github-release
plan: 04
subsystem: docs
tags: [readme, vitest, build-gate, chrome-extension]

# Dependency graph
requires:
  - phase: 05-01
    provides: "EXPECTED_DESCRIPTION locked as a build-time invariant in scripts/verify-dist.mjs"
provides:
  - "tests/build/purpose-consistency.test.ts — machine-checks README's purpose sentence against the manifest description"
  - "README.md rewritten to point installers at the GitHub release zip / future CWS listing instead of the repo-root plain-JS prototype"
affects: [05-05, 05-06]

# Actuals (#2632)
actuals:
  tokens: 800
  tasks: 2
  commits: 3

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "README purpose-sentence marker pattern: <!-- PURPOSE_SENTENCE -->...<!-- /PURPOSE_SENTENCE --> extracted by regex and compared against scripts/verify-dist.mjs's EXPECTED_DESCRIPTION, extending the Plan 05-01 build-gate approach to a doc surface"

key-files:
  created:
    - tests/build/purpose-consistency.test.ts
  modified:
    - README.md

key-decisions:
  - "README purpose sentence is enforced by regex-extracted marker comparison, not manual copy-paste discipline, closing the README leg of DIST-04's cross-surface purpose-sentence consistency requirement"
  - "Install section split into 'From the Chrome Web Store' (placeholder pending listing) and 'From a GitHub release' (concrete numbered steps against the Releases page), replacing the old 'Load unpacked this folder' instructions that pointed at the legacy prototype"
  - "No claims about Chrome's Load-unpacked UI behavior (nag popups, auto-disable timing) were written, per RESEARCH.md Pitfall 5 — Plan 05-05's human-check will observe real behavior and amend this section with only what was directly seen"

patterns-established:
  - "Doc-surface build gates: any prose file whose content must track a code constant should carry an HTML-comment marker pair, extracted by regex in a Vitest test, and compared against the single source of truth — same shape as verify-dist.mjs's manifest checks, now extended to README.md"

requirements-completed: [DIST-04]

coverage:
  - id: D1
    description: "README.md's purpose sentence is machine-checked against the manifest's EXPECTED_DESCRIPTION via a marker-extraction test"
    requirement: DIST-04
    verification:
      - kind: unit
        ref: "tests/build/purpose-consistency.test.ts#README.md purpose sentence matches EXPECTED_DESCRIPTION"
        status: pass
    human_judgment: false
  - id: D2
    description: "README's status banner and Install section describe the actual TypeScript build's distribution paths (GitHub release zip, future CWS listing) instead of the legacy plain-JS prototype's 'load this folder' instructions, with no unverified Chrome UI behavior claims"
    requirement: DIST-04
    verification:
      - kind: unit
        ref: "grep -c '## Install' README.md == 1"
        status: pass
      - kind: unit
        ref: "grep -c 'Releases' README.md >= 1"
        status: pass
      - kind: unit
        ref: "grep -ci 'auto-disable|nag' README.md == 0"
        status: pass
    human_judgment: false

# Metrics
duration: 12min
completed: 2026-08-14
status: complete
---

# Phase 5 Plan 04: README Purpose-Sentence Gate and Install Section Rewrite Summary

**README's purpose sentence is now build-time-enforced against the manifest via a regex-marker Vitest test, and the Install section points installers at the GitHub release zip / future CWS listing instead of the legacy plain-JS repo-root prototype.**

## Performance

- **Duration:** 12 min
- **Started:** 2026-08-14T16:54Z
- **Completed:** 2026-08-14T16:57Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Added `tests/build/purpose-consistency.test.ts`, following RED (marker absent, fails) then GREEN (marker present, passes) TDD flow, asserting README.md's `<!-- PURPOSE_SENTENCE -->...<!-- /PURPOSE_SENTENCE -->` marker strictly equals `scripts/verify-dist.mjs`'s `EXPECTED_DESCRIPTION`.
- Replaced README's plain descriptive sentence with the marked, machine-checked version.
- Rewrote the "Status: reference prototype" banner to correctly describe the TypeScript build under `src/` as the actively-developed extension, and the repo-root plain-JS files as reference-only (not installable).
- Rewrote the Install section into "From the Chrome Web Store" (placeholder pending listing) and "From a GitHub release" (concrete steps pointing at this repo's Releases page and the unzipped folder, not the repo root), while introducing no unverified claims about Chrome's Load-unpacked UI behavior.

## Task Commits

Each task was committed atomically:

1. **Task 1: Machine-check README's purpose sentence against the manifest** - `25c955c` (test, RED) → `6b1452f` (feat, GREEN)
2. **Task 2: Rewrite README's status banner and Install section** - `783dad8` (docs)

**Plan metadata:** committed separately after this summary (see final_commit step)

_Note: Task 1 used the TDD RED→GREEN flow with two commits; Task 2 was a single-commit docs change._

## Files Created/Modified
- `tests/build/purpose-consistency.test.ts` - New Vitest test asserting README's PURPOSE_SENTENCE marker matches `scripts/verify-dist.mjs`'s EXPECTED_DESCRIPTION
- `README.md` - Purpose sentence now marked and machine-checked; status banner and Install section rewritten to describe the TypeScript build's actual distribution paths

## Decisions Made
- Marker-based regex extraction (mirroring the plan's exact spec) rather than a looser substring match, so the test fails hard on any formatting drift around the marked sentence.
- Install section kept to only currently-verifiable claims (no nag/auto-disable behavior described), consistent with RESEARCH.md Pitfall 5 and deferring those observations to Plan 05-05's human-check against the real release zip.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. Both tasks' acceptance criteria and the plan's overall `<verification>` commands (`npx vitest run tests/build/purpose-consistency.test.ts`, `grep -c "## Install" README.md`) passed on first attempt. Full `tests/build/` suite (21 tests across 5 files) also confirmed green after the change, with no regressions to the pre-existing `verify-dist.test.ts` suite.

## TDD Gate Compliance

RED gate: `test(05-04): add failing test for README purpose-sentence marker` (`25c955c`) — confirmed failing (marker absent) before commit.
GREEN gate: `feat(05-04): machine-check README purpose sentence against manifest` (`6b1452f`) — confirmed passing after commit.
No REFACTOR commit was needed (no cleanup required after GREEN).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- The README leg of DIST-04's "same sentence appears everywhere" requirement is now build-gated, alongside the manifest leg (Plan 05-01) and the privacy-policy leg (Plan 05-03's direct grep).
- Plan 05-05's GitHub release plan can now rely on README's Install section already pointing at the Releases page; its queued human-check should amend the Install section with directly-observed Load-unpacked UI behavior once a real release zip exists.
- The CWS-dashboard leg of DIST-04 remains a manual pre-submission checklist item, as it lives outside the repo and cannot be gated by CI.

---
*Phase: 05-first-store-publish-and-github-release*
*Completed: 2026-08-14*

## Self-Check: PASSED

- FOUND: tests/build/purpose-consistency.test.ts
- FOUND: README.md
- FOUND: 25c955c (test: RED)
- FOUND: 6b1452f (feat: GREEN)
- FOUND: 783dad8 (docs: Install section rewrite)
