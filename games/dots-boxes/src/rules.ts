import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readEnum, readInt } from '@sagegames/engine';

export const DOTS_BOXES_GAME_ID = 'game_dots_boxes_001';

/**
 * Dots and Boxes on a square of `size` by `size` boxes ((size + 1) by (size + 1) dots). Players take
 * turns drawing one line between two neighbouring dots. Whoever draws the fourth side of a box
 * claims it and must draw another line; a line can close two boxes at once. When every line is
 * drawn, the player with more boxes wins. You go first.
 *
 * Lines are numbered across first, then down. With n = size: the line across from dot (r, c) to
 * (r, c + 1) is r * n + c (r from 0 to n); the line down from dot (r, c) to (r + 1, c) is
 * (n + 1) * n + r * (n + 1) + c (c from 0 to n). Boxes are numbered row by row: box = r * n + c.
 */

export type DotsBoxesLevel = 'easy' | 'medium' | 'hard';
export type DotsBoxesCell = -1 | 0 | 1;

export const DOTS_SIZES = [3, 4, 5] as const;

export interface DotsBoxesConfig {
  level: DotsBoxesLevel;
  /** Boxes along each side: 3, 4 or 5. */
  size: number;
}

export interface DotsBoxesPlayed {
  line: number;
  by: 'you' | 'cpu';
  /** Boxes this line closed. */
  boxes: number[];
}

export interface DotsBoxesState {
  level: DotsBoxesLevel;
  size: number;
  seed: string;
  /** Who drew each line: 1 you, -1 the computer, 0 not drawn yet. */
  lines: DotsBoxesCell[];
  /** Who claimed each box. */
  boxes: DotsBoxesCell[];
  /** Lines you drew. */
  moves: number;
  /** Lines drawn by both sides. */
  plies: number;
  /** Every line drawn so far, in order. */
  lastMoves: DotsBoxesPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface DotsBoxesResult {
  outcome: 'win' | 'loss' | 'draw';
  /** Your boxes and the computer's. */
  boxes: number;
  cpuBoxes: number;
  size: number;
  level: DotsBoxesLevel;
}

export type DotsBoxesAction = RulesAction<'MOVE', { line: number }>;

const LEVEL_MULTIPLIER: Record<DotsBoxesLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 500;
const DRAW_POINTS = 250;
/** Each box of winning margin adds this much. */
const MARGIN_POINTS = 20;

// ---------------------------------------------------------------- Geometry

export interface DotsGeometry {
  n: number;
  lineCount: number;
  boxCount: number;
  /** The four sides of each box: top, bottom, left, right. */
  boxLines: number[][];
  /** The one or two boxes beside each line. */
  lineBoxes: number[][];
  /** For a line and one of its boxes, the box on the far side (or -1 at the edge). */
  across: (line: number, box: number) => number;
  /** True for a line across, false for one down. */
  isAcross: (line: number) => boolean;
  /** The two dots a line joins, as [row, col] pairs. */
  ends: (line: number) => [[number, number], [number, number]];
}

const GEOMETRY = new Map<number, DotsGeometry>();

export function dotsGeometry(n: number): DotsGeometry {
  const known = GEOMETRY.get(n);
  if (known) return known;
  const across = (n + 1) * n;
  const h = (r: number, c: number) => r * n + c;
  const v = (r: number, c: number) => across + r * (n + 1) + c;
  const boxLines = Array.from({ length: n * n }, (_, b) => {
    const r = Math.floor(b / n);
    const c = b % n;
    return [h(r, c), h(r + 1, c), v(r, c), v(r, c + 1)];
  });
  const lineCount = 2 * n * (n + 1);
  const lineBoxes: number[][] = Array.from({ length: lineCount }, () => []);
  boxLines.forEach((ls, b) => ls.forEach((l) => lineBoxes[l].push(b)));
  const g: DotsGeometry = {
    n,
    lineCount,
    boxCount: n * n,
    boxLines,
    lineBoxes,
    across: (line, box) => lineBoxes[line].find((b) => b !== box) ?? -1,
    isAcross: (line) => line < across,
    ends(line) {
      if (line < across) {
        const r = Math.floor(line / n);
        const c = line % n;
        return [
          [r, c],
          [r, c + 1],
        ];
      }
      const k = line - across;
      const r = Math.floor(k / (n + 1));
      const c = k % (n + 1);
      return [
        [r, c],
        [r + 1, c],
      ];
    },
  };
  GEOMETRY.set(n, g);
  return g;
}

/** How many sides of `box` are drawn. */
const sidesDrawn = (lines: ArrayLike<number>, g: DotsGeometry, box: number) => {
  let k = 0;
  for (const l of g.boxLines[box]) if (lines[l] !== 0) k++;
  return k;
};

/** The boxes that drawing `line` would close (the line not yet drawn). */
export function dotsClosed(lines: ArrayLike<number>, size: number, line: number): number[] {
  const g = dotsGeometry(size);
  return g.lineBoxes[line].filter((b) => sidesDrawn(lines, g, b) === 3);
}

// ---------------------------------------------------------------- Computer player

/** A line that closes no box and leaves no box with three sides for the other player. */
function isSafe(lines: ArrayLike<number>, g: DotsGeometry, line: number): boolean {
  if (lines[line] !== 0) return false;
  for (const b of g.lineBoxes[line]) if (sidesDrawn(lines, g, b) >= 2) return false;
  return true;
}

function safeLines(lines: ArrayLike<number>, g: DotsGeometry): number[] {
  const out: number[] = [];
  for (let l = 0; l < g.lineCount; l++) if (isSafe(lines, g, l)) out.push(l);
  return out;
}

/** Lines that close a box now. */
function captures(lines: ArrayLike<number>, g: DotsGeometry): number[] {
  const out: number[] = [];
  for (let l = 0; l < g.lineCount; l++) if (lines[l] === 0 && g.lineBoxes[l].some((b) => sidesDrawn(lines, g, b) === 3)) out.push(l);
  return out;
}

/** An open stretch of boxes still to be claimed: a chain (with ends) or a closed loop. */
interface Part {
  loop: boolean;
  size: number;
  boxes: number[];
}

/** The unclaimed boxes split into chains and loops, joined where the line between them isn't drawn. */
function parts(lines: ArrayLike<number>, g: DotsGeometry): Part[] {
  const seen = new Uint8Array(g.boxCount);
  const out: Part[] = [];
  for (let start = 0; start < g.boxCount; start++) {
    if (seen[start] || sidesDrawn(lines, g, start) === 4) continue;
    const boxes: number[] = [];
    let loop = true;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const b = stack.pop()!;
      boxes.push(b);
      let open = 0;
      for (const l of g.boxLines[b]) {
        if (lines[l] !== 0) continue;
        open++;
        const o = g.across(l, b);
        if (o < 0) loop = false;
        else if (!seen[o]) {
          seen[o] = 1;
          stack.push(o);
        }
      }
      if (open !== 2) loop = false;
    }
    out.push({ loop: loop && boxes.length >= 4, size: boxes.length, boxes });
  }
  return out;
}

