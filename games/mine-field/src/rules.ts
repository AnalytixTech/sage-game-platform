import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { floodOpen, mineCounts, mineNeighbours, solveByLogic } from './solver';

export const MINE_FIELD_GAME_ID = 'game_mine_field_001';

/**
 * Mine Field: clear a field of hidden mines.
 *
 * Mines hide under some cells of a grid. Open a cell: a mine ends the game; otherwise the cell
 * shows how many of its eight neighbours hold mines, and a cell with none opens its neighbours
 * too. Flag the cells you know are mines. Opening a numbered cell whose mines are all flagged
 * opens the rest of its neighbours (a "sweep"). Open every safe cell to win. The mines are laid
 * after the first cell is opened, never on it or next to it, so the first click is always safe
 * and opens an area. With "No guessing" on, every board can be cleared by logic alone.
 */

export type MineFieldLevel = 'easy' | 'medium' | 'hard';

export interface MineFieldConfig {
  level: MineFieldLevel;
  /** Boards are made so they can be cleared by logic alone from the first click. Off by default. */
  noGuess: boolean;
}

export interface MineFieldState {
  level: MineFieldLevel;
  rows: number;
  cols: number;
  /** How many mines the field holds. */
  mines: number;
  noGuess: boolean;
  seed: string;
  /** Laid on the first opening; all false before then (and hidden by view() until the game ends). */
  mine: boolean[];
  /** Mines next to each cell (hidden by view() for unopened cells). */
  counts: number[];
  open: boolean[];
  flag: boolean[];
  started: boolean;
  /** The mine that went off, when the game was lost. */
  exploded: number | null;
  /** Cells opened by the latest action, nearest first (for the views' ripple). */
  lastOpened: number[];
  /** Openings, sweeps and flags. */
  moves: number;
  flagsPlaced: number;
  over: boolean;
  outcome?: 'won' | 'lost';
  wonAtMs: number | null;
  elapsedMs: number;
}

export type MineFieldAction =
  | RulesAction<'REVEAL', { cell: number }>
  | RulesAction<'FLAG', { cell: number }>
  | RulesAction<'SWEEP', { cell: number }>;

export interface MineFieldResult {
  won: boolean;
  level: MineFieldLevel;
  opened: number;
  flagsPlaced: number;
  moves: number;
  noGuess: boolean;
  completedInSeconds: number;
}

/** Rows, columns and mines for each level (tall boards suit phones held upright). */
export const MINE_FIELD_LEVELS: Record<MineFieldLevel, { rows: number; cols: number; mines: number }> = {
  easy: { rows: 9, cols: 8, mines: 10 },
  medium: { rows: 14, cols: 10, mines: 22 },
  hard: { rows: 18, cols: 12, mines: 40 },
};
const CELL_POINTS = 10;
const WIN_BONUS: Record<MineFieldLevel, number> = { easy: 500, medium: 1200, hard: 2500 };
/** Boards tried before settling for the one logic opens furthest (practically never needed). */
const NO_GUESS_TRIES = 400;

/** Lay the mines for a first opening at `first`: never on it or next to it. */
export function layMines(rows: number, cols: number, mines: number, first: number, seed: string, noGuess: boolean): boolean[] {
  const total = rows * cols;
  const around = new Set([first, ...mineNeighbours(rows, cols, first)]);
  const keepClear = total - around.size >= mines ? around : new Set([first]);
  const spots = Array.from({ length: total }, (_, c) => c).filter((c) => !keepClear.has(c));
  const rng = createRng(`${seed}|mines|${first}`).fork('mine-field');
  let best: boolean[] | null = null;
  let bestOpened = -1;
  for (let attempt = 0; attempt < (noGuess ? NO_GUESS_TRIES : 1); attempt++) {
    const mine = Array<boolean>(total).fill(false);
    for (const c of rng.shuffle(spots).slice(0, mines)) mine[c] = true;
    if (!noGuess) return mine;
    const solve = solveByLogic(rows, cols, mine, first);
    if (solve.solved) return mine;
    if (solve.opened > bestOpened) {
      best = mine;
      bestOpened = solve.opened;
    }
  }
  return best!;
}

const safeCells = (s: Pick<MineFieldState, 'rows' | 'cols' | 'mines'>) => s.rows * s.cols - s.mines;
const openedCount = (s: Pick<MineFieldState, 'open' | 'mine'>) => s.open.reduce((n, o, i) => n + (o && !s.mine[i] ? 1 : 0), 0);

