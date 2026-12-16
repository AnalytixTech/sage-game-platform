/**
 * A Spider Solitaire solver that sees every card (face-down ones and the stock too), used only
 * to check that a deal can be won before it is handed out. It never runs on what a player sees.
 *
 * It searches over moves that make the table better (a run onto a better place, a run that turns
 * a card over or empties its column, a run into an empty column) and the deal, with a table of
 * positions already tried and a node budget, so it always ends quickly; "not solved" means "not
 * solved within the budget". Finished runs from king to ace leave the table straight away, as
 * they do in the game. Depth first suits one and two suits; best first, on a score of face-down
 * cards and breaks in the runs, does better with four.
 */
import { cardRank } from '@sagegames/engine';

export interface SpiderPosition {
  down: number[][];
  up: number[][];
  /** Face down; each deal takes the last ten, the very last card going to the first column. */
  stock: number[];
  /** Runs finished so far. */
  done: number;
}

export interface SpiderSolveOptions {
  /** The stock may be dealt only when no column is empty. */
  noEmptyDeal: boolean;
  /** Positions to look at before giving up. */
  budget: number;
  /** 'depth' (default) or 'best'. */
  search?: 'depth' | 'best';
}

/** A move: `count` cards from column `from` to column `to`, or a deal from the stock. */
export type SpiderMove = { from: number; to: number; count: number } | { deal: true };

export const SPIDER_COLUMNS = 10;
export const SPIDER_RUNS = 8;

const suitOf = (c: number) => Math.floor(c / 13);

/** True when `card` follows `under` in a run that moves as one: same suit, one rank lower. */
export const spiderLinked = (card: number, under: number) => suitOf(card) === suitOf(under) && cardRank(under) === cardRank(card) + 1;

/** Cards at the top of a face-up pile that move as one (same suit, each one lower). */
export function spiderRunLength(up: readonly number[]): number {
  if (!up.length) return 0;
  let n = 1;
  for (let i = up.length - 1; i > 0 && spiderLinked(up[i], up[i - 1]); i--) n++;
  return n;
}

const clone = (p: SpiderPosition): SpiderPosition => ({ down: p.down.map((c) => c.slice()), up: p.up.map((c) => c.slice()), stock: p.stock.slice(), done: p.done });

/** Turns over a column's face-down card when its face-up cards are gone; returns it (-1 for none). */
export function spiderFlip(p: Pick<SpiderPosition, 'down' | 'up'>, col: number): number {
  if (p.up[col].length || !p.down[col].length) return -1;
  const card = p.down[col].pop()!;
  p.up[col].push(card);
  return card;
}

/** Takes a finished run (king down to ace of one suit) off the top of a column; returns its king (-1 for none). */
export function spiderTakeRun(p: Pick<SpiderPosition, 'up' | 'done'>, col: number): number {
  const up = p.up[col];
  if (up.length < 13 || cardRank(up[up.length - 1]) !== 1 || spiderRunLength(up) < 13) return -1;
  const king = up[up.length - 13];
  up.splice(up.length - 13);
  p.done++;
  return king;
}

/** Deals one card face up onto each column (changes p); returns the cards in column order. */
export function spiderDeal(p: Pick<SpiderPosition, 'up' | 'stock'>): number[] {
  const cards: number[] = [];
  for (let col = 0; col < p.up.length && p.stock.length; col++) {
    const card = p.stock.pop()!;
    p.up[col].push(card);
    cards.push(card);
  }
  return cards;
}

/** True when the stock may be dealt now. */
export function spiderCanDeal(p: Pick<SpiderPosition, 'stock' | 'up'>, noEmptyDeal: boolean): boolean {
  if (!p.stock.length) return false;
  return !noEmptyDeal || p.up.every((u) => u.length > 0);
}

function settle(p: SpiderPosition, cols: number[]) {
  for (const col of cols) {
    spiderTakeRun(p, col);
    spiderFlip(p, col);
  }
}

