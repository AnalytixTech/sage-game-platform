/**
 * The Go board engine: stones on a square grid of points, chains and their liberties, captures,
 * the simple ko point, eyes, area counting, and fast random playouts for the computer.
 *
 * Points are numbered row by row from the top left (point = row * size + col). A cell holds 1 or
 * -1 for a stone of either side and 0 when empty; the engine doesn't care which side is black.
 */

export interface GoGeom {
  size: number;
  n: number;
  /** The four neighbours of each point (index 4p..4p+3), -1 off the board. */
  nb: Int16Array;
  /** The four diagonal neighbours of each point, -1 off the board. */
  dg: Int16Array;
}

const GEOMS = new Map<number, GoGeom>();

export function goGeom(size: number): GoGeom {
  let g = GEOMS.get(size);
  if (g) return g;
  const n = size * size;
  const nb = new Int16Array(4 * n).fill(-1);
  const dg = new Int16Array(4 * n).fill(-1);
  for (let p = 0; p < n; p++) {
    const r = Math.floor(p / size);
    const c = p % size;
    if (r > 0) nb[4 * p] = p - size;
    if (r < size - 1) nb[4 * p + 1] = p + size;
    if (c > 0) nb[4 * p + 2] = p - 1;
    if (c < size - 1) nb[4 * p + 3] = p + 1;
    if (r > 0 && c > 0) dg[4 * p] = p - size - 1;
    if (r > 0 && c < size - 1) dg[4 * p + 1] = p - size + 1;
    if (r < size - 1 && c > 0) dg[4 * p + 2] = p + size - 1;
    if (r < size - 1 && c < size - 1) dg[4 * p + 3] = p + size + 1;
  }
  g = { size, n, nb, dg };
  GEOMS.set(size, g);
  return g;
}

/** A tiny fast random source for playouts, seeded from the game's own deterministic rng. */
export class FastRng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s;
  }
  /** 0..n-1 (n well under 2^32; a tiny bias doesn't matter for playouts). */
  int(n: number): number {
    return this.next() % n;
  }
}

export class GoBoard {
  readonly g: GoGeom;
  readonly b: Int8Array;
  /** The point the side to move may not play (simple ko), or -1. */
  ko = -1;
  /** Stones taken by the latest successful play. */
  readonly taken: number[] = [];
  /** A liberty found by the latest libs() call. */
  lastLib = -1;
  private readonly mark: Int32Array;
  private readonly libMark: Int32Array;
  private readonly stack: Int16Array;
  private stamp = 0;

  constructor(g: GoGeom, cells?: ArrayLike<number>, ko = -1) {
    this.g = g;
    this.b = new Int8Array(g.n);
    if (cells) for (let p = 0; p < g.n; p++) this.b[p] = cells[p];
    this.ko = ko;
    this.mark = new Int32Array(g.n);
    this.libMark = new Int32Array(g.n);
    this.stack = new Int16Array(g.n);
  }

  /** Copy another board's stones and ko point into this one (same size). */
  load(from: GoBoard): void {
    this.b.set(from.b);
    this.ko = from.ko;
  }

  clone(): GoBoard {
    return new GoBoard(this.g, this.b, this.ko);
  }

  private next(): number {
    if (++this.stamp > 0x3fffffff) {
      this.stamp = 1;
      this.mark.fill(0);
      this.libMark.fill(0);
    }
    return this.stamp;
  }

  /** True when the chain at `p` has at least one liberty. */
  hasLiberty(p: number): boolean {
    const { b, mark, stack } = this;
    const nb = this.g.nb;
    const colour = b[p];
    const s = this.next();
    let top = 0;
    stack[top++] = p;
    mark[p] = s;
    while (top) {
      const q = stack[--top];
      for (let k = 4 * q; k < 4 * q + 4; k++) {
        const r = nb[k];
        if (r < 0) continue;
        const v = b[r];
        if (v === 0) return true;
        if (v === colour && mark[r] !== s) {
          mark[r] = s;
          stack[top++] = r;
        }
      }
    }
    return false;
  }

  /** The chain at `p`'s liberties, counting up to `max` (one of them is left in lastLib). */
  libs(p: number, max = 1000): number {
    const { b, mark, libMark, stack } = this;
    const nb = this.g.nb;
    const colour = b[p];
    const s = this.next();
    let top = 0;
    let count = 0;
    stack[top++] = p;
    mark[p] = s;
    while (top) {
      const q = stack[--top];
      for (let k = 4 * q; k < 4 * q + 4; k++) {
        const r = nb[k];
        if (r < 0) continue;
        const v = b[r];
        if (v === 0) {
          if (libMark[r] !== s) {
            libMark[r] = s;
            this.lastLib = r;
            if (++count >= max) return count;
          }
        } else if (v === colour && mark[r] !== s) {
          mark[r] = s;
          stack[top++] = r;
        }
      }
    }
    return count;
  }

  /** The stones of the chain at `p`. */
  chain(p: number): number[] {
    const { b, mark, stack } = this;
    const nb = this.g.nb;
    const colour = b[p];
    const s = this.next();
    const out: number[] = [];
    let top = 0;
    stack[top++] = p;
    mark[p] = s;
    while (top) {
      const q = stack[--top];
      out.push(q);
      for (let k = 4 * q; k < 4 * q + 4; k++) {
        const r = nb[k];
        if (r >= 0 && b[r] === colour && mark[r] !== s) {
          mark[r] = s;
          stack[top++] = r;
        }
      }
    }
    return out;
  }

