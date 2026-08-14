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

  it('a NaN duration never produces a seek action', () => {
    const idle: DecisionState = { phase: 'idle' };
    const [, actions] = decide(idle, snapshot({ adShowing: true, duration: NaN }));
    expect(actions.some((a) => a.type === 'seek')).toBe(false);
  });

  it('an Infinity duration on a live stream never produces a seek action', () => {
    const idle: DecisionState = { phase: 'idle' };
    const [, actions] = decide(
      idle,
      snapshot({ adShowing: true, duration: Infinity, isLive: true }),
    );
    expect(actions.some((a) => a.type === 'seek')).toBe(false);
  });

  it('an implausible 3600-second duration never produces a seek action', () => {
    const idle: DecisionState = { phase: 'idle' };
    const [, actions] = decide(idle, snapshot({ adShowing: true, duration: 3600 }));
    expect(actions.some((a) => a.type === 'seek')).toBe(false);
  });

  it('an ad pod seeks to the end of each ad in the pod', () => {
    const idle: DecisionState = { phase: 'idle' };

    const [state1, actions1] = decide(
      idle,
      snapshot({ adShowing: true, videoIdentity: 'v1', duration: 15, currentTime: 0 }),
    );
    expect(actions1).toContainEqual({ type: 'seek', to: 15 });

    const [, actions2] = decide(
      state1,
      snapshot({ adShowing: true, videoIdentity: 'v1', duration: 20, currentTime: 0 }),
    );
    expect(actions2).toContainEqual({ type: 'seek', to: 20 });
  });

  it('an element swap mid-ad resets the restore baseline, not stale state', () => {
    const idle: DecisionState = { phase: 'idle' };

    const [state1] = decide(
      idle,
      snapshot({ adShowing: true, videoIdentity: 'v1', playbackRate: 2, muted: false }),
    );

    const [state2] = decide(
      state1,
      snapshot({ adShowing: true, videoIdentity: 'v2', playbackRate: 1, muted: false }),
    );

    const [, actions3] = decide(
      state2,
      snapshot({ adShowing: false, videoIdentity: 'v2', playbackRate: 1, muted: false }),
    );

    expect(actions3).toContainEqual({ type: 'restore-playback-rate', to: 1 });
    expect(actions3).not.toContainEqual({ type: 'restore-playback-rate', to: 2 });
  });

  it('a user who mutes during an ad is restored to muted, not unmuted', () => {
    const idle: DecisionState = { phase: 'idle' };

    const [state1] = decide(idle, snapshot({ adShowing: true, muted: true }));

    const [, actions2] = decide(state1, snapshot({ adShowing: false, muted: true }));

    expect(actions2).toContainEqual({ type: 'restore-mute', to: true });
    expect(actions2).not.toContainEqual({ type: 'restore-mute', to: false });
  });

  it("restores the user's own playback rate when the ad ends", () => {
    const idle: DecisionState = { phase: 'idle' };

    const [state1] = decide(idle, snapshot({ adShowing: true, playbackRate: 1.75 }));

    const [, actions2] = decide(state1, snapshot({ adShowing: false, playbackRate: 1.75 }));

    expect(actions2).toContainEqual({ type: 'restore-playback-rate', to: 1.75 });
  });

  it('a teardown mid-ad restores mute and playback rate before tearing down', () => {
    const idle: DecisionState = { phase: 'idle' };

    const [state1] = decide(
      idle,
      snapshot({ adShowing: true, playbackRate: 1.5, muted: true }),
    );

    const [state2, actions2] = decide(state1, { type: 'teardown' });

    expect(state2).toEqual({ phase: 'torn-down' });
    expect(actions2).toContainEqual({ type: 'restore-mute', to: true });
    expect(actions2).toContainEqual({ type: 'restore-playback-rate', to: 1.5 });
  });
});
