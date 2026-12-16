import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { generateKakuro, KakuroRun, KakuroShape, runIndex } from './puzzle';

export const KAKURO_GAME_ID = 'game_kakuro_001';

/**
 * Kakuro: a cross-sum puzzle. Dark squares carry clues; each run of white cells to the right of
 * a clue (across) or below it (down) holds different digits 1 to 9 that add up to the clue.
 * Every puzzle has exactly one answer. With "Highlight sum combinations" on, the view lists the
 * sets of digits that can make the selected cell's runs.
 */

export type KakuroLevel = 'easy' | 'medium' | 'hard';

export interface KakuroConfig {
  level: KakuroLevel;
  /** Show which sets of digits can make the selected runs. On by default. */
  showCombos: boolean;
}

/** Per-cell arrays are row-major (index = row * cols + col). */
export interface KakuroState {
  level: KakuroLevel;
  rows: number;
  cols: number;
  showCombos: boolean;
  white: boolean[];
  /** The runs and their sums (the clues). */
  runs: KakuroRun[];
  /** For each cell, its across run and its down run (-1 for none). */
  acrossRun: number[];
  downRun: number[];
  /** The answer (all zeros in view() until the puzzle is solved). */
  solution: number[];
  values: number[];
  /** Pencil marks as bitmasks (bit d set = note d). */
  notes: number[];
  /** Entries that are not the answer. */
  wrong: boolean[];
  credited: boolean[];
  /** The cell changed by the latest action, or -1. */
  lastCell: number;
  moves: number;
  mistakes: number;
  hintsUsed: number;
  score: number;
  completed: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
}

export type KakuroAction =
  | RulesAction<'ENTER', { cell: number; value: number }>
  | RulesAction<'NOTE', { cell: number; value: number }>
  | RulesAction<'ERASE', { cell: number }>
  | RulesAction<'HINT', { cell?: number }>;

export interface KakuroResult {
  solved: boolean;
  level: KakuroLevel;
  showCombos: boolean;
  cells: number;
  mistakes: number;
  hintsUsed: number;
  moves: number;
  completedInSeconds: number;
}

/** Grid and generator settings for each level (the grid includes the top row and left column of clues). */
export const KAKURO_SHAPES: Record<KakuroLevel, KakuroShape> = {
  easy: { rows: 6, cols: 6, darkShare: 0.2, maxRun: 5, polish: 6 },
  medium: { rows: 8, cols: 8, darkShare: 0.28, maxRun: 7, polish: 3 },
  hard: { rows: 10, cols: 10, darkShare: 0.3, maxRun: 7, polish: 1 },
};
const CELL_POINTS = 15;
const MISTAKE_PENALTY = 30;
const HINT_PENALTY = 60;
const COMPLETION_BONUS: Record<KakuroLevel, number> = { easy: 300, medium: 700, hard: 1200 };
/** Solving without the combination lists earns a quarter more. */
const UNAIDED_FACTOR = 1.25;

const isSolved = (s: Pick<KakuroState, 'values' | 'solution' | 'white'>) => s.values.every((v, i) => !s.white[i] || v === s.solution[i]);

function withCompletion(state: KakuroState, tMs: number): KakuroState {
  if (state.completed || !isSolved(state)) return state;
  const bonus = Math.round(COMPLETION_BONUS[state.level] * (state.showCombos ? 1 : UNAIDED_FACTOR));
  return { ...state, completed: true, completedAtMs: tMs, score: state.score + bonus };
}

/** Cells that share a run with `cell` (itself included). */
function runMates(state: Pick<KakuroState, 'runs' | 'acrossRun' | 'downRun'>, cell: number): number[] {
  const out: number[] = [];
  for (const k of [state.acrossRun[cell], state.downRun[cell]]) if (k >= 0) out.push(...state.runs[k].cells);
  return out;
}

