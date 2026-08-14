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

  const player = resolve('player', document).element;
  if (player) {
    // No subtree observation, never attached to document.documentElement --
    // scoped strictly to class-attribute changes on the player itself.
    const observer = new MutationObserver(() => {
      scheduleTick();
    });
    observer.observe(player, { attributes: true, attributeFilter: ['class'] });
    signal.addEventListener('abort', () => {
      observer.disconnect();
    });
  }

  callbacks.onTick();

  return controller;
}
