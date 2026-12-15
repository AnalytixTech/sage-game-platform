/**
 * A solver for seven-column patience that sees every card (face-down ones too), used only to check
 * that a deal can be won before it is handed out. It never runs on what a player can see.
 *
 * Depth-first search with a table of positions already tried and a node budget, so it always ends
 * quickly; "not solved" means "not solved within the budget". Safe cards go to the foundations
 * straight away (as in the game), and a few moves that can't help are skipped, so a solution it
 * finds is always a real one.
 */
import { cardRank, isRedCard } from '@sagegames/engine';

export interface KlondikePosition {
  down: number[][];
  up: number[][];
  /** Face down, the top card last. */
  stock: number[];
  /** Face up, the top card last. */
  waste: number[];
  /** Cards on each foundation (spades, hearts, diamonds, clubs): the top rank. */
  foundations: number[];
  /** Times the waste has been turned back into the stock. */
  passes: number;
}

export interface KlondikeSolveOptions {
  /** Cards turned from the stock at a time: 1 or 3. */
  draw: number;
  /** Times the waste may be turned over (Infinity for no limit). */
  redeals: number;
  /** Positions to look at before giving up. */
  budget: number;
}

const suitOf = (c: number) => Math.floor(c / 13);

/** True when a card may go on another in a column: one rank lower and the other colour. */
export const fitsOn = (card: number, onto: number) => cardRank(onto) === cardRank(card) + 1 && isRedCard(onto) !== isRedCard(card);

/** Safe to send up: nothing still in play could ever need to go on it. */
export function safeToFoundation(card: number, foundations: readonly number[]): boolean {
  const rank = cardRank(card);
  if (foundations[suitOf(card)] !== rank - 1) return false;
  if (rank <= 2) return true;
  const red = isRedCard(card);
  // The other colour's suits: spades (0) and clubs (3) are black; hearts (1) and diamonds (2) red.
  const others = red ? [0, 3] : [1, 2];
  return others.every((s) => foundations[s] >= rank - 1);
}

const clone = (p: KlondikePosition): KlondikePosition => ({
  down: p.down.map((c) => c.slice()),
  up: p.up.map((c) => c.slice()),
  stock: p.stock.slice(),
  waste: p.waste.slice(),
  foundations: p.foundations.slice(),
  passes: p.passes,
});

function flip(p: KlondikePosition, col: number) {
  if (p.up[col].length === 0 && p.down[col].length > 0) p.up[col].push(p.down[col].pop()!);
}

/** Sends every safe card up (changes p). */
export function autoSafe(p: KlondikePosition): void {
  for (let again = true; again; ) {
    again = false;
    const w = p.waste[p.waste.length - 1];
    if (w !== undefined && safeToFoundation(w, p.foundations)) {
      p.waste.pop();
      p.foundations[suitOf(w)]++;
      again = true;
    }
    for (let col = 0; col < p.up.length; col++) {
      const up = p.up[col];
      const top = up[up.length - 1];
      if (top !== undefined && safeToFoundation(top, p.foundations)) {
        up.pop();
        p.foundations[suitOf(top)]++;
        flip(p, col);
        again = true;
      }
    }
  }
}

const keyOf = (p: KlondikePosition, limited: boolean) => {
  let k = '';
  for (let col = 0; col < p.up.length; col++) k += String.fromCharCode(65 + p.down[col].length) + String.fromCharCode(...p.up[col].map((c) => c + 100)) + '|';
  k += String.fromCharCode(...p.stock.map((c) => c + 100)) + '|' + String.fromCharCode(...p.waste.map((c) => c + 100));
  return limited ? k + '|' + p.passes : k;
};

type Child = KlondikePosition;

