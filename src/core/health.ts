/**
 * Pure attribution of a selector's health state (ok/fallback/missing) by
 * name. No DOM, no chrome.*, no import from resolve.ts or registry.ts —
 * operates only on the id string and the matchedIndex/now values a caller
 * passes in. Lives under src/core/** and compiles under tsconfig.core.json.
 */

export interface HealthEntry {
  state: 'ok' | 'fallback' | 'missing';
  matchedIndex: number | null;
  since?: string;
}

export type SelectorHealth = Record<string, HealthEntry>;

export function recordHit(
  health: SelectorHealth,
  id: string,
  matchedIndex: number,
  now: string,
): SelectorHealth {
  return {
    ...health,
    [id]: {
      state: matchedIndex === 0 ? 'ok' : 'fallback',
      matchedIndex,
      since: matchedIndex === 0 ? undefined : now,
    },
  };
}

export function recordMiss(health: SelectorHealth, id: string, now: string): SelectorHealth {
  return {
    ...health,
    [id]: { state: 'missing', matchedIndex: null, since: now },
  };
}
