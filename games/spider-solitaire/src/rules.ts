import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, cardRank, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { SPIDER_FOUR_SUIT_DEALS } from './deals';
import {
  SPIDER_COLUMNS,
  SPIDER_RUNS,
  spiderCandidates,
  spiderCanDeal,
  spiderDeal,
  spiderDeck,
  spiderFlip,
  spiderLayout,
  SpiderMove,
  SpiderPosition,
  spiderRunLength,
  spiderTakeRun,
  solveSpider,
} from './solver';

export const SPIDER_SOLITAIRE_GAME_ID = 'game_spider_solitaire_001';

/**
 * Spider Solitaire, with two packs. 54 cards are dealt into ten columns (six in the first four,
 * five in the rest), only the top card of each face up; the other 50 wait in the stock, dealt
 * ten at a time, one onto every column. Build down in the columns, any suit on any suit; a run
 * of one suit moves as one. A whole run of one suit from king down to ace leaves the table, and
 * clearing all eight runs wins. Any card or run may go into an empty column.
 *
 * The level sets the suits: one (easy), two (medium) or four (hard). Easy and medium deals have
 * been won by a solver that sees every card before they are handed out. Hard deals come from a
 * list of four-suit deals the solver won with a bigger search, each one given its own suits and
 * column order so it looks new.
 */

export type SpiderSolitaireLevel = 'easy' | 'medium' | 'hard';

/** Pile numbers in actions: the ten columns, then the stock, then the eight places for finished runs. */
export const SPIDER_STOCK = 10;
export const SPIDER_DONE = 11;

export interface SpiderSolitaireConfig {
  level: SpiderSolitaireLevel;
  /** The stock can't be dealt while a column is empty. On by default. */
  noEmptyDeal: boolean;
}

/** Something that moved, for the views to animate. */
export interface SpiderStep {
  from: number;
  to: number;
  cards: number[];
  /** A card turned face up in `from` once the cards left (-1 for none). */
  flipped: number;
  /** Done by the game itself (a finished run leaving the table). */
  auto: boolean;
}

export type SpiderHint = { from: number; to: number; count: number } | { deal: true };

export interface SpiderSolitaireState {
  level: SpiderSolitaireLevel;
  noEmptyDeal: boolean;
  seed: string;
  /** Suits in play: 1, 2 or 4. */
  suits: 1 | 2 | 4;
  /** Face down; hidden (-1) in views. Each deal takes the last ten. */
  stock: number[];
  /** Face-down cards in each column, top last. Hidden (-1) in views. */
  down: number[][];
  /** Face-up cards in each column, top last. */
  up: number[][];
  /** The king of each finished run, in the order they left. */
  done: number[];
  /** Moves, deals and undos. */
  moves: number;
  score: number;
  hintsUsed: number;
  undos: number;
  /** Earlier positions, for undo (blank in views). */
  history: string[];
  hint: SpiderHint | null;
  last: SpiderStep[];
  turn: number;
  /** No legal move is left and the stock can't be dealt (undo is still there). */
  stuck: boolean;
  won: boolean;
  over: boolean;
  wonAtMs: number | null;
  elapsedMs: number;
}

export type SpiderSolitaireAction =
  | RulesAction<'MOVE', { from: number; to: number; count: number }>
  | RulesAction<'DEAL', Record<string, never>>
  | RulesAction<'UNDO', Record<string, never>>
  | RulesAction<'HINT', Record<string, never>>;

export interface SpiderSolitaireResult {
  won: boolean;
  moves: number;
  seconds: number;
  undos: number;
  hintsUsed: number;
  level: SpiderSolitaireLevel;
  suits: number;
  runs: number;
}

const POINTS = { start: 500, move: -1, run: 100, hint: -10, timeBonus: 900 };
const LEVEL_FACTOR: Record<SpiderSolitaireLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const LEVEL_SUITS: Record<SpiderSolitaireLevel, 1 | 2 | 4> = { easy: 1, medium: 2, hard: 4 };
const HISTORY_MAX = 400;
export const SPIDER_MAX_ACTIONS = 4000;

// ---------------------------------------------------------------- the deal

/** The solver's budget for one shuffle: most winnable one- and two-suit deals take it a few hundred positions. */
const DEAL_BUDGET = 2500;

