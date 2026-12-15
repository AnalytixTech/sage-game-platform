/**
 * Kakuro puzzles: a grid of dark clue squares and white cells. Each run of white cells across or
 * down holds different digits 1-9 that add up to the clue at its start. Generation lays a
 * pattern, fills it with digits, and asks the solver whether the clues allow only that filling;
 * while they allow another, it darkens a cell where the two answers differ and asks again.
 */
import type { Rng } from '@sagegames/engine';

export interface KakuroRun {
  dir: 'across' | 'down';
  /** The dark square that carries the clue (just left of, or above, the run). */
  clueCell: number;
  cells: number[];
  sum: number;
}

/** Digit sets (bit d = digit d) of `len` different digits adding up to `sum`, by [len][sum]. */
export const KAKURO_COMBOS: number[][][] = (() => {
  const table: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
  for (let mask = 2; mask < 1 << 10; mask += 2) {
    let len = 0;
    let sum = 0;
    for (let d = 1; d <= 9; d++) {
      if (mask & (1 << d)) {
        len++;
        sum += d;
      }
    }
    table[len][sum].push(mask);
  }
  return table;
})();

/** The digits in a mask, smallest first. */
export function maskDigits(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
}

/** The runs of white cells (length 2 or more) of a pattern, across then down. */
export function kakuroRuns(rows: number, cols: number, white: readonly boolean[], values?: readonly number[]): KakuroRun[] {
  const runs: KakuroRun[] = [];
  const scan = (dir: 'across' | 'down') => {
    const outer = dir === 'across' ? rows : cols;
    const inner = dir === 'across' ? cols : rows;
    const at = (o: number, i: number) => (dir === 'across' ? o * cols + i : i * cols + o);
    for (let o = 0; o < outer; o++) {
      let i = 0;
      while (i < inner) {
        if (!white[at(o, i)]) {
          i++;
          continue;
        }
        const cells: number[] = [];
        const start = i;
        while (i < inner && white[at(o, i)]) cells.push(at(o, i++));
        if (cells.length >= 2 && start > 0) {
          runs.push({ dir, clueCell: at(o, start - 1), cells, sum: values ? cells.reduce((a, c) => a + values[c], 0) : 0 });
        }
      }
    }
  };
  scan('across');
  scan('down');
  return runs;
}

/** For each cell, the index of its across run and its down run (-1 for none). */
export function runIndex(total: number, runs: readonly KakuroRun[]): { across: number[]; down: number[] } {
  const across = Array<number>(total).fill(-1);
  const down = Array<number>(total).fill(-1);
  runs.forEach((run, k) => run.cells.forEach((c) => ((run.dir === 'across' ? across : down)[c] = k)));
  return { across, down };
}

/**
 * Count the fillings of a puzzle up to `limit`: every white cell takes a digit 1-9, each run's
 * digits differ and reach its sum. Returns the count and the fillings found.
 */
export function countKakuro(total: number, white: readonly boolean[], runs: readonly KakuroRun[], limit = 2, budget = Infinity): { count: number; solutions: number[][]; complete: boolean } {
  const { across, down } = runIndex(total, runs);
  const combos = runs.map((run) => KAKURO_COMBOS[run.cells.length]?.[run.sum] ?? []);
  const used = Array<number>(runs.length).fill(0);
  const values = Array<number>(total).fill(0);
  const open: number[] = [];
  for (let c = 0; c < total; c++) if (white[c]) open.push(c);
  const solutions: number[][] = [];
  if (open.some((c) => across[c] < 0 || down[c] < 0)) return { count: 0, solutions, complete: true };
  let steps = 0;
  let complete = true;

  const runMask = (k: number) => {
    const have = used[k];
    let union = 0;
    for (const m of combos[k]) if ((m & have) === have) union |= m;
    return union & ~have;
  };

  const walk = (left: number): boolean => {
    if (++steps > budget) {
      complete = false;
      return true;
    }
    if (left === 0) {
      solutions.push(values.slice());
      return solutions.length >= limit;
    }
    let best = -1;
    let bestMask = 0;
    let bestBits = 10;
    for (const c of open) {
      if (values[c]) continue;
      const mask = runMask(across[c]) & runMask(down[c]);
      if (!mask) return false;
      const bits = popcount(mask);
      if (bits < bestBits) {
        best = c;
        bestMask = mask;
        bestBits = bits;
        if (bits === 1) break;
      }
    }
    const a = across[best];
    const d = down[best];
    for (let v = 1; v <= 9; v++) {
      if (!(bestMask & (1 << v))) continue;
      values[best] = v;
      used[a] |= 1 << v;
      used[d] |= 1 << v;
      const stop = walk(left - 1);
      values[best] = 0;
      used[a] &= ~(1 << v);
      used[d] &= ~(1 << v);
      if (stop) return true;
    }
    return false;
  };
  walk(open.length);
  return { count: solutions.length, solutions, complete: complete || solutions.length >= limit };
}