/**
 * The endgame once no safe line is left: the player to move must open one of the parts, and the
 * other player may take it all, or all but two (a chain) or four (a loop) to keep control. Returns
 * the best net boxes the player to move can still make from here (theirs minus the other's).
 */
function partsValue(sizes: ReadonlyArray<{ loop: boolean; size: number }>, memo: Map<string, number>): number {
  if (!sizes.length) return 0;
  const key = sizes
    .map((p) => (p.loop ? 'L' : 'C') + p.size)
    .sort()
    .join(',');
  const known = memo.get(key);
  if (known !== undefined) return known;
  let best = -Infinity;
  const tried = new Set<string>();
  sizes.forEach((p, i) => {
    const id = (p.loop ? 'L' : 'C') + p.size;
    if (tried.has(id)) return;
    tried.add(id);
    const rest = sizes.filter((_, j) => j !== i);
    const after = partsValue(rest, memo);
    let v: number;
    if (p.loop) v = -Math.max(p.size + after, rest.length ? p.size - 8 - after : -Infinity);
    else if (p.size <= 2) v = -p.size - after;
    else v = -Math.max(p.size + after, rest.length ? p.size - 4 - after : -Infinity);
    if (v > best) best = v;
  });
  memo.set(key, best);
  return best;
}

interface Ctx {
  g: DotsGeometry;
  nodes: number;
  budget: number;
  memo: Map<string, number>;
  table: Map<string, number>;
  /** Drawn lines as two 32-bit masks (the largest board has 60 lines), for the table's keys. */
  lo: number;
  hi: number;
}

const toggle = (ctx: Ctx, l: number) => {
  if (l < 30) ctx.lo ^= 1 << l;
  else ctx.hi ^= 1 << (l - 30);
};

/**
 * Safe lines only: who is left to open the first part, and what that is worth (for the player to
 * move). `safe` lists the safe lines now; drawing one only changes the boxes beside it.
 */