/** A hard deal from the list: the listed shuffle, with its suits and columns moved round by the seed. */
export function spiderHardDeal(index: number, rng: ReturnType<typeof createRng>): SpiderPosition {
  const base = spiderLayout(createRng(`spider-four-${SPIDER_FOUR_SUIT_DEALS[index % SPIDER_FOUR_SUIT_DEALS.length]}`).shuffle(spiderDeck(4)));
  return spiderShuffleLook(base, rng);
}

/**
 * The same deal under other suits and with its columns in another order (within the first four,
 * and within the other six). It plays exactly as the original, so it can be won the same way.
 */
export function spiderShuffleLook(p: SpiderPosition, rng: ReturnType<typeof createRng>): SpiderPosition {
  return spiderRelabel(p, rng.shuffle([0, 1, 2, 3]), [...rng.shuffle([0, 1, 2, 3]), ...rng.shuffle([4, 5, 6, 7, 8, 9])]);
}

/** The deal with suit s shown as suits[s], and column c moved to order[c] (the stock follows its columns). */
export function spiderRelabel(p: SpiderPosition, suits: readonly number[], order: readonly number[]): SpiderPosition {
  const recolour = (c: number) => suits[Math.floor(c / 13)] * 13 + (c % 13);
  const down: number[][] = Array.from({ length: SPIDER_COLUMNS }, () => []);
  const up: number[][] = Array.from({ length: SPIDER_COLUMNS }, () => []);
  for (let col = 0; col < SPIDER_COLUMNS; col++) {
    down[order[col]] = p.down[col].map(recolour);
    up[order[col]] = p.up[col].map(recolour);
  }
  // Deal j puts stock[n - 1 - 10j - col] on column col; keep each card going to its column.
  const n = p.stock.length;
  const stock = p.stock.slice();
  for (let j = 0; j * SPIDER_COLUMNS < n; j++) {
    for (let col = 0; col < SPIDER_COLUMNS; col++) {
      const from = n - 1 - j * SPIDER_COLUMNS - col;
      const to = n - 1 - j * SPIDER_COLUMNS - order[col];
      if (from >= 0 && to >= 0) stock[to] = recolour(p.stock[from]);
    }
  }
  return { down, up, stock, done: p.done };
}

/**
 * The deal for a seed and config. Easy and medium: shuffles tried in turn until the solver wins
 * one. Hard: a deal from the list of four-suit deals the solver has won.
 */
export function spiderSolitaireDeal(seed: string, config: SpiderSolitaireConfig): { deal: SpiderPosition; suits: 1 | 2 | 4; attempts: number; nodes: number; solved: boolean } {
  const suits = LEVEL_SUITS[config.level];
  const rng = createRng(seed).fork('spider-deal');
  if (suits === 4) return { deal: spiderHardDeal(rng.int(SPIDER_FOUR_SUIT_DEALS.length), rng.fork('look')), suits, attempts: 1, nodes: 0, solved: true };
  let last: SpiderPosition | null = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    const deal = spiderLayout(rng.fork(String(attempt)).shuffle(spiderDeck(suits)));
    last = deal;
    const r = solveSpider(deal, { noEmptyDeal: config.noEmptyDeal, budget: DEAL_BUDGET });
    if (r.solved) return { deal, suits, attempts: attempt + 1, nodes: r.nodes, solved: true };
  }
  return { deal: last!, suits, attempts: 200, nodes: 0, solved: false };
}

// ---------------------------------------------------------------- moves

const isColumn = (p: number) => p >= 0 && p < SPIDER_COLUMNS;

type Table = Pick<SpiderSolitaireState, 'stock' | 'down' | 'up' | 'done' | 'score'>;
const snapshot = (t: Table) => JSON.stringify([t.stock, t.down, t.up, t.done, t.score]);
function restore(text: string): Table {
  const [stock, down, up, done, score] = JSON.parse(text) as [number[], number[][], number[][], number[], number];
  return { stock, down, up, done, score };
}
const copyTable = (t: Table): Table => ({ stock: t.stock.slice(), down: t.down.map((c) => c.slice()), up: t.up.map((c) => c.slice()), done: t.done.slice(), score: t.score });
/** The table as the solver sees it (shares the arrays). */
const position = (t: Table): SpiderPosition => ({ down: t.down, up: t.up, stock: t.stock, done: t.done.length });
/** A key for the cards on the table, without the score (for telling positions apart). */
const tableKey = (t: Pick<Table, 'stock' | 'down' | 'up'>) => JSON.stringify([t.stock.length, t.down.map((d) => d.length), t.up]);

