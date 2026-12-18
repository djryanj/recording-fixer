/** Undo/redo over whole immutable states (the clip list is replaced, never mutated, so snapshots are free). */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private lastKey: string | undefined;
  private lastAt = -Infinity;

  constructor(
    private readonly limit = 200,
    private readonly mergeMs = 700,
  ) {}

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  /**
   * Note that `before` became `after`. Edits sharing a `key` that follow each other within `mergeMs`
   * are one step, so dragging a trim handle is a single undo, not hundreds.
   * Returns true when this made a new undo step (false if nothing changed or it joined the last step).
   */
  record(before: T, after: T, key?: string, now = Date.now()): boolean {
    if (before === after) return false;
    const merge = key !== undefined && key === this.lastKey && now - this.lastAt <= this.mergeMs && this.past.length > 0;
    this.lastKey = key;
    this.lastAt = now;
    this.future = [];
    if (merge) return false;
    this.past.push(before);
    if (this.past.length > this.limit) this.past.shift();
    return true;
  }

  /** The state to go back to, given the current one; undefined when there is nothing to undo. */
  undo(current: T): T | undefined {
    const prev = this.past.pop();
    if (prev === undefined) return undefined;
    this.future.push(current);
    this.lastKey = undefined;
    return prev;
  }

  redo(current: T): T | undefined {
    const next = this.future.pop();
    if (next === undefined) return undefined;
    this.past.push(current);
    this.lastKey = undefined;
    return next;
  }
}
