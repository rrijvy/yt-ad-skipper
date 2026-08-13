const DEFAULTS = {
  enabled: true,
  skipVideoAds: true,
  hideStatic: true,
  blockRequests: true,
  dismissEnforcement: false,
};

const KEYS = Object.keys(DEFAULTS);
const SUB_KEYS = KEYS.filter((k) => k !== 'enabled');

const $ = (id) => document.getElementById(id);

function render(settings) {
  for (const key of KEYS) $(key).checked = !!settings[key];

  // The sub-toggles mean nothing while the master switch is off.
  for (const key of SUB_KEYS) {
    $(key).disabled = !settings.enabled;
    $(key).closest('.row').classList.toggle('disabled', !settings.enabled);
  }

  $('statusDot').classList.toggle('on', !!settings.enabled);
}

async function load() {
  const { settings } = await chrome.storage.local.get('settings');
  render({ ...DEFAULTS, ...(settings || {}) });
}

async function save(key, value) {
  const { settings } = await chrome.storage.local.get('settings');
  const next = { ...DEFAULTS, ...(settings || {}), [key]: value };
  await chrome.storage.local.set({ settings: next });
  render(next);
}

for (const key of KEYS) {
  $(key).addEventListener('change', (e) => save(key, e.target.checked));
}

load();
