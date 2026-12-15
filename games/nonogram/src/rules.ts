import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { NonogramPicture, PICTURES_10, PICTURES_15, PICTURES_8 } from './pictures';
import { generatePicture, nonogramClues } from './solver';

export const NONOGRAM_GAME_ID = 'game_nonogram_001';

/**
 * Nonogram: a hidden picture on a grid. The numbers beside each row and above each column give
 * the lengths of its runs of filled cells, in order, with at least one empty cell between runs.
 * Fill the cells (and mark the ones you know are empty) until the picture appears. Every puzzle
 * can be solved line by line without guessing. With "Show mistakes" on, a wrong mark is caught
 * at once and set right, for a penalty; with it off, nothing is checked until the end.
 */

export type NonogramLevel = 'easy' | 'medium' | 'hard';

export interface NonogramConfig {
  level: NonogramLevel;
  /** Catch wrong marks as they are made. On by default. */
  showMistakes: boolean;
}

/** A cell's mark: blank, filled, or marked empty. */
export type NonogramMark = 0 | 1 | 2;
export const BLANK = 0;
export const FILL = 1;
export const CROSS = 2;

/** Per-cell arrays are row-major (index = row * cols + col). */
export interface NonogramState {
  level: NonogramLevel;
  rows: number;
  cols: number;
  showMistakes: boolean;
  rowClues: number[][];
  colClues: number[][];
  /** What the picture shows ('' in view() until it is solved). */
  picture: string;
  /** The picture (all false in view() until it is solved). */
  solution: boolean[];
  marks: NonogramMark[];
  /** Cells set right after a mistake (shown in red). */
  wrong: boolean[];
  /** Cells set by a mistake or a hint, which can't be changed. */
  locked: boolean[];
  /** Cells changed by the latest action. */
  lastCells: number[];
  moves: number;
  mistakes: number;
  hintsUsed: number;
  /** Points lost to mistakes and hints. */
  penalty: number;
  /** Points earned on solving. */
  bonus: number;
  completed: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
}

export type NonogramAction = RulesAction<'MARK', { cells: number[]; mark: NonogramMark }> | RulesAction<'HINT', Record<string, never>>;

export interface NonogramResult {
  solved: boolean;
  level: NonogramLevel;
  showMistakes: boolean;
  picture: string;
  mistakes: number;
  hintsUsed: number;
  moves: number;
  completedInSeconds: number;
}

/** Grid side for each level. */
export const NONOGRAM_SIZES: Record<NonogramLevel, number> = { easy: 8, medium: 10, hard: 15 };
const LIBRARY: Record<NonogramLevel, NonogramPicture[]> = { easy: PICTURES_8, medium: PICTURES_10, hard: PICTURES_15 };
/** Name given to generated pictures. */
export const PATTERN_NAME = 'Pattern';
const CELL_POINTS = 5;
const MISTAKE_PENALTY = 25;
const HINT_PENALTY = 50;
const COMPLETION_BONUS: Record<NonogramLevel, number> = { easy: 200, medium: 500, hard: 1200 };
/** Solving with mistakes hidden earns a quarter more. */
const UNCHECKED_FACTOR = 1.25;

/** Pick the puzzle: two times in three a drawn picture (maybe mirrored), else a generated one. */
export function choosePicture(level: NonogramLevel, seed: string): { name: string; filled: boolean[] } {
  const rng = createRng(seed).fork('nonogram');
  const size = NONOGRAM_SIZES[level];
  const library = LIBRARY[level];
  if (library.length && rng.int(3) < 2) {
    const pic = rng.pick(library);
    const mirror = rng.int(2) === 1;
    const filled = pic.rows.flatMap((line) => (mirror ? line.split('').reverse() : line.split('')).map((ch) => ch === '#'));
    return { name: pic.name, filled };
  }
  return { name: PATTERN_NAME, filled: generatePicture(size, size, 0.55, rng.fork('pattern')) };
}

const isSolved = (s: Pick<NonogramState, 'marks' | 'solution'>) => s.solution.every((f, i) => (s.marks[i] === FILL) === f);

function withCompletion(state: NonogramState, tMs: number): NonogramState {
  if (state.completed || !isSolved(state)) return state;
  const filled = state.solution.filter(Boolean).length;
  const bonus = Math.round((filled * CELL_POINTS + COMPLETION_BONUS[state.level]) * (state.showMistakes ? 1 : UNCHECKED_FACTOR));
  // The rest of the grid is empty: mark it so.
  const marks = state.marks.map((_, i) => (state.solution[i] ? FILL : CROSS)) as NonogramMark[];
  return { ...state, marks, bonus, completed: true, completedAtMs: tMs };
}

