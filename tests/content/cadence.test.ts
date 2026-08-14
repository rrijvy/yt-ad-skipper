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

  it('triggers a coalesced tick on a durationchange video event', async () => {
    vi.useFakeTimers();
    try {
      const video = document.createElement('video');
      video.className = 'html5-main-video';
      player.appendChild(video);

      const onTick = vi.fn();
      const onNavigate = vi.fn();
      startCadence({ onTick, onNavigate });
      const before = onTick.mock.calls.length;

      video.dispatchEvent(new Event('durationchange'));
      await vi.advanceTimersByTimeAsync(16);

      expect(onTick.mock.calls.length).toBe(before + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('calls onNavigate, not onTick, on yt-navigate-finish', () => {
    const onTick = vi.fn();
    const onNavigate = vi.fn();
    startCadence({ onTick, onNavigate });
    const before = onTick.mock.calls.length;

    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onTick.mock.calls.length).toBe(before);
  });

  it('abort clears interval so no further onTick calls occur after 2000ms', () => {
    vi.useFakeTimers();
    try {
      const onTick = vi.fn();
      const onNavigate = vi.fn();
      const controller = startCadence({ onTick, onNavigate });
      const before = onTick.mock.calls.length;

      controller.abort();
      vi.advanceTimersByTime(2000);

      expect(onTick.mock.calls.length).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it('primary path: a mutation-triggered tick fires within one frame, well under the 1000ms safety-net interval', async () => {
    vi.useFakeTimers();
    try {
      const onTick = vi.fn();
      const onNavigate = vi.fn();
      startCadence({ onTick, onNavigate });
      const before = onTick.mock.calls.length;

      player.className = 'mutated-once';
      await vi.advanceTimersByTimeAsync(16);

      expect(onTick.mock.calls.length).toBe(before + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('CR-01: retries attaching the primary observer once #movie_player appears after a cold start with no player present', async () => {
    // Cold-navigation case: no #movie_player in the document at all when
    // startCadence() is called (document_start races ahead of the page's
    // own DOM), matching a genuine navigation rather than an SPA transition.
    document.body.innerHTML = '';

    vi.useFakeTimers();
    try {
      const onTick = vi.fn();
      const onNavigate = vi.fn();
      startCadence({ onTick, onNavigate });
      const before = onTick.mock.calls.length;

      // Player appears shortly after, as it does once the page's own DOM
      // finishes constructing.
      const lateplayer = document.createElement('div');
      lateplayer.id = 'movie_player';
      document.body.appendChild(lateplayer);

      // Flush the bootstrap MutationObserver's microtask queue, then mutate
      // the now-attached player's class to prove the primary (not just the
      // safety-net) signal is live.
      await vi.advanceTimersByTimeAsync(0);
      lateplayer.className = 'mutated-once';
      await vi.advanceTimersByTimeAsync(16);

      expect(onTick.mock.calls.length).toBeGreaterThan(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
