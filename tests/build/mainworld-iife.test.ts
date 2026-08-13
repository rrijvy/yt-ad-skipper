import { describe, expect, it } from 'vitest';
import { checkMainWorldIife } from '../../scripts/scan-network.mjs';

describe('checkMainWorldIife', () => {
  it('returns no errors for a plain self-invoking function expression', () => {
    const errors = checkMainWorldIife('tests/fixtures/mainworld-samples/clean', 'clean');
    expect(errors).toEqual([]);
  });

  it('flags a file that references another chunk via a module-loading statement', () => {
    const errors = checkMainWorldIife('tests/fixtures/mainworld-samples/dirty', 'dirty');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('errors, naming the missing file, when no file matches the hint', () => {
    const errors = checkMainWorldIife('tests/fixtures/mainworld-samples/clean', 'nonexistent-hint');
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain('nonexistent-hint');
  });
});
