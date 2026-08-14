import type { Action, DecisionState, Signal } from './types';

/**
 * Realistic single ads run under roughly 90 seconds per this project's own
 * prior research; 120 gives margin without coming anywhere near the
 * 3600-second pathological case that must never seek.
 */
const MAX_PLAUSIBLE_AD_SECONDS = 120;

/**
 * Avoids re-issuing a seek action purely from floating-point currentTime
 * jitter once a seek has already landed near duration.
 */
const SEEK_EPSILON = 0.25;

/** Baseline restore actions captured when an ad started, replayed when it ends or on teardown. */
function restoreActions(state: {
  userMutedBeforeAd: boolean;
  userRateBeforeAd: number;
}): Action[] {
  return [
    { type: 'restore-mute', to: state.userMutedBeforeAd },
    { type: 'restore-playback-rate', to: state.userRateBeforeAd },
  ];
}

/**
 * decide(state, signal) -> [nextState, actions]
 *
 * The pure ad-decision core. Zero DOM access, zero chrome.* references —
 * enforced by tsconfig.core.json's lib/types axes, not merely by convention.
 */
export function decide(state: DecisionState, signal: Signal): [DecisionState, Action[]] {
  switch (signal.type) {
    case 'teardown': {
      if (state.phase === 'ad-active') {
        return [{ phase: 'torn-down' }, restoreActions(state)];
      }
      return [{ phase: 'torn-down' }, []];
    }
    case 'snapshot': {
      if (state.phase === 'torn-down') {
        // Absorbing state — a new decide() state is created by the caller
        // on re-attach; this function never resurrects one.
        return [state, []];
      }

      if (!signal.adShowing) {
        if (state.phase === 'ad-active') {
          return [{ phase: 'idle' }, restoreActions(state)];
        }
        return [{ phase: 'idle' }, []];
      }

      const isRisingEdge =
        state.phase === 'idle' ||
        (state.phase === 'ad-active' && state.videoIdentity !== signal.videoIdentity);

      const nextState: DecisionState = isRisingEdge
        ? {
            phase: 'ad-active',
            videoIdentity: signal.videoIdentity,
            userRateBeforeAd: signal.playbackRate,
            userMutedBeforeAd: signal.muted,
          }
        : state;

      const actions: Action[] = [];
      if (!signal.muted) {
        actions.push({ type: 'mute' });
      }

      const plausible =
        Number.isFinite(signal.duration) &&
        signal.duration > 0 &&
        signal.duration <= MAX_PLAUSIBLE_AD_SECONDS;
      if (plausible && signal.currentTime < signal.duration - SEEK_EPSILON) {
        actions.push({ type: 'seek', to: signal.duration });
      }

      return [nextState, actions];
    }
    default: {
      const _exhaustive: never = signal;
      return _exhaustive;
    }
  }
}
