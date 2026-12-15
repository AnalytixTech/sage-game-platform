import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, cardRank, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch, shuffledDeck } from '@sagegames/engine';
import {
  FC_CELL,
  FC_COLUMNS,
  FC_FOUNDATION,
  freecellApply,
  freecellAutoSafe,
  freecellFits,
  freecellMoveLimit,
  freecellRunLength,
  FreecellMove,
  FreecellPosition,
  freecellSearchMoves,
  solveFreecell,
} from './solver';

export const FREECELL_GAME_ID = 'game_freecell_001';

/**
 * FreeCell. All 52 cards are dealt face up into eight columns (seven cards in the first four,
 * six in the rest). Build the four foundations up by suit from ace to king. In the columns,
 * build down in alternating colours; any card may go into an empty column or a free cell (one
 * card per cell). Cards move one at a time, but a run may move as one when there is room to
 * shift it card by card: (free cells + 1), doubled for every empty column.
 *
 * Every deal handed out has been won by the solver first. Easy deals are ones the solver wins
 * almost at once; hard deals have three free cells instead of four.
 */

export type FreecellLevel = 'easy' | 'medium' | 'hard';

export interface FreecellConfig {
  level: FreecellLevel;
  /** Build columns down by suit (the older game), instead of in alternating colours. Off by default. */
  sameSuit: boolean;
  /** Send cards nothing could still need up to the foundations by themselves. On by default. */
  autoPlay: boolean;
}

/** A card or run moved, for the views to animate. */
export interface FreecellStep {
  from: number;
  to: number;
  cards: number[];
  /** Sent up by the game itself. */
  auto: boolean;
}

export interface FreecellState {
  level: FreecellLevel;
  sameSuit: boolean;
  autoPlay: boolean;
  seed: string;
  /** Number of free cells: four, or three on hard. */
  cellCount: number;
  /** The free cells; -1 when empty. */
  cells: number[];
  /** Top rank on each foundation (0 when empty): spades, hearts, diamonds, clubs. */
  foundations: number[];
  /** Eight columns, bottom card first. */
  columns: number[][];
  moves: number;
  score: number;
  hintsUsed: number;
  undos: number;
  /** Earlier positions, for undo (blank in views). */
  history: string[];
  hint: FreecellMove | null;
  last: FreecellStep[];
  turn: number;
  /** No legal move is left (undo is still there). */
  stuck: boolean;
  won: boolean;
  over: boolean;
  wonAtMs: number | null;
  elapsedMs: number;
}

export type FreecellAction =
  | RulesAction<'MOVE', { from: number; to: number; count: number }>
  | RulesAction<'UNDO', Record<string, never>>
  | RulesAction<'HINT', Record<string, never>>
  | RulesAction<'FINISH', Record<string, never>>;

export interface FreecellResult {
  won: boolean;
  moves: number;
  seconds: number;
  undos: number;
  hintsUsed: number;
  level: FreecellLevel;
  sameSuit: boolean;
  cellCount: number;
  foundationCards: number;
}

const POINTS = { foundation: 10, hint: -20, win: 500, timeBonus: 600 };
const LEVEL_FACTOR: Record<FreecellLevel, number> = { easy: 1, medium: 1.25, hard: 1.5 };
const LEVEL_CELLS: Record<FreecellLevel, number> = { easy: 4, medium: 4, hard: 3 };
const HISTORY_MAX = 400;
const HINT_BUDGET = 6000;
export const FREECELL_MAX_ACTIONS = 3000;

// ---------------------------------------------------------------- the deal

/** For each level: the solver's budget per shuffle, the most (easy) or fewest (hard) positions the win may take, and the most work in all. */
const DEAL_SEARCH: Record<FreecellLevel, { budget: number; most: number; least: number; total: number }> = {
  easy: { budget: 3000, most: 150, least: 0, total: 60_000 },
  medium: { budget: 20_000, most: Infinity, least: 0, total: 80_000 },
  hard: { budget: 20_000, most: Infinity, least: 400, total: 60_000 },
};

/** Deals a deck into eight columns, row by row. */
export function freecellLayout(deck: number[]): number[][] {
  const columns: number[][] = Array.from({ length: FC_COLUMNS }, () => []);
  deck.forEach((card, i) => columns[i % FC_COLUMNS].push(card));
  return columns;
}

