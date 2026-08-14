import type { Action } from '../core/types';

/**
 * Execution-layer margin applied when writing video.currentTime for a
 * 'seek' Action -- distinct from decide.ts's own SEEK_EPSILON (0.25s),
 * which gates whether decide() re-issues a seek at all. Landing at
 * `duration - EXEC_SEEK_MARGIN` puts currentTime past
 * `duration - SEEK_EPSILON`, so the next tick's snapshot does not trigger a
 * redundant re-seek -- the two constants compose by this arithmetic
 * relationship, not by accident, and EXEC_SEEK_MARGIN must stay
 * meaningfully smaller than SEEK_EPSILON or that composition breaks.
 *
 * This margin applies only to the ad's own duration at the moment of
 * skipping -- it must never grow large enough to silently trim real video
 * content.
 */
export const EXEC_SEEK_MARGIN = 0.1;

/**
 * Shared by 'restore-playback-rate' and 'set-playback-rate': both write
 * video.playbackRate wrapped in the same try/catch-and-ignore pattern as
 * the seek write, since some ad players reject playbackRate writes too.
 */
function writeRateOrIgnore(video: HTMLVideoElement, value: number): void {
  try {
    video.playbackRate = value;
  } catch {
    // Some ad players reject playbackRate writes, or the element detaches
    // mid-operation.
  }
}

/**
 * applyAction(video, action) -- the only place decide()'s Action output
 * becomes a real video.muted / video.currentTime / video.playbackRate
 * write. Applies the action faithfully and unconditionally: decide() has
 * already resolved the when/what, this function's only job is exact
 * application, in the order it is called.
 *
 * A null video (detached mid-tick) is a silent no-op, not an error.
 */
export function applyAction(video: HTMLVideoElement | null, action: Action): void {
  if (video === null) return;

  switch (action.type) {
    case 'mute': {
      try {
        video.muted = true;
      } catch {
        // Some ad players reject muted writes, or the element detaches
        // mid-operation -- content.js's own established precedent for
        // fallible player-DOM writes.
      }
      break;
    }
    case 'seek': {
      try {
        video.currentTime = Math.max(0, action.to - EXEC_SEEK_MARGIN);
      } catch {
        // Some ad players reject currentTime writes, or the element
        // detaches mid-operation -- content.js's own established
        // precedent for fallible player-DOM writes.
      }
      break;
    }
    case 'restore-mute': {
      // Unconditional -- decide() already resolved when to restore and to
      // what; no read-before-write guard on the current video.muted value.
      try {
        video.muted = action.to;
      } catch {
        // Some ad players reject muted writes, or the element detaches
        // mid-operation -- content.js's own established precedent for
        // fallible player-DOM writes. Guarding this write matters more than
        // the others: teardown() calls applyActions() with a
        // 'restore-mute' action, and an uncaught throw here would skip
        // teardown()'s subsequent sessionController?.abort() call.
      }
      break;
    }
    case 'restore-playback-rate': {
      writeRateOrIgnore(video, action.to);
      break;
    }
    case 'set-playback-rate': {
      writeRateOrIgnore(video, action.rate);
      break;
    }
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

/**
 * applyActions(video, actions) -- applies every action in the array's own
 * order. No batching, no dedup, no reordering: a for...of loop is the
 * entire ordering mechanism, which is exactly what SKIP-05's
 * mute-before-seek guarantee and SAFE-02's ordering guarantee require.
 */
export function applyActions(video: HTMLVideoElement | null, actions: Action[]): void {
  for (const action of actions) {
    applyAction(video, action);
  }
}
