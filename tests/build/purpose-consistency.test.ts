import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXPECTED_DESCRIPTION } from '../../scripts/verify-dist.mjs';

describe('purpose-consistency', () => {
  it('README.md purpose sentence matches EXPECTED_DESCRIPTION', () => {
    const readme = readFileSync('README.md', 'utf8');
    const match = /<!-- PURPOSE_SENTENCE -->(.*)<!-- \/PURPOSE_SENTENCE -->/.exec(readme);
    expect(match).not.toBeNull();
    expect(match?.[1]).toBe(EXPECTED_DESCRIPTION);
  });
});
