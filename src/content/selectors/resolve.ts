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

export interface ResolveOptions {
  /**
   * Suppress console.warn on fallback/miss. Use for selectors whose steady
   * state is "not currently present" (e.g. adShowingClass, skipButton,
   * liveIndicator) so a per-tick hot path doesn't flood the console on the
   * expected-absent case. Defaults to false, preserving every existing
   * call site's warn-on-miss behavior.
   */
  silent?: boolean;
}

/**
 * The only function permitted to call `querySelector*` against a YouTube
 * selector string. Walks `id`'s candidates in order and returns which
 * index matched (or null). Warns, naming the selector id, whenever the
 * match is not the primary (index 0) candidate or nothing matched at all,
 * unless `options.silent` is true.
 */
export function resolve(
  id: SelectorId,
  root: QueryRoot = document,
  options: ResolveOptions = {},
): ResolveResult {
  const { candidates } = SELECTORS[id];
  const { silent = false } = options;

  for (let index = 0; index < candidates.length; index += 1) {
    const element = root.querySelector(candidates[index]);
    if (element !== null) {
      if (index > 0 && !silent) {
        console.warn(`[selectors] "${id}" matched fallback candidate index ${String(index)}`);
      }
      return { element, matchedIndex: index };
    }
  }

  if (!silent) {
    console.warn(`[selectors] "${id}" matched no candidate`);
  }
  return { element: null, matchedIndex: null };
}