function popcount(x: number): number {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

/**
 * Darken white cells until the pattern is sound: every white cell sits in an across run and a
 * down run of 2 to `maxRun` cells, and the white cells form one connected piece.
 */
export function settlePattern(rows: number, cols: number, white: boolean[], maxRun: number, rng: Rng): void {
  for (let changed = true; changed; ) {
    changed = false;
    for (const dir of ['across', 'down'] as const) {
      const outer = dir === 'across' ? rows : cols;
      const inner = dir === 'across' ? cols : rows;
      const at = (o: number, i: number) => (dir === 'across' ? o * cols + i : i * cols + o);
      for (let o = 0; o < outer; o++) {
        let i = 0;
        while (i < inner) {
          if (!white[at(o, i)]) {
            i++;
            continue;
          }
          const cells: number[] = [];
          while (i < inner && white[at(o, i)]) cells.push(at(o, i++));
          if (cells.length === 1) {
            white[cells[0]] = false;
            changed = true;
          } else if (cells.length > maxRun) {
            // Break a long run away from its ends, so both pieces can stay.
            white[cells[cells.length >= 5 ? 2 + rng.int(cells.length - 4) : 1 + rng.int(cells.length - 2)]] = false;
            changed = true;
          }
        }
      }
    }
    if (changed) continue;
    // Keep the largest connected piece of white cells.
    const seen = Array<number>(rows * cols).fill(-1);
    const pieces: number[][] = [];
    for (let s = 0; s < rows * cols; s++) {
      if (!white[s] || seen[s] >= 0) continue;
      const piece = [s];
      seen[s] = pieces.length;
      for (let q = 0; q < piece.length; q++) {
        const cell = piece[q];
        const r = Math.floor(cell / cols);
        const c = cell % cols;
        for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          const next = rr * cols + cc;
          if (white[next] && seen[next] < 0) {
            seen[next] = pieces.length;
            piece.push(next);
          }
        }
      }
      pieces.push(piece);
    }
    if (pieces.length > 1) {
      const keep = pieces.reduce((a, b) => (b.length > a.length ? b : a));
      for (const piece of pieces) if (piece !== keep) for (const cell of piece) white[cell] = false;
      changed = true;
    }
  }
}

/** Length of the white stretch from `cell` (exclusive) stepping by (dr, dc). */
function stretch(rows: number, cols: number, white: readonly boolean[], cell: number, dr: number, dc: number): number {
  let r = Math.floor(cell / cols) + dr;
  let c = (cell % cols) + dc;
  let n = 0;
  while (r >= 0 && c >= 0 && r < rows && c < cols && white[r * cols + c]) {
    n++;
    r += dr;
    c += dc;
  }
  return n;
}

