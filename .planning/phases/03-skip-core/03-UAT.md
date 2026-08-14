---
status: testing
phase: 03-skip-core
source: [03-VERIFICATION.md]
started: 2026-08-14T11:00:00Z
updated: 2026-08-14T11:00:00Z
---

## Current Test

number: 1
name: Real player-controls and audio-perception pass (SAFE-01, cross-checks SKIP-05)
expected: |
  Load dist/local (npm run build:local) unpacked in a real Chrome profile on a real
  youtube.com/watch video known to carry pre-roll/mid-roll ads. Scrub the timeline, change
  quality, toggle fullscreen, toggle theater mode, open the speed menu, use j/k/l and
  arrow-key shortcuts, both during and outside an ad break. Every control should behave
  exactly as without the extension; no ad audio should ever be audible beyond the brief
  accepted visible-frame window (~100-300ms).
awaiting: user response

## Tests

### 1. Real player-controls and audio-perception pass (SAFE-01, cross-checks SKIP-05)
expected: Load dist/local unpacked in a real Chrome profile on a real youtube.com/watch video with pre-roll/mid-roll ads. Scrub the timeline, change quality, toggle fullscreen, toggle theater mode, open the speed menu, use j/k/l and arrow-key shortcuts, both during and outside an ad break. Every control behaves exactly as without the extension; no ad audio is ever audible beyond the accepted ~100-300ms visible-frame window.
result: [pending]

### 2. Real production-build timing budget (SKIP-06)
expected: With devtools performance trace or console timestamps, load dist/local on a real YouTube watch page and time from navigation/page-load to the first observable ad-showing reaction. Detection reacts within roughly 300ms. If not, revisit RESEARCH.md's Open Question 1 (measure against dist/local, not npm run dev).
result: [pending]

### 3. Seek-margin assumption against YouTube's real ad player (RESEARCH.md Assumption A1)
expected: Observe several real pre-roll/mid-roll/pod ads with the built extension active. video.currentTime = duration - EXEC_SEEK_MARGIN (0.1s) reliably triggers YouTube's own roll-to-content logic -- no stall, no ended failing to fire, no visible frame beyond ~100-300ms.
result: [pending]

### 4. Real YouTube Premium session (SAFE-06)
expected: If a Premium account is available, load the extension on a Premium-authenticated session and browse several videos. No console errors, no CPU/interval overhead beyond idle baseline, playbackRate/muted never mutated. If no Premium account is available, record that explicitly rather than silently skipping.
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
