import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const TIC_TAC_TOE_GAME_ID = 'game_tic_tac_toe_001';

/**
 * Tic-Tac-Toe on a 3 by 3 grid. Cells are numbered row by row from the top left (cell = row * 3 + col).
 * You play crosses and always move first; the computer plays rings. Three of your marks in a row,
 * across, down or corner to corner, wins. A full grid with no row is a draw.
 *
 * With the "misère" switch on, the rule turns round: whoever completes three in a row loses.
 */

export type TicTacToeLevel = 'easy' | 'medium' | 'hard';
export type TicTacToeCell = -1 | 0 | 1;

export const TTT_CELLS = 9;
/** Every row of three: three across, three down and the two corner-to-corner lines. */
export const TTT_LINES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export interface TicTacToeConfig {
  level: TicTacToeLevel;
  /** Three in a row loses instead of winning. Off by default. */
  misere: boolean;
}

export interface TicTacToePlayed {
  cell: number;
  by: 'you' | 'cpu';
}

export interface TicTacToeState {
  level: TicTacToeLevel;
  misere: boolean;
  seed: string;
  board: TicTacToeCell[];
  /** Your marks placed. */
  moves: number;
  /** Marks placed by both sides. */
  plies: number;
  lastMoves: TicTacToePlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'line' | 'full';
  /** The row of three that ended the game. */
  line?: number[];
  elapsedMs: number;
}

export interface TicTacToeResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  level: TicTacToeLevel;
  misere: boolean;
}

export type TicTacToeAction = RulesAction<'MOVE', { cell: number }>;

const LEVEL_MULTIPLIER: Record<TicTacToeLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
/** Chance in ten that the computer plays any open cell instead of its best one. */
const SLIP: Record<TicTacToeLevel, number> = { easy: 6, medium: 2, hard: 0 };
const WIN_POINTS = 500;
const DRAW_POINTS = 200;
/** A quicker win scores more: 50 for each of your marks under five. */
const SPEED_BONUS = 50;

// ---------------------------------------------------------------- Lines

/** The row of three that `side` has on the board, if any. */
export function tttLineOf(board: readonly TicTacToeCell[], side: 1 | -1): number[] | undefined {
  const line = TTT_LINES.find(([a, b, c]) => board[a] === side && board[b] === side && board[c] === side);
  return line ? [...line] : undefined;
}

/** Open cells. */
export function tttOpenCells(board: readonly TicTacToeCell[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < TTT_CELLS; i++) if (board[i] === 0) out.push(i);
  return out;
}

// ---------------------------------------------------------------- Computer player

/** Value for the side that just made a row of three with `open` cells left before its mark. */
const lineValue = (open: number, misere: boolean) => (misere ? -(10 + open) : 10 + open);

/**
 * The value of the position for `side` to move, by full search: positive is a win, sooner wins
 * score higher. Results are kept by position, so a whole game's search is a few thousand steps.
 */
function solve(board: TicTacToeCell[], side: 1 | -1, misere: boolean, memo: Map<string, number>): number {
  const key = `${side}${board.join(',')}`;
  const known = memo.get(key);
  if (known !== undefined) return known;
  const open = tttOpenCells(board);
  let best = open.length === 0 ? 0 : -Infinity;
  for (const cell of open) {
    board[cell] = side;
    const value = tttLineOf(board, side) ? lineValue(open.length, misere) : open.length === 1 ? 0 : -solve(board, -side as 1 | -1, misere, memo);
    board[cell] = 0;
    if (value > best) best = value;
  }
  memo.set(key, best);
  return best;
}

const MEMO = { normal: new Map<string, number>(), misere: new Map<string, number>() };

/** Each open cell with its value for `side` (positive wins, negative loses, 0 draws), by perfect play. */
export function tttMoveValues(board: readonly TicTacToeCell[], side: 1 | -1, misere: boolean): Array<{ cell: number; value: number }> {
  const work = board.slice() as TicTacToeCell[];
  const memo = misere ? MEMO.misere : MEMO.normal;
  const open = tttOpenCells(work);
  return open.map((cell) => {
    work[cell] = side;
    const value = tttLineOf(work, side) ? lineValue(open.length, misere) : open.length === 1 ? 0 : -solve(work, -side as 1 | -1, misere, memo);
    work[cell] = 0;
    return { cell, value };
  });
}

