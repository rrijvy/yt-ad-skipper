/**
 * The single place every YouTube selector string in this repository may
 * live. `resolve()` (in `./resolve.ts`) is the only function permitted to
 * query the DOM with one of these strings — everywhere else, a
 * selector-shaped string literal or a raw `document.querySelector*` /
 * `document.getElementById` call is an ESLint error (see
 * `eslint.config.mjs`'s selector-centralization block).
 *
 * Values below are read directly from this repository's own `content.js`
 * reference prototype, not invented.
 */

export interface SelectorSpec {
  id: string;
  description: string;
  candidates: readonly string[];
  criticality: 'critical' | 'degraded';
  lastVerified: string;
  /**
   * Reserved, unused by every entry in this phase. Phase 6's CSS generator
   * will use this to flag which registry entries also drive `hide-ads.css`.
   */
  cosmetic?: boolean;
}

export const SELECTORS = {
  player: {
    id: 'player',
    description: 'The video player container that carries the ad-showing class',
    candidates: ['#movie_player', '.html5-video-player'],
    criticality: 'critical',
    lastVerified: '2026-08-14',
  },
  adShowingClass: {
    id: 'adShowingClass',
    description: 'CSS class present on the player element while an in-stream ad plays',
    candidates: ['.ad-showing', '.ad-interrupting'],
    criticality: 'critical',
    lastVerified: '2026-08-14',
  },
  skipButton: {
    id: 'skipButton',
    description: 'Clickable button that dismisses or closes an ad unit',
    candidates: [
      '.ytp-ad-skip-button',
      '.ytp-ad-skip-button-modern',
      '.ytp-skip-ad-button',
      '.ytp-featured-product-close-button',
      '.ytp-suggested-action-badge-dismiss-button-icon',
    ],
    criticality: 'degraded',
    lastVerified: '2026-08-14',
  },
  video: {
    id: 'video',
    description: 'The shared <video> element carrying both real content and in-stream ad media',
    candidates: ['video.html5-main-video'],
    criticality: 'critical',
    lastVerified: '2026-08-14',
  },
  liveIndicator: {
    id: 'liveIndicator',
    description: 'CSS class present on the player during a live broadcast',
    candidates: ['.ytp-live'],
    criticality: 'degraded',
    lastVerified: '2026-08-14',
  },
} as const satisfies Record<string, SelectorSpec>;

export type SelectorId = keyof typeof SELECTORS;
