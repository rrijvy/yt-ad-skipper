/*
 * YT Ad Skipper - content script (reference prototype)
 *
 * When the player has the .ad-showing class the shared <video> element holds
 * the ad's media, so muting it and seeking to its duration makes the player
 * believe the ad completed and roll on to the real video.
 *
 * Static slots are handled by hide-ads.css. Third-party ad hosts are handled
 * by rules.json. Neither of those can touch in-stream ads — they share hosts
 * and the player with the real video, so there is nothing safe to block.
 */

const DEFAULTS = {
  enabled: true,
  skipVideoAds: true,
  hideStatic: true,
  blockRequests: true,
  // Off by default: dismissing YouTube's enforcement dialog is active
  // cat-and-mouse. Letting ad requests through and only changing local
  // playback trips detection less often. Opt in if the dialog shows up.
  dismissEnforcement: false,
};

let settings = { ...DEFAULTS };

// State captured when an ad break starts, restored when it ends.
let preAdRate = 1;
let preAdMuted = null; // null = no ad in progress
let adInProgress = false;

// Buttons that dismiss an ad. Survey ANSWER buttons are deliberately absent:
// clicking one submits a response to Google on the user's behalf.
const SKIP_SELECTORS = [
  '.ytp-ad-skip-button',
  '.ytp-ad-skip-button-modern',
  '.ytp-skip-ad-button',
  '.ytp-featured-product-close-button',
  '.ytp-suggested-action-badge-dismiss-button-icon',
];

function getPlayer() {
  return document.querySelector('#movie_player, .html5-video-player');
}

function getVideo(player) {
  return (
    (player && player.querySelector('video.html5-main-video')) ||
    document.querySelector('video.html5-main-video')
  );
}

function isLive(player, video) {
  // Seeking a live stream teleports the viewer to the live edge, which is a
  // far worse outcome than sitting through the ad.
  if (video && !Number.isFinite(video.duration)) return true;
  return !!(player && player.classList.contains('ytp-live'));
}

function clickSkippables() {
  for (const sel of SKIP_SELECTORS) {
    for (const el of document.querySelectorAll(sel)) {
      if (el.getAttribute('aria-hidden') === 'true') continue;
      try {
        el.click();
      } catch (_) {
        /* element detached mid-click */
      }
    }
  }
}

function fastForwardAd(video, live) {
  if (!video) return;

  if (!video.muted) video.muted = true;

  if (!live) {
    try {
      if (video.playbackRate !== 16) video.playbackRate = 16;
    } catch (_) {
      /* some ad players reject rate changes */
    }

    const d = video.duration;
    if (Number.isFinite(d) && d > 0 && video.currentTime < d - 0.15) {
      video.currentTime = d;
      return;
    }
  }

  // Duration not known yet, or live — nudge playback so the ad's own timer
  // keeps running instead of stalling on a paused frame.
  if (video.paused) video.play().catch(() => {});
}

function restoreAfterAd(video) {
  if (preAdMuted === null) return;

  if (video) {
    // Only unmute if the user was not already muted before the ad.
    if (preAdMuted === false && video.muted) video.muted = false;
    try {
      video.playbackRate = preAdRate;
    } catch (_) {
      /* ignore */
    }
  }

  preAdMuted = null;
}

function dismissEnforcementDialog() {
  const modal = document.querySelector('ytd-enforcement-message-view-model');
  if (!modal) return;

  const dialog = modal.closest('tp-yt-paper-dialog');
  if (dialog) dialog.remove();
  else modal.remove();

  document
    .querySelectorAll('tp-yt-iron-overlay-backdrop')
    .forEach((el) => el.remove());

  // YouTube pauses playback when it throws this dialog up.
  const video = getVideo(getPlayer());
  if (video && video.paused) video.play().catch(() => {});
}

function tick() {
  if (!settings.enabled) return;

  const player = getPlayer();
  if (!player) return;

  const isAd =
    player.classList.contains('ad-showing') ||
    player.classList.contains('ad-interrupting');

  if (isAd && settings.skipVideoAds) {
    const video = getVideo(player);
    const live = isLive(player, video);

    if (!adInProgress) {
      adInProgress = true;
      if (video) {
        preAdRate = video.playbackRate;
        preAdMuted = video.muted;
      } else {
        preAdMuted = false;
      }
    }

    fastForwardAd(video, live);
    clickSkippables();
  } else if (adInProgress) {
    adInProgress = false;
    restoreAfterAd(getVideo(player));
  }

  if (settings.dismissEnforcement) dismissEnforcementDialog();
}

function applyCssToggles() {
  const root = document.documentElement;
  root.classList.toggle('ytskip-off', !settings.enabled || !settings.hideStatic);
  root.classList.toggle(
    'ytskip-dismiss-enforcement',
    settings.enabled && settings.dismissEnforcement
  );
}

// Watching starts immediately with defaults rather than waiting on the async
// storage read — at document_start that read can lose the race to a pre-roll.
function start() {
  applyCssToggles();

  let observer = null;

  // Scoped to the player once it exists. A subtree observer on
  // documentElement fires constantly on YouTube's DOM for no extra signal.
  function attachObserver() {
    const player = getPlayer();
    if (!player || observer) return;
    observer = new MutationObserver(tick);
    observer.observe(player, { attributes: true, attributeFilter: ['class'] });
  }

  // 300ms is well under the shortest unskippable bumper, and also re-attaches
  // the observer after SPA navigation swaps the player out.
  setInterval(() => {
    attachObserver();
    tick();
  }, 300);

  document.addEventListener('yt-navigate-finish', () => {
    observer?.disconnect();
    observer = null;
    attachObserver();
    tick();
  }, true);

  attachObserver();
  tick();
}

start();

chrome.storage.local.get('settings', (stored) => {
  settings = { ...DEFAULTS, ...(stored?.settings || {}) };
  applyCssToggles();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  settings = { ...DEFAULTS, ...changes.settings.newValue };
  applyCssToggles();
  if (!settings.enabled || !settings.skipVideoAds) {
    adInProgress = false;
    restoreAfterAd(getVideo(getPlayer()));
  }
});
