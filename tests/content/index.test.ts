// @vitest-environment happy-dom
import '@webext-core/fake-browser/auto';
import { fakeBrowser } from '@webext-core/fake-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SELECTORS } from '../../src/content/selectors/registry';

/**
 * ENG-05's selector-centralization ESLint rule flags a bare 'ad-showing' /
 * 'ad-interrupting' literal even without a leading dot (the registry's own
 * pattern is dot-optional for those two, unlike the '.ytp-'-prefixed
 * family) -- pull the real class name from the registry at runtime instead
 * of writing it as a string literal in this file.
 */
const AD_SHOWING_CLASS = SELECTORS.adShowingClass.candidates[0].slice(1);

interface Fixture {
  player: HTMLDivElement;
  video: HTMLVideoElement;
  skipButtonEl: HTMLButtonElement;
}

/**
 * Builds a fresh #movie_player / <video> / skip-button fixture tree,
 * appended to document.body, matching content.js's real DOM shape closely
 * enough for resolve()'s registry candidates to match.
 */
function buildFixture(opts: { adShowing: boolean; muted: boolean; duration?: number }): Fixture {
  const player = document.createElement('div');
  player.id = 'movie_player';
  if (opts.adShowing) {
    player.classList.add(AD_SHOWING_CLASS);
  }

  const video = document.createElement('video');
  video.className = 'html5-main-video';
  Object.defineProperty(video, 'duration', { value: opts.duration ?? 15, configurable: true });
  video.currentTime = 0;
  video.muted = opts.muted;
  player.appendChild(video);

  const skipButtonEl = document.createElement('button');
  skipButtonEl.className = 'ytp-ad-skip-button';
  player.appendChild(skipButtonEl);

  document.body.appendChild(player);

  return { player, video, skipButtonEl };
}

beforeEach(() => {
  document.body.innerHTML = '';
  fakeBrowser.reset();
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('content/index.ts orchestrator', () => {
  it('happy path: pre-roll ad mutes, seeks near duration, and clicks the skip button exactly once', async () => {
    const { video, skipButtonEl } = buildFixture({ adShowing: true, muted: false });
    const clickSpy = vi.spyOn(skipButtonEl, 'click');

    const mod = await import('../../src/content/index');

    // startCadence() ticks once synchronously before returning (Plan
    // 03-05), which already ran during the import above -- clear the click
    // count from that implicit tick so this assertion measures exactly one
    // deliberate, directly-invoked handleTick() call, per this test's own
    // "deterministic, directly-invoked assertion point" purpose.
    clickSpy.mockClear();

    mod.handleTick();

    expect(video.muted).toBe(true);
    expect(video.currentTime).toBeLessThan(15);
    expect(video.currentTime).toBeGreaterThanOrEqual(15 - 0.15);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
