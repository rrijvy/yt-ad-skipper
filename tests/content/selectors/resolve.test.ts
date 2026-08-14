import { describe, expect, it, vi } from 'vitest';
import { resolve } from '../../../src/content/selectors/resolve';

describe('resolve()', () => {
  it('returns the primary candidate match without warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    // The fake root matches on the first querySelector call it receives,
    // regardless of the candidate string passed — resolve() calls
    // querySelector once per candidate in order, so a match on the first
    // call models "the primary candidate matched" without this test
    // needing to know or reproduce any real selector-shaped string.
    const root = {
      querySelector(): Element | null {
        return { tagName: 'DIV' } as unknown as Element;
      },
    };

    const result = resolve('player', root);

    expect(result.matchedIndex).toBe(0);
    expect(result.element).not.toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('falls back to a later candidate and warns with the selector id', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    // Null on the first call (primary candidate), a match on the second —
    // models "fell through to a fallback candidate" by call order alone.
    let callCount = 0;
    const root = {
      querySelector(): Element | null {
        callCount += 1;
        return callCount === 2 ? ({ tagName: 'DIV' } as unknown as Element) : null;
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
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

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

  it('suppresses console.warn when called with the silent option and nothing matches', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    // Always returns null — no candidate matches.
    const root = {
      querySelector(): Element | null {
        return null;
      },
    };

    const result = resolve('player', root, { silent: true });

    expect(result.element).toBeNull();
    expect(result.matchedIndex).toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });
});
