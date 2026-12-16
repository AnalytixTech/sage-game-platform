import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readEnum } from '@sagegames/engine';
import { Board, colOf, GENERAL, moveFrom, moveTo, POINTS, rowOf, searchBest, shallowScores, xiangqiStart } from './engine';

export const XIANGQI_GAME_ID = 'game_xiangqi_001';

/**
 * Xiangqi with the full rules: the palace, the river, blocked horses and elephants, cannons that
 * jump to capture, soldiers that step sideways once across the river, and the generals that may
 * never face each other on an open file. A player with no legal move loses, whether in check
 * (checkmate) or not (stalemate).
 *
 * Repetition, kept simple: when a position stands for the third time, a player who gave check with
 * every move since its first time loses (perpetual check); otherwise the game is drawn. Sixty moves
 * each with no capture is a draw, and so is a board where neither side has a piece that can cross
 * the river.
 *
 * Points are numbered row by row from Black's back row: point = row * 9 + col. Red pieces are
 * positive and Black negative (1 soldier, 2 advisor, 3 elephant, 4 horse, 5 cannon, 6 chariot,
 * 7 general). `you` is the colour of the player the state is oriented to.
 */

export type XiangqiLevel = 'easy' | 'medium' | 'hard';
export type XiangqiColour = 'red' | 'black';
export type XiangqiEnd = 'checkmate' | 'stalemate' | 'perpetual' | 'repetition' | 'sixty' | 'material';

export interface XiangqiConfig {
  level: XiangqiLevel;
  /** The colour you play against the computer (Red moves first). */
  colour: XiangqiColour;
}

export interface XiangqiPlayed {
  /** The move in the engine's packed form. */
  move: number;
  from: number;
  to: number;
  by: 'you' | 'cpu';
  /** The piece that moved (1..7). */
  piece: number;
  /** The piece taken (0 for none). */
  captured: number;
  /** The move written out: piece letter, from, "-" or "x", to, and "+" for check ("Hb1-c3", "Cxe7+"). */
  notation: string;
}

export interface XiangqiState {
  level: XiangqiLevel;
  seed: string;
  board: number[];
  /** The colour to move: 1 Red, -1 Black. */
  side: 1 | -1;
  /** Plies since the last capture (sixty moves each, 120 plies, ends the game). */
  quiet: number;
  /** Keys of the positions since the last capture, the current one last. */
  trail: number[];
  /** For each position in the trail: whether the side to move there stood in check. */
  checks: boolean[];
  /** The colour of the player this state is oriented to. */
  you: 1 | -1;
  /** Moves made by both sides. */
  plies: number;
  /** Your moves. */
  moves: number;
  lastMoves: XiangqiPlayed[];
  /** The side to move is in check. */
  check: boolean;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: XiangqiEnd;
  elapsedMs: number;
}

export interface XiangqiResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  level: XiangqiLevel;
  endReason: XiangqiEnd | 'unfinished';
}

export type XiangqiAction = RulesAction<'MOVE', { from: number; to: number }>;

const LEVEL_MULTIPLIER: Record<XiangqiLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 600;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 5 less for each of your moves. */
const SPEED_BONUS = 400;
/** Sixty moves each with no capture. */
const QUIET_LIMIT = 120;

// ---------------------------------------------------------------- Positions and notation

/** The engine's board for a state. */
export function xiangqiBoard(state: Pick<XiangqiState, 'board' | 'side' | 'trail'>): Board {
  return new Board({ board: state.board, side: state.side }, state.trail);
}

/** A point's name: files a to i from Red's left, ranks 1 to 10 from Red's side ("e1" is Red's general at the start). */
export const xiangqiPointName = (p: number) => `${'abcdefghi'[colOf(p)]}${10 - rowOf(p)}`;

/** Piece letters: soldier P, advisor A, elephant E, horse H, cannon C, chariot R, general K. */
export const XIANGQI_LETTERS = ['', 'P', 'A', 'E', 'H', 'C', 'R', 'K'];

// ---------------------------------------------------------------- Computer player

/** How the computer plays at each level: search depth and size, and how often it settles for a move that only looks nearly as good. */
const PLAN: Record<XiangqiLevel, { depth: number; nodes: number; slip: number; margin: number }> = {
  easy: { depth: 2, nodes: 1500, slip: 0.45, margin: 220 },
  medium: { depth: 3, nodes: 8000, slip: 0.15, margin: 50 },
  hard: { depth: 40, nodes: 30000, slip: 0, margin: 0 },
};

