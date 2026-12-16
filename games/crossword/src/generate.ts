import type { Rng } from '@sagegames/engine';
import { CROSSWORD_WORDS } from './clues';

/**
 * Crossword grids made from the word list: a random pattern of black squares with 180-degree
 * turn symmetry, then filled by a backtracking search that always works on the slot with the
 * fewest words left that fit.
 *
 * Every run of two or more white squares, across or down, is an answer from the list (so it has a
 * clue); answers are 3 letters or more, so no run is 2 long. A square may belong to one answer
 * only (an "unchecked" square, as in many printed crosswords), but the pattern keeps those few.
 */

export interface CrosswordSlot {
  dir: 'across' | 'down';
  /** Squares of the answer, in reading order (index = row * size + col). */
  cells: number[];
}

export interface FilledGrid {
  size: number;
  black: boolean[];
  /** The answer letter of each white square ('' for black ones). */
  letters: string[];
  slots: CrosswordSlot[];
  words: string[];
}

export interface GridShape {
  size: number;
  /** Longest answer allowed. */
  maxRun: number;
  /** Share of white squares that may belong to one answer only. */
  maxUnchecked: number;
  /** Black squares allowed, as a share of the grid. */
  maxBlack: number;
}

/** Words of each length, and for each length, position and letter, a bit set of the words with that letter there. */
interface WordIndex {
  words: string[];
  bits: Uint32Array[][];
  all: Uint32Array;
}

const INDEX = new Map<number, WordIndex>();

function wordIndex(length: number): WordIndex {
  const found = INDEX.get(length);
  if (found) return found;
  const words = CROSSWORD_WORDS.filter((w) => w.word.length === length).map((w) => w.word);
  const blocks = Math.max(1, Math.ceil(words.length / 32));
  const bits: Uint32Array[][] = [];
  for (let p = 0; p < length; p++) {
    const row: Uint32Array[] = [];
    for (let l = 0; l < 26; l++) row.push(new Uint32Array(blocks));
    bits.push(row);
  }
  const all = new Uint32Array(blocks);
  words.forEach((w, i) => {
    all[i >>> 5] |= 1 << (i & 31);
    for (let p = 0; p < length; p++) bits[p][w.charCodeAt(p) - 97][i >>> 5] |= 1 << (i & 31);
  });
  const index = { words, bits, all };
  INDEX.set(length, index);
  return index;
}

function popcount(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** Runs of white squares in every row and column, as lists of squares. */
export function gridRuns(size: number, black: readonly boolean[]): CrosswordSlot[] {
  const out: CrosswordSlot[] = [];
  for (const dir of ['across', 'down'] as const) {
    for (let a = 0; a < size; a++) {
      let run: number[] = [];
      for (let b = 0; b <= size; b++) {
        const cell = b < size ? (dir === 'across' ? a * size + b : b * size + a) : -1;
        if (cell >= 0 && !black[cell]) run.push(cell);
        else {
          if (run.length) out.push({ dir, cells: run });
          run = [];
        }
      }
    }
  }
  return out;
}

/** True when the white squares form one connected piece. */
function connected(size: number, black: readonly boolean[]): boolean {
  const start = black.findIndex((b) => !b);
  if (start < 0) return false;
  const seen = new Uint8Array(size * size);
  const stack = [start];
  seen[start] = 1;
  let count = 1;
  while (stack.length) {
    const cell = stack.pop()!;
    const r = Math.floor(cell / size);
    const c = cell % size;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
      const n = nr * size + nc;
      if (black[n] || seen[n]) continue;
      seen[n] = 1;
      count++;
      stack.push(n);
    }
  }
  return count === black.filter((b) => !b).length;
}

/** Problems with a pattern: runs of 2, runs too long, squares in no answer, too many unchecked squares. */
export function patternOk(shape: GridShape, black: readonly boolean[]): boolean {
  const { size } = shape;
  const inWord = new Uint8Array(size * size);
  for (const run of gridRuns(size, black)) {
    if (run.cells.length === 2 || run.cells.length > shape.maxRun) return false;
    if (run.cells.length >= 3) for (const cell of run.cells) inWord[cell]++;
  }
  // No row or column all black: the grid uses its whole square.
  for (let a = 0; a < size; a++) {
    let rowWhite = false;
    let colWhite = false;
    for (let b = 0; b < size; b++) {
      rowWhite ||= !black[a * size + b];
      colWhite ||= !black[b * size + a];
    }
    if (!rowWhite || !colWhite) return false;
  }
  let white = 0;
  let unchecked = 0;
  for (let i = 0; i < size * size; i++) {
    if (black[i]) continue;
    white++;
    if (inWord[i] === 0) return false;
    if (inWord[i] === 1) unchecked++;
  }
  if (black.length - white > shape.maxBlack * size * size) return false;
  if (unchecked > shape.maxUnchecked * white) return false;
  return connected(size, black);
}

/**
 * A random symmetric pattern: start all white, then black out squares (and their mirror squares)
 * inside runs that are too long or 2 long, until every run fits or the tries run out.
 */
