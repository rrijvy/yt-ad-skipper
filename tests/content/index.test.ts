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

  it('gating: settings.enabled/skipVideoAds=false blocks the entire decide/executor/click pass, even with adShowing true', async () => {
    const { player, video, skipButtonEl } = buildFixture({ adShowing: false, muted: false });
    const clickSpy = vi.spyOn(skipButtonEl, 'click');

    const mod = await import('../../src/content/index');
    const { settings } = await import('../../src/content/settings');

    // Make the fixture ad-showing only after import, so this test isolates
    // the gated call from startCadence's own implicit initial tick (which
    // ran against a non-ad-showing fixture and therefore already did
    // nothing, by construction).
    player.classList.add(AD_SHOWING_CLASS);
    settings.skipVideoAds = false;

    mod.handleTick();

    expect(video.muted).toBe(false);
    expect(video.currentTime).toBe(0);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('Premium: adShowing never true across three ticks never writes to the video or clicks the skip button', async () => {
    const { video, skipButtonEl } = buildFixture({ adShowing: false, muted: false });
    const clickSpy = vi.spyOn(skipButtonEl, 'click');

    const mod = await import('../../src/content/index');

    mod.handleTick();
    mod.handleTick();
    mod.handleTick();

    expect(video.muted).toBe(false);
    expect(video.currentTime).toBe(0);
    expect(video.playbackRate).toBe(1);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('restore-before-abort: teardown() applies restore actions to the video before aborting sessionController', async () => {
    const { video } = buildFixture({ adShowing: true, muted: false });

    const mod = await import('../../src/content/index');

    // Reach 'ad-active' state with a captured restore baseline
    // (userMutedBeforeAd: false).
    mod.handleTick();
    expect(video.muted).toBe(true);

    const order: string[] = [];
    let mutedValue = video.muted;
    Object.defineProperty(video, 'muted', {
      configurable: true,
      get: () => mutedValue,
      set: (v: boolean) => {
        order.push('muted-write');
        mutedValue = v;
      },
    });

    const abortSpy = vi.spyOn(AbortController.prototype, 'abort').mockImplementation(() => {
      order.push('abort');
    });

    mod.teardown();

    const writeIndex = order.indexOf('muted-write');
    const abortIndex = order.indexOf('abort');
    expect(writeIndex).toBeGreaterThanOrEqual(0);
    expect(abortSpy).toHaveBeenCalled();
    expect(abortIndex).toBeGreaterThanOrEqual(0);
    expect(writeIndex).toBeLessThan(abortIndex);
  });
});