/** The node budget of each level's search (for tests). */
export const XIANGQI_NODE_BUDGET: Record<XiangqiLevel, number> = { easy: PLAN.easy.nodes, medium: PLAN.medium.nodes, hard: PLAN.hard.nodes };

/** The computer's move for the side to move. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseXiangqiMove(state: XiangqiState, level: XiangqiLevel = state.level, seed: string = state.seed): number {
  const board = xiangqiBoard(state);
  const legal = board.legal();
  if (legal.length <= 1) return legal[0] ?? 0;
  const rng = createRng(`${seed}|${state.plies}`).fork('xiangqi-cpu');
  const plan = PLAN[level];
  // A shuffled order gives each game its own openings; the search keeps the first of equal moves.
  const order = rng.shuffle(legal);
  if (plan.slip > 0 && rng.int(1000) < plan.slip * 1000) {
    const scores = shallowScores(board, order);
    const best = Math.max(...scores);
    const near = order.filter((_, i) => scores[i] >= best - plan.margin);
    return near[rng.int(near.length)];
  }
  return searchBest(board, { maxDepth: plan.depth, nodes: plan.nodes }, order).move;
}

// ---------------------------------------------------------------- Game

/** Who loses by repetition, when the current position stands for the third time: 1 or -1 for perpetual check, 0 for a draw, null when it isn't the third time. */
function repetitionLoser(trail: readonly number[], checks: readonly boolean[], side: 1 | -1): 1 | -1 | 0 | null {
  const n = trail.length - 1;
  const seen: number[] = [];
  for (let i = n; i >= 0; i -= 2) if (trail[i] === trail[n]) seen.push(i);
  if (seen.length < 3) return null;
  const first = seen[2];
  let justMovedChecked = true;
  let otherChecked = true;
  for (let i = first + 1; i <= n; i++) {
    // At an even distance from the end, the position came from a move by the side that just moved.
    if ((n - i) % 2 === 0) justMovedChecked &&= checks[i];
    else otherChecked &&= checks[i];
  }
  if (justMovedChecked === otherChecked) return 0;
  return justMovedChecked ? (-side as 1 | -1) : side;
}

/** Play a legal move for the side to move and settle check, mate, repetition and the draws. */
export function playXiangqiMove(state: XiangqiState, m: number): XiangqiState {
  const board = xiangqiBoard(state);
  const from = moveFrom(m);
  const to = moveTo(m);
  const piece = Math.abs(board.b[from]);
  const captured = Math.abs(board.b[to]);
  board.make(m);
  const check = board.inCheck();
  const stuck = !board.hasLegal();
  const notation = `${XIANGQI_LETTERS[piece]}${xiangqiPointName(from)}${captured ? 'x' : '-'}${xiangqiPointName(to)}${stuck ? '#' : check ? '+' : ''}`;
  const by = state.side === state.you ? ('you' as const) : ('cpu' as const);
  const quiet = captured ? 0 : state.quiet + 1;
  const keep = Math.min(quiet + 1, board.trail.length);
  const trail = board.trail.slice(board.trail.length - keep);
  const checks = captured ? [check] : [...state.checks, check].slice(-keep);
  const next: XiangqiState = {
    ...state,
    board: board.board(),
    side: board.side,
    quiet,
    trail,
    checks,
    plies: state.plies + 1,
    moves: state.moves + (by === 'you' ? 1 : 0),
    lastMoves: [...state.lastMoves, { move: m, from, to, by, piece, captured, notation }].slice(-6),
    check,
  };
  const winnerIs = (side: number) => (side === state.you ? 'win' : 'loss');
  if (stuck) return { ...next, over: true, outcome: winnerIs(state.side), endReason: check ? 'checkmate' : 'stalemate' };
  const loser = repetitionLoser(trail, checks, board.side);
  if (loser !== null) return loser === 0 ? { ...next, over: true, outcome: 'draw', endReason: 'repetition' } : { ...next, over: true, outcome: winnerIs(-loser), endReason: 'perpetual' };
  if (board.deadPosition()) return { ...next, over: true, outcome: 'draw', endReason: 'material' };
  if (quiet >= QUIET_LIMIT) return { ...next, over: true, outcome: 'draw', endReason: 'sixty' };
  return next;
}

