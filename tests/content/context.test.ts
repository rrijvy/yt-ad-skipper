import '@webext-core/fake-browser/auto';
import { fakeBrowser } from '@webext-core/fake-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contextAlive } from '../../src/content/context';

beforeEach(() => {
  fakeBrowser.reset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('contextAlive()', () => {
  it('returns true when chrome.runtime.id is alive (fake browser default state)', () => {
    expect(contextAlive()).toBe(true);
  });

  it('returns false when the extension context has been invalidated (chrome.runtime undefined)', () => {
    vi.stubGlobal('chrome', {});
    expect(contextAlive()).toBe(false);
  });

  it('returns false, never throws, when accessing chrome.runtime.id itself throws', () => {
    vi.stubGlobal('chrome', {
      get runtime(): never {
        throw new Error('boom');
      },
    });
    expect(() => contextAlive()).not.toThrow();
    expect(contextAlive()).toBe(false);
  });
});
