import { describe, expect, it, vi } from 'vitest';
import { resolve } from '../../../src/content/selectors/resolve';

describe('resolve()', () => {
  it('returns the primary candidate match without warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Matches only the primary ('#movie_player') candidate for 'player'.
    const root = {
      querySelector(selector: string): Element | null {
        if (selector === '#movie_player') {
          return { tagName: 'DIV' } as unknown as Element;
        }
        return null;
      },
    };

    const result = resolve('player', root);

    expect(result.matchedIndex).toBe(0);
    expect(result.element).not.toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('falls back to a later candidate and warns with the selector id', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Primary candidate for 'player' ('#movie_player') returns null; the
    // second candidate ('.html5-video-player') matches instead.
    const root = {
      querySelector(selector: string): Element | null {
        if (selector === '.html5-video-player') {
          return { tagName: 'DIV' } as unknown as Element;
        }
        return null;
      },
    };

    const result = resolve('player', root);

    expect(result.matchedIndex).toBe(1);
    expect(result.element).not.toBeNull();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const [message] = warnSpy.mock.calls[0] as [string];
    expect(message).toContain('player');

    warnSpy.mockRestore();
  });

  it('returns null element and matchedIndex when nothing matches, and warns with the selector id', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Always returns null — no candidate matches.
    const root = {
      querySelector(): Element | null {
        return null;
      },
    };

    const result = resolve('player', root);

    expect(result.element).toBeNull();
    expect(result.matchedIndex).toBeNull();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const [message] = warnSpy.mock.calls[0] as [string];
    expect(message).toContain('player');

    warnSpy.mockRestore();
  });
});
