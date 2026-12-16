import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, Rng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { CC_DIST, CC_DIST_HOME, CC_HOME, CC_POINT_COUNT, ccHasWon, ccInGoalCount, CcMove, ccMoves, ccPieceMoves, ccTotalDist } from './board';

export const CHINESE_CHECKERS_GAME_ID = 'game_chinese_checkers_001';

/**
 * Chinese Checkers for two, on the six-pointed star.
 *
 * Each side has ten pieces in opposite points of the star: yours start in the bottom triangle and
 * must all reach the top one, the computer's go the other way. On your turn move one piece: a step
 * to an empty point next to it, or a jump over one piece (yours or theirs) to the empty point
 * straight beyond, and on from there with more jumps as far as you like. Nothing is captured.
 * A move may pass through the four side triangles but not stop in them, and a piece that has
 * reached its goal may not leave it again.
 *
 * You win when your goal triangle is full and at least one of the pieces in it is yours, so a
 * piece left behind in its own home can't block you forever. With the switch "longJumps" a jump
 * may also cross a gap: over a piece any distance along a line, landing just as far beyond it,
 * with every point on the way empty. After 400 moves in all the game stops: more pieces home wins,
 * then the shorter way still to go, else a draw. A side with no move at all passes.
 */

export type ChineseCheckersLevel = 'easy' | 'medium' | 'hard';
/** 1 your piece, -1 the other side's, 0 empty. */
export type CcCell = -1 | 0 | 1;
export interface ChineseCheckersConfig {
  level: ChineseCheckersLevel;
  /** Jumps may cross a gap to the piece and land as far beyond it (off by default). */
  longJumps: boolean;
}
export interface CcPlayed {
  /** The points the piece passed, from where it started to where it stopped; empty for a pass. */
  path: number[];
  by: 'you' | 'cpu';
}
export interface ChineseCheckersState {
  level: ChineseCheckersLevel;
  longJumps: boolean;
  seed: string;
  /** The 121 points (see board.ts): 1 yours, -1 the other side's. */
  cells: CcCell[];
  /** Your moves made (actions taken). */
  moves: number;
  /** Moves by both sides. */
  plies: number;
  lastMoves: CcPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'home' | 'move_limit' | 'stuck';
  elapsedMs: number;
}
export type ChineseCheckersAction = RulesAction<'MOVE', { from: number; to: number }>;
export interface ChineseCheckersResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  /** Your pieces in your goal at the end, and the other side's in theirs. */
  home: number;
  theirHome: number;
  level: ChineseCheckersLevel;
}

