import { describe, expect, it } from 'vitest';
import { verify } from '../../scripts/verify-dist.mjs';

describe('verify-dist', () => {
  it('returns no errors for a valid local (unpacked) manifest', () => {
    const errors = verify('tests/fixtures/dist-samples/valid-local', { expectKey: true });
    expect(errors).toEqual([]);
  });

  it('returns no errors for a valid store manifest', () => {
    const errors = verify('tests/fixtures/dist-samples/valid-store', { expectKey: false });
    expect(errors).toEqual([]);
  });

  it('errors when key is present but not expected (store build)', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-key-in-store', { expectKey: false });
    expect(errors.some((e) => e.includes('key'))).toBe(true);
  });

  it('errors when key is missing but expected (local build)', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-missing-key', { expectKey: true });
    expect(errors.some((e) => e.includes('key'))).toBe(true);
  });

  it('errors when an extra permission is declared', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-extra-permission', { expectKey: true });
    expect(errors.some((e) => e.includes('permissions'))).toBe(true);
  });

  it('errors when host_permissions is wrong', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-host-permission', { expectKey: true });
    expect(errors.some((e) => e.includes('host_permissions'))).toBe(true);
  });

  it('errors when a rule_resources path does not exist on disk', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-missing-rule-file', { expectKey: true });
    expect(errors.some((e) => e.includes('rule_resources'))).toBe(true);
  });

  it('errors when description does not match the expected purpose sentence', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-wrong-description', { expectKey: false });
    expect(errors.some((e) => e.includes('description'))).toBe(true);
  });

  it('errors when an icon path does not exist', () => {
    const errors = verify('tests/fixtures/dist-samples/invalid-missing-icon', { expectKey: true });
    expect(errors.some((e) => e.includes('icon'))).toBe(true);
  });
});
