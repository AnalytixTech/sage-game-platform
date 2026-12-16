import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { PEG_BOARDS, PEG_CELLS, PEG_CENTRE, PEG_SYMMETRIES, PEG_WORKED_GAMES, PegBoard, pegHoles, pegJumpBetween, pegJumpsOf, pegOnBoard } from './boards';
import { pegSolve } from './solver';

export const PEG_SOLITAIRE_GAME_ID = 'game_peg_solitaire_001';

export type PegSolitaireLevel = 'easy' | 'medium' | 'hard';
export type PegMove = readonly [number, number];

export interface PegSolitaireConfig {
  level: PegSolitaireLevel;
  board: PegBoard;
  /** The last peg must stop on the marked hole. */
  onMark: boolean;
}

export interface PegHistoryEntry {
  from: number;
  over: number;
  to: number;
  /** A way to finish from the position before this jump, when one was known (hidden in view()). */
  known: PegMove[];
}

export type PegHint = { kind: 'jump'; from: number; to: number } | { kind: 'undo'; count: number; lost: boolean };

export interface PegSolitaireState {
  level: PegSolitaireLevel;
  board: PegBoard;
  onMark: boolean;
  /** 49 grid cells, row by row: -1 not on the board, 0 an empty hole, 1 a peg. */
  cells: number[];
  /** The hole the last peg must stop on, or null when any hole will do. */
  mark: number | null;
  startPegs: number;
  history: PegHistoryEntry[];
  /** A way to finish from here, when one is known (the puzzle's own solution or a solver's; hidden in view()). */
  known: PegMove[];
  hint: PegHint | null;
  hintsUsed: number;
  undos: number;
  score: number;
  /** No jump is left and the puzzle isn't solved: undo or end the game. */
  stuck: boolean;
  completed: boolean;
  /** The player gave up while stuck (or at any time). */
  ended: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
  seed: string;
}

export type PegSolitaireAction =
  | RulesAction<'JUMP', { from: number; to: number }>
  | RulesAction<'UNDO', Record<string, never>>
  | RulesAction<'HINT', Record<string, never>>
  | RulesAction<'END', Record<string, never>>;

export interface PegSolitaireResult {
  board: PegBoard;
  level: PegSolitaireLevel;
  onMark: boolean;
  fullBoard: boolean;
  pegsLeft: number;
  solved: boolean;
  jumps: number;
  hints: number;
  undos: number;
  completedInSeconds: number;
}

export const PEG_JUMP_POINTS = 10;
export const PEG_SOLVE_BONUS = 500;
export const PEG_LEVEL_BONUS: Record<PegSolitaireLevel, number> = { easy: 0, medium: 200, hard: 500 };
export const PEG_HINT_COST = 25;
export const PEG_UNDO_COST = 5;
/** Solver nodes per hint: at most about 25 ms in Node on the full board. */
export const PEG_HINT_BUDGET = 40000;
/** Pegs to start with on the generated levels: [fewest, most]. */
const GENERATED_PEGS: Record<'easy' | 'medium', [number, number]> = { easy: [8, 10], medium: [16, 19] };

export const pegCount = (cells: readonly number[]) => cells.reduce((n, v) => n + (v === 1 ? 1 : 0), 0);

/** Jumps that can be made now. */
export function pegLegalJumps(state: Pick<PegSolitaireState, 'board' | 'cells'>): { from: number; over: number; to: number }[] {
  return pegJumpsOf(state.board).filter((j) => state.cells[j.from] === 1 && state.cells[j.over] === 1 && state.cells[j.to] === 0);
}

/** Holes a peg on `from` can jump to now. */
export const pegTargetsFrom = (state: Pick<PegSolitaireState, 'board' | 'cells'>, from: number) => pegLegalJumps(state).filter((j) => j.from === from).map((j) => j.to);

/** True when the position is a finished puzzle: one peg left, on the mark when there is one. */
export function pegIsSolved(cells: readonly number[], mark: number | null): boolean {
  return pegCount(cells) === 1 && (mark === null || cells[mark] === 1);
}

function emptyBoard(board: PegBoard): number[] {
  return Array.from({ length: PEG_CELLS }, (_, i) => (pegOnBoard(board, i) ? 0 : -1));
}