/** The cards a move would lift, or null when it isn't legal. */
export function spiderMoveCards(s: Pick<SpiderSolitaireState, 'up' | 'down'>, from: number, to: number, count: number): number[] | null {
  if (from === to || count < 1 || !isColumn(from) || !isColumn(to)) return null;
  const up = s.up[from];
  if (count > spiderRunLength(up)) return null;
  const cards = up.slice(up.length - count);
  const dest = s.up[to];
  if (!dest.length) return s.down[to].length === 0 ? cards : null;
  return cardRank(dest[dest.length - 1]) === cardRank(cards[0]) + 1 ? cards : null;
}

/** Every legal move of a run (or part of one) now. */
export function spiderMoves(s: Pick<SpiderSolitaireState, 'up' | 'down'>): Array<{ from: number; to: number; count: number }> {
  const out: Array<{ from: number; to: number; count: number }> = [];
  for (let from = 0; from < SPIDER_COLUMNS; from++) {
    for (let count = 1; count <= spiderRunLength(s.up[from]); count++) {
      for (let to = 0; to < SPIDER_COLUMNS; to++) if (spiderMoveCards(s, from, to, count)) out.push({ from, to, count });
    }
  }
  return out;
}

/** True when the stock can be dealt now. */
export const spiderSolitaireCanDeal = (s: Pick<SpiderSolitaireState, 'stock' | 'up' | 'noEmptyDeal' | 'over'>) => !s.over && spiderCanDeal(s, s.noEmptyDeal);

/**
 * A move worth trying, judged only from cards in sight: a run that finishes a suit, turns a card
 * over or joins its own suit, then a deal. Moves that would only undo an earlier one are skipped.
 */
export function spiderSolitaireHint(s: SpiderSolitaireState): SpiderHint | null {
  if (s.over) return null;
  const recent = new Set(s.history.slice(-60).map((h) => tableKey(restore(h))));
  recent.add(tableKey(s));
  // The solver's own list of moves worth trying reads only what is in sight: face-up cards and counts.
  const sight: SpiderPosition = { down: s.down.map((d) => d.map(() => -1)), up: s.up, stock: s.stock.map(() => -1), done: s.done.length };
  for (const m of spiderCandidates(sight, { noEmptyDeal: s.noEmptyDeal, budget: 0 })) {
    if ('deal' in m) return m;
    const t = copyTable(s);
    t.up[m.to].push(...t.up[m.from].splice(t.up[m.from].length - m.count));
    if (!t.up[m.from].length && t.down[m.from].length) return m; // turns a card over: always new
    if (!recent.has(tableKey(t))) return m;
  }
  const any = spiderMoves(s).find((m) => !(s.up[m.from].length === m.count && s.down[m.from].length === 0 && s.up[m.to].length === 0));
  return any ?? null;
}

/** Takes off a finished run and turns over the card under it, adding the step. */
function finishRun(t: Table, col: number, steps: SpiderStep[]) {
  const p = { up: t.up, done: t.done.length };
  const before = t.up[col].slice(t.up[col].length - 13);
  const king = spiderTakeRun(p, col);
  if (king < 0) return;
  t.done.push(king);
  t.score += POINTS.run;
  steps.push({ from: col, to: SPIDER_DONE + t.done.length - 1, cards: before, flipped: spiderFlip(t, col), auto: true });
}

