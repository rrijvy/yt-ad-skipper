/*
 * YT Ad Skipper - service worker (reference prototype)
 *
 * The worker does only what a content script and the popup cannot: toggle the
 * declarativeNetRequest ruleset, and set the toolbar badge. Everything else
 * goes through chrome.storage.local directly, so nothing depends on the worker
 * being awake.
 */

const RULESET_ID = 'third_party_ads';

const DEFAULTS = {
  enabled: true,
  skipVideoAds: true,
  hideStatic: true,
  blockRequests: true,
  dismissEnforcement: false,
};

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(settings || {}) };
}

async function applyRuleset(settings) {
  const shouldEnable = settings.enabled && settings.blockRequests;
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets(
      shouldEnable
        ? { enableRulesetIds: [RULESET_ID] }
        : { disableRulesetIds: [RULESET_ID] }
    );
  } catch (err) {
    console.warn('[yt-ad-skipper] ruleset toggle failed:', err);
  }
}

async function updateBadge(settings) {
  const off = !settings.enabled;
  await chrome.action.setBadgeText({ text: off ? 'off' : '' });
  if (off) await chrome.action.setBadgeBackgroundColor({ color: '#6b6b6b' });
}

async function sync() {
  const settings = await getSettings();
  await applyRuleset(settings);
  await updateBadge(settings);
}

async function init() {
  const settings = await getSettings();
  await chrome.storage.local.set({ settings });
  await applyRuleset(settings);
  await updateBadge(settings);
}

chrome.runtime.onInstalled.addListener(init);
chrome.runtime.onStartup.addListener(init);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) sync();
});