function safeSearch(lines: Int8Array, safe: readonly number[], ctx: Ctx): number | null {
  if (++ctx.nodes > ctx.budget) return null;
  if (!safe.length) return partsValue(parts(lines, ctx.g), ctx.memo);
  const key = `${ctx.lo},${ctx.hi}`;
  const known = ctx.table.get(key);
  if (known !== undefined) return known;
  let best = -Infinity;
  for (const l of safe) {
    lines[l] = 1;
    toggle(ctx, l);
    const near = ctx.g.lineBoxes[l];
    const rest = safe.filter((m) => m !== l && (!ctx.g.lineBoxes[m].some((b) => near.includes(b)) || isSafe(lines, ctx.g, m)));
    const v = safeSearch(lines, rest, ctx);
    toggle(ctx, l);
    lines[l] = 0;
    if (v === null) return null;
    if (-v > best) best = -v;
  }
  ctx.table.set(key, best);
  return best;
}

/** When to start reading the safe lines out to the end, by board size. */
const SAFE_SEARCH_FROM = 20;
const SAFE_BUDGET = 40_000;

/**
 * In a chain being taken, the box whose capture would leave the last two: taking it is the moment
 * to decline instead. Returns the line that hands over the last two boxes as a pair, or -1.
 */
function doubleDealLine(lines: ArrayLike<number>, g: DotsGeometry, capture: number): number {
  const ready = g.lineBoxes[capture].filter((b) => sidesDrawn(lines, g, b) === 3);
  if (ready.length !== 1) return -1;
  const next = g.across(capture, ready[0]);
  if (next < 0 || sidesDrawn(lines, g, next) !== 2) return -1;
  // The next box must end the chain: its other open side leads to the edge or to a box that isn't in the chain.
  const far = g.boxLines[next].find((l) => l !== capture && lines[l] === 0);
  if (far === undefined) return -1;
  const beyond = g.across(far, next);
  if (beyond >= 0 && sidesDrawn(lines, g, beyond) === 2) return -1;
  if (beyond >= 0 && sidesDrawn(lines, g, beyond) === 3) return -1;
  return far;
}

/** Lines that open a part as cheaply as possible: the middle of a pair, any side of a single. */
function openingLine(lines: ArrayLike<number>, g: DotsGeometry, part: Part): number {
  const inside = new Set(part.boxes);
  if (part.size === 2 && !part.loop) {
    const [a, b] = part.boxes;
    const middle = g.boxLines[a].find((l) => lines[l] === 0 && g.lineBoxes[l].includes(b));
    if (middle !== undefined) return middle;
  }
  // Otherwise a line at an end of the chain (one that touches only this part's boxes).
  let fallback = -1;
  for (const b of part.boxes)
    for (const l of g.boxLines[b]) {
      if (lines[l] !== 0) continue;
      const o = g.across(l, b);
      if (o < 0 || !inside.has(o)) return l;
      if (fallback < 0) fallback = l;
    }
  return fallback;
}

/** Exact play from here once few lines are left. */
const EXACT_FROM = 16;

/**
 * Reads the rest of the game out exactly: every order of the remaining lines, with the extra turn
 * after a box. What is left to win depends only on which lines are drawn, so each set of drawn lines
 * is worked out once. Returns the best line for the player to move.
 */
function exactLine(lines: ArrayLike<number>, g: DotsGeometry, order: readonly number[]): number {
  const open = order.filter((l) => lines[l] === 0);
  const k = open.length;
  const bit = new Map(open.map((l, i) => [l, i]));
  // For each open line, the boxes beside it, each with the open lines it still needs (as a mask).
  const needs = open.map((l) =>
    g.lineBoxes[l].map((b) => g.boxLines[b].filter((m) => m !== l && lines[m] === 0).reduce((mask, m) => mask | (1 << bit.get(m)!), 0))
  );
  const full = (1 << k) - 1;
  const table = new Float64Array(1 << k).fill(NaN);
  table[full] = 0;
  const solve = (mask: number): number => {
    const known = table[mask];
    if (known === known) return known;
    let best = -Infinity;
    for (let i = 0; i < k; i++) {
      if (mask & (1 << i)) continue;
      let closed = 0;
      for (const need of needs[i]) if ((need & mask) === need) closed++;
      const next = mask | (1 << i);
      const v = closed ? closed + solve(next) : -solve(next);
      if (v > best) best = v;
    }
    table[mask] = best;
    return best;
  };
  let best = open[0];
  let bestValue = -Infinity;
  for (let i = 0; i < k; i++) {
    let closed = 0;
    for (const need of needs[i]) if (need === 0) closed++;
    const v = closed ? closed + solve(1 << i) : -solve(1 << i);
    if (v > bestValue) {
      bestValue = v;
      best = open[i];
    }
  }
  return best;
}

