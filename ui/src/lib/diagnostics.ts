import { api } from './api';

const text = (v: unknown): string => (v instanceof Error ? `${v.message}\n${v.stack ?? ''}` : String(v));

/** Send uncaught errors to the app's log file (on this computer only), so a bug report can include them. */
export function installErrorLogging(target: Window = window) {
  const send = (message: string) => void api.logUi('error', message).catch(() => {});
  target.addEventListener('error', (e) => send(`uncaught error: ${e.message} (${e.filename}:${e.lineno})`));
  target.addEventListener('unhandledrejection', (e) => send(`unhandled rejection: ${text(e.reason)}`));
}

/** One line at startup about what the window can do (touch, pointer type, scale), so a report starts from the device. */
export function logUiEnvironment(target: Window = window) {
  const mm = (q: string) => (target.matchMedia?.(q).matches ? 'yes' : 'no');
  const line =
    `ui environment: ${target.navigator.userAgent}; touch points ${target.navigator.maxTouchPoints}; ` +
    `fine pointer ${mm('(pointer: fine)')}, coarse ${mm('(pointer: coarse)')}, hover ${mm('(hover: hover)')}; ` +
    `scale ${target.devicePixelRatio}; ${target.innerWidth}x${target.innerHeight}`;
  void api.logUi('info', line).catch(() => {});
}