export const nonogramRules: GameRules<NonogramConfig, NonogramState, NonogramAction, NonogramResult> = {
  gameId: NONOGRAM_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('showMistakes', 'Show mistakes', true)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), showMistakes: readBool(config, 'showMistakes', true) };
  },

  init(seed, config) {
    const size = NONOGRAM_SIZES[config.level];
    const { name, filled } = choosePicture(config.level, seed);
    const { rowClues, colClues } = nonogramClues(size, size, filled);
    const total = size * size;
    return {
      level: config.level,
      rows: size,
      cols: size,
      showMistakes: config.showMistakes,
      rowClues,
      colClues,
      picture: name,
      solution: filled,
      marks: Array<NonogramMark>(total).fill(BLANK),
      wrong: Array<boolean>(total).fill(false),
      locked: Array<boolean>(total).fill(false),
      lastCells: [],
      moves: 0,
      mistakes: 0,
      hintsUsed: 0,
      penalty: 0,
      bonus: 0,
      completed: false,
      completedAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): NonogramAction | null {
    if (!isRecord(payload)) return null;
    if (type === 'HINT') return { type, payload: {} as Record<string, never> };
    if (type !== 'MARK') return null;
    const { cells, mark } = payload;
    if (mark !== BLANK && mark !== FILL && mark !== CROSS) return null;
    if (!Array.isArray(cells) || !cells.length || cells.length > 64 || !cells.every(isNonNegativeInt)) return null;
    return { type, payload: { cells: cells.slice() as number[], mark } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.completed) return state;
    const total = state.rows * state.cols;

    if (action.type === 'HINT') {
      // Settle the first cell that is wrong or still open, filled cells first.
      let target = state.solution.findIndex((f, i) => f && state.marks[i] !== FILL);
      if (target < 0) target = state.solution.findIndex((f, i) => !f && state.marks[i] === FILL);
      if (target < 0) return state;
      const marks = state.marks.slice();
      const locked = state.locked.slice();
      marks[target] = state.solution[target] ? FILL : CROSS;
      locked[target] = true;
      return withCompletion({ ...state, marks, locked, lastCells: [target], hintsUsed: state.hintsUsed + 1, penalty: state.penalty + HINT_PENALTY }, tMs);
    }

    const { cells, mark } = action.payload;
    if (cells.some((c) => c >= total) || new Set(cells).size !== cells.length) return state;
    // A stroke stays in one row or one column.
    const sameRow = cells.every((c) => Math.floor(c / state.cols) === Math.floor(cells[0] / state.cols));
    const sameCol = cells.every((c) => c % state.cols === cells[0] % state.cols);
    if (!sameRow && !sameCol) return state;

    const marks = state.marks.slice();
    const changed: number[] = [];
    let wrong = state.wrong;
    let locked = state.locked;
    let mistakes = state.mistakes;
    let penalty = state.penalty;
    for (const cell of cells) {
      if (state.locked[cell] || marks[cell] === mark) continue;
      if (state.showMistakes && mark !== BLANK && (mark === FILL) !== state.solution[cell]) {
        // Caught: the cell is set right and the stroke stops here.
        if (wrong === state.wrong) {
          wrong = wrong.slice();
          locked = locked.slice();
        }
        marks[cell] = state.solution[cell] ? FILL : CROSS;
        wrong[cell] = true;
        locked[cell] = true;
        mistakes++;
        penalty += MISTAKE_PENALTY;
        changed.push(cell);
        break;
      }
      marks[cell] = mark;
      changed.push(cell);
    }
    if (!changed.length) return state;
    return withCompletion({ ...state, marks, wrong, locked, mistakes, penalty, lastCells: changed, moves: state.moves + 1 }, tMs);
  },

  isOver: (state) => state.completed,
  score: (state) => Math.max(0, state.bonus - state.penalty),
  progress(state) {
    if (state.completed) return 1;
    const filled = state.solution.filter(Boolean).length;
    const right = state.solution.filter((f, i) => f && state.marks[i] === FILL).length;
    return filled ? Math.min(0.99, right / filled) : 0;
  },

  result: (state) => ({
    solved: state.completed,
    level: state.level,
    showMistakes: state.showMistakes,
    picture: state.picture,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
    moves: state.moves,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'nonogram_solved', name: 'Picture perfect', description: 'Solve a Nonogram', earned: (r) => r.solved },
    { id: 'nonogram_clean', name: 'Steady hand', description: 'Solve a puzzle with no mistakes and no hints', earned: (r) => r.solved && r.mistakes === 0 && r.hintsUsed === 0 },
    { id: 'nonogram_unchecked', name: 'No safety net', description: 'Solve a Medium or Hard puzzle with mistakes hidden', earned: (r) => r.solved && !r.showMistakes && r.level !== 'easy' },
    { id: 'nonogram_large', name: 'Big canvas', description: 'Solve a Hard puzzle', earned: (r) => r.solved && r.level === 'hard' },
  ],

  limits: {
    maxActions: 3000,
    maxDurationMs: () => 2 * 3600 * 1000,
    minActionIntervalMs: 40,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // The picture stays on the server until it is solved.
  view: (state) =>
    state.completed ? { ...state, elapsedMs: 0 } : { ...state, elapsedMs: 0, picture: '', solution: state.solution.map(() => false) },

  soloRanked: false,

  dailyConfigs: [
    { level: 'easy', showMistakes: true },
    { level: 'medium', showMistakes: true },
    { level: 'hard', showMistakes: true },
    { level: 'medium', showMistakes: false },
  ],
};
