import { describe, expect, it } from 'vitest';
import { History } from './history';

describe('History', () => {
  it('undoes and redoes whole states', () => {
    const h = new History<string>();
    h.record('a', 'b');
    h.record('b', 'c');
    expect(h.undo('c')).toBe('b');
    expect(h.undo('b')).toBe('a');
    expect(h.undo('a')).toBeUndefined();
    expect(h.redo('a')).toBe('b');
    expect(h.redo('b')).toBe('c');
    expect(h.redo('c')).toBeUndefined();
  });

  it('a new edit after an undo drops the redo trail', () => {
    const h = new History<string>();
    h.record('a', 'b');
    h.undo('b');
    h.record('a', 'x');
    expect(h.canRedo).toBe(false);
    expect(h.undo('x')).toBe('a');
  });

  it('merges edits with the same key that arrive close together (one drag = one step)', () => {
    const h = new History<string>();
    h.record('a', 'b', 'trim', 0);
    h.record('b', 'c', 'trim', 100);
    h.record('c', 'd', 'trim', 200);
    expect(h.undo('d')).toBe('a');
    expect(h.canUndo).toBe(false);
  });

  it('does not merge different keys, or edits far apart', () => {
    const h = new History<string>();
    h.record('a', 'b', 'trim', 0);
    h.record('b', 'c', 'trim', 5000);
    h.record('c', 'd', 'other', 5100);
    expect(h.undo('d')).toBe('c');
    expect(h.undo('c')).toBe('b');
    expect(h.undo('b')).toBe('a');
  });

  it('says whether an edit made a new step', () => {
    const h = new History<string>();
    expect(h.record('a', 'a')).toBe(false);
    expect(h.record('a', 'b', 'trim', 0)).toBe(true);
    expect(h.record('b', 'c', 'trim', 100)).toBe(false);
    expect(h.record('c', 'd', 'other', 200)).toBe(true);
  });

  it('ignores an edit that changed nothing and caps its length', () => {
    const h = new History<number>(3);
    h.record(1, 1);
    expect(h.canUndo).toBe(false);
    for (let i = 1; i <= 10; i++) h.record(i, i + 1);
    let n = 0;
    let cur = 11;
    for (let s = h.undo(cur); s !== undefined; s = h.undo(cur)) {
      cur = s;
      n++;
    }
    expect(n).toBe(3);
  });
});
