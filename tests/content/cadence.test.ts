// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCadence, type CadenceCallbacks } from '../../src/content/cadence';

let player: HTMLElement;

beforeEach(() => {
  player = document.createElement('div');
  player.id = 'movie_player';
  document.body.appendChild(player);
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('startCadence()', () => {
  it('calls onTick once synchronously before returning, then coalesces two rapid class mutations into exactly one additional tick', async () => {
    vi.useFakeTimers();
    try {
      const onTick = vi.fn();
      const onNavigate = vi.fn();
      const callbacks: CadenceCallbacks = { onTick, onNavigate };

      startCadence(callbacks);
      expect(onTick).toHaveBeenCalledTimes(1);

      // Two synchronous class mutations before any microtask/frame flush.
      // The observer only cares that the class attribute changed, not what
      // value it holds, so arbitrary non-selector-shaped values are used
      // here rather than a real registry selector string (ENG-05).
      player.className = 'mutated-once';
      player.className = 'mutated-twice';

      await vi.advanceTimersByTimeAsync(16);

      expect(onTick).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