/**
 * The deal for a seed and config: shuffles tried in turn until the solver wins one that suits
 * the level. If the work runs out first, the closest deal it did win is used.
 */
export function freecellDeal(seed: string, config: FreecellConfig): { columns: number[][]; cellCount: number; nodes: number; attempts: number; solved: boolean } {
  const search = DEAL_SEARCH[config.level];
  const cellCount = LEVEL_CELLS[config.level];
  const rng = createRng(seed).fork('freecell-deal');
  let best: { columns: number[][]; nodes: number } | null = null;
  let last: number[][] = [];
  let total = 0;
  const better = (nodes: number, than: number) => (search.least > 0 ? nodes > than : nodes < than);
  for (let attempt = 0; attempt < 500; attempt++) {
    const columns = freecellLayout(shuffledDeck(rng.fork(String(attempt))));
    last = columns;
    const r = solveFreecell({ columns, cells: Array(cellCount).fill(-1), foundations: [0, 0, 0, 0] }, config, search.budget);
    total += r.nodes;
    if (r.solved) {
      if (r.nodes <= search.most && r.nodes >= search.least) return { columns, cellCount, nodes: r.nodes, attempts: attempt + 1, solved: true };
      if (!best || better(r.nodes, best.nodes)) best = { columns, nodes: r.nodes };
    }
    if (best && total >= search.total) return { columns: best.columns, cellCount, nodes: best.nodes, attempts: attempt + 1, solved: true };
  }
  return { columns: best?.columns ?? last, cellCount, nodes: best?.nodes ?? 0, attempts: 500, solved: !!best };
}

// ---------------------------------------------------------------- moves

const suitOf = (c: number) => Math.floor(c / 13);
const isColumn = (p: number) => p >= 0 && p < FC_COLUMNS;
const isFoundation = (p: number) => p >= FC_FOUNDATION && p < FC_FOUNDATION + 4;
const isCell = (s: Pick<FreecellState, 'cellCount'>, p: number) => p >= FC_CELL && p < FC_CELL + s.cellCount;

type Table = Pick<FreecellState, 'cells' | 'foundations' | 'columns' | 'score'>;
const snapshot = (t: Table) => JSON.stringify([t.cells, t.foundations, t.columns, t.score]);
function restore(text: string): Table {
  const [cells, foundations, columns, score] = JSON.parse(text) as [number[], number[], number[][], number];
  return { cells, foundations, columns, score };
}
const copyTable = (t: Table): Table => ({ cells: t.cells.slice(), foundations: t.foundations.slice(), columns: t.columns.map((c) => c.slice()), score: t.score });

type MoveView = Pick<FreecellState, 'cells' | 'foundations' | 'columns' | 'sameSuit' | 'cellCount'>;

/**
 * The cards a move would lift, or null when it isn't legal. Any foundation number sends a card
 * to its own suit's foundation.
 */
export function freecellMoveCards(s: MoveView, from: number, to: number, count: number): number[] | null {
  if (from === to || count < 1) return null;
  let cards: number[];
  if (isColumn(from)) {
    const column = s.columns[from];
    if (count > freecellRunLength(column, s.sameSuit)) return null;
    cards = column.slice(column.length - count);
  } else if (isCell(s, from)) {
    if (count !== 1 || s.cells[from - FC_CELL] < 0) return null;
    cards = [s.cells[from - FC_CELL]];
  } else return null;
  const head = cards[0];
  if (isFoundation(to)) {
    if (cards.length !== 1) return null;
    return s.foundations[suitOf(head)] === cardRank(head) - 1 ? cards : null;
  }
  if (isCell(s, to)) return cards.length === 1 && s.cells[to - FC_CELL] < 0 ? cards : null;
  if (!isColumn(to)) return null;
  const dest = s.columns[to];
  if (cards.length > freecellMoveLimit(s, dest.length === 0)) return null;
  if (!dest.length) return cards;
  return freecellFits(head, dest[dest.length - 1], s.sameSuit) ? cards : null;
}

/** Every legal move now (runs of each length, to each cell and column, and up). */
export function freecellMoves(s: MoveView): FreecellMove[] {
  const out: FreecellMove[] = [];
  const sources: Array<[number, number]> = [];
  for (let col = 0; col < FC_COLUMNS; col++) for (let n = 1; n <= freecellRunLength(s.columns[col], s.sameSuit); n++) sources.push([col, n]);
  for (let i = 0; i < s.cellCount; i++) if (s.cells[i] >= 0) sources.push([FC_CELL + i, 1]);
  for (const [from, count] of sources) {
    for (let to = 0; to < FC_CELL + s.cellCount; to++) if (freecellMoveCards(s, from, to, count)) out.push({ from, to, count });
    if (count === 1 && freecellMoveCards(s, from, FC_FOUNDATION, 1)) out.push({ from, to: FC_FOUNDATION, count });
  }
  return out;
}