/** Your move from an action, or 0 when it isn't legal or isn't your turn. */
function actionMove(state: XiangqiState, action: XiangqiAction): number {
  if (state.over || state.side !== state.you) return 0;
  const { from, to } = action.payload;
  return xiangqiBoard(state).legal().find((m) => moveFrom(m) === from && moveTo(m) === to) ?? 0;
}

export const xiangqiRules: GameRules<XiangqiConfig, XiangqiState, XiangqiAction, XiangqiResult> = {
  gameId: XIANGQI_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'colour',
      label: 'Your colour',
      choices: [
        { value: 'red', label: 'Red' },
        { value: 'black', label: 'Black' },
      ],
    },
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), colour: readEnum(config, 'colour', ['red', 'black'] as const, 'red') };
  },

  init(seed, config) {
    const start = xiangqiStart();
    const board = new Board(start);
    const state: XiangqiState = {
      level: config.level,
      seed,
      board: start.board.slice(),
      side: 1,
      quiet: 0,
      trail: [board.key()],
      checks: [false],
      you: config.colour === 'black' ? -1 : 1,
      plies: 0,
      moves: 0,
      lastMoves: [],
      check: false,
      over: false,
      elapsedMs: 0,
    };
    // Playing Black, the computer opens.
    return state.you === -1 ? playXiangqiMove(state, chooseXiangqiMove(state)) : state;
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const { from, to } = payload;
    if (!isNonNegativeInt(from) || from >= POINTS || !isNonNegativeInt(to) || to >= POINTS) return null;
    return { type: 'MOVE', payload: { from, to } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    const m = actionMove(state, action);
    if (!m) return state;
    const next = playXiangqiMove(state, m);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    return playXiangqiMove(next, chooseXiangqiMove(next));
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points = state.outcome === 'win' ? WIN_POINTS + Math.max(0, SPEED_BONUS - 5 * state.moves) : state.outcome === 'draw' ? DRAW_POINTS : Math.min(150, 3 * state.moves);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / 90)),

  achievements: [
    { id: 'xiangqi_first_win', name: 'General’s fall', description: 'Win a game of xiangqi', earned: (r) => r.outcome === 'win' },
    { id: 'xiangqi_hard_win', name: 'Master of the river', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'xiangqi_quick', name: 'Swift campaign', description: 'Win in 30 moves or fewer', earned: (r) => r.outcome === 'win' && r.moves <= 30 },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, level: state.level, endReason: state.endReason ?? 'unfinished' }),

  limits: { maxActions: 600, maxDurationMs: () => 3 * 60 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      const m = actionMove(state, action);
      if (!m) return null;
      return { state: playXiangqiMove(state, m), turnOver: true };
    },
    flip: flipXiangqi,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
    // Seat 0 moves first, so it plays Red.
    config: { colour: 'red' },
  },
};

/** The game from the other player's side: the colours swap seats. */
export function flipXiangqi(state: XiangqiState): XiangqiState {
  return {
    ...state,
    you: -state.you as 1 | -1,
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Your legal moves now as [from, to] (empty when it isn't your turn or the game is over). */
export function xiangqiPlayerMoves(state: XiangqiState): Array<[number, number]> {
  if (state.over || state.side !== state.you) return [];
  return xiangqiBoard(state)
    .legal()
    .map((m) => [moveFrom(m), moveTo(m)]);
}

/** The pieces each side has lost so far (kinds 1..6, most valuable first), from the starting set. */
export function xiangqiCaptured(state: Pick<XiangqiState, 'board'>): { red: number[]; black: number[] } {
  const full = [0, 5, 2, 2, 2, 2, 2];
  const count = (side: number) => {
    const have = [0, 0, 0, 0, 0, 0, 0];
    for (const p of state.board) if (p * side > 0 && Math.abs(p) < GENERAL) have[Math.abs(p)]++;
    const lost: number[] = [];
    for (let k = 6; k >= 1; k--) for (let i = have[k]; i < full[k]; i++) lost.push(k);
    return lost;
  };
  return { red: count(1), black: count(-1) };
}