function settle(prev: SpiderSolitaireState, t: Table, steps: SpiderStep[], cols: number[], tMs: number): SpiderSolitaireState {
  for (const col of cols) finishRun(t, col, steps);
  t.score += POINTS.move;
  const won = t.done.length === SPIDER_RUNS;
  let score = t.score;
  if (won) score = Math.round((score + Math.max(0, POINTS.timeBonus - Math.floor(tMs / 1000))) * LEVEL_FACTOR[prev.level]);
  const next: SpiderSolitaireState = {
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
  next.stuck = !won && !spiderCanDeal(next, next.noEmptyDeal) && spiderMoves(next).every((m) => next.up[m.from].length === m.count && next.down[m.from].length === 0 && next.up[m.to].length === 0);
  return next;
}

export const spiderSolitaireRules: GameRules<SpiderSolitaireConfig, SpiderSolitaireState, SpiderSolitaireAction, SpiderSolitaireResult> = {
  gameId: SPIDER_SOLITAIRE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('noEmptyDeal', 'Deal only when no column is empty')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      noEmptyDeal: readBool(config, 'noEmptyDeal', true),
    };
  },

  init(seed, config) {
    const { deal, suits } = spiderSolitaireDeal(seed, config);
    return {
      level: config.level,
      noEmptyDeal: config.noEmptyDeal,
      seed,
      suits,
      stock: deal.stock,
      down: deal.down,
      up: deal.up,
      done: [],
      moves: 0,
      score: POINTS.start,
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
  },

  parseAction(type, payload) {
    if (type === 'DEAL' || type === 'UNDO' || type === 'HINT') {
      if (payload !== undefined && payload !== null && !isRecord(payload)) return null;
      return { type, payload: {} } as SpiderSolitaireAction;
    }
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const { from, to } = payload;
    const count = payload.count ?? 1;
    if (!isNonNegativeInt(from) || !isNonNegativeInt(to) || !isNonNegativeInt(count)) return null;
    if (from >= SPIDER_COLUMNS || to >= SPIDER_COLUMNS || count < 1 || count > 13) return null;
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
        const cards = spiderMoveCards(state, from, to, count);
        if (!cards) return state;
        const t = copyTable(state);
        t.up[from].splice(t.up[from].length - count);
        t.up[to].push(...cards);
        const steps: SpiderStep[] = [{ from, to, cards, flipped: spiderFlip(t, from), auto: false }];
        return settle(state, t, steps, [to], tMs);
      }
      case 'DEAL': {
        if (!spiderCanDeal(state, state.noEmptyDeal)) return state;
        const t = copyTable(state);
        const cards = spiderDeal(t);
        const steps: SpiderStep[] = cards.map((card, col) => ({ from: SPIDER_STOCK, to: col, cards: [card], flipped: -1, auto: false }));
        return settle(state, t, steps, cards.map((_, col) => col), tMs);
      }
      case 'UNDO': {
        if (!state.history.length) return state;
        const t = restore(state.history[state.history.length - 1]);
        return { ...state, ...t, history: state.history.slice(0, -1), moves: state.moves + 1, undos: state.undos + 1, hint: null, last: [], turn: state.turn + 1, stuck: false };
      }
      case 'HINT': {
        const hint = spiderSolitaireHint(state);
        if (!hint) return state;
        return { ...state, hint, hintsUsed: state.hintsUsed + 1, score: state.score + POINTS.hint };
      }
    }
  },

  isOver: (state) => state.over,
  score: (state) => Math.max(0, state.score),
  progress: (state) => state.done.length / SPIDER_RUNS,

  achievements: [
    { id: 'spider_win', name: 'Web cleared', description: 'Win a game of Spider Solitaire', earned: (r) => r.won },
    { id: 'spider_two', name: 'Two-tone', description: 'Win a medium game with two suits', earned: (r) => r.won && r.suits === 2 },
    { id: 'spider_four', name: 'All four suits', description: 'Win a hard game with four suits', earned: (r) => r.won && r.suits === 4 },
    { id: 'spider_clean', name: 'Never looked back', description: 'Win without undo or hints', earned: (r) => r.won && r.undos === 0 && r.hintsUsed === 0 },
  ],

  result: (state) => ({
    won: state.won,
    moves: state.moves,
    seconds: Math.floor((state.wonAtMs ?? state.elapsedMs) / 1000),
    undos: state.undos,
    hintsUsed: state.hintsUsed,
    level: state.level,
    suits: state.suits,
    runs: state.done.length,
  }),

  limits: {
    maxActions: SPIDER_MAX_ACTIONS,
    maxDurationMs: () => 2 * 60 * 60 * 1000,
    minActionIntervalMs: 80,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'hard' }, { level: 'medium', noEmptyDeal: false }],

  // The stock and the face-down cards are hidden, and so are the saved positions behind undo.
  soloRanked: false,
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    stock: state.stock.map(() => -1),
    down: state.down.map((d) => d.map(() => -1)),
    history: state.history.map(() => ''),
  }),
};

export type { SpiderMove };
