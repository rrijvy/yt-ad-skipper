import { SELECTORS, type SelectorId } from './registry';

/**
 * Deliberately narrower than the DOM's `ParentNode` — every test can use a
 * plain fake object instead of a real DOM node.
 */
export interface QueryRoot {
  querySelector(selector: string): Element | null;
}

export interface ResolveResult {
  element: Element | null;
  matchedIndex: number | null;
}

/**
 * The only function permitted to call `querySelector*` against a YouTube
 * selector string. Walks `id`'s candidates in order and returns which
 * index matched (or null). Warns, naming the selector id, whenever the
 * match is not the primary (index 0) candidate or nothing matched at all.
 */
export function resolve(id: SelectorId, root: QueryRoot = document): ResolveResult {
  const { candidates } = SELECTORS[id];

  for (let index = 0; index < candidates.length; index += 1) {
    const element = root.querySelector(candidates[index]);
    if (element !== null) {
      if (index > 0) {
        console.warn(`[selectors] "${id}" matched fallback candidate index ${String(index)}`);
      }
      return { element, matchedIndex: index };
    }
  }

  console.warn(`[selectors] "${id}" matched no candidate`);
  return { element: null, matchedIndex: null };
}
