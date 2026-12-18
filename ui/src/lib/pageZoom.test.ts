// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { blockPageZoom } from './pageZoom';

describe('blockPageZoom', () => {
  let off: () => void;
  beforeEach(() => {
    off = blockPageZoom(window);
  });
  afterEach(() => off());

  const wheel = (init: WheelEventInit) => {
    const e = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init });
    document.body.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const key = (k: string, init: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...init });
    document.body.dispatchEvent(e);
    return e.defaultPrevented;
  };

  it('stops Ctrl+wheel (a touchpad pinch) from zooming the whole window', () => {
    expect(wheel({ ctrlKey: true, deltaY: -10 })).toBe(true);
    expect(wheel({ metaKey: true, deltaY: 10 })).toBe(true);
  });

  it('leaves an ordinary scroll alone', () => {
    expect(wheel({ deltaY: 50 })).toBe(false);
  });

  it('stops Ctrl and plus, minus and zero from zooming the window, but not other Ctrl shortcuts', () => {
    for (const k of ['+', '=', '-', '_', '0']) expect(key(k, { ctrlKey: true }), k).toBe(true);
    expect(key('z', { ctrlKey: true })).toBe(false);
    expect(key('+')).toBe(false); // the editor's own zoom keys have no modifier
    expect(key('-')).toBe(false);
  });

  it('stops listening when removed', () => {
    off();
    expect(wheel({ ctrlKey: true })).toBe(false);
  });
});