  private removeChain(p: number): void {
    const { b, stack } = this;
    const nb = this.g.nb;
    const colour = b[p];
    let top = 0;
    stack[top++] = p;
    b[p] = 0;
    while (top) {
      const q = stack[--top];
      this.taken.push(q);
      for (let k = 4 * q; k < 4 * q + 4; k++) {
        const r = nb[k];
        if (r >= 0 && b[r] === colour) {
          b[r] = 0;
          stack[top++] = r;
        }
      }
    }
  }

  /**
   * Play a stone of `colour` at `p`: takes the other side's chains left without liberties. False,
   * with nothing changed, when the point is taken, is the ko point, or the stone would have no
   * liberty (suicide is not allowed).
   */
  play(p: number, colour: number): boolean {
    const { b } = this;
    const nb = this.g.nb;
    if (b[p] !== 0 || p === this.ko) return false;
    b[p] = colour;
    this.taken.length = 0;
    for (let k = 4 * p; k < 4 * p + 4; k++) {
      const r = nb[k];
      if (r >= 0 && b[r] === -colour && !this.hasLiberty(r)) this.removeChain(r);
    }
    if (this.taken.length === 0 && !this.hasLiberty(p)) {
      b[p] = 0;
      return false;
    }
    // Ko: one stone taken by a lone stone that is left with that single liberty.
    let lone = true;
    for (let k = 4 * p; k < 4 * p + 4; k++) if (nb[k] >= 0 && b[nb[k]] === colour) lone = false;
    this.ko = this.taken.length === 1 && lone && this.libs(p, 2) === 1 ? this.taken[0] : -1;
    return true;
  }

  /** A pass: the ko point is lifted. */
  pass(): void {
    this.ko = -1;
    this.taken.length = 0;
  }

  /** True when `p` is empty and a real eye of `colour`: all neighbours are its stones, and enough diagonals too. */
  isEye(p: number, colour: number): boolean {
    const { b } = this;
    const { nb, dg } = this.g;
    if (b[p] !== 0) return false;
    let edge = false;
    for (let k = 4 * p; k < 4 * p + 4; k++) {
      const r = nb[k];
      if (r < 0) edge = true;
      else if (b[r] !== colour) return false;
    }
    let bad = 0;
    for (let k = 4 * p; k < 4 * p + 4; k++) {
      const r = dg[k];
      if (r >= 0 && b[r] === -colour) bad++;
    }
    return edge ? bad === 0 : bad < 2;
  }

  /**
   * Who each point belongs to by area: a stone's own side, an empty region bordered by one side
   * only to that side, otherwise 0.
   */
  owners(): Int8Array {
    const { b } = this;
    const { n, nb } = this.g;
    const out = new Int8Array(n);
    const seen = new Uint8Array(n);
    const region: number[] = [];
    for (let p = 0; p < n; p++) {
      if (b[p] !== 0) {
        out[p] = b[p];
        continue;
      }
      if (seen[p]) continue;
      region.length = 0;
      let touch = 0;
      const stack = [p];
      seen[p] = 1;
      while (stack.length) {
        const q = stack.pop()!;
        region.push(q);
        for (let k = 4 * q; k < 4 * q + 4; k++) {
          const r = nb[k];
          if (r < 0) continue;
          if (b[r] === 0) {
            if (!seen[r]) {
              seen[r] = 1;
              stack.push(r);
            }
          } else touch |= b[r] === 1 ? 1 : 2;
        }
      }
      const owner = touch === 1 ? 1 : touch === 2 ? -1 : 0;
      for (const q of region) out[q] = owner;
    }
    return out;
  }

  /** Area count: points owned by side 1 minus points owned by side -1. */
  areaDiff(): number {
    let sum = 0;
    const o = this.owners();
    for (let p = 0; p < o.length; p++) sum += o[p];
    return sum;
  }
}

/**
 * Play the position out at random (never filling a side's own eye, taking a chain the last move
 * left in atari, and saving one's own chain from atari when it can), until both sides pass or
 * `maxSteps` moves. `toMove` plays first. Returns the moves made.
 */
export function goPlayout(board: GoBoard, toMove: number, last: number, rng: FastRng, maxSteps: number): number {
  const { b } = board;
  const { n, nb } = board.g;
  let passes = 0;
  let steps = 0;
  let colour = toMove;
  while (passes < 2 && steps < maxSteps) {
    let played = -1;
    if (last >= 0) {
      // Take the stone just played if it stands in atari.
      if (b[last] === -colour && board.libs(last, 2) === 1) {
        const l = board.lastLib;
        if (!board.isEye(l, colour) && board.play(l, colour)) played = l;
      }
      // Run away with a chain of ours the last move put in atari.
      if (played < 0 && (rng.next() & 1) === 0) {
        for (let k = 4 * last; k < 4 * last + 4 && played < 0; k++) {
          const r = nb[k];
          if (r >= 0 && b[r] === colour && board.libs(r, 2) === 1) {
            const l = board.lastLib;
            if (board.play(l, colour)) played = l;
          }
        }
      }
    }
    if (played < 0) {
      const start = rng.int(n);
      for (let k = 0; k < n; k++) {
        const p = start + k < n ? start + k : start + k - n;
        if (b[p] !== 0 || p === board.ko || board.isEye(p, colour)) continue;
        if (board.play(p, colour)) {
          played = p;
          break;
        }
      }
    }
    if (played < 0) {
      board.pass();
      passes++;
    } else passes = 0;
    last = played;
    colour = -colour;
    steps++;
  }
  return steps;
}
