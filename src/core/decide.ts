import type { Action, DecisionState, Signal } from './types';

/**
 * decide(state, signal) -> [nextState, actions]
 *
 * The pure ad-decision core. Zero DOM access, zero chrome.* references —
 * enforced by tsconfig.core.json's lib/types axes, not merely by convention.
 */
export function decide(state: DecisionState, signal: Signal): [DecisionState, Action[]] {
  switch (signal.type) {
    case 'teardown': {
      return [{ phase: 'torn-down' }, []];
    }
    case 'snapshot': {
      return [{ phase: 'idle' }, []];
    }
    default: {
      const _exhaustive: never = signal;
      return _exhaustive;
    }
  }
}
