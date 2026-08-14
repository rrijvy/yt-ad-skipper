/**
 * Turns the real, live DOM into a PlayerSnapshot faithful enough for
 * decide()'s existing safety guards (MAX_PLAUSIBLE_AD_SECONDS, SEEK_EPSILON,
 * Number.isFinite(duration)) to do their job.
 *
 * Never caches or re-queries a <video> element itself — the caller
 * (cadence.ts, Plan 03-05) re-queries fresh every tick, since the element
 * gets swapped on quality changes and ad transitions without the video
 * identity changing (PITFALLS.md: "The <video> element is not stable").
 */
import { resolve } from './selectors/resolve';
import { deriveVideoIdentity } from './videoIdentity';
import type { PlayerSnapshot } from '../core/types';

/**
 * Resolves the shared <video> element. Tries a scoped, silent query under
 * `player` first — a miss there is common during a quality-change or
 * ad-transition swap, not a real signal. Falls back to a NON-silent
 * document-level query: a video missing from the entire document is real
 * selector drift and must keep warning (RESEARCH.md's own worked example
 * silences both calls; this deliberately does not, per this plan's
 * prohibition).
 */
export function resolveVideoElement(player: Element): HTMLVideoElement | null {
  const scoped = resolve('video', player, { silent: true });
  const element = scoped.element ?? resolve('video', document).element;
  return element instanceof HTMLVideoElement ? element : null;
}

/**
 * Constructs every PlayerSnapshot field faithfully from the currently-passed
 * player/video references — never caches or re-queries an element itself.
 */
export function buildSnapshot(
  player: Element,
  video: HTMLVideoElement | null,
): PlayerSnapshot {
  const currentTime = video ? video.currentTime : 0;
  const duration = video ? video.duration : NaN;
  const playbackRate = video ? video.playbackRate : 1;
  const muted = video ? video.muted : false;

  // Queried from `document`, not `player`: `.ad-showing`/`.ad-interrupting`/
  // `.ytp-live` land on the player element ITSELF (verified against
  // content.js and FEATURES.md -- "#movie_player gains the ad-showing
  // class"), and Element.querySelector() never matches its own calling
  // element, only descendants. `player` is unused by these two calls as a
  // result -- querying from `document` (the same root `resolve('player',
  // document)` itself uses) is what actually finds the class the player
  // element carries. Rule-1 deviation from this task's literal action text,
  // which specified `player` as the root for both calls.
  const adShowing = resolve('adShowingClass', document, { silent: true }).element !== null;
  // Defense-in-depth: either signal alone is sufficient. The liveIndicator
  // class covers the common case; the Number.isFinite(duration) check is
  // the same guard decide() already applies independently (Phase 2,
  // unchanged) -- this is not the sole mechanism protecting a live stream
  // from being seeked.
  const isLive =
    resolve('liveIndicator', document, { silent: true }).element !== null ||
    !Number.isFinite(duration);

  return {
    adShowing,
    currentTime,
    duration,
    playbackRate,
    muted,
    isLive,
    videoIdentity: deriveVideoIdentity(location.href),
  };
}