function children(p: KlondikePosition, opts: KlondikeSolveOptions): Child[] {
  const out: Child[] = [];
  const cols = p.up.length;
  const w = p.waste[p.waste.length - 1];
  const reveal: Array<[number, Child]> = [];
  // Cards to the foundations (the ones that aren't safe yet).
  for (let col = 0; col < cols; col++) {
    const up = p.up[col];
    const top = up[up.length - 1];
    if (top === undefined || p.foundations[suitOf(top)] !== cardRank(top) - 1) continue;
    const n = clone(p);
    n.up[col].pop();
    n.foundations[suitOf(top)]++;
    flip(n, col);
    out.push(n);
  }
  if (w !== undefined && p.foundations[suitOf(w)] === cardRank(w) - 1) {
    const n = clone(p);
    n.waste.pop();
    n.foundations[suitOf(w)]++;
    out.push(n);
  }
  // Whole runs that turn a card over, the deepest column first.
  for (let col = 0; col < cols; col++) {
    const up = p.up[col];
    if (!up.length || !p.down[col].length) continue;
    const head = up[0];
    for (let to = 0; to < cols; to++) {
      if (to === col) continue;
      const dest = p.up[to];
      const ok = dest.length ? fitsOn(head, dest[dest.length - 1]) : p.down[to].length === 0 && cardRank(head) === 13;
      if (!ok) continue;
      const n = clone(p);
      n.up[to].push(...n.up[col]);
      n.up[col] = [];
      flip(n, col);
      reveal.push([p.down[col].length, n]);
      break;
    }
  }
  reveal.sort((a, b) => b[0] - a[0]);
  for (const [, n] of reveal) out.push(n);
  // The waste card into a column.
  if (w !== undefined) {
    for (let to = 0; to < cols; to++) {
      const dest = p.up[to];
      const ok = dest.length ? fitsOn(w, dest[dest.length - 1]) : p.down[to].length === 0 && cardRank(w) === 13;
      if (!ok) continue;
      const n = clone(p);
      n.waste.pop();
      n.up[to].push(w);
      out.push(n);
      if (!dest.length) break; // one empty column is as good as another
    }
  }
  // Part of a run, when the card it uncovers can go up; whole runs that empty a column (not kings).
  for (let col = 0; col < cols; col++) {
    const up = p.up[col];
    for (let i = 0; i < up.length; i++) {
      const head = up[i];
      if (i > 0) {
        const under = up[i - 1];
        if (p.foundations[suitOf(under)] !== cardRank(under) - 1) continue;
      } else if (p.down[col].length || cardRank(head) === 13) continue;
      for (let to = 0; to < cols; to++) {
        if (to === col) continue;
        const dest = p.up[to];
        const ok = dest.length ? fitsOn(head, dest[dest.length - 1]) : p.down[to].length === 0 && cardRank(head) === 13;
        if (!ok) continue;
        const n = clone(p);
        n.up[to].push(...n.up[col].splice(i));
        flip(n, col);
        out.push(n);
        break;
      }
    }
  }
  // A foundation card back down, to hold a card from the waste or a column.
  for (let s = 0; s < 4; s++) {
    const rank = p.foundations[s];
    if (rank < 3) continue;
    const card = s * 13 + rank - 1;
    for (let to = 0; to < cols; to++) {
      const dest = p.up[to];
      if (!dest.length || !fitsOn(card, dest[dest.length - 1])) continue;
      const n = clone(p);
      n.foundations[s]--;
      n.up[to].push(card);
      out.push(n);
      break;
    }
  }
  // Turn the stock, or the waste back over.
  if (p.stock.length) {
    const n = clone(p);
    for (let i = 0; i < opts.draw && n.stock.length; i++) n.waste.push(n.stock.pop()!);
    out.push(n);
  } else if (p.waste.length && p.passes < opts.redeals) {
    const n = clone(p);
    n.stock = n.waste.reverse();
    n.waste = [];
    n.passes++;
    out.push(n);
  }
  return out;
}

/** Whether the position can be won, looking at no more than `budget` positions. */
export function solveKlondike(start: KlondikePosition, opts: KlondikeSolveOptions): { solved: boolean; nodes: number } {
  const seen = new Set<string>();
  const limited = Number.isFinite(opts.redeals);
  let nodes = 0;
  // Depth first, with an explicit stack so long games never run out of call stack.
  const stack: KlondikePosition[][] = [[clone(start)]];
  let solved = false;
  while (stack.length && !solved) {
    const frame = stack[stack.length - 1];
    const p = frame.pop();
    if (!p) {
      stack.pop();
      continue;
    }
    if (nodes >= opts.budget) break;
    nodes++;
    autoSafe(p);
    if (p.foundations.every((f) => f === 13)) solved = true;
    else {
      const key = keyOf(p, limited);
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push(children(p, opts).reverse());
    }
  }
  return { solved, nodes };
}
