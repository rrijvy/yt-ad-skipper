import { describe, expect, it } from 'vitest';
import { decide } from '../../src/core/decide';
import type { DecisionState, PlayerSnapshot, Signal } from '../../src/core/types';

function snapshot(overrides: Partial<Omit<PlayerSnapshot, never>> = {}): Signal {
  return {
    type: 'snapshot',
    adShowing: false,
    currentTime: 0,
    duration: 120,
    playbackRate: 1,
    muted: false,
    isLive: false,
    videoIdentity: 'v1',
    ...overrides,
  };
}

describe('decide()', () => {
  it('Premium account never shown an ad stays idle across ticks', () => {
    const idle: DecisionState = { phase: 'idle' };

    const [state1, actions1] = decide(idle, snapshot({ adShowing: false }));
    expect(state1).toEqual({ phase: 'idle' });
    expect(actions1).toEqual([]);

    const [state2, actions2] = decide(state1, snapshot({ adShowing: false }));
    expect(state2).toEqual({ phase: 'idle' });
    expect(actions2).toEqual([]);
  });
});
