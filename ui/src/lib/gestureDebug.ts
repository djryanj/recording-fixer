// Debug mode's input recorder: notes every raw touch/pen/wheel/gesture event (never the mouse moving),
// shows the latest on screen, and writes them to the app's log on this computer. It exists so that
// "pinch doesn't work on my laptop" can be answered from what the device really delivers.
import { api } from './api';

const THIN_MS = 60; // continuous events (wheel, touch moves) are thinned to this
const FLUSH_MS = 600;

/** Start recording; returns a function that stops it and removes the panel. */
export function startGestureDebug(): () => void {
  const counts: Record<string, number> = {};
  const last: Record<string, number> = {};
  const lines: string[] = [];
  const pending: string[] = [];
  const t0 = performance.now();

  const panel = document.createElement('pre');
  panel.dataset.testid = 'debug-panel';
  panel.setAttribute('aria-hidden', 'true');
  panel.style.cssText =
    'position:fixed;left:6px;bottom:6px;z-index:99999;margin:0;padding:6px 8px;max-width:70vw;max-height:45vh;overflow:hidden;' +
    'background:rgba(0,0,0,.82);color:#9f9;font:11px/1.25 monospace;pointer-events:none;white-space:pre-wrap;border:1px solid #585';
  document.body.appendChild(panel);

  const render = () => {
    const c = Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' ');
    panel.textContent = `DEBUG MODE (Settings turns it off)  ${c}\n` + lines.slice(-14).join('\n');
  };
  const note = (kind: string, detail: string, thin = false) => {
    counts[kind] = (counts[kind] ?? 0) + 1;
    const now = performance.now();
    if (thin && now - (last[kind] ?? -1e9) < THIN_MS) return;
    last[kind] = now;
    const line = `${((now - t0) / 1000).toFixed(2)} ${kind} ${detail}`;
    lines.push(line);
    if (lines.length > 300) lines.shift();
    pending.push(line);
    render();
  };

  const tgt = (e: Event) => {
    const el = e.target as HTMLElement | null;
    return el?.tagName ? `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : ''}` : '?';
  };
  const f = (n: number) => Math.round(n * 100) / 100;
  const opts = { capture: true, passive: true } as const;
  const off: (() => void)[] = [];
  const on = (type: string, fn: (e: Event) => void, o: AddEventListenerOptions | boolean = opts) => {
    window.addEventListener(type, fn, o);
    off.push(() => window.removeEventListener(type, fn, o));
  };

  on('wheel', (e) => {
    const w = e as WheelEvent;
    note('wheel', `dy=${f(w.deltaY)} dx=${f(w.deltaX)} mode=${w.deltaMode} ctrl=${w.ctrlKey} meta=${w.metaKey} x=${f(w.clientX)} on ${tgt(e)} cancelable=${e.cancelable} prevented=${e.defaultPrevented}`, true);
  });
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture']) {
    on(type, (e) => {
      const p = e as PointerEvent;
      if (type === 'pointermove' && p.pointerType === 'mouse') return; // a moving mouse would flood the log
      note(type, `${p.pointerType} id=${p.pointerId} x=${f(p.clientX)} y=${f(p.clientY)} primary=${p.isPrimary} btn=${p.button}/${p.buttons} on ${tgt(e)}`, type === 'pointermove');
    });
  }
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    on(type, (e) => {
      const t = e as TouchEvent;
      note(type, `touches=${t.touches.length} changed=${t.changedTouches.length} on ${tgt(e)} cancelable=${e.cancelable}`, type === 'touchmove');
    });
  }
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    on(type, (e) => note(type, `scale=${f((e as unknown as { scale: number }).scale)}`, type === 'gesturechange'));
  }
  on('keydown', (e) => {
    const k = e as KeyboardEvent;
    if (k.ctrlKey || k.metaKey) note('key', `${k.key} ctrl=${k.ctrlKey}`);
  });
  on('rf-zoom', (e) => note('ZOOM', JSON.stringify((e as CustomEvent).detail)), false);
  const vv = window.visualViewport;
  const onVv = () => note('visualViewport', `scale=${f(vv!.scale)} ${f(vv!.width)}x${f(vv!.height)}`);
  vv?.addEventListener('resize', onVv);
  off.push(() => vv?.removeEventListener('resize', onVv));

  const mm = (q: string) => (matchMedia?.(q).matches ? 'yes' : 'no');
  const info = `ua=${navigator.userAgent} maxTouchPoints=${navigator.maxTouchPoints} pointerCoarse=${mm('(pointer: coarse)')} pointerFine=${mm('(pointer: fine)')} hoverNone=${mm('(hover: none)')} dpr=${window.devicePixelRatio} inner=${innerWidth}x${innerHeight}`;
  note('start', info);

  const timer = setInterval(() => {
    if (!pending.length) return;
    const text = pending.splice(0).join('\n').slice(-3800);
    void api.logUi('info', `INPUT-DEBUG\n${text}`).catch(() => {});
  }, FLUSH_MS);

  return () => {
    clearInterval(timer);
    off.forEach((fn) => fn());
    panel.remove();
  };
}