/** How well a card sits on the one under it: 2 on the next card of its suit, 1 on the next rank, 0 otherwise. */
function fit(card: number, under: number | undefined): number {
  if (under === undefined) return 0;
  if (cardRank(under) !== cardRank(card) + 1) return 0;
  return suitOf(under) === suitOf(card) ? 2 : 1;
}

/** True when the run ending at `index` of column `col` could then go onto the next card of its own suit (not in column `skip`). */
function frees(p: SpiderPosition, col: number, index: number, skip: number): boolean {
  const up = p.up[col];
  let i = index;
  while (i > 0 && spiderLinked(up[i], up[i - 1])) i--;
  const head = up[i];
  for (let to = 0; to < p.up.length; to++) {
    if (to === col || to === skip || !p.up[to].length) continue;
    if (fit(head, p.up[to][p.up[to].length - 1]) === 2) return true;
  }
  return false;
}

/** Applies a move already known to be legal, then takes off finished runs and turns cards over (changes p). */
export function spiderApply(p: SpiderPosition, m: SpiderMove): void {
  if ('deal' in m) {
    spiderDeal(p);
    settle(p, p.up.map((_, i) => i));
    return;
  }
  p.up[m.to].push(...p.up[m.from].splice(p.up[m.from].length - m.count));
  settle(p, [m.to, m.from]);
}

/**
 * The moves worth trying, best first: a run onto a better place, a run that turns a card over or
 * empties its column, a run into an empty column, and last the deal. Moves that only shuffle a
 * run between equally good places are left out (they can't help).
 */
export function spiderCandidates(p: SpiderPosition, opts: SpiderSolveOptions): SpiderMove[] {
  const scored: Array<[number, SpiderMove]> = [];
  const cols = p.up.length;
  const empty = p.up.findIndex((u, i) => u.length === 0 && p.down[i].length === 0);
  for (let from = 0; from < cols; from++) {
    const up = p.up[from];
    if (!up.length) continue;
    const run = spiderRunLength(up);
    const head = up[up.length - run];
    const under = up.length - run > 0 ? up[up.length - run - 1] : undefined;
    const before = fit(head, under);
    const reveals = under === undefined && p.down[from].length > 0;
    const empties = under === undefined && p.down[from].length === 0;
    for (let to = 0; to < cols; to++) {
      if (to === from || !p.up[to].length) continue;
      const after = fit(head, p.up[to][p.up[to].length - 1]);
      if (after === 0) continue;
      if (after <= before && !reveals && !empties && !(after === 1 && before === 1 && frees(p, from, up.length - run - 1, to))) continue;
      const finishes = after === 2 && spiderRunLength(p.up[to]) + run >= 13;
      scored.push([(after - before) * 2 + (reveals ? 5 : 0) + (empties ? 3 : 0) + (finishes ? 20 : 0), { from, to, count: run }]);
    }
    // Part of a run onto the next card of its own suit, when the run there grows longer than the one left.
    for (let part = 1; part < run; part++) {
      const ph = up[up.length - part];
      for (let to = 0; to < cols; to++) {
        if (to === from || !p.up[to].length) continue;
        if (fit(ph, p.up[to][p.up[to].length - 1]) !== 2) continue;
        if (spiderRunLength(p.up[to]) + part <= run) continue;
        scored.push([1, { from, to, count: part }]);
      }
    }
    if (empty >= 0 && ((under !== undefined && before < 2) || reveals)) scored.push([reveals ? 4 : 0, { from, to: empty, count: run }]);
  }
  if (spiderCanDeal(p, opts.noEmptyDeal)) scored.push([-10, { deal: true }]);
  // A deal held up by an empty column: fill it with one card from a column.
  if (opts.noEmptyDeal && p.stock.length && empty >= 0) {
    for (let from = 0; from < cols; from++) {
      const up = p.up[from];
      if (up.length >= 2 || (up.length === 1 && p.down[from].length)) scored.push([-5, { from, to: empty, count: 1 }]);
    }
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.map((x) => x[1]);
}

function keyOf(p: SpiderPosition): string {
  let k = String.fromCharCode(48 + p.stock.length);
  for (let col = 0; col < p.up.length; col++) k += String.fromCharCode(48 + p.down[col].length) + String.fromCharCode(...p.up[col].map((c) => c + 100)) + '|';
  return k;
}

function score(p: SpiderPosition): number {
  let h = -p.done * 80 + p.stock.length * 2;
  for (let col = 0; col < p.up.length; col++) {
    const up = p.up[col];
    h += p.down[col].length * 8;
    for (let i = 1; i < up.length; i++) h += 3 - fit(up[i], up[i - 1]) * 1.5;
    if (!up.length && !p.down[col].length) h -= 8;
  }
  return h;
}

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
  p: SpiderPosition;
  parent: Node | null;
  move: SpiderMove | null;
}

