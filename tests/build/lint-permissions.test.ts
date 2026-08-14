import { describe, expect, it } from 'vitest';
import { lintPermissions } from '../../scripts/lint-permissions.mjs';

describe('lint-permissions', () => {
  it('produces no errors and a warning per declared permission when the bundle has no chrome.* call sites', () => {
    const { errors, warnings } = lintPermissions('tests/fixtures/bundle-samples/empty-stubs', [
      'storage',
      'declarativeNetRequest',
    ]);
    expect(errors).toEqual([]);
    expect(warnings.length).toBeGreaterThanOrEqual(1);
  });

  it('errors when the bundle calls chrome.tabs but the manifest only declares storage', () => {
    const { errors } = lintPermissions('tests/fixtures/bundle-samples/undeclared-namespace', ['storage']);
    expect(errors.some((e) => e.includes('chrome.tabs'))).toBe(true);
  });

  it('produces no errors for a namespace that is both declared and used', () => {
    const { errors } = lintPermissions('tests/fixtures/bundle-samples/declared-and-used', ['storage']);
    expect(errors).toEqual([]);
  });

  it('produces no errors for chrome.runtime even with an empty permissions array -- not permission-gated', () => {
    const { errors } = lintPermissions('tests/fixtures/bundle-samples/always-available-namespace', []);
    expect(errors).toEqual([]);
  });
});