export const CC_MAX_PLIES = 400;
const LOG_SIZE = 4;
const LEVEL_MULTIPLIER: Record<ChineseCheckersLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Your total distance at the start (each side's is the same). */
const START_DIST = CC_HOME[1].reduce((sum, p) => sum + CC_DIST[1][p], 0);

/** Distance as the computer weighs it: a little extra for pieces far behind, so none is left stranded. */
const COST: Record<1 | -1, Float64Array> = {
  1: Float64Array.from(CC_DIST[1], (d) => d + 0.06 * d * d),
  '-1': Float64Array.from(CC_DIST[-1], (d) => d + 0.06 * d * d),
} as Record<1 | -1, Float64Array>;

/** A number in [0, 1) from the generator. */
const unit = (rng: Rng) => rng.nextU32() / 4294967296;

const gain = (m: CcMove, side: 1 | -1) => COST[side][m.from] - COST[side][m.to];

/** Play a move on a copy of the cells. */
function applied<T extends number>(cells: readonly T[], m: CcMove): T[] {
  const next = cells.slice();
  next[m.to] = next[m.from];
  next[m.from] = 0 as T;
  return next;
}

/** The best single gain for side on these cells (100 for a win, -1 with no move). */
function bestGain(cells: readonly number[], side: 1 | -1, longJumps: boolean): number {
  let best = -Infinity;
  for (const m of ccMoves(cells, side, longJumps)) {
    if (ccHasWon(applied(cells, m), side)) return 100;
    best = Math.max(best, gain(m, side));
  }
  return Number.isFinite(best) ? best : -1;
}

/**
 * The computer's move for side `side` (it plays -1), or null when it has none. A greedy race
 * toward the goal: each move is valued by how much nearer it brings its pieces (far-behind pieces
 * count a little extra). Easy adds plenty of noise. Medium also looks one move of its own ahead,
 * so it sets up jump chains. Hard takes Medium's best twenty and plays each one out a move further:
 * the reply the other side would make (and the ladder the move might give it), then its own best
 * follow-up. A move that wins is always played.
 */
export function chooseCcMove(state: Pick<ChineseCheckersState, 'cells' | 'level' | 'longJumps' | 'seed' | 'plies' | 'lastMoves'>, side: 1 | -1 = -1): CcMove | null {
  const { cells, longJumps } = state;
  const other = -side as 1 | -1;
  const moves = ccMoves(cells, side, longJumps);
  if (!moves.length) return null;
  for (const m of moves) if (ccHasWon(applied(cells, m), side)) return m;
  const rng = createRng(`${state.seed}|${state.plies}`).fork('cc-cpu');
  const by = side === -1 ? 'cpu' : 'you';
  const mine = [...state.lastMoves].reverse().find((m) => m.by === by && m.path.length > 1);
  // Undoing its own last move goes nowhere, so it only does that when nothing else is as good.
  const undo = (m: CcMove) => (mine && m.from === mine.path[mine.path.length - 1] && m.to === mine.path[0] ? 1.5 : 0);
  if (state.level === 'easy') {
    let best = moves[0];
    let bestScore = -Infinity;
    for (const m of moves) {
      const score = gain(m, side) + unit(rng) * 4 - undo(m);
      if (score > bestScore) [best, bestScore] = [m, score];
    }
    return best;
  }
  const scored = moves.map((m) => ({ m, score: gain(m, side) + 0.8 * Math.max(0, bestGain(applied(cells, m), side, longJumps)) - undo(m) + unit(rng) * 0.05 }));
  scored.sort((a, b) => b.score - a.score);
  if (state.level === 'medium') return scored[0].m;
  let pick = scored[0].m;
  let pickScore = -Infinity;
  for (const { m } of scored.slice(0, 20)) {
    const after = applied(cells, m);
    // The other side's greedy reply.
    let reply: CcMove | null = null;
    let replyGain = -Infinity;
    for (const r of ccMoves(after, other, longJumps)) {
      const g = ccHasWon(applied(after, r), other) ? 100 : gain(r, other);
      if (g > replyGain) [reply, replyGain] = [r, g];
    }
    const then = reply ? applied(after, reply) : after;
    const follow = Math.max(0, bestGain(then, side, longJumps));
    const score = gain(m, side) + 0.9 * follow - 0.3 * (reply ? replyGain : 0) - undo(m) + unit(rng) * 0.05;
    if (score > pickScore) [pick, pickScore] = [m, score];
  }
  return pick;
}

/** The legal moves for the piece on `from`, for you (side 1). */
export const ccMovesFrom = (state: Pick<ChineseCheckersState, 'cells' | 'longJumps'>, from: number) => (state.cells[from] === 1 ? ccPieceMoves(state.cells, from, state.longJumps) : []);

/** All your legal moves now (none once the game is over). */
export const ccPlayerMoves = (state: ChineseCheckersState) => (state.over ? [] : ccMoves(state.cells, 1, state.longJumps));

function end(state: ChineseCheckersState, endReason: ChineseCheckersState['endReason']): ChineseCheckersState {
  const { cells } = state;
  let outcome: 'win' | 'loss' | 'draw';
  if (ccHasWon(cells, 1)) outcome = 'win';
  else if (ccHasWon(cells, -1)) outcome = 'loss';
  else {
    const home = ccInGoalCount(cells, 1) - ccInGoalCount(cells, -1);
    const ahead = ccTotalDist(cells, -1) - ccTotalDist(cells, 1);
    outcome = home > 0 ? 'win' : home < 0 ? 'loss' : ahead > 0 ? 'win' : ahead < 0 ? 'loss' : 'draw';
  }
  return { ...state, over: true, outcome, endReason };
}

/** One move by side, or a pass when `move` is null; then the end checks. */
function ply(state: ChineseCheckersState, move: CcMove | null, side: 1 | -1): ChineseCheckersState {
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  const cells = move ? applied(state.cells, move) : state.cells;
  const next: ChineseCheckersState = { ...state, cells, plies: state.plies + 1, lastMoves: [...state.lastMoves, { path: move ? move.path : [], by }].slice(-LOG_SIZE) };
  if (ccHasWon(cells, side) || ccHasWon(cells, -side as 1 | -1)) return end(next, 'home');
  if (next.plies >= CC_MAX_PLIES) return end(next, 'move_limit');
  return next;
}

/** Your move from `from` to `to`, or null when it isn't legal. */
function yourMove(state: ChineseCheckersState, from: number, to: number): CcMove | null {
  if (state.cells[from] !== 1) return null;
  return ccPieceMoves(state.cells, from, state.longJumps).find((m) => m.to === to) ?? null;
}

/** The computer moves (or passes); while you then have no move at all, you pass and it goes again. */
function cpuTurn(state: ChineseCheckersState): ChineseCheckersState {
  const move = chooseCcMove(state, -1);
  if (!move && !ccMoves(state.cells, 1, state.longJumps).length) return end(state, 'stuck');
  let next = ply(state, move, -1);
  while (!next.over && !ccMoves(next.cells, 1, next.longJumps).length) {
    const again = chooseCcMove(next, -1);
    if (!again) return end(next, 'stuck');
    next = ply(next, null, 1);
    if (!next.over) next = ply(next, again, -1);
  }
  return next;
}

export const chineseCheckersRules: GameRules<ChineseCheckersConfig, ChineseCheckersState, ChineseCheckersAction, ChineseCheckersResult> = {
  gameId: CHINESE_CHECKERS_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('longJumps', 'Long jumps: over a piece across a gap', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), longJumps: readBool(config, 'longJumps', false) };
  },

  init(seed, config) {
    const cells = Array(CC_POINT_COUNT).fill(0) as CcCell[];
    for (const p of CC_HOME[1]) cells[p] = 1;
    for (const p of CC_HOME[-1]) cells[p] = -1;
    return { level: config.level, longJumps: config.longJumps, seed, cells, moves: 0, plies: 0, lastMoves: [], over: false, elapsedMs: 0 };
  },

  parseAction(type, payload): ChineseCheckersAction | null {
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.from) || !isNonNegativeInt(payload.to)) return null;
    if (payload.from >= CC_POINT_COUNT || payload.to >= CC_POINT_COUNT) return null;
    return { type: 'MOVE', payload: { from: payload.from, to: payload.to } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over) return state;
    const move = yourMove(state, action.payload.from, action.payload.to);
    if (!move) return state;
    const mine = ply({ ...state, moves: state.moves + 1 }, move, 1);
    // The computer answers straight away, inside the same deterministic step.
    return mine.over ? mine : cpuTurn(mine);
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const theirs = ccInGoalCount(state.cells, -1);
    const yours = ccInGoalCount(state.cells, 1);
    const base = state.outcome === 'win' ? 600 + 40 * (10 - theirs) : state.outcome === 'draw' ? 300 : 20 * yours;
    return Math.round(base * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.max(0, Math.min(0.95, (START_DIST - ccTotalDist(state.cells, 1)) / (START_DIST - CC_DIST_HOME)))),

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, home: ccInGoalCount(state.cells, 1), theirHome: ccInGoalCount(state.cells, -1), level: state.level }),

  achievements: [
    { id: 'cc_first_win', name: 'Home at last', description: 'Win a game of Chinese Checkers', earned: (r) => r.outcome === 'win' },
    { id: 'cc_hard_win', name: 'Star traveller', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'cc_clear_win', name: 'Far ahead', description: 'Win while the other side has five pieces or fewer home', earned: (r) => r.outcome === 'win' && r.theirHome <= 5 },
    { id: 'cc_quick', name: 'Long strides', description: 'Win in 40 moves or fewer', earned: (r) => r.outcome === 'win' && r.moves <= 40 },
  ],

  limits: { maxActions: CC_MAX_PLIES, maxDurationMs: () => 45 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      const move = yourMove(state, action.payload.from, action.payload.to);
      if (!move) return null;
      let next = ply({ ...state, moves: state.moves + 1 }, move, 1);
      // The other player has no move at all: they pass, and it stays your turn.
      if (!next.over && !ccMoves(next.cells, -1, next.longJumps).length) {
        next = ccMoves(next.cells, 1, next.longJumps).length ? ply(next, null, -1) : end(next, 'stuck');
        return { state: next, turnOver: next.over };
      }
      return { state: next, turnOver: true };
    },
    flip: flipChineseCheckers,
    outcome: (state) => (state.over ? (state.outcome ?? 'draw') : null),
  },
};

/** Turning the board half way round maps point i to 120 - i. */
const turn = (p: number) => CC_POINT_COUNT - 1 - p;

/** The game from the other player's side: the board turns half way round and the sides swap. */
export function flipChineseCheckers(state: ChineseCheckersState): ChineseCheckersState {
  const cells = Array(CC_POINT_COUNT) as CcCell[];
  for (let p = 0; p < CC_POINT_COUNT; p++) {
    const v = state.cells[turn(p)];
    cells[p] = (v === 0 ? 0 : -v) as CcCell;
  }
  return { ...state, cells, lastMoves: state.lastMoves.map((m) => ({ path: m.path.map(turn), by: flipBy(m.by) })), outcome: flipOutcome(state.outcome) };
}
