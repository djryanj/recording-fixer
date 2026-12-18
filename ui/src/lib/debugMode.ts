import { api } from './api';
import { startGestureDebug } from './gestureDebug';

const KEY = 'debugMode.v1';
let stopRecorder: (() => void) | null = null;

export function debugModeEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Make the running app match `on`: the log level in the backend and the input recorder here. */
export function applyDebugMode(on = debugModeEnabled()) {
  void api.setDebugLogging(on).catch(() => {});
  if (on && !stopRecorder) stopRecorder = startGestureDebug();
  if (!on && stopRecorder) {
    stopRecorder();
    stopRecorder = null;
  }
}

/** Remember the choice (until it is turned off) and apply it at once. */
export function setDebugMode(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode or storage disabled: it still applies for this run.
  }
  applyDebugMode(on);
}

/**
 * One line in the log about something the user did (debug mode only), so a report shows what led up to
 * a problem. Only the kind of action and counts: never names, paths or typed text.
 */
export function trail(what: string) {
  if (debugModeEnabled()) void api.logUi('info', `ACTION ${what}`).catch(() => {});
}
