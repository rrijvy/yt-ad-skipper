// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSnapshot, resolveVideoElement } from '../../src/content/snapshot';

function makePlayerWithVideo(): { player: HTMLDivElement; video: HTMLVideoElement } {
  const player = document.createElement('div');
  player.id = 'movie_player';
  const video = document.createElement('video');
  video.className = 'html5-main-video';
  player.appendChild(video);
  document.body.appendChild(player);
  return { player, video };
}

beforeEach(() => {
  document.body.innerHTML = '';
  vi.stubGlobal('location', { href: 'https://www.youtube.com/watch?v=abc123' });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('snapshot', () => {
  it('builds a faithful PlayerSnapshot from the currently-passed player/video references', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const { player, video } = makePlayerWithVideo();
    video.currentTime = 12.5;
    Object.defineProperty(video, 'duration', { value: 42, configurable: true });
    video.playbackRate = 2;
    video.muted = true;

    const resolved = resolveVideoElement(player);
    expect(resolved).toBe(video);

    const snapshot = buildSnapshot(player, resolved);

    expect(snapshot.currentTime).toBe(12.5);
    expect(snapshot.duration).toBe(42);
    expect(snapshot.playbackRate).toBe(2);
    expect(snapshot.muted).toBe(true);
    expect(snapshot.videoIdentity).toBe('abc123');
    expect(snapshot.adShowing).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(0);
  });

  it('sets isLive true when the liveIndicator class matches, even with a finite duration', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const { player, video } = makePlayerWithVideo();
    player.classList.add('ytp-live');
    Object.defineProperty(video, 'duration', { value: 42, configurable: true });

    const snapshot = buildSnapshot(player, video);

    expect(snapshot.isLive).toBe(true);
  });

  it('sets isLive true when duration is Infinity, even with no liveIndicator class present', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const { player, video } = makePlayerWithVideo();
    Object.defineProperty(video, 'duration', { value: Infinity, configurable: true });

    const snapshot = buildSnapshot(player, video);

    expect(snapshot.isLive).toBe(true);
  });

  it('returns null when the video is not found by either the scoped or document-level query', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const player = document.createElement('div');
    player.id = 'movie_player';
    document.body.appendChild(player);

    const resolved = resolveVideoElement(player);

    expect(resolved).toBeNull();
  });

  it('preserves the document-level drift-signal warning on a genuine double-miss', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const player = document.createElement('div');
    player.id = 'movie_player';
    document.body.appendChild(player);

    resolveVideoElement(player);

    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});
