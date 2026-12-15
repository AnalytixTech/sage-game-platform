import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, readInt, ruleSwitch } from '@sagegames/engine';

export const HEX_GAME_ID = 'game_hex_001';

/**
 * Hex on a rhombus of `size` by `size` hexagonal cells, numbered row by row from the top (cell =
 * row * size + col). Each cell touches up to six others: the cells left and right of it, the two
 * above it (same column and one to the right) and the two below it (same column and one to the
 * left). You play the dark stones and want to join the top edge to the bottom edge; the computer
 * plays light stones and joins the left edge to the right. Players take turns placing one stone on
 * any empty cell; stones never move. Someone always wins: the board can't fill without a link.
 *
 * With the swap rule on, after the very first stone the second player may take it over instead of
 * placing a stone: it is turned into one of theirs, mirrored across the board's long diagonal so it
 * serves their edges (row and column swap). Then the first player moves again.
 */

export type HexLevel = 'easy' | 'medium' | 'hard';
export type HexCell = -1 | 0 | 1;

export const HEX_SIZES = [11, 9, 7] as const;

export interface HexConfig {
  level: HexLevel;
  /** Cells along each edge: 7, 9 or 11. */
  size: number;
  /** The second player may take over the first stone. Off by default. */
  swapRule: boolean;
}

export interface HexPlayed {
  cell: number;
  by: 'you' | 'cpu';
  /** The first stone taken over under the swap rule (cell is where it now stands). */
  swap?: boolean;
}

export interface HexState {
  level: HexLevel;
  size: number;
  swapRule: boolean;
  seed: string;
  board: HexCell[];
  /** Your stones placed. */
  moves: number;
  /** Turns taken by both sides (a swap counts as one). */
  plies: number;
  lastMoves: HexPlayed[];
  /** True once the swap rule has been used. */
  swapped: boolean;
  over: boolean;
  outcome?: 'win' | 'loss';
  /** The chain of stones that joined the winner's edges. */
  line?: number[];
  elapsedMs: number;
}

export interface HexResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  size: number;
  level: HexLevel;
  swapped: boolean;
}

export type HexAction = RulesAction<'MOVE', { cell: number }> | RulesAction<'SWAP', Record<string, never>>;

const LEVEL_MULTIPLIER: Record<HexLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 600;
/** A quick win scores up to this much more: 8 less for each of your stones. */
const SPEED_BONUS = 300;

// ---------------------------------------------------------------- Board

interface Grid {
  n: number;
  cells: number;
  neighbours: number[][];
  /** The cells on each edge: top, bottom, left, right. */
  top: number[];
  bottom: number[];
  left: number[];
  right: number[];
  topMask: Uint8Array;
  bottomMask: Uint8Array;
  leftMask: Uint8Array;
  rightMask: Uint8Array;
  /** Bridges: two cells that share exactly two empty-able neighbours (the carrier). */
  bridges: Array<{ a: number; b: number; carrier: [number, number] }>;
  bridgesAt: number[][];
}

const GRIDS = new Map<number, Grid>();