/** The computer's next line (as -1). It is called again after each box it closes. */
export function chooseDotsBoxesLine(lines: readonly DotsBoxesCell[], size: number, level: DotsBoxesLevel, seed: string, plies: number): number {
  const g = dotsGeometry(size);
  const rng = createRng(`${seed}|${plies}`).fork('dots-boxes-cpu');
  const open: number[] = [];
  lines.forEach((v, l) => v === 0 && open.push(l));
  if (open.length <= 1) return open[0] ?? -1;
  const caps = captures(lines, g);
  const safe = safeLines(lines, g);
  if (level === 'hard' && open.length <= EXACT_FROM) return exactLine(lines, g, rng.shuffle(open));

  if (level === 'easy') {
    if (caps.length && rng.int(10) < 7) return rng.pick(caps);
    if (safe.length && rng.int(10) < 6) return rng.pick(safe);
    return rng.pick(open);
  }

  if (caps.length) {
    if (level === 'hard' && !safe.length) {
      // Take every box but the last two of the chain, if handing those over keeps control.
      const plain = caps.filter((l) => doubleDealLine(lines, g, l) < 0);
      if (plain.length) return plain[0];
      const l = caps[0];
      const deal = doubleDealLine(lines, g, l);
      // Either way the two boxes go, and the same parts are left for whoever then has to open one.
      const after = Int8Array.from(lines);
      after[l] = -1;
      after[deal] = -1;
      const rest = parts(after, g);
      if (rest.length) {
        const v = partsValue(rest, new Map());
        // Take both and open next (2 + v), or hand both over so the other player opens (−2 − v).
        if (-2 - v > 2 + v) return deal;
      }
      return l;
    }
    return caps[0];
  }

  if (safe.length) {
    if (level === 'hard' && safe.length <= SAFE_SEARCH_FROM) {
      const ctx: Ctx = { g, nodes: 0, budget: SAFE_BUDGET, memo: new Map(), table: new Map(), lo: 0, hi: 0 };
      const work = Int8Array.from(lines);
      work.forEach((v, l) => v !== 0 && toggle(ctx, l));
      let best = -1;
      let bestValue = -Infinity;
      for (const l of rng.shuffle(safe)) {
        work[l] = -1;
        toggle(ctx, l);
        const v = safeSearch(work, safeLines(work, g), ctx);
        toggle(ctx, l);
        work[l] = 0;
        if (v === null) {
          best = -1;
          break;
        }
        if (-v > bestValue) {
          bestValue = -v;
          best = l;
        }
      }
      if (best >= 0) return best;
    }
    // Prefer lines that leave boxes with fewer sides drawn.
    const weight = (l: number) => g.lineBoxes[l].reduce((s, b) => s + sidesDrawn(lines, g, b), 0);
    const low = Math.min(...safe.map(weight));
    const calm = safe.filter((l) => weight(l) === low);
    return rng.pick(level === 'hard' ? calm : safe);
  }

  // Every line gives something away: open the part that costs least.
  const all = parts(lines, g);
  if (level === 'medium') {
    const smallest = [...all].sort((a, b) => a.size - b.size || Number(a.loop) - Number(b.loop))[0];
    return openingLine(lines, g, smallest);
  }
  const memo = new Map<string, number>();
  let pick = all[0];
  let bestValue = -Infinity;
  all.forEach((p, i) => {
    const rest = all.filter((_, j) => j !== i);
    const after = partsValue(rest, memo);
    const v = p.loop ? -Math.max(p.size + after, rest.length ? p.size - 8 - after : -Infinity) : p.size <= 2 ? -p.size - after : -Math.max(p.size + after, rest.length ? p.size - 4 - after : -Infinity);
    if (v > bestValue) {
      bestValue = v;
      pick = p;
    }
  });
  const line = openingLine(lines, g, pick);
  return line >= 0 ? line : rng.pick(open);
}

// ---------------------------------------------------------------- Game

