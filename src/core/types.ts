/**
 * Pure ad-decision core types.
 *
 * This module lives under src/core/**, which tsconfig.core.json compiles with
 * lib: ["ES2022"] (no "DOM") and types: [] (no @types/chrome ambient global).
 * Any reference to document, window, HTMLElement, or chrome here is a compile
 * error, not a convention — see tsconfig.core.json.
 */

/** A snapshot of the player state read from the page at a single instant. */
export interface PlayerSnapshot {
  adShowing: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  muted: boolean;
  isLive: boolean;
  videoIdentity: string;
}

/** The input to decide(): either a fresh player snapshot, or a teardown notice. */
export type Signal = ({ type: 'snapshot' } & PlayerSnapshot) | { type: 'teardown' };

/** The decision core's own state, independent of any DOM/host state. */
export type DecisionState =
  | { phase: 'idle' }
  | {
      phase: 'ad-active';
      videoIdentity: string;
      userRateBeforeAd: number;
      userMutedBeforeAd: boolean;
    }
  | { phase: 'torn-down' };

/** A side effect decide() asks its (impure) caller to perform. */
export type Action =
  | { type: 'mute' }
  | { type: 'restore-mute'; to: boolean }
  | { type: 'seek'; to: number }
  | { type: 'set-playback-rate'; rate: number }
  | { type: 'restore-playback-rate'; to: number };