/** A move that changes something: not a whole column into another empty one, nor a card from one cell to another. */
function useful(s: Pick<FreecellState, 'columns'>, m: FreecellMove): boolean {
  if (isColumn(m.from) && isColumn(m.to) && s.columns[m.to].length === 0 && m.count === s.columns[m.from].length) return false;
  if (m.from >= FC_CELL && m.from < FC_FOUNDATION && m.to >= FC_CELL && m.to < FC_FOUNDATION) return false;
  return true;
}

/** Every column runs down from high to low: everything can go up by itself. */
export function freecellCanFinish(s: Pick<FreecellState, 'won' | 'columns'>): boolean {
  return !s.won && s.columns.every((col) => col.every((card, i) => i === 0 || cardRank(card) < cardRank(col[i - 1])));
}

/** The table as the solver sees it (shares the arrays). */
const position = (s: Table): FreecellPosition => ({ columns: s.columns, cells: s.cells, foundations: s.foundations });

/**
 * A move worth making: the solver's first move from here when it finds a win, otherwise the
 * first of the moves it would try (a card up, a run onto a card, a card out of a cell…).
 * Null when nothing is left.
 */
export function freecellHint(s: FreecellState): FreecellMove | null {
  if (s.over) return null;
  const solved = solveFreecell(position(s), s, HINT_BUDGET);
  if (solved.solved && solved.moves.length) {
    const m = solved.moves[0];
    if (freecellMoveCards(s, m.from, m.to, m.count)) return m;
  }
  const moves = freecellSearchMoves(position(copyTable(s)), s).filter((m) => freecellMoveCards(s, m.from, m.to, m.count) && useful(s, m));
  return moves[0] ?? null;
}

function applyMove(t: Table, from: number, to: number, count: number, auto: boolean): FreecellStep {
  const cards = freecellApply(position(t), { from, to, count });
  let dest = to;
  if (isFoundation(to)) {
    dest = FC_FOUNDATION + suitOf(cards[0]);
    t.score += POINTS.foundation;
  }
  return { from, to: dest, cards, auto };
}

/** Sends the safe cards up (changes t), adding their steps. */
function sendSafe(t: Table, rules: { sameSuit: boolean }, steps: FreecellStep[]) {
  for (const m of freecellAutoSafe(position(copyTable(t)), rules)) steps.push(applyMove(t, m.from, m.to, 1, true));
}

function settle(prev: FreecellState, t: Table, steps: FreecellStep[], tMs: number): FreecellState {
  if (prev.autoPlay) sendSafe(t, prev, steps);
  const won = t.foundations.every((f) => f === 13);
  let score = t.score;
  if (won) score = Math.round((score + POINTS.win + Math.max(0, POINTS.timeBonus - Math.floor(tMs / 1000))) * LEVEL_FACTOR[prev.level]);
  const next: FreecellState = {
    ...prev,
    ...t,
    score,
    history: [...prev.history, snapshot(prev)].slice(-HISTORY_MAX),
    moves: prev.moves + 1,
    hint: null,
    last: steps,
    turn: prev.turn + 1,
    won,
    over: won,
    wonAtMs: won ? tMs : null,
    stuck: false,
  };
  next.stuck = !won && !freecellMoves(next).some((m) => useful(next, m));
  return next;
}

