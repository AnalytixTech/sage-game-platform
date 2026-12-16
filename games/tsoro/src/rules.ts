import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const TSORO4_GAME_ID = 'game_tsoro_001';

/**
 * Tsoro, the four-row sowing game of Zimbabwe, against the computer.
 *
 * The board has four rows of 8 holes. You own the two bottom rows and the computer the two top
 * rows; each side's row nearer the middle is its inner row. Every hole starts with 2 seeds.
 *
 * Each side's 16 holes form a loop that is sown anticlockwise: for you, along your outer (bottom)
 * row from left to right, then back along your inner row from right to left. The computer's loop
 * turns the same way seen from its side. Holes are numbered along that loop, 0 to 7 on the outer
 * row and 8 to 15 on the inner row.
 *
 * A turn picks up every seed in one of your holes that holds two or more (a single seed may only
 * be moved when no hole holds two) and sows them one by one into the following holes of your loop.
 * Where the last seed lands decides what happens next:
 *  - in an occupied hole of your inner row, with both of the opponent's holes in that column
 *    occupied: you capture the seeds in both, they leave the game, and your turn ends;
 *  - in any other occupied hole: you pick up all its seeds and keep sowing;
 *  - in an empty hole: your turn ends.
 * A side with no seeds left loses. After 100 of your moves, whoever has more seeds wins.
 * The player always goes first.
 *
 * Two rules can be switched off before the game: relaying (the turn then ends where the last seed
 * lands, after any capture there) and "singles last" (a single seed may then be moved at any time).
 */

export type Tsoro4Level = 'easy' | 'medium' | 'hard';

export const TSORO4_COLS = 8;
export const TSORO4_LOOP = TSORO4_COLS * 2;
export const TSORO4_START_SEEDS = 2;

/** Column (0 at the left as you look at the board) of a hole in a side's loop. */
export function tsoro4Column(side: 0 | 1, hole: number): number {
  const outer = hole < TSORO4_COLS;
  if (side === 0) return outer ? hole : TSORO4_LOOP - 1 - hole;
  return outer ? TSORO4_COLS - 1 - hole : hole - TSORO4_COLS;
}

/** Row on the board, 0 at the top: the computer's outer row, its inner row, your inner row, your outer row. */
export const tsoro4Row = (side: 0 | 1, hole: number) => (side === 1 ? (hole < TSORO4_COLS ? 0 : 1) : hole < TSORO4_COLS ? 3 : 2);

/** The opponent's inner and outer holes in the same column as `side`'s inner hole `hole`. */
export function tsoro4Opposite(side: 0 | 1, hole: number): [number, number] {
  const col = tsoro4Column(side, hole);
  return side === 0 ? [TSORO4_COLS + col, TSORO4_COLS - 1 - col] : [TSORO4_LOOP - 1 - col, col];
}

export interface Tsoro4Config {
  level: Tsoro4Level;
  /** Keep sowing from an occupied hole the last seed lands in (on by default). */
  relay: boolean;
  /** A single seed may be moved only when no hole holds two (on by default). */
  singlesLast: boolean;
}

/** The rules switched on or off before the game; a missing one is on. */
export interface Tsoro4Rules {
  relay?: boolean;
  singlesLast?: boolean;
}

export interface Tsoro4Played {
  hole: number;
  by: 'you' | 'cpu';
  /** Seeds captured by the move. */
  captured: number;
  /** The opponent's holes emptied by the capture. */
  from: number[];
}

