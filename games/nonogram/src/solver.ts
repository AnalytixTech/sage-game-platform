/**
 * Nonogram clues and a line solver. A picture is "line-solvable" when repeatedly working out
 * each row and column on its own (every cell that is filled, or empty, in all the ways the clue
 * can still fit) fills in the whole grid. Such a picture has exactly one solution, and a player
 * can always reach it without guessing.
 */
import type { Rng } from '@sagegames/engine';

/** The clue of a line: lengths of its filled blocks, in order ([] for an empty line). */
export function lineClue(cells: readonly boolean[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const filled of cells) {
    if (filled) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
}

/** Row and column clues of a picture. */
export function nonogramClues(rows: number, cols: number, filled: readonly boolean[]): { rowClues: number[][]; colClues: number[][] } {
  const rowClues = Array.from({ length: rows }, (_, r) => lineClue(filled.slice(r * cols, r * cols + cols)));
  const colClues = Array.from({ length: cols }, (_, c) => lineClue(Array.from({ length: rows }, (_, r) => filled[r * cols + c])));
  return { rowClues, colClues };
}

/** Cell knowledge for the solver. */
export const UNKNOWN = -1;
export const EMPTY = 0;
export const FILLED = 1;

/**
 * Work out one line: returns the line with every cell settled that is the same in all the
 * arrangements of the clue that agree with what is known, or null when none agrees.
 */
export function solveLine(clue: readonly number[], line: readonly number[]): number[] | null {
  const n = line.length;
  const k = clue.length;
  // fits[j][i]: blocks j.. can be placed in cells i.. (true/false), memoised.
  const memo = new Map<number, boolean>();
  const canFill = new Array<boolean>(n).fill(false);
  const canEmpty = new Array<boolean>(n).fill(false);
  // Whether cells [a, b) can all be empty / all be filled.
  const noFilled = (a: number, b: number) => {
    for (let i = a; i < b; i++) if (line[i] === FILLED) return false;
    return true;
  };
  const noEmpty = (a: number, b: number) => {
    for (let i = a; i < b; i++) if (line[i] === EMPTY) return false;
    return true;
  };
  const fits = (j: number, i: number): boolean => {
    const key = j * (n + 2) + i;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let ok = false;
    if (j === k) ok = noFilled(i, n);
    else {
      const len = clue[j];
      for (let s = i; s + len <= n; s++) {
        if (!noFilled(i, s)) break;
        if (!noEmpty(s, s + len)) continue;
        const after = s + len;
        if (after < n && line[after] === FILLED) continue;
        if (fits(j + 1, Math.min(n, after + 1))) {
          ok = true;
          break;
        }
      }
    }
    memo.set(key, ok);
    return ok;
  };
  if (!fits(0, 0)) return null;
  // Mark what each valid arrangement does, walking the same choices.
  const seen = new Set<number>();
  const mark = (j: number, i: number) => {
    const key = j * (n + 2) + i;
    if (seen.has(key)) return;
    seen.add(key);
    if (j === k) {
      for (let x = i; x < n; x++) canEmpty[x] = true;
      return;
    }
    const len = clue[j];
    for (let s = i; s + len <= n; s++) {
      if (!noFilled(i, s)) break;
      if (!noEmpty(s, s + len)) continue;
      const after = s + len;
      if (after < n && line[after] === FILLED) continue;
      if (!fits(j + 1, Math.min(n, after + 1))) continue;
      for (let x = i; x < s; x++) canEmpty[x] = true;
      for (let x = s; x < after; x++) canFill[x] = true;
      if (after < n) canEmpty[after] = true;
      mark(j + 1, Math.min(n, after + 1));
    }
  };
  mark(0, 0);
  return line.map((v, x) => (canFill[x] && canEmpty[x] ? v : canFill[x] ? FILLED : EMPTY));
}

/**
 * Solve a puzzle line by line. Returns the grid reached (UNKNOWN where undecided), whether
 * every cell was settled, and how many passes over the lines it took (a rough difficulty).
 */
export function lineSolve(rowClues: readonly number[][], colClues: readonly number[][]): { solved: boolean; grid: number[]; passes: number; contradiction: boolean } {
  const rows = rowClues.length;
  const cols = colClues.length;
  const grid = new Array<number>(rows * cols).fill(UNKNOWN);
  let passes = 0;
  for (let changed = true; changed; ) {
    changed = false;
    passes++;
    for (let r = 0; r < rows; r++) {
      const line = grid.slice(r * cols, r * cols + cols);
      const next = solveLine(rowClues[r], line);
      if (!next) return { solved: false, grid, passes, contradiction: true };
      next.forEach((v, c) => {
        if (v !== line[c]) {
          grid[r * cols + c] = v;
          changed = true;
        }
      });
    }
    for (let c = 0; c < cols; c++) {
      const line = Array.from({ length: rows }, (_, r) => grid[r * cols + c]);
      const next = solveLine(colClues[c], line);
      if (!next) return { solved: false, grid, passes, contradiction: true };
      next.forEach((v, r) => {
        if (v !== line[r]) {
          grid[r * cols + c] = v;
          changed = true;
        }
      });
    }
  }
  return { solved: !grid.includes(UNKNOWN), grid, passes, contradiction: false };
}

/** True when the picture can be worked out line by line, with no guessing. */
export function isLineSolvable(rows: number, cols: number, filled: readonly boolean[]): boolean {
  const { rowClues, colClues } = nonogramClues(rows, cols, filled);
  const result = lineSolve(rowClues, colClues);
  return result.solved && result.grid.every((v, i) => (v === FILLED) === filled[i]);
}

/**
 * A random picture made of soft blobs: noise smoothed a few times, so filled cells clump
 * together like a drawing rather than static. Tried until one can be solved line by line.
 */
export function generatePicture(rows: number, cols: number, density: number, rng: Rng): boolean[] {
  for (let attempt = 0; attempt < 400; attempt++) {
    let grid = Array.from({ length: rows * cols }, () => rng.int(1000) < density * 1000);
    for (let pass = 0; pass < 2; pass++) {
      grid = grid.map((on, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        let n = 0;
        let seen = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            seen++;
            if (grid[rr * cols + cc]) n++;
          }
        }
        return n * 2 > seen || (n * 2 === seen && on);
      });
    }
    const count = grid.filter(Boolean).length;
    if (count < rows * cols * 0.3 || count > rows * cols * 0.75) continue;
    if (isLineSolvable(rows, cols, grid)) return grid;
  }
  throw new Error('nonogram: no solvable picture found');
}
