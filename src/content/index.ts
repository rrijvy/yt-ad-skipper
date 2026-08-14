/**
 * The real content-script entry point -- manifest.config.ts's
 * content_scripts[0].js, matched to *://www.youtube.com/watch* at
 * document_start. Wires cadence.ts's startCadence(), snapshot.ts's
 * resolveVideoElement/buildSnapshot, settings.ts's D-03 gating, context.ts's
 * liveness check, decide() (Phase 2's pure core), and executor.ts's
 * applyActions into the tick/teardown/navigate lifecycle. Every
 * SKIP-/SAFE- requirement in this phase ultimately runs through this
 * file's handleTick().
 */
import type { DecisionState } from '../core/types';
import { decide } from '../core/decide';
import { resolve } from './selectors/resolve';
import { resolveVideoElement, buildSnapshot } from './snapshot';
import { applyActions } from './executor';
import { settings, loadSettings } from './settings';
import { contextAlive } from './context';
import { startCadence } from './cadence';

let state: DecisionState = { phase: 'idle' };
let sessionController: AbortController | null = null;

/**
 * Composes snapshot -> decide() -> executor -> D-02's ad-gated skip-button
 * click pass for a single tick.
 *
 * Gated on contextAlive() first (SAFE-07: never touch chrome.* or the page
 * after the extension context is invalidated), then on
 * settings.enabled && settings.skipVideoAds (D-03) -- when either gate
 * fails, neither decide() nor any DOM write happens for that tick.
 */
export function handleTick(): void {
  if (!contextAlive()) {
    teardown();
    return;
  }

  if (!settings.enabled || !settings.skipVideoAds) return;

  const player = resolve('player', document).element;
  if (!player) return;

  const video = resolveVideoElement(player);
  const snapshot = buildSnapshot(player, video);

  const [nextState, actions] = decide(state, { type: 'snapshot', ...snapshot });
  state = nextState;
  applyActions(video, actions);

  // D-02 (locked): fires only when this tick's own snapshot shows an ad,
  // using exactly resolve('skipButton', player, { silent: true }) -- never
  // unconditionally every tick.
  if (snapshot.adShowing) {
    const skipEl = resolve('skipButton', player, { silent: true }).element;
    if (skipEl && skipEl.getAttribute('aria-hidden') !== 'true') {
      try {
        (skipEl as HTMLElement).click();
      } catch {
        // Element detached mid-click -- content.js's own established
        // precedent for the skip-button click pass.
      }
    }
  }
}

/**
 * Applies decide()'s teardown restore actions to the outgoing player/video
 * BEFORE aborting sessionController (ENG-07's concurrency edge): a teardown
 * firing mid-ad-active (extension reload, or yt-navigate-finish) never
 * drops the pending restore and never double-applies it, because this
 * function always runs decide() -> applyActions() -> abort(), in that
 * order, to completion before any caller can rebuild a fresh controller.
 */
export function teardown(): void {
  const player = resolve('player', document).element;
  const video = player ? resolveVideoElement(player) : null;

  // Restore-before-abort ordering (T-03-11) -- confirmed by
  // index.test.ts's "restore-before-abort" regression test: applyActions()
  // must complete before sessionController.abort() runs, never the reverse.
  const [nextState, actions] = decide(state, { type: 'teardown' });
  state = nextState;
  applyActions(video, actions);

  sessionController?.abort();
  sessionController = null;
}

/**
 * yt-navigate-finish handoff: tear down the outgoing session (restoring
 * before aborting), reset to a fresh idle state, then rebuild the cadence
 * for the new page.
 */
export function handleNavigate(): void {
  teardown();
  state = { phase: 'idle' };
  sessionController = startCadence({ onTick: handleTick, onNavigate: handleNavigate });
}

// Installs the cadence synchronously at document_start -- never gated on
// the settings read below. This is D-03's/PITFALLS.md's top Skip Core
// pitfall: an async storage read must never lose the race to a pre-roll ad.
sessionController = startCadence({ onTick: handleTick, onNavigate: handleNavigate });
void loadSettings();