export interface SpiderSolution {
  solved: boolean;
  nodes: number;
  /** The moves that win (only when solved). */
  moves: SpiderMove[];
}

function path(node: Node): SpiderMove[] {
  const moves: SpiderMove[] = [];
  for (let n: Node | null = node; n && n.move; n = n.parent) moves.unshift(n.move);
  return moves;
}

/** Whether the position can be won, looking at no more than `budget` positions. */
export function solveSpider(start: SpiderPosition, opts: SpiderSolveOptions): SpiderSolution {
  const first = clone(start);
  settle(first, first.up.map((_, i) => i));
  const root: Node = { p: first, parent: null, move: null };
  const seen = new Set<string>();
  let nodes = 0;
  const expand = (node: Node): Node[] =>
    spiderCandidates(node.p, opts).map((move) => {
      const p = clone(node.p);
      spiderApply(p, move);
      return { p, parent: node, move };
    });
  if (opts.search === 'best') {
    seen.add(keyOf(first));
    const heap = new Heap<Node>();
    heap.push(0, root);
    while (heap.size && nodes < opts.budget) {
      const node = heap.pop()!;
      nodes++;
      if (node.p.done === SPIDER_RUNS) return { solved: true, nodes, moves: path(node) };
      for (const child of expand(node)) {
        const key = keyOf(child.p);
        if (seen.has(key)) continue;
        seen.add(key);
        heap.push(score(child.p), child);
      }
    }
    return { solved: false, nodes, moves: [] };
  }
  // Depth first, best moves first, with an explicit stack so long games never run out of call stack.
  const stack: Node[][] = [[root]];
  while (stack.length && nodes < opts.budget) {
    const frame = stack[stack.length - 1];
    const node = frame.pop();
    if (!node) {
      stack.pop();
      continue;
    }
    if (node.p.done === SPIDER_RUNS) return { solved: true, nodes, moves: path(node) };
    const key = keyOf(node.p);
    if (seen.has(key)) continue;
    seen.add(key);
    nodes++;
    stack.push(expand(node).reverse());
  }
  return { solved: false, nodes, moves: [] };
}

/** The cards for a game: two packs' worth, in one, two or four suits (spades, then hearts, then the rest). */
export function spiderDeck(suits: 1 | 2 | 4): number[] {
  const out: number[] = [];
  for (let s = 0; s < suits; s++) for (let copy = 0; copy < 8 / suits; copy++) for (let r = 0; r < 13; r++) out.push(s * 13 + r);
  return out;
}

/** Deals shuffled cards out: 54 round the ten columns (six in the first four, five in the rest), the top of each face up; the other 50 are the stock. */
export function spiderLayout(cards: readonly number[]): SpiderPosition {
  const down: number[][] = Array.from({ length: SPIDER_COLUMNS }, () => []);
  const up: number[][] = Array.from({ length: SPIDER_COLUMNS }, () => []);
  for (let k = 0; k < 54; k++) down[k % SPIDER_COLUMNS].push(cards[k]);
  for (let col = 0; col < SPIDER_COLUMNS; col++) up[col].push(down[col].pop()!);
  return { down, up, stock: cards.slice(54), done: 0 };
}
