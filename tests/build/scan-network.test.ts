import { describe, expect, it } from 'vitest';
import { scanNetwork } from '../../scripts/scan-network.mjs';

describe('scanNetwork', () => {
  it('returns no errors for a bundle with no network tokens', () => {
    const errors = scanNetwork('tests/fixtures/bundle-samples-network/clean');
    expect(errors).toEqual([]);
  });

  it('does not flag a string that merely mentions "retrieve" with no call syntax following it', () => {
    const errors = scanNetwork('tests/fixtures/bundle-samples-network/false-positive-string');
    expect(errors).toEqual([]);
  });

  it('flags a bundle containing an actual fetch( call', () => {
    const errors = scanNetwork('tests/fixtures/bundle-samples-network/dirty-fetch');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('flags a bundle constructing a new WebSocket(', () => {
    const errors = scanNetwork('tests/fixtures/bundle-samples-network/dirty-websocket');
    expect(errors.length).toBeGreaterThan(0);
  });
});