export const kakuroRules: GameRules<KakuroConfig, KakuroState, KakuroAction, KakuroResult> = {
  gameId: KAKURO_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('showCombos', 'Highlight sum combinations', true)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return { level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'), showCombos: readBool(config, 'showCombos', true) };
  },

  init(seed, config) {
    const shape = KAKURO_SHAPES[config.level];
    const puzzle = generateKakuro(shape, createRng(seed).fork('kakuro'));
    const total = puzzle.rows * puzzle.cols;
    const { across, down } = runIndex(total, puzzle.runs);
    return {
      level: config.level,
      rows: puzzle.rows,
      cols: puzzle.cols,
      showCombos: config.showCombos,
      white: puzzle.white,
      runs: puzzle.runs,
      acrossRun: across,
      downRun: down,
      solution: puzzle.solution,
      values: Array<number>(total).fill(0),
      notes: Array<number>(total).fill(0),
      wrong: Array<boolean>(total).fill(false),
      credited: Array<boolean>(total).fill(false),
      lastCell: -1,
      moves: 0,
      mistakes: 0,
      hintsUsed: 0,
      score: 0,
      completed: false,
      completedAtMs: null,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (!isRecord(payload)) return null;
    const { cell, value } = payload;
    switch (type) {
      case 'ENTER':
      case 'NOTE':
        if (!isNonNegativeInt(cell) || !isNonNegativeInt(value)) return null;
        return { type, payload: { cell, value } };
      case 'ERASE':
        if (!isNonNegativeInt(cell)) return null;
        return { type, payload: { cell } };
      case 'HINT':
        if (cell !== undefined && !isNonNegativeInt(cell)) return null;
        return { type, payload: cell === undefined ? {} : { cell } };
      default:
        return null;
    }
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.completed) return state;
    const total = state.values.length;
    switch (action.type) {
      case 'ENTER': {
        const { cell, value } = action.payload;
        if (cell >= total || !state.white[cell] || value > 9 || value === state.values[cell]) return state;
        const values = state.values.slice();
        const notes = state.notes.slice();
        const wrong = state.wrong.slice();
        values[cell] = value;
        notes[cell] = 0;
        wrong[cell] = false;
        if (value === 0) return { ...state, values, notes, wrong, lastCell: cell };
        const next: KakuroState = { ...state, values, notes, wrong, lastCell: cell, moves: state.moves + 1 };
        if (value === state.solution[cell]) {
          // A right digit can't appear again in its runs: clear that pencil mark there.
          for (const mate of runMates(state, cell)) notes[mate] &= ~(1 << value);
          if (!state.credited[cell]) {
            const credited = state.credited.slice();
            credited[cell] = true;
            next.credited = credited;
            next.score = state.score + CELL_POINTS;
          }
        } else {
          wrong[cell] = true;
          next.mistakes = state.mistakes + 1;
          next.score = state.score - MISTAKE_PENALTY;
        }
        return withCompletion(next, tMs);
      }

      case 'NOTE': {
        const { cell, value } = action.payload;
        if (cell >= total || !state.white[cell] || value < 1 || value > 9 || state.values[cell] !== 0) return state;
        const notes = state.notes.slice();
        notes[cell] ^= 1 << value;
        return { ...state, notes, lastCell: cell };
      }

      case 'ERASE': {
        const { cell } = action.payload;
        if (cell >= total || !state.white[cell] || (state.values[cell] === 0 && state.notes[cell] === 0)) return state;
        const values = state.values.slice();
        const notes = state.notes.slice();
        const wrong = state.wrong.slice();
        values[cell] = 0;
        notes[cell] = 0;
        wrong[cell] = false;
        return { ...state, values, notes, wrong, lastCell: cell };
      }

      case 'HINT': {
        const needsHint = (i: number) => state.white[i] && state.values[i] !== state.solution[i];
        const asked = action.payload.cell;
        let target = asked !== undefined && asked < total && needsHint(asked) ? asked : -1;
        if (target === -1) target = state.values.findIndex((_, i) => needsHint(i));
        if (target === -1) return state;
        const values = state.values.slice();
        const notes = state.notes.slice();
        const wrong = state.wrong.slice();
        const credited = state.credited.slice();
        values[target] = state.solution[target];
        notes[target] = 0;
        wrong[target] = false;
        credited[target] = true;
        return withCompletion(
          { ...state, values, notes, wrong, credited, lastCell: target, hintsUsed: state.hintsUsed + 1, score: state.score - HINT_PENALTY },
          tMs
        );
      }
    }
  },

  isOver: (state) => state.completed,
  score: (state) => Math.max(0, state.score),
  progress(state) {
    if (state.completed) return 1;
    let open = 0;
    let right = 0;
    state.white.forEach((w, i) => {
      if (!w) return;
      open++;
      if (state.values[i] && state.values[i] === state.solution[i]) right++;
    });
    return open ? right / open : 1;
  },

  result: (state) => ({
    solved: state.completed,
    level: state.level,
    showCombos: state.showCombos,
    cells: state.white.filter(Boolean).length,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
    moves: state.moves,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'kakuro_solved', name: 'Cross sums', description: 'Solve a Kakuro puzzle', earned: (r) => r.solved },
    { id: 'kakuro_clean', name: 'Every sum right', description: 'Solve a puzzle with no mistakes and no hints', earned: (r) => r.solved && r.mistakes === 0 && r.hintsUsed === 0 },
    { id: 'kakuro_unaided', name: 'Mental arithmetic', description: 'Solve a Medium or Hard puzzle with the combinations hidden', earned: (r) => r.solved && !r.showCombos && r.level !== 'easy' },
    { id: 'kakuro_quick', name: 'Fast adder', description: 'Solve a Hard puzzle in under eight minutes', earned: (r) => r.solved && r.level === 'hard' && r.completedInSeconds < 480 },
  ],

  limits: {
    maxActions: 3000,
    maxDurationMs: () => 2 * 3600 * 1000,
    minActionIntervalMs: 80,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },

  // The answer stays on the server until the puzzle is solved.
  view: (state) => ({ ...state, elapsedMs: 0, solution: state.completed ? state.solution : state.solution.map(() => 0) }),

  soloRanked: false,

  dailyConfigs: [
    { level: 'easy', showCombos: true },
    { level: 'medium', showCombos: true },
    { level: 'hard', showCombos: true },
    { level: 'medium', showCombos: false },
  ],
};
