import { describe, expect, it } from 'vitest';
import { deriveVideoIdentity } from '../../src/content/videoIdentity';

describe('deriveVideoIdentity()', () => {
  it('extracts the v query parameter from a well-formed watch URL', () => {
    expect(deriveVideoIdentity('https://www.youtube.com/watch?v=abc123')).toBe('abc123');
  });

  it('ignores other query params and still extracts v', () => {
    expect(deriveVideoIdentity('https://www.youtube.com/watch?v=abc123&t=45s')).toBe('abc123');
  });

  it('returns an empty string when the v parameter is absent', () => {
    expect(deriveVideoIdentity('https://www.youtube.com/watch')).toBe('');
  });

  it('returns an empty string for a malformed href rather than throwing', () => {
    expect(() => deriveVideoIdentity('not a url')).not.toThrow();
    expect(deriveVideoIdentity('not a url')).toBe('');
  });
});
