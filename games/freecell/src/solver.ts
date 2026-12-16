/**
 * A FreeCell solver, used to check that a deal can be won before it is handed out and to find
 * the hint. Every card is face up in FreeCell, so it sees nothing a player can't.
 *
 * Best-first search on a simple score (cards still out, cards lying on a lower card of their own
 * suit, full cells), over whole-run moves limited as the game limits them, with a table of
 * positions already seen (columns and cells in any order count as the same) and a node budget,
 * so it always ends quickly; "not solved" means "not solved within the budget". Cards nothing
 * could still need go up to the foundations straight away, as they do in the game.
 */
import { cardRank, isRedCard } from '@sagegames/engine';

export interface FreecellPosition {
  columns: number[][];
  /** Cards in the free cells; -1 for an empty cell. */
  cells: number[];
  /** Top rank on each foundation: spades, hearts, diamonds, clubs (0 when empty). */
  foundations: number[];
}

export interface FreecellRuleSet {
  /** Build by suit only (otherwise down in alternating colours). */
  sameSuit: boolean;
}

/** A move: `count` cards from the top of `from` to `to`, in the game's pile numbers. */
export interface FreecellMove {
  from: number;
  to: number;
  count: number;
}

/** Pile numbers: columns 0 to 7, free cells 8 to 11, foundations 12 to 15. */
export const FC_COLUMNS = 8;
export const FC_CELL = 8;
export const FC_FOUNDATION = 12;

const suitOf = (c: number) => Math.floor(c / 13);

/** True when `card` may go on `onto` in a column. */
export const freecellFits = (card: number, onto: number, sameSuit: boolean) =>
  cardRank(onto) === cardRank(card) + 1 && (sameSuit ? suitOf(onto) === suitOf(card) : isRedCard(onto) !== isRedCard(card));

/** Cards at the top of a column that form one run (each fits on the one below). */
export function freecellRunLength(column: readonly number[], sameSuit: boolean): number {
  if (!column.length) return 0;
  let n = 1;
  for (let i = column.length - 1; i > 0 && freecellFits(column[i], column[i - 1], sameSuit); i--) n++;
  return n;
}

/** Most cards that may move as one: (empty cells + 1) doubled for each empty column (not counting the one moved to). */
export function freecellMoveLimit(p: Pick<FreecellPosition, 'columns' | 'cells'>, toEmptyColumn: boolean): number {
  const cells = p.cells.filter((c) => c < 0).length;
  const empty = p.columns.filter((c) => c.length === 0).length - (toEmptyColumn ? 1 : 0);
  return (cells + 1) * 2 ** Math.max(0, empty);
}

/** Safe to send up: nothing still in play could ever need to go on it. */
export function freecellSafe(card: number, foundations: readonly number[], sameSuit: boolean): boolean {
  const rank = cardRank(card);
  if (foundations[suitOf(card)] !== rank - 1) return false;
  if (sameSuit || rank <= 2) return true;
  const others = isRedCard(card) ? [0, 3] : [1, 2];
  return others.every((s) => foundations[s] >= rank - 1);
}

const clone = (p: FreecellPosition): FreecellPosition => ({ columns: p.columns.map((c) => c.slice()), cells: p.cells.slice(), foundations: p.foundations.slice() });

/** Sends every safe card up (changes p); returns the moves made. */
export function freecellAutoSafe(p: FreecellPosition, rules: FreecellRuleSet): FreecellMove[] {
  const out: FreecellMove[] = [];
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < p.cells.length; i++) {
      const card = p.cells[i];
      if (card >= 0 && freecellSafe(card, p.foundations, rules.sameSuit)) {
        p.cells[i] = -1;
        p.foundations[suitOf(card)]++;
        out.push({ from: FC_CELL + i, to: FC_FOUNDATION + suitOf(card), count: 1 });
        again = true;
      }
    }
    for (let col = 0; col < p.columns.length; col++) {
      const column = p.columns[col];
      const card = column[column.length - 1];
      if (card !== undefined && freecellSafe(card, p.foundations, rules.sameSuit)) {
        column.pop();
        p.foundations[suitOf(card)]++;
        out.push({ from: col, to: FC_FOUNDATION + suitOf(card), count: 1 });
        again = true;
      }
    }
  }
  return out;
}

/** Applies a move already known to be legal (changes p). */
export function freecellApply(p: FreecellPosition, m: FreecellMove): number[] {
  let cards: number[];
  if (m.from < FC_COLUMNS) cards = p.columns[m.from].splice(p.columns[m.from].length - m.count);
  else {
    cards = [p.cells[m.from - FC_CELL]];
    p.cells[m.from - FC_CELL] = -1;
  }
  if (m.to >= FC_FOUNDATION) p.foundations[suitOf(cards[0])]++;
  else if (m.to >= FC_CELL) p.cells[m.to - FC_CELL] = cards[0];
  else p.columns[m.to].push(...cards);
  return cards;
}

/**
 * The moves worth trying: cards up, runs onto cards, cards out of the cells, runs into an empty
 * column, and cards into a cell. Moves into an empty column or cell name the first one.
 */