/** Draws a line; returns the new state and whether it closed a box. */
function draw(state: DotsBoxesState, side: 1 | -1, line: number): DotsBoxesState {
  const closed = dotsClosed(state.lines, state.size, line);
  const lines = state.lines.slice() as DotsBoxesCell[];
  lines[line] = side;
  const boxes = state.boxes.slice() as DotsBoxesCell[];
  for (const b of closed) boxes[b] = side;
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  const next: DotsBoxesState = { ...state, lines, boxes, plies: state.plies + 1, moves: state.moves + (side === 1 ? 1 : 0), lastMoves: [...state.lastMoves, { line, by, boxes: closed }] };
  if (lines.every((v) => v !== 0)) {
    const [mine, theirs] = dotsBoxesCount(boxes);
    return { ...next, over: true, outcome: mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw' };
  }
  return next;
}

/** Boxes claimed: [yours, the computer's]. */
export function dotsBoxesCount(boxes: readonly number[]): [number, number] {
  let a = 0;
  let b = 0;
  for (const v of boxes) {
    if (v === 1) a++;
    else if (v === -1) b++;
  }
  return [a, b];
}

const legal = (state: DotsBoxesState, line: number) => !state.over && line < state.lines.length && state.lines[line] === 0;

export const dotsBoxesRules: GameRules<DotsBoxesConfig, DotsBoxesState, DotsBoxesAction, DotsBoxesResult> = {
  gameId: DOTS_BOXES_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'size',
      label: 'Board',
      choices: [
        { value: 4, label: '4×4 boxes' },
        { value: 3, label: '3×3 boxes' },
        { value: 5, label: '5×5 boxes' },
      ],
    },
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), size: readInt(config, 'size', 4, 3, 5) };
  },

  init(seed, config) {
    const g = dotsGeometry(config.size);
    return {
      level: config.level,
      size: config.size,
      seed,
      lines: Array(g.lineCount).fill(0) as DotsBoxesCell[],
      boxes: Array(g.boxCount).fill(0) as DotsBoxesCell[],
      moves: 0,
      plies: 0,
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    // The largest board has 60 lines; each state checks its own count.
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.line) || payload.line >= 60) return null;
    return { type: 'MOVE', payload: { line: payload.line } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (!legal(state, action.payload.line)) return state;
    let next = draw(state, 1, action.payload.line);
    // Closing a box means you draw again.
    if (next.over || next.lastMoves[next.lastMoves.length - 1].boxes.length) return next;
    // The computer's turn: it keeps drawing while it closes boxes.
    for (;;) {
      next = draw(next, -1, chooseDotsBoxesLine(next.lines, next.size, next.level, next.seed, next.plies));
      if (next.over || !next.lastMoves[next.lastMoves.length - 1].boxes.length) return next;
    }
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const [mine, theirs] = dotsBoxesCount(state.boxes);
    const points = state.outcome === 'win' ? WIN_POINTS + MARGIN_POINTS * (mine - theirs) : state.outcome === 'draw' ? DRAW_POINTS : Math.min(150, 12 * mine);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / state.lines.length)),

  achievements: [
    { id: 'dots_first_win', name: 'Boxed in', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'dots_hard_win', name: 'Chain master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'dots_big_win', name: 'Landslide', description: 'Win a 5×5 game by ten boxes or more', earned: (r) => r.outcome === 'win' && r.size === 5 && r.boxes - r.cpuBoxes >= 10 },
  ],

  result(state) {
    const [boxes, cpuBoxes] = dotsBoxesCount(state.boxes);
    return { outcome: state.outcome ?? 'draw', boxes, cpuBoxes, size: state.size, level: state.level };
  },

  limits: { maxActions: 70, maxDurationMs: () => 40 * 60 * 1000, minActionIntervalMs: 150, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (!legal(state, action.payload.line)) return null;
      const next = draw(state, 1, action.payload.line);
      return { state: next, turnOver: next.over || next.lastMoves[next.lastMoves.length - 1].boxes.length === 0 };
    },
    flip: flipDotsBoxes,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The game from the other player's side: the colours swap. */
export function flipDotsBoxes(state: DotsBoxesState): DotsBoxesState {
  const swap = (c: DotsBoxesCell) => (c === 0 ? 0 : -c) as DotsBoxesCell;
  return {
    ...state,
    lines: state.lines.map(swap),
    boxes: state.boxes.map(swap),
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Lines you may draw now (empty once the game is over). */
export function dotsBoxesPlayerMoves(state: DotsBoxesState): number[] {
  if (state.over) return [];
  const out: number[] = [];
  state.lines.forEach((v, l) => v === 0 && out.push(l));
  return out;
}