/** Open cells (with flood), then settle a win or a loss. */
function openCells(state: MineFieldState, cells: number[], tMs: number): MineFieldState {
  const open = state.open.slice();
  const lastOpened: number[] = [];
  let exploded: number | null = null;
  for (const cell of cells) {
    if (open[cell] || state.flag[cell]) continue;
    if (state.mine[cell]) {
      open[cell] = true;
      lastOpened.push(cell);
      if (exploded === null) exploded = cell;
      continue;
    }
    lastOpened.push(...floodOpen(state.rows, state.cols, state.counts, state.mine, open, state.flag, cell));
  }
  if (!lastOpened.length) return state;
  const next: MineFieldState = { ...state, open, lastOpened, moves: state.moves + 1 };
  if (exploded !== null) return { ...next, exploded, over: true, outcome: 'lost' };
  if (openedCount(next) === safeCells(next)) {
    // Every safe cell is open: flag the mines left for the player.
    return { ...next, flag: next.mine.slice(), over: true, outcome: 'won', wonAtMs: tMs };
  }
  return next;
}

export const mineFieldRules: GameRules<MineFieldConfig, MineFieldState, MineFieldAction, MineFieldResult> = {
  gameId: MINE_FIELD_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('noGuess', 'No guessing: boards solvable by logic', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), noGuess: readBool(config, 'noGuess', false) };
  },

  init(seed, config) {
    const { rows, cols, mines } = MINE_FIELD_LEVELS[config.level];
    const total = rows * cols;
    return {
      level: config.level,
      rows,
      cols,
      mines,
      noGuess: config.noGuess,
      seed,
      mine: Array<boolean>(total).fill(false),
      counts: Array<number>(total).fill(0),
      open: Array<boolean>(total).fill(false),
      flag: Array<boolean>(total).fill(false),
      started: false,
      exploded: null,
      lastOpened: [],
      moves: 0,
      flagsPlaced: 0,
      over: false,
      wonAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if ((type !== 'REVEAL' && type !== 'FLAG' && type !== 'SWEEP') || !isRecord(payload) || !isNonNegativeInt(payload.cell)) return null;
    return { type, payload: { cell: payload.cell } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    const cell = action.payload.cell;
    if (cell >= state.rows * state.cols) return state;

    if (action.type === 'FLAG') {
      if (state.open[cell] || !state.started) return state;
      const flag = state.flag.slice();
      flag[cell] = !flag[cell];
      return { ...state, flag, lastOpened: [], moves: state.moves + 1, flagsPlaced: state.flagsPlaced + (flag[cell] ? 1 : 0) };
    }

    // Opening a numbered cell sweeps its neighbours.
    if (action.type === 'SWEEP' || (state.open[cell] && state.counts[cell] > 0)) {
      if (!state.open[cell] || state.mine[cell] || state.counts[cell] === 0) return state;
      const around = mineNeighbours(state.rows, state.cols, cell);
      const flagged = around.filter((n) => state.flag[n]).length;
      if (flagged !== state.counts[cell]) return state;
      return openCells(state, around, tMs);
    }

    if (state.open[cell] || state.flag[cell]) return state;
    if (!state.started) {
      const mine = layMines(state.rows, state.cols, state.mines, cell, state.seed, state.noGuess);
      return openCells({ ...state, mine, counts: mineCounts(state.rows, state.cols, mine), started: true }, [cell], tMs);
    }
    return openCells(state, [cell], tMs);
  },

  isOver: (state) => state.over,
  score: (state) => openedCount(state) * CELL_POINTS + (state.outcome === 'won' ? WIN_BONUS[state.level] : 0),
  progress: (state) => (state.outcome === 'won' ? 1 : Math.min(0.99, openedCount(state) / safeCells(state))),

  result: (state) => ({
    won: state.outcome === 'won',
    level: state.level,
    opened: openedCount(state),
    flagsPlaced: state.flagsPlaced,
    moves: state.moves,
    noGuess: state.noGuess,
    completedInSeconds: Math.floor((state.wonAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'mine_field_clear', name: 'All clear', description: 'Clear a field', earned: (r) => r.won },
    { id: 'mine_field_no_flags', name: 'Light touch', description: 'Clear a field without placing a flag', earned: (r) => r.won && r.flagsPlaced === 0 },
    { id: 'mine_field_hard', name: 'Sapper', description: 'Clear a field on Hard', earned: (r) => r.won && r.level === 'hard' },
    { id: 'mine_field_quick', name: 'Quick feet', description: 'Clear a Medium or Hard field in under two minutes', earned: (r) => r.won && r.level !== 'easy' && r.completedInSeconds < 120 },
  ],

  limits: {
    maxActions: 1500,
    maxDurationMs: () => 2 * 3600 * 1000,
    minActionIntervalMs: 60,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // Where the mines are, and the numbers under closed cells, stay secret until the game ends.
  view: (state) => {
    if (state.over) return { ...state, seed: '', elapsedMs: 0 };
    return {
      ...state,
      seed: '',
      elapsedMs: 0,
      mine: state.mine.map(() => false),
      counts: state.counts.map((n, i) => (state.open[i] ? n : 0)),
    };
  },

  soloRanked: false,

  dailyConfigs: [
    { level: 'easy', noGuess: true },
    { level: 'medium', noGuess: true },
    { level: 'medium', noGuess: false },
    { level: 'hard', noGuess: true },
  ],
};