export function freecellSearchMoves(p: FreecellPosition, rules: FreecellRuleSet): FreecellMove[] {
  const out: FreecellMove[] = [];
  const cols = p.columns.length;
  const freeCell = p.cells.indexOf(-1);
  const emptyCol = p.columns.findIndex((c) => c.length === 0);
  const runs = p.columns.map((c) => freecellRunLength(c, rules.sameSuit));
  // Up to the foundations.
  for (let i = 0; i < p.cells.length; i++) {
    const card = p.cells[i];
    if (card >= 0 && p.foundations[suitOf(card)] === cardRank(card) - 1) out.push({ from: FC_CELL + i, to: FC_FOUNDATION + suitOf(card), count: 1 });
  }
  for (let col = 0; col < cols; col++) {
    const column = p.columns[col];
    const card = column[column.length - 1];
    if (card !== undefined && p.foundations[suitOf(card)] === cardRank(card) - 1) out.push({ from: col, to: FC_FOUNDATION + suitOf(card), count: 1 });
  }
  // Runs onto a card in another column.
  const limit = freecellMoveLimit(p, false);
  for (let to = 0; to < cols; to++) {
    const dest = p.columns[to];
    if (!dest.length) continue;
    const top = dest[dest.length - 1];
    for (let from = 0; from < cols; from++) {
      if (from === to || !p.columns[from].length) continue;
      const column = p.columns[from];
      // The card that fits on `top` must be within the run; then the count follows.
      const need = cardRank(top) - 1;
      const count = cardRank(column[column.length - 1]) <= need ? need - cardRank(column[column.length - 1]) + 1 : 0;
      if (count < 1 || count > runs[from] || count > limit) continue;
      if (!freecellFits(column[column.length - count], top, rules.sameSuit)) continue;
      out.push({ from, to, count });
    }
    for (let i = 0; i < p.cells.length; i++) {
      const card = p.cells[i];
      if (card >= 0 && freecellFits(card, top, rules.sameSuit)) out.push({ from: FC_CELL + i, to, count: 1 });
    }
  }
  // Into an empty column: from a cell, or the longest run that can go (and a single card).
  if (emptyCol >= 0) {
    for (let i = 0; i < p.cells.length; i++) if (p.cells[i] >= 0) out.push({ from: FC_CELL + i, to: emptyCol, count: 1 });
    const emptyLimit = freecellMoveLimit(p, true);
    for (let from = 0; from < cols; from++) {
      const n = p.columns[from].length;
      if (!n) continue;
      const most = Math.min(runs[from], emptyLimit);
      if (most === n) continue; // moving a whole column to another empty one changes nothing
      out.push({ from, to: emptyCol, count: most });
      if (most > 1) out.push({ from, to: emptyCol, count: 1 });
    }
  }
  // Into a free cell.
  if (freeCell >= 0) {
    for (let from = 0; from < cols; from++) if (p.columns[from].length) out.push({ from, to: FC_CELL + freeCell, count: 1 });
  }
  return out;
}

function keyOf(p: FreecellPosition): string {
  const cols = p.columns.map((c) => String.fromCharCode(...c.map((x) => x + 40))).sort();
  const cells = p.cells.filter((c) => c >= 0).sort((a, b) => a - b);
  return cols.join('|') + '#' + String.fromCharCode(...cells.map((x) => x + 40));
}

function heuristic(p: FreecellPosition, rules: FreecellRuleSet): number {
  const home = p.foundations[0] + p.foundations[1] + p.foundations[2] + p.foundations[3];
  let h = (52 - home) * 4;
  for (const column of p.columns) {
    // Cards lying above a lower card of their own suit must move before that card can go up.
    let min = 99;
    for (const card of column) {
      const r = cardRank(card);
      if (r > min) h += 2;
      min = Math.min(min, r);
    }
    const run = freecellRunLength(column, rules.sameSuit);
    h -= run > 1 ? 1 : 0;
    if (!column.length) h -= 3;
  }
  for (const c of p.cells) if (c >= 0) h += 2;
  return h;
}

/** A small binary heap of [priority, item]. */
class Heap<T> {
  private items: Array<[number, number, T]> = [];
  private n = 0;
  push(priority: number, item: T) {
    const a = this.items;
    a.push([priority, this.n++, item]);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.less(a[parent], a[i])) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      i = parent;
    }
  }
  pop(): T | undefined {
    const a = this.items;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top[2];
  }
  get size() {
    return this.items.length;
  }
  private less(x: [number, number, T], y: [number, number, T]) {
    return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  }
}

interface Node {
  p: FreecellPosition;
  parent: Node | null;
  /** The move from the parent (before the parent's safe cards went up: see `auto`). */
  move: FreecellMove | null;
}

export interface FreecellSolution {
  solved: boolean;
  nodes: number;
  /** The moves that win, each followed by the safe cards going up (only when solved). */
  moves: FreecellMove[];
}

/**
 * Whether the position can be won, looking at no more than `budget` positions. The first move
 * of `moves` is a move a player can make now (safe cards waiting to go up come first).
 */
export function solveFreecell(start: FreecellPosition, rules: FreecellRuleSet, budget: number): FreecellSolution {
  const first = clone(start);
  const pre = freecellAutoSafe(first, rules);
  const seen = new Set<string>([keyOf(first)]);
  const heap = new Heap<Node>();
  heap.push(0, { p: first, parent: null, move: null });
  let nodes = 0;
  while (heap.size && nodes < budget) {
    const node = heap.pop()!;
    nodes++;
    if (node.p.foundations.every((f) => f === 13)) {
      const moves: FreecellMove[] = [];
      for (let n: Node | null = node; n && n.move; n = n.parent) moves.unshift(n.move);
      return { solved: true, nodes, moves: [...pre, ...moves] };
    }
    for (const m of freecellSearchMoves(node.p, rules)) {
      const next = clone(node.p);
      freecellApply(next, m);
      freecellAutoSafe(next, rules);
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      heap.push(heuristic(next, rules), { p: next, parent: node, move: m });
    }
  }
  return { solved: false, nodes, moves: [] };
}
