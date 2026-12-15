/**
 * Math Cage puzzles: a Latin square (each number once in every row and column) split into cages,
 * each with a target and an operation. Generation checks with the solver that the puzzle has
 * exactly one solution, with or without the operations shown.
 */
import type { Rng } from '@sagegames/engine';

export type CageOp = '+' | '-' | '*' | '/' | '=';

export interface Cage {
  cells: number[];
  op: CageOp;
  target: number;
}

/** True when the values (in any order) reach `target` with `op`. */
export function cageHolds(op: CageOp, target: number, values: readonly number[]): boolean {
  switch (op) {
    case '=':
      return values.length === 1 && values[0] === target;
    case '+':
      return values.reduce((a, b) => a + b, 0) === target;
    case '*':
      return values.reduce((a, b) => a * b, 1) === target;
    case '-':
      return values.length === 2 && Math.abs(values[0] - values[1]) === target;
    case '/': {
      if (values.length !== 2) return false;
      const hi = Math.max(values[0], values[1]);
      const lo = Math.min(values[0], values[1]);
      return hi % lo === 0 && hi / lo === target;
    }
  }
}

/** The operations a cage of `size` cells may use. */
const opsFor = (size: number): CageOp[] => (size === 1 ? ['='] : size === 2 ? ['+', '-', '*', '/'] : ['+', '*']);

/**
 * Every way to fill a cage with 1..n that reaches its target (with its own operation, or with
 * any operation when `anyOp`), where cells of the cage in one row or column differ.
 */
export function cageTuples(cage: Cage, n: number, anyOp: boolean): number[][] {
  const { cells } = cage;
  const ops = anyOp ? opsFor(cells.length) : [cage.op];
  const out: number[][] = [];
  const tuple: number[] = [];
  const clash = (i: number, v: number) => {
    const r = Math.floor(cells[i] / n);
    const c = cells[i] % n;
    for (let j = 0; j < i; j++) if (tuple[j] === v && (Math.floor(cells[j] / n) === r || cells[j] % n === c)) return true;
    return false;
  };
  const walk = (i: number) => {
    if (i === cells.length) {
      if (ops.some((op) => cageHolds(op, cage.target, tuple))) out.push(tuple.slice());
      return;
    }
    for (let v = 1; v <= n; v++) {
      if (clash(i, v)) continue;
      tuple[i] = v;
      walk(i + 1);
    }
  };
  walk(0);
  return out;
}

/**
 * Count the solutions of a puzzle, stopping at `limit`. `fixed` holds known values (0 = open).
 * Returns the count and the first solution found.
 */
export function countMathCage(n: number, cages: readonly Cage[], anyOp: boolean, limit = 2, fixed?: readonly number[]): { count: number; solution: number[] | null } {
  const total = n * n;
  const cageOf = Array<number>(total).fill(-1);
  cages.forEach((cage, k) => cage.cells.forEach((cell) => (cageOf[cell] = k)));
  const tuples = cages.map((cage) => cageTuples(cage, n, anyOp));
  const values = fixed ? fixed.slice() : Array<number>(total).fill(0);
  const rowUsed = Array<number>(n).fill(0);
  const colUsed = Array<number>(n).fill(0);
  for (let i = 0; i < total; i++) {
    if (!values[i]) continue;
    rowUsed[Math.floor(i / n)] |= 1 << values[i];
    colUsed[i % n] |= 1 << values[i];
  }
  let count = 0;
  let first: number[] | null = null;

  const cageMask = (cell: number): number => {
    const k = cageOf[cell];
    const cells = cages[k].cells;
    const pos = cells.indexOf(cell);
    let mask = 0;
    for (const t of tuples[k]) {
      let ok = true;
      for (let j = 0; j < cells.length; j++) {
        const v = values[cells[j]];
        if (v && v !== t[j]) {
          ok = false;
          break;
        }
      }
      if (ok) mask |= 1 << t[pos];
    }
    return mask;
  };

  const walk = (): boolean => {
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let i = 0; i < total; i++) {
      if (values[i]) continue;
      const mask = cageMask(i) & ~rowUsed[Math.floor(i / n)] & ~colUsed[i % n];
      const bits = popcount(mask);
      if (bits === 0) return false;
      if (bits < bestCount) {
        best = i;
        bestMask = mask;
        bestCount = bits;
        if (bits === 1) break;
      }
    }
    if (best < 0) {
      // Every cell filled; cages were checked cell by cell, so this is a solution.
      count++;
      if (!first) first = values.slice();
      return count >= limit;
    }
    const r = Math.floor(best / n);
    const c = best % n;
    for (let v = 1; v <= n; v++) {
      if (!(bestMask & (1 << v))) continue;
      values[best] = v;
      rowUsed[r] |= 1 << v;
      colUsed[c] |= 1 << v;
      const stop = walk();
      values[best] = 0;
      rowUsed[r] &= ~(1 << v);
      colUsed[c] &= ~(1 << v);
      if (stop) return true;
    }
    return false;
  };
  walk();
  return { count, solution: first };
}

