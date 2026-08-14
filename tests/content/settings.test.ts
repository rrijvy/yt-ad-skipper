import '@webext-core/fake-browser/auto';
import { fakeBrowser } from '@webext-core/fake-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadSettings, settings } from '../../src/content/settings';

beforeEach(() => {
  fakeBrowser.reset();
});

describe('settings', () => {
  it('starts at hardcoded defaults, then applies only present keys after loadSettings() resolves (partial-overwrite tolerance)', async () => {
    expect(settings).toEqual({ enabled: true, skipVideoAds: true });

    await fakeBrowser.storage.local.set({ enabled: false });
    await loadSettings();

    expect(settings.enabled).toBe(false);
    expect(settings.skipVideoAds).toBe(true);
  });
});
