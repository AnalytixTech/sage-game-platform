/**
 * Mine Field board helpers: neighbours, numbers, opening cells, and a solver that plays a board
 * by logic alone (no guessing), used to build boards that never need a guess.
 */

/** The cells around `cell` (up to eight). */
export function mineNeighbours(rows: number, cols: number, cell: number): number[] {
  const r = Math.floor(cell / cols);
  const c = cell % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(rr * cols + cc);
    }
  }
  return out;
}

/** For every cell, how many of its neighbours hold a mine. */
export function mineCounts(rows: number, cols: number, mine: readonly boolean[]): number[] {
  return mine.map((_, cell) => mineNeighbours(rows, cols, cell).filter((n) => mine[n]).length);
}

/**
 * Open `cell` and, when it has no mine next to it, everything joined to it through such empty
 * cells, as the game does. Returns the cells newly opened, nearest first.
 */
export function floodOpen(rows: number, cols: number, counts: readonly number[], mine: readonly boolean[], open: boolean[], blocked: readonly boolean[], cell: number): number[] {
  if (open[cell] || blocked[cell] || mine[cell]) return [];
  const out: number[] = [];
  const queue = [cell];
  open[cell] = true;
  while (queue.length) {
    const at = queue.shift()!;
    out.push(at);
    if (counts[at] !== 0) continue;
    for (const n of mineNeighbours(rows, cols, at)) {
      if (open[n] || blocked[n] || mine[n]) continue;
      open[n] = true;
      queue.push(n);
    }
  }
  return out;
}

export interface LogicSolve {
  /** Every safe cell was opened without a guess. */
  solved: boolean;
  /** Safe cells opened by logic. */
  opened: number;
  /** Cells logic could not settle when it got stuck (empty when solved). */
  stuck: number[];
}

/**
 * Play the board from a first click using logic only: a number whose mines are all found frees
 * its other neighbours; a number with as many hidden neighbours as mines left marks them all;
 * one number's hidden cells inside another's settle the difference; and the total mine count
 * settles the end.
 */
export function solveByLogic(rows: number, cols: number, mine: readonly boolean[], first: number): LogicSolve {
  const total = rows * cols;
  const counts = mineCounts(rows, cols, mine);
  const mines = mine.filter(Boolean).length;
  const open = Array<boolean>(total).fill(false);
  const known = Array<boolean>(total).fill(false); // known mines
  const none = Array<boolean>(total).fill(false);
  const nbrs = Array.from({ length: total }, (_, i) => mineNeighbours(rows, cols, i));
  let opened = floodOpen(rows, cols, counts, mine, open, none, first).length;
  const safeTotal = total - mines;

  const openSafe = (cell: number): boolean => {
    if (open[cell] || known[cell]) return false;
    if (mine[cell]) throw new Error('logic opened a mine');
    opened += floodOpen(rows, cols, counts, mine, open, none, cell).length;
    return true;
  };

  let progress = true;
  while (progress && opened < safeTotal) {
    progress = false;
    // Single numbers.
    const frontier: Array<{ cell: number; hidden: number[]; left: number }> = [];
    for (let cell = 0; cell < total; cell++) {
      if (!open[cell] || counts[cell] === 0) continue;
      const hidden: number[] = [];
      let flagged = 0;
      for (const n of nbrs[cell]) {
        if (known[n]) flagged++;
        else if (!open[n]) hidden.push(n);
      }
      if (!hidden.length) continue;
      const left = counts[cell] - flagged;
      if (left === 0) {
        for (const n of hidden) progress = openSafe(n) || progress;
      } else if (left === hidden.length) {
        for (const n of hidden) known[n] = true;
        progress = true;
      } else frontier.push({ cell, hidden, left });
    }
    if (progress) continue;
    // Pairs of numbers that share hidden cells: the mines they can share bound the cells they don't.
    const byCell = new Map(frontier.map((f) => [f.cell, f]));
    outer: for (const a of frontier) {
      const near = new Set<number>();
      for (const h of a.hidden) for (const n of nbrs[h]) if (n !== a.cell && byCell.has(n)) near.add(n);
      for (const bCell of near) {
        const b = byCell.get(bCell)!;
        const inB = new Set(b.hidden);
        const shared = a.hidden.filter((h) => inB.has(h));
        if (!shared.length) continue;
        const onlyA = a.hidden.filter((h) => !inB.has(h));
        const onlyB = b.hidden.filter((h) => !a.hidden.includes(h));
        const lo = Math.max(0, a.left - onlyA.length, b.left - onlyB.length);
        const hi = Math.min(shared.length, a.left, b.left);
        for (const [side, left] of [[onlyA, a.left], [onlyB, b.left]] as const) {
          if (!side.length) continue;
          if (left - lo === 0) for (const h of side) progress = openSafe(h) || progress;
          else if (left - hi === side.length) {
            for (const h of side) known[h] = true;
            progress = true;
          }
        }
        if (progress) break outer;
      }
    }
    if (progress) continue;
    // The mine count.
    const hidden: number[] = [];
    let found = 0;
    for (let cell = 0; cell < total; cell++) {
      if (known[cell]) found++;
      else if (!open[cell]) hidden.push(cell);
    }
    if (found === mines) {
      for (const h of hidden) progress = openSafe(h) || progress;
    } else if (mines - found === hidden.length) {
      for (const h of hidden) known[h] = true;
      progress = true;
    }
  }
  const stuck: number[] = [];
  if (opened < safeTotal) for (let cell = 0; cell < total; cell++) if (!open[cell] && !known[cell]) stuck.push(cell);
  return { solved: opened >= safeTotal, opened, stuck };
}