export function hexGrid(n: number): Grid {
  const known = GRIDS.get(n);
  if (known) return known;
  const steps = [
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
  ];
  const inside = (r: number, c: number) => r >= 0 && r < n && c >= 0 && c < n;
  const neighbours = Array.from({ length: n * n }, (_, p) => {
    const r = Math.floor(p / n);
    const c = p % n;
    return steps.filter(([dr, dc]) => inside(r + dr, c + dc)).map(([dr, dc]) => (r + dr) * n + c + dc);
  });
  // A bridge reaches two steps away through two cells that both touch each end.
  const bridgeSteps: Array<[number, number, [number, number], [number, number]]> = [
    [-2, 1, [-1, 0], [-1, 1]],
    [-1, 2, [-1, 1], [0, 1]],
    [1, 1, [0, 1], [1, 0]],
    [2, -1, [1, -1], [1, 0]],
    [1, -2, [0, -1], [1, -1]],
    [-1, -1, [-1, 0], [0, -1]],
  ];
  const bridges: Grid['bridges'] = [];
  for (let p = 0; p < n * n; p++) {
    const r = Math.floor(p / n);
    const c = p % n;
    for (const [dr, dc, x, y] of bridgeSteps) {
      if (!inside(r + dr, c + dc)) continue;
      const q = (r + dr) * n + c + dc;
      if (q < p) continue;
      bridges.push({ a: p, b: q, carrier: [(r + x[0]) * n + c + x[1], (r + y[0]) * n + c + y[1]] });
    }
  }
  const bridgesAt: number[][] = Array.from({ length: n * n }, () => []);
  bridges.forEach((br, i) => br.carrier.forEach((p) => bridgesAt[p].push(i)));
  const range = Array.from({ length: n }, (_, i) => i);
  const mask = (cells: number[]) => {
    const m = new Uint8Array(n * n);
    for (const p of cells) m[p] = 1;
    return m;
  };
  const top = range;
  const bottom = range.map((c) => (n - 1) * n + c);
  const left = range.map((r) => r * n);
  const right = range.map((r) => r * n + n - 1);
  const grid: Grid = {
    n,
    cells: n * n,
    neighbours,
    top,
    bottom,
    left,
    right,
    topMask: mask(top),
    bottomMask: mask(bottom),
    leftMask: mask(left),
    rightMask: mask(right),
    bridges,
    bridgesAt,
  };
  GRIDS.set(n, grid);
  return grid;
}

/** The mirror of a cell across the long diagonal: row and column swap. */
export const hexMirror = (n: number, p: number) => (p % n) * n + Math.floor(p / n);

/**
 * The chain that joins `side`'s two edges (top and bottom for 1, left and right for -1), as the
 * shortest path through its stones, or undefined while there is none.
 */
export function hexWinningPath(board: ArrayLike<number>, n: number, side: number): number[] | undefined {
  const g = hexGrid(n);
  const from = side === 1 ? g.top : g.left;
  const goal = new Set(side === 1 ? g.bottom : g.right);
  const parent = new Int32Array(g.cells).fill(-2);
  const queue: number[] = [];
  for (const p of from)
    if (board[p] === side) {
      parent[p] = -1;
      queue.push(p);
    }
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (goal.has(p)) {
      const path: number[] = [];
      for (let q = p; q >= 0; q = parent[q]) path.push(q);
      return path.reverse();
    }
    for (const q of g.neighbours[p])
      if (board[q] === side && parent[q] === -2) {
        parent[q] = p;
        queue.push(q);
      }
  }
  return undefined;
}

// ---------------------------------------------------------------- Computer player

const INF = 999;

interface Scratch {
  a: Int32Array;
  b: Int32Array;
  group: Int32Array;
  queue: Int32Array;
  stamp: Int32Array;
}

const scratch = (g: Grid): Scratch => ({
  a: new Int32Array(g.cells),
  b: new Int32Array(g.cells),
  group: new Int32Array(g.cells),
  queue: new Int32Array(g.cells),
  stamp: new Int32Array(g.cells),
});

/**
 * The board as `side` sees it: its connected groups shrink to nothing, so each empty cell's
 * neighbours are the empty cells next to it and the empty cells next to any group it touches.
 * `touches[k]` lists the groups each empty cell touches, to tell which ones reach an edge.
 */
