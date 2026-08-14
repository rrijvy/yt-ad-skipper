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
import { SELECTORS } from './selectors/registry';
import { deriveVideoIdentity } from './videoIdentity';
import type { PlayerSnapshot } from '../core/types';

/**
 * `.ad-showing`/`.ad-interrupting`/`.ytp-live` land on the player element
 * ITSELF (verified against content.js and FEATURES.md -- "#movie_player
 * gains the ad-showing class"), so a `player.classList.contains(...)` check
 * -- not a `querySelector` scoped under `player` -- is what actually finds
 * them (`Element.querySelector()` never matches its own calling element,
 * only descendants). Checking every registry candidate (not just index 0)
 * keeps this faithful to `resolve()`'s own candidate-list contract, since
 * `adShowingClass` currently has two.
 *
 * Selector strings still live only in registry.ts (candidates are read from
 * `SELECTORS`, stripped of their leading `.`, the same way the test files
 * already do), and this scopes the check to the real player element instead
 * of falling back to `document.querySelector`, which could otherwise match
 * an unrelated element elsewhere on the page carrying the same class name
 * (WR-02).
 */
function playerHasClass(player: Element, candidates: readonly string[]): boolean {
  return candidates.some((candidate) => player.classList.contains(candidate.slice(1)));
}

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

  // Scoped to `player` itself via classList.contains(), not a `document`-
  // wide querySelector (WR-02): `.ad-showing`/`.ad-interrupting`/`.ytp-live`
  // land on the player element ITSELF (verified against content.js and
  // FEATURES.md -- "#movie_player gains the ad-showing class"), so a
  // `document`-rooted query risks matching the *first* element anywhere on
  // the page carrying that exact class name -- a recommendation thumbnail,
  // a "LIVE" badge, an end-screen overlay -- rather than the real player.
  const adShowing = playerHasClass(player, SELECTORS.adShowingClass.candidates);
  // Defense-in-depth: either signal alone is sufficient. The liveIndicator
  // class covers the common case; the Number.isFinite(duration) check is
  // the same guard decide() already applies independently (Phase 2,
  // unchanged) -- this is not the sole mechanism protecting a live stream
  // from being seeked.
  const isLive = playerHasClass(player, SELECTORS.liveIndicator.candidates) || !Number.isFinite(duration);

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