export interface Tsoro4State {
  level: Tsoro4Level;
  /** The "relay" switch; read as on when missing. */
  relay?: boolean;
  /** The "singles last" switch; read as on when missing. */
  singlesLast?: boolean;
  seed: string;
  /** Seeds in each hole: [your loop, computer's loop]. */
  holes: [number[], number[]];
  /** Seeds each side has captured: [you, computer]. */
  captured: [number, number];
  moves: number;
  plies: number;
  lastMoves: Tsoro4Played[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'no_seeds' | 'move_limit';
  elapsedMs: number;
}

export interface Tsoro4Result {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  captured: number;
  lost: number;
  level: Tsoro4Level;
}

export type Tsoro4Action = RulesAction<'SOW', { hole: number }>;

const LOG_SIZE = 6;
/** Your moves before the game is settled by counting seeds. */
export const TSORO4_MAX_MOVES = 100;
/** A sowing that keeps relaying this many times stops where it is. */
const MAX_RELAYS = 60;
const LEVEL_MULTIPLIER: Record<Tsoro4Level, number> = { easy: 1, medium: 1.5, hard: 2 };
const DEPTH: Record<Tsoro4Level, number> = { easy: 1, medium: 2, hard: 6 };
const NODE_BUDGET: Record<Tsoro4Level, number> = { easy: 300, medium: 2000, hard: 20000 };
/** Chance in ten that the computer plays any move at all instead of its best one. */
const SLIP: Record<Tsoro4Level, number> = { easy: 4, medium: 1, hard: 0 };
const WIN_POINTS = 800;
const DRAW_POINTS = 250;
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Moves

const sum = (a: readonly number[]) => a.reduce((n, x) => n + x, 0);

/** The rules of a game in progress. */
export const tsoro4Switches = (state: Pick<Tsoro4State, 'relay' | 'singlesLast'>): Tsoro4Rules => ({ relay: state.relay !== false, singlesLast: state.singlesLast !== false });

/** Holes `side` may sow from. */
export function tsoro4Moves(holes: readonly (readonly number[])[], side: 0 | 1, rules: Tsoro4Rules = {}): number[] {
  const mine = holes[side];
  const big: number[] = [];
  const single: number[] = [];
  for (let i = 0; i < TSORO4_LOOP; i++) {
    if (mine[i] >= 2) big.push(i);
    else if (mine[i] === 1) single.push(i);
  }
  if (rules.singlesLast === false) return [...big, ...single].sort((a, b) => a - b);
  return big.length ? big : single;
}

export interface Tsoro4Sowing {
  holes: [number[], number[]];
  captured: number;
  /** The opponent's holes emptied by a capture. */
  from: number[];
}

/** Sow from `hole` for `side`, relaying and capturing as the rules say. */
export function sowTsoro4(holes: readonly (readonly number[])[], side: 0 | 1, hole: number, rules: Tsoro4Rules = {}): Tsoro4Sowing {
  const next: [number[], number[]] = [holes[0].slice(), holes[1].slice()];
  const mine = next[side];
  const theirs = next[1 - side];
  let at = hole;
  for (let relay = 0; relay <= MAX_RELAYS; relay++) {
    let seeds = mine[at];
    const start = at;
    mine[at] = 0;
    while (seeds > 0) {
      at = (at + 1) % TSORO4_LOOP;
      if (at === start) continue; // a long sowing skips the hole it started from
      mine[at]++;
      seeds--;
    }
    if (mine[at] === 1) break;
    if (at >= TSORO4_COLS) {
      const [inner, outer] = tsoro4Opposite(side, at);
      if (theirs[inner] > 0 && theirs[outer] > 0) {
        const captured = theirs[inner] + theirs[outer];
        theirs[inner] = 0;
        theirs[outer] = 0;
        return { holes: next, captured, from: [inner, outer] };
      }
    }
    if (rules.relay === false) break;
  }
  return { holes: next, captured: 0, from: [] };
}

// ---------------------------------------------------------------- Computer player

const WIN_VALUE = 100_000;

interface SearchCtx {
  nodes: number;
  budget: number;
  rules: Tsoro4Rules;
}

/** Seeds on `side`'s rows less the opponent's, and a little for full inner holes that guard against capture. */
function evaluate(holes: readonly (readonly number[])[], side: 0 | 1, rules: Tsoro4Rules): number {
  const other = (1 - side) as 0 | 1;
  return (sum(holes[side]) - sum(holes[other])) * 10 + tsoro4Moves(holes, side, rules).length - tsoro4Moves(holes, other, rules).length;
}

function negamax(holes: [number[], number[]], side: 0 | 1, depth: number, alpha: number, beta: number, ply: number, ctx: SearchCtx): number {
  ctx.nodes++;
  const moves = tsoro4Moves(holes, side, ctx.rules);
  if (moves.length === 0) return -WIN_VALUE + ply;
  if (depth <= 0 || ctx.nodes >= ctx.budget) return evaluate(holes, side, ctx.rules);
  const sown = moves.map((h) => sowTsoro4(holes, side, h, ctx.rules));
  // Captures first, so the search cuts off sooner.
  sown.sort((a, b) => b.captured - a.captured);
  let value = -Infinity;
  for (const s of sown) {
    const v = -negamax(s.holes, (1 - side) as 0 | 1, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (v > value) value = v;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return value;
}

/** The computer's move. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseTsoro4Hole(holes: [number[], number[]], level: Tsoro4Level, seed: string, plies: number, rules: Tsoro4Rules = {}): number {
  const rng = createRng(`${seed}|${plies}`).fork('tsoro-cpu');
  const moves = rng.shuffle(tsoro4Moves(holes, 1, rules));
  if (moves.length <= 1) return moves[0];
  if (rng.int(10) < SLIP[level]) return moves[0];
  const ctx: SearchCtx = { nodes: 0, budget: NODE_BUDGET[level], rules };
  const sown = moves.map((h) => ({ h, s: sowTsoro4(holes, 1, h, rules) })).sort((a, b) => b.s.captured - a.s.captured);
  let best = sown[0].h;
  let bestValue = -Infinity;
  for (const { h, s } of sown) {
    const value = -negamax(s.holes, 0, DEPTH[level] - 1, -Infinity, -bestValue, 1, ctx);
    if (value > bestValue) {
      bestValue = value;
      best = h;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Game

function ply(state: Tsoro4State, side: 0 | 1, hole: number): Tsoro4State {
  const rules = tsoro4Switches(state);
  const s = sowTsoro4(state.holes, side, hole, rules);
  const captured: [number, number] = side === 0 ? [state.captured[0] + s.captured, state.captured[1]] : [state.captured[0], state.captured[1] + s.captured];
  const next: Tsoro4State = {
    ...state,
    holes: s.holes,
    captured,
    plies: state.plies + 1,
    lastMoves: [...state.lastMoves, { hole, by: side === 0 ? ('you' as const) : ('cpu' as const), captured: s.captured, from: s.from }].slice(-LOG_SIZE),
  };
  const other = (1 - side) as 0 | 1;
  if (tsoro4Moves(s.holes, other, rules).length === 0) return { ...next, over: true, outcome: side === 0 ? 'win' : 'loss', endReason: 'no_seeds' };
  return next;
}

function settle(state: Tsoro4State): Tsoro4State {
  const you = sum(state.holes[0]);
  const cpu = sum(state.holes[1]);
  return { ...state, over: true, outcome: you > cpu ? 'win' : you < cpu ? 'loss' : 'draw', endReason: 'move_limit' };
}

export const tsoroRules: GameRules<Tsoro4Config, Tsoro4State, Tsoro4Action, Tsoro4Result> = {
  gameId: TSORO4_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('relay', 'Keep sowing from a full hole'), ruleSwitch('singlesLast', 'Single seeds only when no hole has two')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      relay: readBool(config, 'relay', true),
      singlesLast: readBool(config, 'singlesLast', true),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      relay: config.relay,
      singlesLast: config.singlesLast,
      seed,
      holes: [Array(TSORO4_LOOP).fill(TSORO4_START_SEEDS), Array(TSORO4_LOOP).fill(TSORO4_START_SEEDS)],
      captured: [0, 0],
      moves: 0,
      plies: 0,
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'SOW' || !isRecord(payload) || !isNonNegativeInt(payload.hole) || payload.hole >= TSORO4_LOOP) return null;
    return { type: 'SOW', payload: { hole: payload.hole } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const hole = action.payload.hole;
    if (!tsoro4Moves(state.holes, 0, tsoro4Switches(state)).includes(hole)) return state;
    let next = ply({ ...state, moves: state.moves + 1 }, 0, hole);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    next = ply(next, 1, chooseTsoro4Hole(next.holes, next.level, next.seed, next.plies, tsoro4Switches(next)));
    if (next.over) return next;
    return next.moves >= TSORO4_MAX_MOVES ? settle(next) : next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const taken = state.captured[0];
    const points =
      state.outcome === 'win'
        ? WIN_POINTS + Math.max(0, SPEED_BONUS - 5 * state.moves) + 5 * sum(state.holes[0])
        : state.outcome === 'draw'
          ? DRAW_POINTS + 2 * taken
          : 5 * taken;
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, Math.max(state.moves / TSORO4_MAX_MOVES, (state.captured[0] + state.captured[1]) / (TSORO4_LOOP * TSORO4_START_SEEDS)))),

  achievements: [
    { id: 'tsoro_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'tsoro_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, captured: state.captured[0], lost: state.captured[1], level: state.level }),

  limits: {
    maxActions: 200,
    maxDurationMs: () => 40 * 60 * 1000,
    minActionIntervalMs: 250,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      const hole = action.payload.hole;
      if (!tsoro4Moves(state.holes, 0, tsoro4Switches(state)).includes(hole)) return null;
      const next = ply({ ...state, moves: state.moves + 1 }, 0, hole);
      // Both players' moves count here, so the limit is twice the solo one.
      return { state: !next.over && next.plies >= TSORO4_MAX_MOVES * 2 ? settle(next) : next, turnOver: true };
    },
    flip: (state) => ({
      ...state,
      holes: [state.holes[1], state.holes[0]],
      captured: [state.captured[1], state.captured[0]],
      lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
      outcome: flipOutcome(state.outcome),
    }),
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The holes the player may sow from now (empty when the game is over). */
export function tsoro4PlayableHoles(state: Tsoro4State): number[] {
  return state.over ? [] : tsoro4Moves(state.holes, 0, tsoro4Switches(state));
}