function contract(b: Int8Array, g: Grid, side: number, s: Scratch): { links: number[][]; touches: number[][]; members: number[][] } {
  const { group, queue, stamp } = s;
  group.fill(-1);
  const members: number[][] = [];
  const around: number[][] = [];
  stamp.fill(-1);
  for (let p = 0; p < g.cells; p++) {
    if (b[p] !== side || group[p] >= 0) continue;
    const k = members.length;
    const cells: number[] = [];
    const empties: number[] = [];
    let head = 0;
    let tail = 0;
    queue[tail++] = p;
    group[p] = k;
    while (head < tail) {
      const x = queue[head++];
      cells.push(x);
      for (const q of g.neighbours[x]) {
        if (b[q] === side && group[q] < 0) {
          group[q] = k;
          queue[tail++] = q;
        } else if (b[q] === 0 && stamp[q] !== k) {
          stamp[q] = k;
          empties.push(q);
        }
      }
    }
    members.push(cells);
    around.push(empties);
  }
  const links: number[][] = [];
  const touches: number[][] = [];
  stamp.fill(-1);
  for (let p = 0; p < g.cells; p++) {
    links.push([]);
    touches.push([]);
    if (b[p] !== 0) continue;
    const out = links[p];
    stamp[p] = p;
    for (const q of g.neighbours[p]) {
      if (b[q] === 0) {
        if (stamp[q] !== p) {
          stamp[q] = p;
          out.push(q);
        }
      } else if (b[q] === side) {
        const k = group[q];
        if (touches[p].includes(k)) continue;
        touches[p].push(k);
        for (const e of around[k])
          if (stamp[e] !== p) {
            stamp[e] = p;
            out.push(e);
          }
      }
    }
  }
  return { links, touches, members };
}

type Board = ReturnType<typeof contract>;

/**
 * Two-distance from one edge for `side`: an empty cell is one more than the second-best of its
 * neighbours (the other side can always block the best way in), with `side`'s groups shrunk away;
 * a cell on the edge, or touching a group that reaches it, is 1. Plain distance (the best
 * neighbour, not the second) is easier to fool.
 */
function twoDistance(b: Int8Array, g: Grid, view: Board, edge: Uint8Array, out: Int32Array, plain: boolean) {
  out.fill(INF);
  const reaches = view.members.map((cells) => cells.some((p) => edge[p] === 1));
  for (let p = 0; p < g.cells; p++) if (b[p] === 0 && (edge[p] || view.touches[p].some((k) => reaches[k]))) out[p] = 1;
  for (let changed = true; changed; ) {
    changed = false;
    for (let p = 0; p < g.cells; p++) {
      if (b[p] !== 0 || out[p] === 1) continue;
      let m1 = INF;
      let m2 = INF;
      for (const q of view.links[p]) {
        const d = out[q];
        if (d < m1) {
          m2 = m1;
          m1 = d;
        } else if (d < m2) m2 = d;
      }
      const best = plain ? m1 : m2;
      const v = best >= INF ? INF : best + 1;
      if (v < out[p]) {
        out[p] = v;
        changed = true;
      }
    }
  }
}

/** How far `side` is from joining up (0 once joined), and the empty cells on its best routes, best first. */
function potential(b: Int8Array, g: Grid, side: number, s: Scratch, plain: boolean): { value: number; ways: number; cells: number[] } {
  const view = contract(b, g, side, s);
  const [from, to] = side === 1 ? [g.topMask, g.bottomMask] : [g.leftMask, g.rightMask];
  if (view.members.some((cells) => cells.some((p) => from[p]) && cells.some((p) => to[p]))) return { value: 0, ways: 1, cells: [] };
  twoDistance(b, g, view, from, s.a, plain);
  twoDistance(b, g, view, to, s.b, plain);
  let value = INF;
  let ways = 0;
  const sums: Array<[number, number]> = [];
  for (let p = 0; p < g.cells; p++) {
    if (b[p] !== 0) continue;
    // The cell itself is counted from both ends.
    const sum = Math.min(INF, s.a[p] + s.b[p] - 1);
    sums.push([p, sum]);
    if (sum < value) {
      value = sum;
      ways = 1;
    } else if (sum === value) ways++;
  }
  sums.sort((x, y) => x[1] - y[1] || x[0] - y[0]);
  return { value, ways, cells: sums.map((x) => x[0]) };
}

const WIN = 100_000;