/** True when the white cells form one connected piece. */
function connected(rows: number, cols: number, white: readonly boolean[]): boolean {
  const start = white.indexOf(true);
  if (start < 0) return true;
  const seen = new Set([start]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const cell = queue[q];
    const r = Math.floor(cell / cols);
    const c = cell % cols;
    for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
      const next = rr * cols + cc;
      if (white[next] && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size === white.filter(Boolean).length;
}

/** Darkening `cell` leaves no one-cell run and keeps the white cells in one piece. */
export function canDarken(rows: number, cols: number, white: boolean[], cell: number): boolean {
  if (!white[cell]) return false;
  for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (stretch(rows, cols, white, cell, dr, dc) === 1) return false;
  white[cell] = false;
  const ok = connected(rows, cols, white);
  white[cell] = true;
  return ok;
}

/** A random pattern: the top row and left column stay dark for clues. */
export function randomPattern(rows: number, cols: number, darkShare: number, maxRun: number, rng: Rng): boolean[] {
  const white = Array<boolean>(rows * cols).fill(false);
  const inside: number[] = [];
  for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) inside.push(r * cols + c);
  for (const cell of inside) white[cell] = true;
  const breakLongRuns = () => {
    for (const run of rng.shuffle(kakuroRuns(rows, cols, white))) {
      if (run.cells.length <= maxRun || run.cells.some((c) => !white[c])) continue;
      const spot = rng.shuffle(run.cells).find((cell) => canDarken(rows, cols, white, cell));
      if (spot !== undefined) white[spot] = false;
    }
  };
  breakLongRuns();
  let dark = inside.filter((c) => !white[c]).length;
  const want = Math.round(darkShare * inside.length);
  for (const cell of rng.shuffle(inside)) {
    if (dark >= want) break;
    if (canDarken(rows, cols, white, cell)) {
      white[cell] = false;
      dark++;
    }
  }
  breakLongRuns();
  settlePattern(rows, cols, white, maxRun, rng);
  return white;
}

/** Fill the white cells with digits so every run's digits differ (null if stuck, which is rare). */
export function randomFill(total: number, white: readonly boolean[], runs: readonly KakuroRun[], rng: Rng): number[] | null {
  const { across, down } = runIndex(total, runs);
  const used = Array<number>(runs.length).fill(0);
  const values = Array<number>(total).fill(0);
  const open = Array.from({ length: total }, (_, c) => c).filter((c) => white[c]);
  let budget = 20000;
  const walk = (i: number): boolean => {
    if (i === open.length) return true;
    if (--budget < 0) return false;
    const c = open[i];
    const a = across[c];
    const d = down[c];
    for (const v of rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      const bit = 1 << v;
      if ((used[a] | used[d]) & bit) continue;
      values[c] = v;
      used[a] |= bit;
      used[d] |= bit;
      if (walk(i + 1)) return true;
      used[a] &= ~bit;
      used[d] &= ~bit;
      values[c] = 0;
    }
    return false;
  };
  return walk(0) ? values : null;
}

export interface KakuroPuzzle {
  rows: number;
  cols: number;
  white: boolean[];
  runs: KakuroRun[];
  solution: number[];
}

export interface KakuroShape {
  rows: number;
  cols: number;
  /** Share of the inner cells to darken (the top row and left column are always dark). */
  darkShare: number;
  /** Longest run allowed. */
  maxRun: number;
  /** Rounds of steering the digits toward sums with few ways to make them (fewer is harder). */
  polish: number;
}

/** Solver steps allowed per check; a check that runs out counts as "not unique". */
const CHECK_BUDGET = 200000;

/**
 * A puzzle with exactly one answer. The digits are first steered toward sums that few sets of
 * digits make; then, while the clues allow a second answer, a cell where the answers differ
 * gets another digit and the check runs again.
 */
export function generateKakuro(shape: KakuroShape, rng: Rng): KakuroPuzzle {
  const { rows, cols } = shape;
  const total = rows * cols;
  for (let attempt = 0; attempt < 200; attempt++) {
    const white = randomPattern(rows, cols, shape.darkShare, shape.maxRun, rng);
    const runs = kakuroRuns(rows, cols, white);
    const fill = randomFill(total, white, runs, rng);
    if (!fill || !runs.length) continue;
    const { across, down } = runIndex(total, runs);
    const whites = Array.from({ length: total }, (_, c) => c).filter((c) => white[c]);
    const cost = (k: number) => Math.log2(KAKURO_COMBOS[runs[k].cells.length][runs[k].cells.reduce((a, c) => a + fill[c], 0)].length);
    /** Give `cell` the digit that leaves its two runs fewest ways (`change`: a different digit). */
    const steer = (cell: number, change: boolean) => {
      const a = across[cell];
      const d = down[cell];
      const taken = new Set([...runs[a].cells, ...runs[d].cells].filter((c) => c !== cell).map((c) => fill[c]));
      const old = fill[cell];
      let best = old;
      let bestCost = change ? Infinity : cost(a) + cost(d);
      for (const v of rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        if (taken.has(v) || (change && v === old)) continue;
        fill[cell] = v;
        const c = cost(a) + cost(d);
        if (c < bestCost) {
          best = v;
          bestCost = c;
        }
      }
      fill[cell] = best;
    };
    for (let k = 0; k < whites.length * shape.polish; k++) steer(rng.pick(whites), false);
    for (let repair = 0; repair < 30; repair++) {
      const clued = kakuroRuns(rows, cols, white, fill);
      const check = countKakuro(total, white, clued, 2, CHECK_BUDGET);
      if (check.count === 1 && check.complete) return { rows, cols, white, runs: clued, solution: fill.map((v, c) => (white[c] ? v : 0)) };
      if (!check.complete) break;
      const other = check.solutions.find((sol) => sol.some((v, c) => white[c] && v !== fill[c]));
      if (!other) break;
      steer(rng.pick(whites.filter((c) => other[c] !== fill[c])), true);
      for (let k = 0; k < whites.length; k++) steer(rng.pick(whites), false);
    }
  }
  throw new Error('kakuro: no unique puzzle found');
}
