import { PEG_CELLS, PEG_SIZE, PegBoard, pegHoles, pegJumpsOf } from './boards';

/** A position's key is 49 bits, one per cell, kept as two small integers: cells 0–24 and 25–48. */
const LOW_CELLS = 25;
const BIT_LO = Array.from({ length: PEG_CELLS }, (_, i) => (i < LOW_CELLS ? 1 << i : 0));
const BIT_HI = Array.from({ length: PEG_CELLS }, (_, i) => (i < LOW_CELLS ? 0 : 1 << (i - LOW_CELLS)));

/** Positions already shown to be dead: an open-addressing hash set of (lo, hi) pairs, no garbage made. */
class DeadSet {
  private readonly lo: Int32Array;
  private readonly hi: Int32Array;
  private readonly mask: number;
  private count = 0;
  constructor(capacity: number) {
    let size = 1024;
    while (size < capacity * 2) size *= 2;
    this.lo = new Int32Array(size);
    this.hi = new Int32Array(size);
    this.mask = size - 1;
  }
  private slot(lo: number, hi: number): number {
    let i = (Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi + 0x7f4a7c15, 0x85ebca6b)) & this.mask;
    // lo is stored plus one so that 0 marks an empty slot (lo never reaches 2^25, so this can't overflow).
    while (this.lo[i] !== 0 && (this.lo[i] !== lo + 1 || this.hi[i] !== hi)) i = (i + 1) & this.mask;
    return i;
  }
  has(lo: number, hi: number): boolean {
    return this.lo[this.slot(lo, hi)] !== 0;
  }
  add(lo: number, hi: number): void {
    if (this.count * 2 > this.mask) return; // full enough: forget the rest rather than slow down
    this.count++;
    const i = this.slot(lo, hi);
    this.lo[i] = lo + 1;
    this.hi[i] = hi;
  }
}

/**
 * Every jump keeps or flips all three counts of pegs on cells with (row + column) mod 3 equal to
 * 0, 1 and 2 together (likewise for row − column), so the parities of neighbouring counts never
 * change. A single last peg can only stand on a cell with the same signature as the position.
 */
export function pegSignature(cells: readonly number[]): number {
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  cells.forEach((v, i) => {
    if (v !== 1) return;
    const r = Math.floor(i / PEG_SIZE);
    const c = i % PEG_SIZE;
    a[(r + c) % 3] ^= 1;
    b[(r - c + 6) % 3] ^= 1;
  });
  return ((a[0] ^ a[1]) << 3) | ((a[1] ^ a[2]) << 2) | ((b[0] ^ b[1]) << 1) | (b[1] ^ b[2]);
}

/** Holes where a single last peg could still finish, given the position's signature. */
export function pegPossibleEnds(board: PegBoard, cells: readonly number[], targets: readonly number[] | null): number[] {
  const sig = pegSignature(cells);
  const lone = new Array<number>(PEG_CELLS).fill(0);
  return (targets ?? pegHoles(board)).filter((t) => {
    lone[t] = 1;
    const ok = pegSignature(lone) === sig;
    lone[t] = 0;
    return ok;
  });
}

export interface PegSearch {
  /** solved: `path` finishes the game; lost: no way to finish; unknown: the search ran out of nodes. */
  result: 'solved' | 'lost' | 'unknown';
  /** Jumps as [from, to], when solved. */
  path: [number, number][];
  nodes: number;
}

/**
 * Depth-first search for a way down to one peg (on one of `targets`, or anywhere when null),
 * remembering positions already shown to be dead. Fully deterministic: the same position and
 * budget always give the same answer.
 */
export function pegSolve(board: PegBoard, start: readonly number[], targets: readonly number[] | null, budget: number): PegSearch {
  const cells = start.slice();
  const ends = pegPossibleEnds(board, cells, targets);
  let pegs = 0;
  let lo = 0;
  let hi = 0;
  cells.forEach((v, i) => {
    if (v === 1) {
      pegs++;
      lo |= BIT_LO[i];
      hi |= BIT_HI[i];
    }
  });
  if (pegs === 0 || !ends.length) return { result: 'lost', path: [], nodes: 0 };
  const jumps = pegJumpsOf(board);
  // Each node adds at most one dead position.
  const dead = new DeadSet(Math.min(budget, 1 << 22));
  const path: [number, number][] = [];
  let nodes = 0;
  let outOfNodes = false;

  const search = (): boolean => {
    if (pegs === 1) return ends.some((t) => cells[t] === 1);
    if (dead.has(lo, hi)) return false;
    if (++nodes > budget) {
      outOfNodes = true;
      return false;
    }
    for (const { from, over, to } of jumps) {
      if (cells[from] !== 1 || cells[over] !== 1 || cells[to] !== 0) continue;
      cells[from] = 0;
      cells[over] = 0;
      cells[to] = 1;
      pegs--;
      const flipLo = BIT_LO[to] ^ BIT_LO[from] ^ BIT_LO[over];
      const flipHi = BIT_HI[to] ^ BIT_HI[from] ^ BIT_HI[over];
      lo ^= flipLo;
      hi ^= flipHi;
      path.push([from, to]);
      const ok = search();
      cells[from] = 1;
      cells[over] = 1;
      cells[to] = 0;
      pegs++;
      lo ^= flipLo;
      hi ^= flipHi;
      if (ok) return true;
      path.pop();
      if (outOfNodes) return false;
    }
    dead.add(lo, hi);
    return false;
  };

  if (search()) return { result: 'solved', path: path.slice(), nodes };
  return { result: outOfNodes ? 'unknown' : 'lost', path: [], nodes };
}
