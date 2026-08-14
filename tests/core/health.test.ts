import { describe, expect, it } from 'vitest';
import { recordHit, recordMiss, type SelectorHealth } from '../../src/core/health';

describe('recordHit / recordMiss', () => {
  it('records an ok state when the primary candidate (index 0) matched', () => {
    const health: SelectorHealth = {};

    const next = recordHit(health, 'player', 0, '2026-08-14');

    expect(next.player).toEqual({ state: 'ok', matchedIndex: 0, since: undefined });
  });

  it('records a fallback state when a later candidate matched', () => {
    const health: SelectorHealth = {};

    const next = recordHit(health, 'skipButton', 2, '2026-08-14');

    expect(next.skipButton).toEqual({ state: 'fallback', matchedIndex: 2, since: '2026-08-14' });
  });

  it('records a missing state when no candidate matched', () => {
    const health: SelectorHealth = {};

    const next = recordMiss(health, 'adShowingClass', '2026-08-14');

    expect(next.adShowingClass).toEqual({ state: 'missing', matchedIndex: null, since: '2026-08-14' });
  });
});
