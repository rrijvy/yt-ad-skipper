---
phase: 01-build-skeleton-and-packaging-spine
plan: 06
subsystem: build
tags: [chrome-extensions, load-unpacked, crxjs, vite, hmr, windows]

requires:
  - phase: 01-build-skeleton-and-packaging-spine (plan 05)
    provides: "npm run build as the single ground-truth command producing dist/local/ (with key) and dist/store/ (without key)"
provides:
  - "Direct human confirmation that dist/local/ loads via Chrome's Load unpacked flow with no error banner"
  - "Direct human confirmation that npm run dev's HMR loop live-updates a running content script against a real youtube.com/watch tab on this Windows 10 machine, with no manual extension reload required"
  - "Documented finding: npm run dev (vite --mode unpacked, no --outDir) writes to plain dist/, a directory distinct from dist/local/ (populated only by the one-shot build:local) and dist/store/ — loading the wrong one silently defeats HMR with no error"
affects: ["any later phase or contributor running npm run dev for local iteration — must load plain dist/, not dist/local/"]

actuals:
  tokens: 1400
  tasks: 2
  commits: 1

tech-stack:
  added: []
  patterns:
    - "npm run dev's live output directory (plain dist/) is distinct from npm run build:local's snapshot output (dist/local/) — the dev script has no --outDir flag and Vite/CRXJS default to dist/, while build:local explicitly passes --outDir dist/local. Loading dist/local/ while npm run dev is running connects to nothing; HMR silently fails with no console error anywhere."

key-files:
  created: []
  modified: []

key-decisions:
  - "Both checkpoints resolved via direct human interaction with a real Chrome browser and a real youtube.com/watch tab — this is the category of verification RESEARCH.md's Validation Architecture table marks as inherently manual and no future automated run can replace."
  - "Task 2's first attempt appeared to fail (no HMR) but was a false negative caused by the human loading dist/local/ — the frozen Task-1 build — instead of npm run dev's actual live output at dist/local/'s sibling, plain dist/. Root-caused by diffing dist/local/manifest.json (content script resolves to a static assets/index.ts-*.js bundle, no externally_connectable, no wildcard web_accessible_resources) against the real dev-mode dist/manifest.json (content script resolves to CRXJS's src/content/index.ts-loader.js dev shim, carries externally_connectable and <all_urls> web_accessible_resources for the HMR channel). On retry against the correct dist/ directory, HMR worked immediately and continued working automatically for every subsequent edit, no manual extension reload needed at any point."
  - "The Windows/CRXJS/Vite-8 dev-server HMR risk carried in STATE.md's Blockers/Concerns and RESEARCH.md (rated LOW-MEDIUM confidence, negative evidence predating the pinned versions) is now CLEARED, not merely downgraded — confirmed on this exact machine with automatic content-script HMR against a real youtube.com/watch tab, no EBUSY/chokidar failure, no manual reload fallback needed."

requirements-completed: [ENG-01]

coverage:
  - id: D1
    description: "dist/local/ loads via Chrome's Load unpacked flow with no error banner and nothing under the extension's Errors page"
    requirement: "ENG-01"
    verification:
      - kind: manual_procedural
        ref: "Human ran npm run build, loaded dist/local/ via chrome://extensions -> Load unpacked; extension card appeared with no error banner, Errors page empty. Approved."
        status: pass
    human_judgment: true
    rationale: "Chrome's own Load-unpacked UI cannot be driven or asserted by an automated build-time script; only direct human observation of the extensions page can confirm no error banner appeared."
  - id: D2
    description: "npm run dev's HMR loop updates a running content script against a real youtube.com/watch page on this Windows machine without a full extension reload"
    verification:
      - kind: manual_procedural
        ref: "Human ran npm run dev, loaded the correct live output directory (plain dist/, not dist/local/) on a real youtube.com/watch tab, edited src/content/index.ts to add console.log('hmr-check'), saved. Log line appeared automatically with no manual extension reload; subsequent edits continued to reflect automatically. Approved."
        status: pass
    human_judgment: true
    rationale: "Confirming a live console log appears in a real browser tab after a file save requires direct human observation of DevTools; no build-time script can assert this."

duration: ~20min
completed: 2026-08-14
status: complete
---

# Phase 1 Plan 6: Build Skeleton and Packaging Spine — Manual Load-Unpacked and Windows HMR Verification Summary

Both of Phase 1's inherently-manual gaps are closed by direct human observation: `dist/local/` loads cleanly via Chrome's Load unpacked flow, and `npm run dev`'s HMR loop live-updates a real `youtube.com/watch` tab on this Windows 10 machine with no manual extension reload — but only once the dev server's actual output directory (plain `dist/`, not `dist/local/`) is the one loaded into Chrome.

