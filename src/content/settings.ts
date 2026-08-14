/**
 * D-03 (locked, CONTEXT.md): reads individual top-level chrome.storage.local
 * keys, never a single nested "settings" object -- Phase 4's storage writer
 * builds against this exact shape. `settings` starts at the hardcoded
 * defaults below the instant this module is imported, so cadence install
 * (Plan 03-06) never has to wait on this async read to begin.
 */
export interface Settings {
  enabled: boolean;
  skipVideoAds: boolean;
}

export const settings: Settings = {
  enabled: true,
  skipVideoAds: true,
};

/**
 * Applies `value` onto `settings[key]` only if it is present and
 * boolean-typed -- a stray non-boolean or absent key leaves the hardcoded
 * default untouched rather than being coerced or clobbered with `undefined`.
 */
function applyIfBoolean(key: keyof Settings, value: unknown): void {
  if (typeof value === 'boolean') {
    settings[key] = value;
  }
}

/**
 * One-shot read of the two individual storage keys. Never throws and never
 * blocks the caller -- a storage read failure leaves `settings` at whatever
 * it already was, since D-03 requires this read to never gate cadence
 * installation.
 */
export async function loadSettings(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get(['enabled', 'skipVideoAds']);
    applyIfBoolean('enabled', stored.enabled);
    applyIfBoolean('skipVideoAds', stored.skipVideoAds);
  } catch {
    // Swallow silently -- see function doc.
  }
}
