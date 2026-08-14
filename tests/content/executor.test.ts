// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Action } from '../../src/core/types';
import { applyAction, applyActions } from '../../src/content/executor';

/**
 * happy-dom's HTMLMediaElement defines muted/currentTime/playbackRate as
 * configurable accessor properties on the prototype (standard class
 * get/set syntax). Shadowing them with an own property on the instance via
 * Object.defineProperty lets us record write order and the exact value
 * written, without happy-dom's own currentTime/playbackRate coercion (which
 * clamps non-finite values, irrelevant here) getting in the way.
 */
interface InstrumentedVideo {
  video: HTMLVideoElement;
  writeOrder: string[];
  values: { muted: boolean; currentTime: number; playbackRate: number };
}

function createInstrumentedVideo(): InstrumentedVideo {
  const video = document.createElement('video');
  document.body.appendChild(video);

  const writeOrder: string[] = [];
  const values = { muted: false, currentTime: 0, playbackRate: 1 };

  Object.defineProperty(video, 'muted', {
    configurable: true,
    get: () => values.muted,
    set: (v: boolean) => {
      writeOrder.push('muted');
      values.muted = v;
    },
  });

  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => values.currentTime,
    set: (v: number) => {
      writeOrder.push('currentTime');
      values.currentTime = v;
    },
  });

  Object.defineProperty(video, 'playbackRate', {
    configurable: true,
    get: () => values.playbackRate,
    set: (v: number) => {
      writeOrder.push('playbackRate');
      values.playbackRate = v;
    },
  });

  return { video, writeOrder, values };
}

describe('applyActions() -- mute-before-seek ordering and seek margin', () => {
  it('writes muted strictly before currentTime and applies the seek margin (mute-before-seek)', () => {
    const { video, writeOrder, values } = createInstrumentedVideo();
    const actions: Action[] = [{ type: 'mute' }, { type: 'seek', to: 15 }];

    applyActions(video, actions);

    expect(writeOrder).toEqual(['muted', 'currentTime']);
    expect(values.currentTime).toBeLessThan(15);
    expect(values.currentTime).toBeGreaterThanOrEqual(15 - 0.15);
  });
});

describe('applyAction() -- restore, set-playback-rate, and edge cases', () => {
  it('restore-mute unconditional: sets video.muted to action.to with no guard on the current value', () => {
    const { video, values } = createInstrumentedVideo();
    values.muted = true; // simulate: video is currently muted (from the ad)

    applyAction(video, { type: 'restore-mute', to: false });

    expect(values.muted).toBe(false);
  });

  it('restore-playback-rate precision: writes action.to exactly, e.g. 1.75 stays exactly 1.75', () => {
    const { video, values } = createInstrumentedVideo();

    applyAction(video, { type: 'restore-playback-rate', to: 1.75 });

    expect(values.playbackRate).toBe(1.75);
  });

  it('restore-playback-rate boundary: 0.25 and 2 both land at exactly that value', () => {
    const low = createInstrumentedVideo();
    applyAction(low.video, { type: 'restore-playback-rate', to: 0.25 });
    expect(low.values.playbackRate).toBe(0.25);

    const high = createInstrumentedVideo();
    applyAction(high.video, { type: 'restore-playback-rate', to: 2 });
    expect(high.values.playbackRate).toBe(2);
  });

  it('empty actions: applyActions(video, []) performs zero writes', () => {
    const { video, writeOrder } = createInstrumentedVideo();

    applyActions(video, []);

    expect(writeOrder).toEqual([]);
  });

  it('set-playback-rate: sets video.playbackRate to action.rate', () => {
    const { video, values } = createInstrumentedVideo();

    applyAction(video, { type: 'set-playback-rate', rate: 16 });

    expect(values.playbackRate).toBe(16);
  });

  it('null video: applyAction(null, action) does not throw', () => {
    expect(() => {
      applyAction(null, { type: 'mute' });
    }).not.toThrow();
  });
});