/**
 * The computer's mark. Hard plays perfectly. Medium plays perfectly most of the time; easy plays
 * any open cell more often than not, so it misses wins and leaves rows open.
 */
export function chooseTicTacToeMove(board: readonly TicTacToeCell[], level: TicTacToeLevel, seed: string, plies: number, misere = false): number {
  const rng = createRng(`${seed}|${plies}`).fork('tic-tac-toe-cpu');
  const open = rng.shuffle(tttOpenCells(board));
  if (open.length <= 1) return open[0];
  if (rng.int(10) < SLIP[level]) return open[0];
  const values = new Map(tttMoveValues(board, -1, misere).map((v) => [v.cell, v.value]));
  const top = Math.max(...values.values());
  // Among equally good cells, take the first in the shuffled order so games vary.
  return open.find((cell) => values.get(cell) === top)!;
}

// ---------------------------------------------------------------- Game

function place(state: TicTacToeState, side: 1 | -1, cell: number): TicTacToeState {
  const board = state.board.slice() as TicTacToeCell[];
  board[cell] = side;
  const by = side === 1 ? ('you' as const) : ('cpu' as const);
  const next: TicTacToeState = { ...state, board, plies: state.plies + 1, moves: state.moves + (side === 1 ? 1 : 0), lastMoves: [...state.lastMoves, { cell, by }].slice(-4) };
  const line = tttLineOf(board, side);
  if (line) {
    const won = state.misere ? side === -1 : side === 1;
    return { ...next, over: true, outcome: won ? 'win' : 'loss', endReason: 'line', line };
  }
  if (tttOpenCells(board).length === 0) return { ...next, over: true, outcome: 'draw', endReason: 'full' };
  return next;
}

export const ticTacToeRules: GameRules<TicTacToeConfig, TicTacToeState, TicTacToeAction, TicTacToeResult> = {
  gameId: TIC_TAC_TOE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('misere', 'Misère: three in a row loses', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), misere: readBool(config, 'misere', false) };
  },

  init(seed, config) {
    return { level: config.level, misere: config.misere, seed, board: Array(TTT_CELLS).fill(0) as TicTacToeCell[], moves: 0, plies: 0, lastMoves: [], over: false, elapsedMs: 0 };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.cell) || payload.cell >= TTT_CELLS) return null;
    return { type: 'MOVE', payload: { cell: payload.cell } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over || state.board[action.payload.cell] !== 0) return state;
    const next = place(state, 1, action.payload.cell);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    return place(next, -1, chooseTicTacToeMove(next.board, next.level, next.seed, next.plies, next.misere));
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points = state.outcome === 'win' ? WIN_POINTS + SPEED_BONUS * Math.max(0, 5 - state.moves) : state.outcome === 'draw' ? DRAW_POINTS : 0;
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / TTT_CELLS)),

  achievements: [
    { id: 'ttt_first_win', name: 'Three across', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'ttt_hold_hard', name: 'Stalemate', description: 'Hold the computer to a draw on Hard', earned: (r) => r.outcome === 'draw' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'ttt_misere_win', name: 'Backwards thinker', description: 'Win a misère game', earned: (r) => r.outcome === 'win' && r.misere },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, level: state.level, misere: state.misere }),

  limits: { maxActions: 40, maxDurationMs: () => 15 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over || state.board[action.payload.cell] !== 0) return null;
      return { state: place(state, 1, action.payload.cell), turnOver: true };
    },
    flip: flipTicTacToe,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The game from the other player's side: crosses and rings swap. */
export function flipTicTacToe(state: TicTacToeState): TicTacToeState {
  return {
    ...state,
    board: state.board.map((c) => (c === 0 ? 0 : -c)) as TicTacToeCell[],
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Cells you may mark now (empty once the game is over). */
export function ticTacToePlayerMoves(state: TicTacToeState): number[] {
  return state.over ? [] : tttOpenCells(state.board);
}
