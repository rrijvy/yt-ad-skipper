/**
 * The liveness primitive every later tick checks before touching a
 * `chrome.*` API (SAFE-07's "no console throw on reload" guarantee).
 * Post-reload, `chrome.runtime` itself goes undefined ("extension context
 * invalidated"); some browsers/timing windows may instead throw on access,
 * hence the defensive try/catch. Never throws.
 */
export function contextAlive(): boolean {
  try {
    // @types/chrome types `chrome.runtime` as always-present, but at
    // runtime it goes undefined once the extension context is invalidated
    // (e.g. after a reload) -- widen the type so the optional chain below
    // reflects that real, documented lie rather than being lint-flagged as
    // unnecessary.
    const runtime = chrome.runtime as typeof chrome.runtime | undefined;
    return Boolean(runtime?.id);
  } catch {
    return false;
  }
}
