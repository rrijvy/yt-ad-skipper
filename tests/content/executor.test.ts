// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Action } from '../../src/core/types';
import { applyActions } from '../../src/content/executor';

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
