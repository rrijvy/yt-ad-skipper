import { resolve } from './selectors/resolve';

/**
 * Callbacks the caller (Plan 03-06's orchestrator) supplies. `onTick` fires
 * whenever the cadence believes fresh player/video state should be read and
 * fed through `decide()`. `onNavigate` fires on `yt-navigate-finish` only --
 * cadence.ts hands navigation handling entirely to the caller; it never
 * calls `onTick` from the navigate handler itself.
 */
export interface CadenceCallbacks {
  onTick: () => void;
  onNavigate: () => void;
}

/**
 * Safety net only -- never the primary detection signal. The coalesced
 * MutationObserver plus the <video> durationchange/loadedmetadata listeners
 * are what SKIP-06's 300ms budget actually depends on; this interval exists
 * purely to catch the rare case where neither of those fires.
 */
const SAFETY_NET_POLL_MS = 1000;

/**
 * Wires the ROADMAP-locked, three-layered detection cadence -- a coalesced
 * MutationObserver on the player's class attribute (primary signal), video
 * event listeners for the duration-unknown window, a yt-navigate-finish
 * handoff, and a 1s safety-net poll -- behind a single AbortController.
 *
 * Calls `callbacks.onTick()` once, synchronously, before returning -- this
 * closes the document_start-to-first-paint timing gap (D-03) by ensuring a
 * tick has already run against whatever state is present the instant this
 * function is called, rather than waiting for the first observer/event/poll
 * to fire.
 */
export function startCadence(callbacks: CadenceCallbacks): AbortController {
  const controller = new AbortController();
  const { signal } = controller;

  // Coalescing state is local to this one startCadence() invocation -- each
  // call gets its own independent dirty-flag/raf-scheduled pair, not shared
  // across calls.
  let dirty = false;
  let rafScheduled = false;
  function scheduleTick(): void {
    dirty = true;
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      if (!dirty) return;
      dirty = false;
      callbacks.onTick();
    });
  }

  // Attaches the primary, player-scoped detection signals -- the
  // class-attribute MutationObserver plus the <video>
  // durationchange/loadedmetadata listeners -- once `player` is known to
  // exist. Called at most once per startCadence() invocation: either
  // synchronously below (player already present) or from the bootstrap
  // observer's callback (player appears later), never both, so no
  // duplicate listeners are ever attached to the same video.
  function attachPlayerObservers(player: Element): void {
    // No subtree observation, never attached to document.documentElement --
    // scoped strictly to class-attribute changes on the player itself.
    const observer = new MutationObserver(() => {
      scheduleTick();
    });
    observer.observe(player, { attributes: true, attributeFilter: ['class'] });
    signal.addEventListener('abort', () => {
      observer.disconnect();
    });

    // Absence here is not drift -- there may be no <video> yet even once
    // the player exists, matching Plan 03-03's own scoped-call convention.
    const video = resolve('video', player, { silent: true }).element;
    if (video instanceof HTMLVideoElement) {
      // { signal } auto-removes these listeners on abort -- no manual
      // removeEventListener bookkeeping needed.
      video.addEventListener('durationchange', scheduleTick, { signal });
      video.addEventListener('loadedmetadata', scheduleTick, { signal });
    }
  }

  const player = resolve('player', document).element;
  if (player) {
    attachPlayerObservers(player);
  } else {
    // Cold-navigation gap (CR-01): document_start runs before the page's
    // own DOM is constructed, so #movie_player commonly does not exist yet
    // at this exact synchronous instant -- the normal case on a genuine
    // navigation (typed/pasted URL, external link, bookmark, hard refresh),
    // not a rare one. Without a retry, the primary detection signal would
    // never attach for the rest of this cadence's lifetime, silently
    // degrading detection to the 1s safety-net poll for the whole pageview.
    //
    // A one-shot, self-disconnecting MutationObserver on
    // document.documentElement watches for the player's insertion
    // (childList/subtree) and hands off to attachPlayerObservers() the
    // moment it appears, then disconnects itself -- narrow, one-time use,
    // not the steady-state "hot loop" anti-pattern the ongoing per-player
    // observer above already avoids via attributeFilter: ['class'].
    const bootstrapObserver = new MutationObserver(() => {
      const found = resolve('player', document, { silent: true }).element;
      if (found) {
        bootstrapObserver.disconnect();
        attachPlayerObservers(found);
      }
    });
    bootstrapObserver.observe(document.documentElement, { childList: true, subtree: true });
    signal.addEventListener('abort', () => {
      bootstrapObserver.disconnect();
    });
  }

  // Hands navigation entirely to the caller -- never calls onTick directly
  // from this handler. Also auto-removed on abort via the same signal.
  document.addEventListener(
    'yt-navigate-finish',
    () => {
      callbacks.onNavigate();
    },
    { capture: true, signal },
  );

  // setInterval/clearInterval are not natively AbortSignal-aware (unlike
  // addEventListener's { signal } option), so this needs an explicit
  // abort-listener bridge.
  const intervalId = setInterval(() => {
    callbacks.onTick();
  }, SAFETY_NET_POLL_MS);
  signal.addEventListener('abort', () => {
    clearInterval(intervalId);
  });

  callbacks.onTick();

  return controller;
}