export const freecellRules: GameRules<FreecellConfig, FreecellState, FreecellAction, FreecellResult> = {
  gameId: FREECELL_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('sameSuit', 'Build by suit', false), ruleSwitch('autoPlay', 'Send safe cards up by themselves')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      sameSuit: readBool(config, 'sameSuit', false),
      autoPlay: readBool(config, 'autoPlay', true),
    };
  },

  init(seed, config) {
    const deal = freecellDeal(seed, config);
    const state: FreecellState = {
      level: config.level,
      sameSuit: config.sameSuit,
      autoPlay: config.autoPlay,
      seed,
      cellCount: deal.cellCount,
      cells: Array(deal.cellCount).fill(-1),
      foundations: [0, 0, 0, 0],
      columns: deal.columns,
      moves: 0,
      score: 0,
      hintsUsed: 0,
      undos: 0,
      history: [],
      hint: null,
      last: [],
      turn: 0,
      stuck: false,
      won: false,
      over: false,
      wonAtMs: null,
      elapsedMs: 0,
    };
    // Aces dealt on top go straight up, as they would after any move.
    if (config.autoPlay) {
      const steps: FreecellStep[] = [];
      sendSafe(state, config, steps);
    }
    return state;
  },

  parseAction(type, payload) {
    if (type === 'UNDO' || type === 'HINT' || type === 'FINISH') {
      if (payload !== undefined && payload !== null && !isRecord(payload)) return null;
      return { type, payload: {} } as FreecellAction;
    }
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const { from, to } = payload;
    const count = payload.count ?? 1;
    if (!isNonNegativeInt(from) || !isNonNegativeInt(to) || !isNonNegativeInt(count)) return null;
    if (from >= FC_FOUNDATION + 4 || to >= FC_FOUNDATION + 4 || count < 1 || count > 13) return null;
    return { type: 'MOVE', payload: { from, to, count } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    switch (action.type) {
      case 'MOVE': {
        const { from, to, count } = action.payload;
        if (!freecellMoveCards(state, from, to, count)) return state;
        const t = copyTable(state);
        return settle(state, t, [applyMove(t, from, to, count, false)], tMs);
      }
      case 'FINISH': {
        if (!freecellCanFinish(state)) return state;
        const t = copyTable(state);
        const steps: FreecellStep[] = [];
        const view = () => ({ ...t, sameSuit: state.sameSuit, cellCount: state.cellCount });
        for (let again = true; again; ) {
          again = false;
          for (const from of [...t.cells.map((_, i) => FC_CELL + i), ...t.columns.map((_, i) => i)]) {
            if (freecellMoveCards(view(), from, FC_FOUNDATION, 1)) {
              steps.push(applyMove(t, from, FC_FOUNDATION, 1, true));
              again = true;
            }
          }
        }
        if (!steps.length) return state;
        return settle(state, t, steps, tMs);
      }
      case 'UNDO': {
        if (!state.history.length) return state;
        const t = restore(state.history[state.history.length - 1]);
        return { ...state, ...t, history: state.history.slice(0, -1), moves: state.moves + 1, undos: state.undos + 1, hint: null, last: [], turn: state.turn + 1, stuck: false };
      }
      case 'HINT': {
        const hint = freecellHint(state);
        if (!hint) return state;
        return { ...state, hint, hintsUsed: state.hintsUsed + 1, score: state.score + POINTS.hint };
      }
    }
  },

  isOver: (state) => state.over,
  score: (state) => Math.max(0, state.score),
  progress: (state) => state.foundations.reduce((a, b) => a + b, 0) / 52,

  achievements: [
    { id: 'freecell_win', name: 'Every card home', description: 'Win a game of FreeCell', earned: (r) => r.won },
    { id: 'freecell_clean', name: 'Straight through', description: 'Win without undo or hints', earned: (r) => r.won && r.undos === 0 && r.hintsUsed === 0 },
    { id: 'freecell_three', name: 'Short a cell', description: 'Win a hard deal with three free cells', earned: (r) => r.won && r.cellCount === 3 },
    { id: 'freecell_suits', name: 'Suit by suit', description: 'Win building by suit', earned: (r) => r.won && r.sameSuit },
  ],

  result: (state) => ({
    won: state.won,
    moves: state.moves,
    seconds: Math.floor((state.wonAtMs ?? state.elapsedMs) / 1000),
    undos: state.undos,
    hintsUsed: state.hintsUsed,
    level: state.level,
    sameSuit: state.sameSuit,
    cellCount: state.cellCount,
    foundationCards: state.foundations.reduce((a, b) => a + b, 0),
  }),

  limits: {
    maxActions: FREECELL_MAX_ACTIONS,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 80,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  dailyConfigs: [{ level: 'medium' }, { level: 'hard' }, { level: 'easy' }, { level: 'medium', sameSuit: true }],

  // Every card is face up, but the seed (which fixes the deal) and the undo positions stay hidden.
  soloRanked: false,
  view: (state) => ({ ...state, seed: '', elapsedMs: 0, history: state.history.map(() => '') }),
};