/** Puzzle from random backward jumps away from one peg on `end`: playing them forwards solves it. */
function generated(board: PegBoard, end: number, pegs: number, seed: string): { cells: number[]; known: PegMove[] } {
  const rng = createRng(seed).fork('peg-solitaire-deal');
  const cells = emptyBoard(board);
  cells[end] = 1;
  const backwards: PegMove[] = [];
  const jumps = pegJumpsOf(board);
  while (pegCount(cells) < pegs) {
    // Undo a jump: a peg on `to` with holes on `over` and `from` goes back to `from` and brings `over` back.
    const open = jumps.filter((j) => cells[j.to] === 1 && cells[j.over] === 0 && cells[j.from] === 0);
    if (!open.length) break;
    const j = open[rng.int(open.length)];
    cells[j.to] = 0;
    cells[j.over] = 1;
    cells[j.from] = 1;
    backwards.push([j.from, j.to]);
  }
  return { cells, known: backwards.reverse() };
}

/** A full board with one hole, from one of the worked games turned by a symmetry. */
function fullBoard(board: PegBoard, onMark: boolean, seed: string): { cells: number[]; mark: number | null; known: PegMove[] } {
  const options = new Map<number, { game: (typeof PEG_WORKED_GAMES)[number]; map: readonly number[] }>();
  for (const game of PEG_WORKED_GAMES) {
    if (game.board !== board || (onMark && !game.toMark)) continue;
    for (const map of PEG_SYMMETRIES) if (!options.has(map[game.start])) options.set(map[game.start], { game, map });
  }
  const starts = [...options.keys()].sort((a, b) => a - b);
  const { game, map } = options.get(starts[createRng(seed).fork('peg-solitaire-start').int(starts.length)])!;
  const cells: number[] = emptyBoard(board).map((v) => (v === 0 ? 1 : -1));
  cells[map[game.start]] = 0;
  return { cells, mark: onMark ? map[game.end] : null, known: game.moves.map(([f, t]) => [map[f], map[t]] as const) };
}

function scoreOf(s: Pick<PegSolitaireState, 'history' | 'hintsUsed' | 'undos' | 'completed' | 'level'>): number {
  const raw = s.history.length * PEG_JUMP_POINTS + (s.completed ? PEG_SOLVE_BONUS + PEG_LEVEL_BONUS[s.level] : 0) - s.hintsUsed * PEG_HINT_COST - s.undos * PEG_UNDO_COST;
  return Math.max(0, raw);
}

function jump(state: PegSolitaireState, from: number, to: number, tMs: number): PegSolitaireState {
  const j = pegJumpBetween(state.board, from, to);
  if (!j || state.cells[from] !== 1 || state.cells[j.over] !== 1 || state.cells[to] !== 0) return state;
  const cells = state.cells.slice();
  cells[from] = 0;
  cells[j.over] = 0;
  cells[to] = 1;
  const onTrack = state.known.length > 0 && state.known[0][0] === from && state.known[0][1] === to;
  const history = [...state.history, { from, over: j.over, to, known: state.known }];
  const completed = pegIsSolved(cells, state.mark);
  const next: PegSolitaireState = { ...state, cells, history, known: onTrack ? state.known.slice(1) : [], hint: null, completed };
  next.stuck = !completed && pegLegalJumps(next).length === 0;
  if (completed) next.completedAtMs = tMs;
  next.score = scoreOf(next);
  return next;
}

function undo(state: PegSolitaireState): PegSolitaireState {
  const last = state.history[state.history.length - 1];
  if (!last) return state;
  const cells = state.cells.slice();
  cells[last.to] = 0;
  cells[last.over] = 1;
  cells[last.from] = 1;
  const next: PegSolitaireState = { ...state, cells, history: state.history.slice(0, -1), known: last.known, hint: null, stuck: false, undos: state.undos + 1 };
  next.score = scoreOf(next);
  return next;
}

/** The next jump of a known way to finish, the solver's way, or how far back to go. */
function hint(state: PegSolitaireState): PegSolitaireState {
  let known = state.known;
  let lost = false;
  if (!known.length) {
    const search = pegSolve(state.board, state.cells, state.mark === null ? null : [state.mark], PEG_HINT_BUDGET);
    if (search.result === 'solved') known = search.path;
    lost = search.result === 'lost';
  }
  let h: PegHint;
  if (known.length) h = { kind: 'jump', from: known[0][0], to: known[0][1] };
  else {
    let back = state.history.length - 1;
    while (back > 0 && !state.history[back].known.length) back--;
    h = { kind: 'undo', count: Math.max(1, state.history.length - back), lost };
  }
  if (!state.history.length && h.kind === 'undo') return state; // nothing to suggest (cannot happen with a known start)
  const next: PegSolitaireState = { ...state, known, hint: h, hintsUsed: state.hintsUsed + 1 };
  next.score = scoreOf(next);
  return next;
}