/** The position for `side`: how much closer it is to joining up than the other side. */
function evaluate(b: Int8Array, g: Grid, side: number, s: Scratch, plain: boolean): number {
  const mine = potential(b, g, side, s, plain);
  if (mine.value <= 0) return WIN;
  const theirs = potential(b, g, -side, s, plain);
  if (theirs.value <= 0) return -WIN;
  return 100 * (theirs.value - mine.value) + Math.min(30, mine.ways) - Math.min(30, theirs.ways);
}

/** When the other side has just pushed into one of `side`'s bridges, the cell that keeps it. */
function bridgeSave(b: Int8Array, g: Grid, side: number, last: number): number {
  if (last < 0) return -1;
  for (const i of g.bridgesAt[last]) {
    const br = g.bridges[i];
    if (b[br.a] !== side || b[br.b] !== side) continue;
    const other = br.carrier[0] === last ? br.carrier[1] : br.carrier[0];
    // Only if the two stones aren't already joined some other way next to each other.
    if (b[other] === 0) return other;
  }
  // A stone one row from its own edge holds the edge by a bridge too.
  const r = Math.floor(last / g.n);
  const c = last % g.n;
  const n = g.n;
  for (const q of g.neighbours[last]) {
    if (b[q] !== side) continue;
    const qr = Math.floor(q / n);
    const qc = q % n;
    // The two edge cells below (or beside) a stone on the second line.
    if (side === 1 && (qr === 1 || qr === n - 2)) {
      const er = qr === 1 ? 0 : n - 1;
      const pair = qr === 1 ? [er * n + qc, er * n + qc + 1] : [er * n + qc - 1, er * n + qc];
      if (r === er && pair.includes(last)) {
        const other = pair[0] === last ? pair[1] : pair[0];
        if (other >= er * n && other < er * n + n && b[other] === 0) return other;
      }
    }
    if (side === -1 && (qc === 1 || qc === n - 2)) {
      const ec = qc === 1 ? 0 : n - 1;
      const pair = qc === 1 ? [qr * n + ec, (qr + 1) * n + ec] : [(qr - 1) * n + ec, qr * n + ec];
      if (c === ec && pair.includes(last)) {
        const other = pair[0] === last ? pair[1] : pair[0];
        if (other >= 0 && other < g.cells && b[other] === 0) return other;
      }
    }
  }
  return -1;
}

/** How the computer plays at each level. */
const PLAN: Record<HexLevel, { plain: boolean; slip: number; pool: number; width: number; reply: number; bridges: boolean }> = {
  // Easy counts plain distance, keeps no bridges and often plays a lesser cell.
  easy: { plain: true, slip: 5, pool: 6, width: 10, reply: 0, bridges: false },
  medium: { plain: false, slip: 1, pool: 3, width: 14, reply: 0, bridges: true },
  // Hard reads each of its best cells against the best answers to it.
  hard: { plain: false, slip: 0, pool: 1, width: 16, reply: 14, bridges: true },
};

/** The cells worth looking at for `side`: its own best routes and the other side's. */
function candidates(b: Int8Array, g: Grid, side: number, s: Scratch, plain: boolean, width: number): number[] {
  const mine = potential(b, g, side, s, plain).cells.slice(0, width);
  const theirs = potential(b, g, -side, s, plain).cells.slice(0, width);
  const out: number[] = [];
  for (let i = 0; i < width; i++) for (const p of [mine[i], theirs[i]]) if (p !== undefined && !out.includes(p)) out.push(p);
  return out;
}

/** Should the computer take over your opening stone? Stones away from the edges are worth taking. */
function wantsSwap(board: readonly HexCell[], n: number, level: HexLevel): boolean {
  if (level === 'easy') return false;
  const p = board.findIndex((v) => v === 1);
  const r = Math.floor(p / n);
  const c = p % n;
  const ring = Math.min(r, c, n - 1 - r, n - 1 - c);
  if (level === 'medium') return ring >= Math.floor(n / 3);
  // The short diagonal's two obtuse corners are strong too.
  return ring >= 1 || p === n - 1 || p === (n - 1) * n;
}

