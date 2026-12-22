/**
 * Fixed-capacity index pool: O(1) acquire and release, and a dense list of live indices so a frame only
 * walks what is alive. Nothing is allocated after construction; particle data lives in typed arrays owned
 * by the caller and is addressed by the indices handed out here.
 */
export class IndexPool {
  readonly capacity: number;
  /** Live indices are `active[0 .. count-1]` (unordered). */
  readonly active: Int16Array;
  count = 0;
  private readonly free: Int16Array;
  private freeTop: number;
  /** Position of each index inside `active`, or -1 when it is free. */
  private readonly where: Int16Array;

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.min(32767, Math.floor(capacity)));
    this.active = new Int16Array(this.capacity);
    this.free = new Int16Array(this.capacity);
    this.where = new Int16Array(this.capacity).fill(-1);
    for (let i = 0; i < this.capacity; i++) this.free[i] = this.capacity - 1 - i;
    this.freeTop = this.capacity;
  }

  /** A free index, or -1 when the pool is exhausted (callers drop the particle: the budget is the budget). */
  acquire(): number {
    if (this.freeTop === 0) return -1;
    const i = this.free[--this.freeTop];
    this.where[i] = this.count;
    this.active[this.count++] = i;
    return i;
  }

  /** Give an index back. Safe to call while walking `active` backwards. Ignores indices that are not live. */
  release(i: number): void {
    if (i < 0 || i >= this.capacity) return;
    const at = this.where[i];
    if (at < 0) return;
    const last = this.active[--this.count];
    this.active[at] = last;
    this.where[last] = at;
    this.where[i] = -1;
    this.free[this.freeTop++] = i;
  }

  isLive(i: number): boolean {
    return i >= 0 && i < this.capacity && this.where[i] >= 0;
  }

  clear(): void {
    for (let n = this.count - 1; n >= 0; n--) this.release(this.active[n]);
  }
}
