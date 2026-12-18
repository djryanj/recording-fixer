// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ invoke: vi.fn(async (_cmd: string, _args?: unknown) => null) }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: h.invoke }));

import { applyDebugMode, debugModeEnabled, setDebugMode, trail } from './debugMode';

const panel = () => document.querySelector('[data-testid="debug-panel"]');
const calls = (cmd: string) => h.invoke.mock.calls.filter((c) => c[0] === cmd).map((c) => c[1]);

describe('debug mode', () => {
  beforeEach(() => {
    localStorage.clear();
    h.invoke.mockClear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    setDebugMode(false);
    vi.useRealTimers();
  });

  it('is off by default', () => {
    expect(debugModeEnabled()).toBe(false);
    applyDebugMode();
    expect(panel()).toBeNull();
    expect(calls('set_debug_logging')).toEqual([{ enabled: false }]);
  });

  it('turning it on is remembered, raises the log level and shows the recorder panel', () => {
    setDebugMode(true);
    expect(debugModeEnabled()).toBe(true);
    expect(calls('set_debug_logging')).toEqual([{ enabled: true }]);
    expect(panel()).not.toBeNull();
  });

  it('applies the saved choice at startup', () => {
    localStorage.setItem('debugMode.v1', '1');
    applyDebugMode();
    expect(panel()).not.toBeNull();
    expect(calls('set_debug_logging')).toEqual([{ enabled: true }]);
  });

  it('turning it off forgets it and removes the panel', () => {
    setDebugMode(true);
    setDebugMode(false);
    expect(debugModeEnabled()).toBe(false);
    expect(panel()).toBeNull();
  });

  it('writes touch, wheel and pinch events to the log, but not a moving mouse', async () => {
    setDebugMode(true);
    h.invoke.mockClear();
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -4, ctrlKey: true, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
    await vi.advanceTimersByTimeAsync(700);
    const sent = calls('log_ui').map((a) => (a as { message: string }).message).join('\n');
    expect(sent).toContain('INPUT-DEBUG');
    expect(sent).toMatch(/wheel dy=-4 .*ctrl=true/);
    expect(sent).not.toMatch(/pointermove mouse/);
  });

  it('the action trail is written only while debug mode is on', () => {
    trail('split');
    expect(calls('log_ui')).toEqual([]);
    setDebugMode(true);
    h.invoke.mockClear();
    trail('split');
    expect(calls('log_ui')).toEqual([{ level: 'info', message: 'ACTION split' }]);
  });

  it('stops recording when turned off', async () => {
    setDebugMode(true);
    setDebugMode(false);
    h.invoke.mockClear();
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -4, bubbles: true }));
    await vi.advanceTimersByTimeAsync(700);
    expect(calls('log_ui')).toEqual([]);
  });
});