/** The computer's move (as side -1): a cell, or -1 to take over your opening stone. Deterministic for a seed and ply. */
export function chooseHexMove(state: Pick<HexState, 'board' | 'size' | 'level' | 'seed' | 'plies' | 'swapRule' | 'swapped' | 'lastMoves'>): number {
  const { size: n, level } = state;
  const g = hexGrid(n);
  const rng = createRng(`${state.seed}|${state.plies}`).fork('hex-cpu');
  if (state.swapRule && !state.swapped && state.plies === 1 && wantsSwap(state.board, n, level)) return -1;
  const b = Int8Array.from(state.board);
  const plan = PLAN[level];
  const s = scratch(g);
  const me = -1;
  const empty: number[] = [];
  b.forEach((v, p) => v === 0 && empty.push(p));
  if (empty.length === 1) return empty[0];
  // The opening: near the middle.
  if (empty.length === g.cells) {
    const mid = Math.floor(n / 2);
    return mid * n + mid;
  }
  const last = state.lastMoves.length ? state.lastMoves[state.lastMoves.length - 1].cell : -1;
  // A stone that wins now, or one that stops you winning next.
  for (const p of potential(b, g, me, s, true).cells.slice(0, 8)) {
    b[p] = me;
    const won = hexWinningPath(b, n, me);
    b[p] = 0;
    if (won) return p;
  }
  // A stone that stops you winning next.
  for (const p of potential(b, g, -me, s, true).cells.slice(0, 8)) {
    b[p] = -me;
    const lost = hexWinningPath(b, n, -me);
    b[p] = 0;
    if (lost) return p;
  }
  if (plan.bridges) {
    const save = bridgeSave(b, g, me, last);
    if (save >= 0) return save;
  }
  const pool = candidates(b, g, me, s, plan.plain, plan.width);
  // Each cell judged by the position it leaves.
  const scored = pool.map((p) => {
    b[p] = me;
    const v = evaluate(b, g, me, s, plan.plain);
    b[p] = 0;
    return { p, v };
  });
  scored.sort((x, y) => y.v - x.v || x.p - y.p);
  if (!plan.reply) {
    if (rng.int(10) < plan.slip) return scored[rng.int(Math.min(plan.pool + 3, scored.length))].p;
    const top = scored.filter((m) => m.v >= scored[0].v - 5).slice(0, plan.pool);
    return top[rng.int(top.length)].p;
  }
  // Hard: each of its best cells against your best answers to it.
  let best = scored[0].p;
  let bestValue = -Infinity;
  for (const { p } of scored.slice(0, plan.reply)) {
    b[p] = me;
    let worst = Infinity;
    const answers = candidates(b, g, -me, s, false, 9);
    for (const q of answers) {
      b[q] = -me;
      const v = evaluate(b, g, me, s, false);
      b[q] = 0;
      if (v < worst) worst = v;
      if (worst <= bestValue) break;
    }
    b[p] = 0;
    if (worst > bestValue) {
      bestValue = worst;
      best = p;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

function place(state: HexState, side: 1 | -1, cell: number): HexState {
  const board = state.board.slice() as HexCell[];
  board[cell] = side;
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  const next: HexState = { ...state, board, plies: state.plies + 1, moves: state.moves + (side === 1 ? 1 : 0), lastMoves: [...state.lastMoves, { cell, by }].slice(-6) };
  const line = hexWinningPath(board, state.size, side);
  return line ? { ...next, over: true, outcome: side === 1 ? 'win' : 'loss', line } : next;
}

/** `side` takes over the other side's opening stone, mirrored to serve its own edges. */
function swap(state: HexState, side: 1 | -1): HexState {
  const from = state.board.findIndex((v) => v === -side);
  const cell = hexMirror(state.size, from);
  const board = state.board.slice() as HexCell[];
  board[from] = 0;
  board[cell] = side;
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  return { ...state, board, plies: state.plies + 1, swapped: true, lastMoves: [...state.lastMoves, { cell, by, swap: true }].slice(-6) };
}

/** Can the player to move ("you") take over the opening stone now? (Two-person games only.) */
export function hexCanSwap(state: Pick<HexState, 'swapRule' | 'swapped' | 'plies' | 'board' | 'over'>): boolean {
  return state.swapRule && !state.swapped && !state.over && state.plies === 1 && state.board.some((v) => v === -1) && !state.board.some((v) => v === 1);
}

const legal = (state: HexState, cell: number) => !state.over && cell < state.board.length && state.board[cell] === 0;

export const hexRules: GameRules<HexConfig, HexState, HexAction, HexResult> = {
  gameId: HEX_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'size',
      label: 'Board',
      choices: [
        { value: 11, label: '11×11' },
        { value: 9, label: '9×9' },
        { value: 7, label: '7×7' },
      ],
    },
    ruleSwitch('swapRule', 'Swap rule: the second player may take the first stone', false),
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    const size = readInt(config, 'size', 11, 7, 11);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      // Odd sizes only, so the board has a middle cell.
      size: size % 2 ? size : size - 1,
      swapRule: readBool(config, 'swapRule', false),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      size: config.size,
      swapRule: config.swapRule,
      seed,
      board: Array(config.size * config.size).fill(0) as HexCell[],
      moves: 0,
      plies: 0,
      lastMoves: [],
      swapped: false,
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type === 'SWAP') {
      const swap: HexAction = { type: 'SWAP', payload: {} };
      return swap;
    }
    // The largest board has 121 cells; each state checks its own size.
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.cell) || payload.cell >= 121) return null;
    return { type: 'MOVE', payload: { cell: payload.cell } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    // You always open against the computer, so you never get the swap.
    if (action.type !== 'MOVE' || !legal(state, action.payload.cell)) return state;
    const next = place(state, 1, action.payload.cell);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    const reply = chooseHexMove(next);
    return reply < 0 ? swap(next, -1) : place(next, -1, reply);
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points = state.outcome === 'win' ? WIN_POINTS + Math.max(0, SPEED_BONUS - 8 * state.moves) : Math.min(150, 4 * state.moves);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / (state.size * state.size * 0.6))),

  achievements: [
    { id: 'hex_first_win', name: 'Edge to edge', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'hex_hard_win', name: 'Hex master', description: 'Beat the computer on Hard on the 11×11 board', earned: (r) => r.outcome === 'win' && r.level === 'hard' && r.size === 11 && !('vs' in (r as object)) },
    { id: 'hex_quick', name: 'Straight through', description: 'Win with no more stones than the board is wide, plus two', earned: (r) => r.outcome === 'win' && r.moves <= r.size + 2 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, size: state.size, level: state.level, swapped: state.swapped }),

  limits: { maxActions: 130, maxDurationMs: () => 40 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (action.type === 'SWAP') return hexCanSwap(state) ? { state: swap(state, 1), turnOver: true } : null;
      if (!legal(state, action.payload.cell)) return null;
      return { state: place(state, 1, action.payload.cell), turnOver: true };
    },
    flip: flipHex,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/**
 * The game from the other player's side. Their edges are left and right, so the board is mirrored
 * across the long diagonal as well as the colours swapping: each player always joins top to bottom.
 */
export function flipHex(state: HexState): HexState {
  const n = state.size;
  const board = state.board.map((_, p) => {
    const v = state.board[hexMirror(n, p)];
    return (v === 0 ? 0 : -v) as HexCell;
  });
  return {
    ...state,
    board,
    lastMoves: state.lastMoves.map((m) => ({ ...m, cell: hexMirror(n, m.cell), by: flipBy(m.by) })),
    line: state.line?.map((p) => hexMirror(n, p)),
    outcome: flipOutcome(state.outcome),
  };
}

/** Cells you may play now (empty once the game is over). */
export function hexPlayerMoves(state: HexState): number[] {
  if (state.over) return [];
  const out: number[] = [];
  state.board.forEach((c, p) => c === 0 && out.push(p));
  return out;
}
