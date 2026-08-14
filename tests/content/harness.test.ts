// @vitest-environment happy-dom
import '@webext-core/fake-browser/auto';
import { fakeBrowser } from '@webext-core/fake-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SELECTORS } from '../../src/content/selectors/registry';
import { EXEC_SEEK_MARGIN } from '../../src/content/executor';

/**
 * ENG-05's selector-centralization ESLint rule flags a bare 'ad-showing' /
 * 'ad-interrupting' literal even without a leading dot (the registry's own
 * pattern is dot-optional for those two, unlike the '.ytp-'-prefixed
 * family) -- pull the real class name from the registry at runtime instead
 * of writing it as a string literal in this file. Same pattern
 * tests/content/index.test.ts (Plan 03-06) established.
 */
const AD_SHOWING_CLASS = SELECTORS.adShowingClass.candidates[0].slice(1);

interface PlayerFixture {
  player: HTMLDivElement;
  video: HTMLVideoElement;
  skipButton: HTMLButtonElement;
}

interface PlayerFixtureOptions {
  adShowing?: boolean;
  muted?: boolean;
  playbackRate?: number;
  duration?: number;
  currentTime?: number;
}

/**
 * The Tier 2 harness's reusable static-DOM-tree builder (ENG-07/
 * VALIDATION.md's Wave 0 gap): a single #movie_player / <video> /
 * skip-button tree per call, matching tests/content/index.test.ts's (Plan
 * 03-06) fixture shape closely enough for resolve()'s registry candidates
 * to match, so each scenario below constructs its fixture from one call
 * rather than repeating document.createElement boilerplate.
 */
function buildPlayerFixture(options: PlayerFixtureOptions = {}): PlayerFixture {
  const player = document.createElement('div');
  player.id = 'movie_player';
  if (options.adShowing) {
    player.classList.add(AD_SHOWING_CLASS);
  }

  const video = document.createElement('video');
  video.className = 'html5-main-video';
  Object.defineProperty(video, 'duration', {
    value: options.duration ?? 15,
    configurable: true,
  });
  video.currentTime = options.currentTime ?? 0;
  video.muted = options.muted ?? false;
  video.playbackRate = options.playbackRate ?? 1;
  player.appendChild(video);

  const skipButton = document.createElement('button');
  skipButton.className = 'ytp-ad-skip-button';
  player.appendChild(skipButton);

  document.body.appendChild(player);

  return { player, video, skipButton };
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

describe('content harness: fixtured DOM end-to-end scenarios (ENG-07)', () => {
  it('pre-roll: mutes and seeks short of duration on the ad-showing tick, then restores mute/rate once ad-showing clears', async () => {
    const { player, video } = buildPlayerFixture({
      adShowing: false,
      muted: false,
      playbackRate: 1,
      duration: 15,
      currentTime: 0,
    });

    const mod = await import('../../src/content/index');

    // Pre-ad steady state: still idle, no writes yet.
    mod.handleTick();
    expect(video.muted).toBe(false);
    expect(video.currentTime).toBe(0);

    // Ad starts -- the mutation this file simulates in place of a real
    // MutationObserver firing (cadence.ts's own event wiring is Plan
    // 03-05's concern, already proven in isolation).
    player.className = AD_SHOWING_CLASS;
    mod.handleTick();

    expect(video.muted).toBe(true);
    expect(video.currentTime).toBeCloseTo(15 - EXEC_SEEK_MARGIN, 5);

    // Ad ends -- the wired content script must restore the originally
    // captured mute/rate baseline (both started at their defaults here).
    player.className = '';
    mod.handleTick();

    expect(video.muted).toBe(false);
    expect(video.playbackRate).toBe(1);
  });

  it('mid-roll: no seek attempted while duration is unknown (NaN); a seek follows on the very next handleTick() once duration resolves', async () => {
    const { video } = buildPlayerFixture({
      adShowing: true,
      muted: false,
      duration: NaN,
      currentTime: 0,
    });

    const mod = await import('../../src/content/index');

    mod.handleTick();

    // decide()'s own Number.isFinite guard rejects a seek target it cannot
    // trust -- no seek attempted this tick.
    expect(video.currentTime).toBe(0);
    // The mute action fires independently of the duration guard.
    expect(video.muted).toBe(true);

    // Ad metadata resolves: duration becomes known before the next tick.
    Object.defineProperty(video, 'duration', { value: 20, configurable: true });

    mod.handleTick();

    expect(video.currentTime).toBeCloseTo(20 - EXEC_SEEK_MARGIN, 5);
  });

  it('pod: a pod of two adjacent ads with no idle tick between them restores mute/rate exactly once, only at the pod\'s actual end', async () => {
    const { player, video } = buildPlayerFixture({
      adShowing: true,
      muted: false,
      // A distinctive non-default value so a stray restore-to-1-instead-of-
      // 1.5 bug would be visible.
      playbackRate: 1.5,
      duration: 15,
      currentTime: 0,
    });

    const mod = await import('../../src/content/index');

    // Ad 1 of the pod.
    mod.handleTick();
    expect(video.currentTime).toBeCloseTo(15 - EXEC_SEEK_MARGIN, 5);

    // Ad 2 starts immediately -- no idle tick, same videoIdentity (location
    // never changes in this test), currentTime resets to 0, duration
    // changes at the pod boundary. player.className stays 'ad-showing'
    // throughout -- the "just touch, no gap" adjacency case.
    Object.defineProperty(video, 'duration', { value: 20, configurable: true });
    video.currentTime = 0;

    mod.handleTick();

    expect(video.currentTime).toBeCloseTo(20 - EXEC_SEEK_MARGIN, 5);
    // Critical: not yet restored -- the pod has not actually ended.
    expect(video.playbackRate).toBe(1.5);
    expect(video.muted).toBe(true);

    // The pod's actual end.
    player.className = '';
    mod.handleTick();

    expect(video.playbackRate).toBe(1.5);
    expect(video.muted).toBe(false);
  });
});
