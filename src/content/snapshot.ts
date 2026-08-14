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

  const adShowing = resolve('adShowingClass', player, { silent: true }).element !== null;
  // Placeholder for this task's one test (no live-indicator class in the
  // fixture). Task 2 replaces this with the full defense-in-depth OR.
  const isLive = !Number.isFinite(duration);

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