export function randomPattern(shape: GridShape, rng: Rng): boolean[] | null {
  const { size } = shape;
  const n = size * size;
  const black = new Array<boolean>(n).fill(false);
  const set = (cell: number, value: boolean) => {
    black[cell] = value;
    black[n - 1 - cell] = value;
  };
  // A few random seeds of black squares give each pattern its own look.
  const seeds = rng.int(Math.max(1, Math.floor(size / 2))) + Math.floor(size / 3);
  for (let i = 0; i < seeds; i++) set(rng.int(n), true);
  for (let step = 0; step < 60; step++) {
    const bad = gridRuns(size, black).filter((r) => r.cells.length === 2 || r.cells.length > shape.maxRun);
    if (!bad.length) return black;
    const run = rng.pick(bad);
    if (run.cells.length === 2) {
      // Close a run of 2: black out one of its squares, or open the black square next to it.
      const cell = rng.pick(run.cells);
      if (rng.int(3) === 0) {
        const r = Math.floor(cell / size);
        const c = cell % size;
        const next = run.dir === 'across' ? [r * size + c - 1, r * size + c + 1] : [cell - size, cell + size];
        const open = next.filter((x) => x >= 0 && x < n && black[x] && (run.dir === 'down' || Math.floor(x / size) === r));
        if (open.length) {
          set(rng.pick(open), false);
          continue;
        }
      }
      set(cell, true);
    } else {
      // Break a long run somewhere that leaves pieces of 3 or more where possible.
      const len = run.cells.length;
      const good: number[] = [];
      for (let k = 0; k < len; k++) {
        const left = k;
        const right = len - k - 1;
        if ((left === 0 || left >= 3) && (right === 0 || right >= 3) && left <= shape.maxRun + 1 && right <= shape.maxRun + 1) good.push(k);
      }
      set(run.cells[good.length ? rng.pick(good) : rng.int(len)], true);
    }
  }
  return null;
}

/**
 * Fill a pattern with words from the list, no word twice. Returns null when it can't within
 * `budget` search steps (the caller then tries another pattern).
 */
export function fillPattern(size: number, black: readonly boolean[], rng: Rng, budget: number): FilledGrid | null {
  const slots = gridRuns(size, black).filter((r) => r.cells.length >= 3);
  const indexes = slots.map((s) => wordIndex(s.cells.length));
  if (indexes.some((ix) => ix.words.length === 0)) return null;
  // Which slots cross each square, and at what position.
  const at: Array<Array<[number, number]>> = Array.from({ length: size * size }, () => []);
  slots.forEach((s, si) => s.cells.forEach((cell, p) => at[cell].push([si, p])));
  const letters = new Array<string>(size * size).fill('');
  const filled = new Array<boolean>(slots.length).fill(false);
  const used = new Set<string>();
  const chosen = new Array<string>(slots.length).fill('');
  let steps = 0;

  const candidates = (si: number): Uint32Array => {
    const ix = indexes[si];
    const out = ix.all.slice();
    slots[si].cells.forEach((cell, p) => {
      const ch = letters[cell];
      if (!ch) return;
      const b = ix.bits[p][ch.charCodeAt(0) - 97];
      for (let k = 0; k < out.length; k++) out[k] &= b[k];
    });
    return out;
  };
  const count = (bits: Uint32Array) => {
    let c = 0;
    for (let k = 0; k < bits.length; k++) if (bits[k]) c += popcount(bits[k]);
    return c;
  };

  const solve = (): boolean => {
    if (++steps > budget) return false;
    // The open slot with the fewest words that fit.
    let best = -1;
    let bestBits: Uint32Array | null = null;
    let bestCount = Infinity;
    for (let si = 0; si < slots.length; si++) {
      if (filled[si]) continue;
      const bits = candidates(si);
      const c = count(bits);
      if (c < bestCount) {
        best = si;
        bestBits = bits;
        bestCount = c;
        if (c === 0) return false;
      }
    }
    if (best < 0) return true;
    const ix = indexes[best];
    const options: number[] = [];
    for (let k = 0; k < bestBits!.length; k++) {
      let word = bestBits![k];
      while (word) {
        const low = word & -word;
        options.push(k * 32 + (31 - Math.clz32(low)));
        word ^= low;
      }
    }
    const cells = slots[best].cells;
    for (const option of rng.shuffle(options)) {
      const word = ix.words[option];
      if (used.has(word)) continue;
      const placed: number[] = [];
      cells.forEach((cell, p) => {
        if (!letters[cell]) {
          letters[cell] = word[p];
          placed.push(cell);
        }
      });
      // Slots this word fills completely by crossing must hold real words too.
      filled[best] = true;
      used.add(word);
      chosen[best] = word;
      let ok = true;
      for (const cell of placed) {
        for (const [si] of at[cell]) {
          if (filled[si] || si === best) continue;
          if (count(candidates(si)) === 0) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
      }
      if (ok && solve()) return true;
      filled[best] = false;
      used.delete(word);
      chosen[best] = '';
      for (const cell of placed) letters[cell] = '';
      if (steps > budget) return false;
    }
    return false;
  };

  if (!solve()) return null;
  return { size, black: black.slice(), letters, slots, words: chosen };
}

/** Patterns tried, and search steps for each, before a grid gives up on its shape and eases it. */
const PATTERN_TRIES = 40;
const FILL_BUDGET = 4000;

/**
 * A filled grid for `shape`. Tries random patterns until one fills; if none does, eases the shape
 * (more unchecked squares allowed) and tries again, so a grid always comes back.
 */
export function makeGrid(shape: GridShape, rng: Rng): FilledGrid {
  let current = shape;
  for (let round = 0; ; round++) {
    for (let i = 0; i < PATTERN_TRIES; i++) {
      // Each try has its own generator, so a change in one try's search never shifts the next.
      const tryRng = rng.fork(`${round}-${i}`);
      const black = randomPattern(current, tryRng);
      if (!black || !patternOk(current, black)) continue;
      const grid = fillPattern(current.size, black, tryRng, FILL_BUDGET);
      if (grid) return grid;
    }
    current = { ...current, maxUnchecked: Math.min(1, current.maxUnchecked + 0.1), maxBlack: Math.min(0.5, current.maxBlack + 0.05) };
    if (round > 20) throw new Error('crossword: no grid could be filled');
  }
}
