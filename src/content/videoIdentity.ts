/**
 * Pure by argument shape (string in, string out) even though this file
 * lives under src/content/** alongside the DOM-touching modules — it takes
 * `location.href` as an explicit parameter rather than reading `location`
 * itself, which is what keeps it testable under the plain `node` Vitest
 * environment with zero `happy-dom` dependency. Mirrors src/core/decide.ts's
 * and src/core/health.ts's own "pure id/matchedIndex in, pure state out"
 * doc-comment convention, even though this file is not under src/core/** —
 * it is a content-script concern (page-level video identity), not
 * ad-decision logic, so it does not belong in src/core/** and mixing it in
 * would blur that boundary.
 */
export function deriveVideoIdentity(href: string): string {
  try {
    return new URL(href).searchParams.get('v') ?? '';
  } catch {
    return '';
  }
}