## Performance

- **Duration:** ~20 min
- **Tasks:** 2
- **Files modified:** 0 (checkpoint-only plan; `src/content/index.ts`'s transient debug line was reverted back to exactly `export {};`)

## Accomplishments

- **Task 1 (Load unpacked):** Human ran `npm run build`, loaded `dist/local/` via `chrome://extensions` -> Developer mode -> Load unpacked. Extension card appeared with no error banner; Errors page confirmed empty. Approved.
- **Task 2 (Windows HMR spike):** Human ran `npm run dev` against a real `youtube.com/watch` tab and confirmed live HMR of the content script, with no manual extension reload needed for any edit after the correct directory was loaded.
- **Methodology gap found and documented:** the first HMR attempt showed no update at all, with no error anywhere. Root cause: `npm run dev` (`vite --mode unpacked`) carries no `--outDir` flag, so it defaults to plain `dist/`, while `build:local` (`vite build --mode unpacked --outDir dist/local`) is a one-shot snapshot written to a sibling directory the dev server never touches. The first attempt had loaded `dist/local/` — Task 1's frozen build, already disconnected from the dev server — rather than the dev server's real live output. Confirmed by diffing the two manifests: `dist/local/manifest.json` resolves the content script to a static `assets/index.ts-*.js` bundle and carries neither `externally_connectable` nor a wildcard `web_accessible_resources` entry; the real dev-mode `dist/manifest.json` resolves it to CRXJS's `src/content/index.ts-loader.js` dev shim and carries both — the machinery HMR actually depends on. Reloading against plain `dist/` immediately fixed it.
- **Windows/CRXJS/Vite-8 HMR risk (STATE.md Blockers/Concerns, RESEARCH.md LOW-MEDIUM confidence flag) is now CLEARED**, not just downgraded: no `EBUSY`/chokidar failure on dev-server start, and content-script HMR worked automatically end-to-end against a real YouTube tab on this exact machine — better than even the plan's "partial pass" (manual-reload) fallback.

## Task Commits

Both tasks were `type="checkpoint:human-verify"` — no code changes were produced by either checkpoint itself. The only file touched during verification (`src/content/index.ts`, a transient `console.log('hmr-check')` added per Task 2 step 3) was reverted back to exactly `export {};` before this summary was written; `git status --short src/content/index.ts` is clean.

**Plan metadata:** (this commit) — SUMMARY.md, STATE.md, ROADMAP.md

## Files Created/Modified

None — this plan performed manual verification only. `src/content/index.ts` was transiently modified and reverted during Task 2's HMR check; no net diff remains.

## Decisions Made

See `key-decisions` in frontmatter. The load-bearing one: the dev server's live output directory (plain `dist/`) is distinct from the one-shot `build:local` snapshot (`dist/local/`) — loading the wrong one produces a silent HMR failure with no error message anywhere, which is exactly what tripped up the first verification attempt.

## Deviations from Plan

None — plan executed exactly as written. Both checkpoints resolved "approved" through direct human interaction, per the plan's own resume-signal contract. The Task 2 methodology gap (loading `dist/local/` instead of `dist/`) was a human-side procedural miss during verification, not a deviation from the plan's instructions — the plan's Task 2 steps already say "Load the dev build (from wherever `npm run dev` writes its output ... using the dev output directory)"; the miss was in identifying which directory that actually is on a second attempt, now documented above so it does not recur.

## Issues Encountered

The first Task 2 attempt showed no HMR update and no error, which read initially as a possible real failure of the Windows/CRXJS/Vite-8 HMR path RESEARCH.md flagged as LOW-MEDIUM confidence. Root-caused (see Accomplishments) to loading the wrong output directory rather than any actual dev-server or file-watcher defect. Resolved by reloading the correct directory; no code or config change was required.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

Phase 1 is complete: all 6 plans executed, both manual verification gaps closed by direct human observation, and the carried-forward Windows HMR risk is cleared rather than deferred. `npm run build` remains the single ground-truth command for ENG-01/ENG-02/DIST-07 (established in Plan 01-05); this plan adds the human confirmation that its output actually behaves correctly in a real Chrome browser and that `npm run dev` is a viable local-iteration loop on this machine — with the one caveat now documented: always load plain `dist/`, never `dist/local/`, while `npm run dev` is running.

Phase 2 (Pure Decision Core and Selector Registry) can proceed with no open Phase 1 blockers.

---
*Phase: 01-build-skeleton-and-packaging-spine*
*Completed: 2026-08-14*

## Self-Check: PASSED

`src/content/index.ts` confirmed present and matching exactly `export {};` (`git status --short src/content/index.ts` empty). No other files were created or modified by this plan, so no further existence checks apply. No commit hashes to verify prior to this plan's own metadata commit.