function popcount(x: number): number {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

/** A random Latin square: a cyclic square with its rows, columns and numbers shuffled. */
export function latinSquare(n: number, rng: Rng): number[] {
  const rows = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const cols = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const syms = rng.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const out: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out.push(syms[(rows[r] + cols[c]) % n]);
  return out;
}

/** Cage sizes to aim for, by grid side: [size, weight]. */
const SIZE_WEIGHTS: Record<number, Array<[number, number]>> = {
  4: [[1, 1], [2, 5], [3, 3]],
  5: [[1, 1], [2, 5], [3, 4], [4, 1]],
  6: [[1, 1], [2, 5], [3, 5], [4, 2]],
};

function pickSize(n: number, rng: Rng): number {
  const table = SIZE_WEIGHTS[n] ?? SIZE_WEIGHTS[6];
  const total = table.reduce((a, [, w]) => a + w, 0);
  let x = rng.int(total);
  for (const [size, w] of table) {
    if (x < w) return size;
    x -= w;
  }
  return 2;
}

/** Split the grid into connected cages of random sizes. */
export function randomCages(n: number, rng: Rng): number[][] {
  const total = n * n;
  const owner = Array<number>(total).fill(-1);
  const cages: number[][] = [];
  for (const start of rng.shuffle(Array.from({ length: total }, (_, i) => i))) {
    if (owner[start] >= 0) continue;
    const want = pickSize(n, rng);
    const cells = [start];
    owner[start] = cages.length;
    while (cells.length < want) {
      const options: number[] = [];
      for (const cell of cells) {
        const r = Math.floor(cell / n);
        const c = cell % n;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const next = rr * n + cc;
          if (owner[next] < 0 && !options.includes(next)) options.push(next);
        }
      }
      if (!options.length) break;
      const next = rng.pick(options);
      owner[next] = cages.length;
      cells.push(next);
    }
    cages.push(cells.sort((a, b) => a - b));
  }
  return cages;
}

/** Give each cage an operation and its target from the solution. */
export function labelCages(groups: number[][], solution: readonly number[], rng: Rng): Cage[] {
  return groups.map((cells) => {
    const vals = cells.map((c) => solution[c]);
    if (cells.length === 1) return { cells, op: '=' as const, target: vals[0] };
    if (cells.length === 2) {
      const hi = Math.max(vals[0], vals[1]);
      const lo = Math.min(vals[0], vals[1]);
      const roll = rng.int(10);
      if (hi % lo === 0 && roll < 4) return { cells, op: '/' as const, target: hi / lo };
      if (roll < 7) return { cells, op: '-' as const, target: hi - lo };
      if (roll < 9) return { cells, op: '+' as const, target: hi + lo };
      return { cells, op: '*' as const, target: hi * lo };
    }
    if (rng.int(2) === 0) return { cells, op: '+' as const, target: vals.reduce((a, b) => a + b, 0) };
    return { cells, op: '*' as const, target: vals.reduce((a, b) => a * b, 1) };
  });
}

/** A puzzle with exactly one solution (with operations hidden too when `anyOp`). */
export function generateMathCage(n: number, rng: Rng, anyOp: boolean): { cages: Cage[]; solution: number[] } {
  for (let square = 0; ; square++) {
    const solution = latinSquare(n, rng);
    for (let attempt = 0; attempt < 40; attempt++) {
      const cages = labelCages(randomCages(n, rng), solution, rng);
      if (countMathCage(n, cages, anyOp, 2).count === 1) return { cages, solution };
    }
    // A very unlucky run: start again from a new square (never loops for long in practice).
    if (square > 200) throw new Error('math cage: no unique puzzle found');
  }
}