export const pegSolitaireRules: GameRules<PegSolitaireConfig, PegSolitaireState, PegSolitaireAction, PegSolitaireResult> = {
  gameId: PEG_SOLITAIRE_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'board',
      label: 'Board',
      choices: [
        { value: 'english', label: 'English cross (33 holes)' },
        { value: 'european', label: 'European (37 holes)' },
      ],
    },
    ruleSwitch('onMark', 'Finish on the mark'),
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      board: readEnum(config, 'board', PEG_BOARDS, 'english'),
      onMark: readBool(config, 'onMark', true),
    };
  },

  init(seed, config) {
    let cells: number[];
    let mark: number | null;
    let known: PegMove[];
    if (config.level === 'hard') ({ cells, mark, known } = fullBoard(config.board, config.onMark, seed));
    else {
      const holes = pegHoles(config.board);
      const end = config.onMark ? PEG_CENTRE : holes[createRng(seed).fork('peg-solitaire-end').int(holes.length)];
      const [lo, hi] = GENERATED_PEGS[config.level];
      const pegs = lo + createRng(seed).fork('peg-solitaire-count').int(hi - lo + 1);
      ({ cells, known } = generated(config.board, end, pegs, seed));
      mark = config.onMark ? end : null;
    }
    return {
      level: config.level,
      board: config.board,
      onMark: config.onMark,
      cells,
      mark,
      startPegs: pegCount(cells),
      history: [],
      known,
      hint: null,
      hintsUsed: 0,
      undos: 0,
      score: 0,
      stuck: false,
      completed: false,
      ended: false,
      completedAtMs: null,
      elapsedMs: 0,
      seed,
    };
  },

  parseAction(type, payload) {
    if (type === 'UNDO' || type === 'HINT' || type === 'END') return { type, payload: {} } as PegSolitaireAction;
    if (type !== 'JUMP' || !isRecord(payload)) return null;
    const { from, to } = payload;
    if (!isNonNegativeInt(from) || !isNonNegativeInt(to) || from >= PEG_CELLS || to >= PEG_CELLS || from === to) return null;
    return { type, payload: { from, to } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action, tMs) {
    if (state.completed || state.ended) return state;
    switch (action.type) {
      case 'JUMP':
        return jump(state, action.payload.from, action.payload.to, tMs);
      case 'UNDO':
        return undo(state);
      case 'HINT':
        return state.stuck && !state.history.length ? state : hint(state);
      case 'END':
        return { ...state, ended: true, hint: null, completedAtMs: tMs };
    }
  },

  isOver: (state) => state.completed || state.ended,
  score: (state) => state.score,

  progress(state) {
    if (state.completed) return 1;
    return (state.startPegs - pegCount(state.cells)) / Math.max(1, state.startPegs - 1);
  },

  result: (state) => ({
    board: state.board,
    level: state.level,
    onMark: state.onMark,
    fullBoard: state.level === 'hard',
    pegsLeft: pegCount(state.cells),
    solved: state.completed,
    jumps: state.history.length,
    hints: state.hintsUsed,
    undos: state.undos,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'peg_last_one', name: 'Last peg standing', description: 'Finish a puzzle with a single peg', earned: (r) => r.solved },
    { id: 'peg_clean', name: 'Clean sweep', description: 'Finish a puzzle with no hints and no undos', earned: (r) => r.solved && r.hints === 0 && r.undos === 0 },
    { id: 'peg_full_board', name: 'Full house', description: 'Finish a full board down to one peg', earned: (r) => r.solved && r.fullBoard },
    { id: 'peg_bullseye', name: 'Bullseye', description: 'Finish a full board on the mark', earned: (r) => r.solved && r.fullBoard && r.onMark },
  ],

  // The known ways to finish are the puzzle's answer; the seed would give them away too.
  view: (state) => ({ ...state, known: [], history: state.history.map((h) => ({ ...h, known: [] })), seed: '', elapsedMs: 0 }),
  soloRanked: false,

  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'medium', board: 'european' }, { level: 'hard' }],

  limits: {
    maxActions: 2000,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 60,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },
};
