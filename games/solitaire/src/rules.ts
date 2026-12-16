import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, cardRank, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch, shuffledDeck } from '@sagegames/engine';
import { fitsOn, KlondikePosition, safeToFoundation, solveKlondike } from './solver';

export { fitsOn as solitaireFits, safeToFoundation as solitaireSafe } from './solver';

export const SOLITAIRE_GAME_ID = 'game_solitaire_001';

/**
 * Seven-column patience. 28 cards are dealt into seven columns (one to seven cards, the top one
 * face up), and the other 24 wait face down in the stock. Build the four foundations up by suit
 * from ace to king. In the columns, build down in alternating colours; any face-up run may move
 * as one, and only a king (or a run headed by one) may fill an empty column. Turn cards from the
 * stock onto the waste one or three at a time; when the stock runs out, the waste turns back over.
 * Win by getting all 52 cards onto the foundations.
 *
 * Every deal handed out has been checked with a solver that sees all the cards, so it can be won.
 */

export type SolitaireLevel = 'easy' | 'medium' | 'hard';

/** Pile numbers in actions: the seven columns, then the waste, the four foundations and the stock. */
export const SOL_COLUMNS = 7;
export const SOL_WASTE = 7;
/** Foundations are 8 to 11, one per suit (spades, hearts, diamonds, clubs). */
export const SOL_FOUNDATION = 8;
export const SOL_STOCK = 12;

export interface SolitaireConfig {
  level: SolitaireLevel;
  /** Turn three cards at a time instead of one. Off by default. */
  drawThree: boolean;
  /** Turn the waste back over as often as you like. On by default; off allows one pass (three with draw three). */
  unlimitedPasses: boolean;
}

/** A card or run moved, for the views to animate. */
export interface SolitaireStep {
  from: number;
  to: number;
  cards: number[];
  /** A column card turned face up by the move (-1 for none). */
  flipped: number;
  /** Sent up by the game itself (safe cards, or the finish). */
  auto: boolean;
}

/** A move worth trying: a card or run from one pile to another, or a turn of the stock. */
export type SolitaireHint = { from: number; to: number; count: number } | { draw: true };

export interface SolitaireState {
  level: SolitaireLevel;
  drawThree: boolean;
  unlimitedPasses: boolean;
  seed: string;
  /** Face down, top card last. Hidden (-1) in views. */
  stock: number[];
  /** Face up, top card last. */
  waste: number[];
  /** The top rank on each foundation (0 when empty): spades, hearts, diamonds, clubs. */
  foundations: number[];
  /** Face-down cards in each column, top last. Hidden (-1) in views. */
  down: number[][];
  /** Face-up cards in each column, top last. */
  up: number[][];
  /** Times the waste has been turned back over. */
  passes: number;
  /** Your moves, draws and undos. */
  moves: number;
  score: number;
  hintsUsed: number;
  undos: number;
  /** Earlier positions, for undo (blank in views; only the count shows). */
  history: string[];
  /** The latest hint asked for, until the next move. */
  hint: SolitaireHint | null;
  /** What the latest action moved, in order, then what the game sent up by itself. */
  last: SolitaireStep[];
  /** Counts actions that changed the table, so views can tell a new `last` from an old one. */
  turn: number;
  /** No legal move is left (undo is still there). */
  stuck: boolean;
  won: boolean;
  over: boolean;
  wonAtMs: number | null;
  elapsedMs: number;
}

export type SolitaireAction =
  | RulesAction<'DRAW', Record<string, never>>
  | RulesAction<'MOVE', { from: number; to: number; count: number }>
  | RulesAction<'UNDO', Record<string, never>>
  | RulesAction<'HINT', Record<string, never>>
  | RulesAction<'FINISH', Record<string, never>>;

export interface SolitaireResult {
  won: boolean;
  moves: number;
  seconds: number;
  undos: number;
  hintsUsed: number;
  level: SolitaireLevel;
  drawThree: boolean;
  foundationCards: number;
}

// ---------------------------------------------------------------- scoring

const POINTS = { foundation: 10, fromWaste: 5, reveal: 5, backDown: -15, hint: -20, win: 500, timeBonus: 600 };
/** Turning the waste back over costs this much when passes are unlimited. */
const RECYCLE = { one: -50, three: -20 };
const LEVEL_FACTOR: Record<SolitaireLevel, number> = { easy: 1, medium: 1.25, hard: 1.5 };
const HISTORY_MAX = 400;
export const SOLITAIRE_MAX_ACTIONS = 3000;

// ---------------------------------------------------------------- the deal

/** For each level: the solver's budget for one shuffle, the fewest positions a deal must take, and the most work in all. */
const DEAL_SEARCH: Record<SolitaireLevel, { budget: number; atLeast: number; total: number }> = {
  easy: { budget: 600, atLeast: 0, total: 150_000 },
  medium: { budget: 6000, atLeast: 0, total: 300_000 },
  hard: { budget: 10_000, atLeast: 800, total: 150_000 },
};

function dealFrom(deck: number[]): KlondikePosition {
  const down: number[][] = [];
  const up: number[][] = [];
  let k = 0;
  for (let col = 0; col < SOL_COLUMNS; col++) {
    down.push(deck.slice(k, k + col));
    k += col;
    up.push([deck[k++]]);
  }
  return { down, up, stock: deck.slice(k), waste: [], foundations: [0, 0, 0, 0], passes: 0 };
}

/** Times the waste may be turned back over: no limit, or none (two with draw three). */
export const solitaireRedeals = (config: Pick<SolitaireConfig, 'drawThree' | 'unlimitedPasses'>) => (config.unlimitedPasses ? Infinity : config.drawThree ? 2 : 0);

/**
 * The deal for a seed and config: shuffles tried in turn until the solver wins one that suits the
 * level (easy: won within very few positions; hard: one that takes the solver a long search). If
 * the work runs out first, the hardest deal it did win is used, so every deal can be won.
 */
export function solitaireDeal(seed: string, config: SolitaireConfig): { deal: KlondikePosition; attempts: number; nodes: number; solved: boolean } {
  const search = DEAL_SEARCH[config.level];
  const opts = { draw: config.drawThree ? 3 : 1, redeals: solitaireRedeals(config), budget: search.budget };
  const rng = createRng(seed).fork('solitaire-deal');
  let best: { deal: KlondikePosition; nodes: number } | null = null;
  let total = 0;
  let last: KlondikePosition | null = null;
  for (let attempt = 0; attempt < 2000; attempt++) {
    const deal = dealFrom(shuffledDeck(rng.fork(String(attempt))));
    last = deal;
    const r = solveKlondike(deal, opts);
    total += r.nodes;
    if (r.solved) {
      if (r.nodes >= search.atLeast) return { deal, attempts: attempt + 1, nodes: r.nodes, solved: true };
      if (!best || r.nodes > best.nodes) best = { deal, nodes: r.nodes };
    }
    if (best && total >= search.total) return { deal: best.deal, attempts: attempt + 1, nodes: best.nodes, solved: true };
  }
  return { deal: best?.deal ?? last!, attempts: 2000, nodes: best?.nodes ?? 0, solved: !!best };
}

// ---------------------------------------------------------------- moves

const suitOf = (c: number) => Math.floor(c / 13);
const isColumn = (p: number) => p >= 0 && p < SOL_COLUMNS;
const isFoundation = (p: number) => p >= SOL_FOUNDATION && p < SOL_FOUNDATION + 4;

type Table = Pick<SolitaireState, 'stock' | 'waste' | 'foundations' | 'down' | 'up' | 'passes' | 'score'>;

const snapshot = (s: Table) => JSON.stringify([s.stock, s.waste, s.foundations, s.down, s.up, s.passes, s.score]);
function restore(text: string): Table {
  const [stock, waste, foundations, down, up, passes, score] = JSON.parse(text) as [number[], number[], number[], number[][], number[][], number, number];
  return { stock, waste, foundations, down, up, passes, score };
}

const copyTable = (s: Table): Table => ({
  stock: s.stock.slice(),
  waste: s.waste.slice(),
  foundations: s.foundations.slice(),
  down: s.down.map((c) => c.slice()),
  up: s.up.map((c) => c.slice()),
  passes: s.passes,
  score: s.score,
});

/** The cards a move would lift, or null when it isn't legal. Any foundation number sends a card to its own suit's foundation. */
export function solitaireMoveCards(s: Pick<SolitaireState, 'waste' | 'foundations' | 'up' | 'down'>, from: number, to: number, count: number): number[] | null {
  if (from === to || count < 1) return null;
  let cards: number[];
  if (isColumn(from)) {
    const up = s.up[from];
    if (count > up.length) return null;
    cards = up.slice(up.length - count);
  } else if (from === SOL_WASTE) {
    if (count !== 1 || !s.waste.length) return null;
    cards = [s.waste[s.waste.length - 1]];
  } else if (isFoundation(from)) {
    const suit = from - SOL_FOUNDATION;
    if (count !== 1 || s.foundations[suit] === 0) return null;
    cards = [suit * 13 + s.foundations[suit] - 1];
  } else return null;
  const head = cards[0];
  if (isFoundation(to)) {
    if (cards.length !== 1 || isFoundation(from)) return null;
    return s.foundations[suitOf(head)] === cardRank(head) - 1 ? cards : null;
  }
  if (!isColumn(to)) return null;
  const dest = s.up[to];
  if (dest.length) return fitsOn(head, dest[dest.length - 1]) ? cards : null;
  return s.down[to].length === 0 && cardRank(head) === 13 ? cards : null;
}

function turnOver(t: Table, col: number): number {
  if (t.up[col].length || !t.down[col].length) return -1;
  const card = t.down[col].pop()!;
  t.up[col].push(card);
  return card;
}

/** Moves cards (already checked) and scores them; returns the step. */
function applyMove(t: Table, from: number, to: number, cards: number[], auto: boolean): SolitaireStep {
  if (isColumn(from)) t.up[from].splice(t.up[from].length - cards.length);
  else if (from === SOL_WASTE) t.waste.pop();
  else t.foundations[from - SOL_FOUNDATION]--;
  let dest = to;
  if (isFoundation(to)) {
    t.foundations[suitOf(cards[0])]++;
    dest = SOL_FOUNDATION + suitOf(cards[0]);
    t.score += POINTS.foundation;
  } else {
    t.up[to].push(...cards);
    if (from === SOL_WASTE) t.score += POINTS.fromWaste;
    if (isFoundation(from)) t.score += POINTS.backDown;
  }
  const flipped = isColumn(from) ? turnOver(t, from) : -1;
  if (flipped >= 0) t.score += POINTS.reveal;
  return { from, to: dest, cards, flipped, auto };
}

/** Sends up every card that nothing could still need. */
function sendSafe(t: Table, steps: SolitaireStep[]) {
  for (let again = true; again; ) {
    again = false;
    const w = t.waste[t.waste.length - 1];
    if (w !== undefined && safeToFoundation(w, t.foundations)) {
      steps.push(applyMove(t, SOL_WASTE, SOL_FOUNDATION, [w], true));
      again = true;
    }
    for (let col = 0; col < SOL_COLUMNS; col++) {
      const up = t.up[col];
      const top = up[up.length - 1];
      if (top !== undefined && safeToFoundation(top, t.foundations)) {
        steps.push(applyMove(t, col, SOL_FOUNDATION, [top], true));
        again = true;
      }
    }
  }
}

/** Sends up everything that can go, safe or not (the finish, once every card is showing). */
function sendAll(t: Table, steps: SolitaireStep[]) {
  for (let again = true; again; ) {
    again = false;
    for (const from of [SOL_WASTE, 0, 1, 2, 3, 4, 5, 6]) {
      const cards = solitaireMoveCards(t, from, SOL_FOUNDATION, 1);
      if (cards) {
        steps.push(applyMove(t, from, SOL_FOUNDATION, cards, true));
        again = true;
      }
    }
  }
}

/** True when the stock can be turned (or the waste turned back over). */
export function solitaireCanDraw(s: Pick<SolitaireState, 'stock' | 'waste' | 'passes' | 'drawThree' | 'unlimitedPasses'>): boolean {
  return s.stock.length > 0 || (s.waste.length > 0 && s.passes < solitaireRedeals(s));
}

/** Every move of a card or run on the table now (not counting the stock). */
export function solitaireMoves(s: Pick<SolitaireState, 'waste' | 'foundations' | 'up' | 'down'>): Array<{ from: number; to: number; count: number }> {
  const out: Array<{ from: number; to: number; count: number }> = [];
  const tryMove = (from: number, count: number) => {
    for (let to = 0; to < SOL_COLUMNS; to++) if (solitaireMoveCards(s, from, to, count)) out.push({ from, to, count });
    if (count === 1 && !isFoundation(from) && solitaireMoveCards(s, from, SOL_FOUNDATION, 1)) out.push({ from, to: SOL_FOUNDATION, count });
  };
  for (let col = 0; col < SOL_COLUMNS; col++) for (let n = 1; n <= s.up[col].length; n++) tryMove(col, n);
  tryMove(SOL_WASTE, 1);
  for (let f = 0; f < 4; f++) tryMove(SOL_FOUNDATION + f, 1);
  return out;
}

/** True when every card left is face up and the stock and waste are empty: the game can finish itself. */
export function solitaireCanFinish(s: Pick<SolitaireState, 'won' | 'stock' | 'waste' | 'down'>): boolean {
  return !s.won && s.stock.length === 0 && s.waste.length === 0 && s.down.every((d) => d.length === 0);
}

/**
 * A useful move, judged only from cards in sight: a card that can go up, a run that turns a card
 * over, the waste card into a column, then a turn of the stock. Null when nothing helps.
 */
export function solitaireHint(s: SolitaireState): SolitaireHint | null {
  if (s.over) return null;
  const moves = solitaireMoves(s).filter((m) => !isFoundation(m.from));
  const up = moves.find((m) => isFoundation(m.to));
  if (up) return up;
  // A whole run that uncovers a face-down card, the deepest column first.
  const reveals = moves.filter((m) => isColumn(m.from) && m.count === s.up[m.from].length && s.down[m.from].length > 0);
  reveals.sort((a, b) => s.down[b.from].length - s.down[a.from].length);
  if (reveals.length) return reveals[0];
  const fromWaste = moves.find((m) => m.from === SOL_WASTE);
  if (fromWaste) return fromWaste;
  // Part of a run, when the card it uncovers can then go up.
  for (const m of moves) {
    if (!isColumn(m.from) || m.count >= s.up[m.from].length || !isColumn(m.to)) continue;
    const under = s.up[m.from][s.up[m.from].length - m.count - 1];
    if (s.foundations[suitOf(under)] === cardRank(under) - 1) return m;
  }
  if (solitaireCanDraw(s)) return { draw: true };
  return null;
}

function settle(prev: SolitaireState, t: Table, steps: SolitaireStep[], tMs: number): SolitaireState {
  sendSafe(t, steps);
  const won = t.foundations.every((f) => f === 13);
  let score = t.score;
  if (won) score = Math.round((score + POINTS.win + Math.max(0, POINTS.timeBonus - Math.floor(tMs / 1000))) * LEVEL_FACTOR[prev.level]);
  const next: SolitaireState = {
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
  // Moving a whole column into an empty one changes nothing, so it doesn't count as a way on.
  next.stuck = !won && !solitaireCanDraw(next) && solitaireMoves(next).every((m) => isColumn(m.from) && isColumn(m.to) && next.down[m.from].length === 0 && m.count === next.up[m.from].length && next.up[m.to].length === 0);
  return next;
}

export const solitaireRules: GameRules<SolitaireConfig, SolitaireState, SolitaireAction, SolitaireResult> = {
  gameId: SOLITAIRE_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('drawThree', 'Draw three', false), ruleSwitch('unlimitedPasses', 'Unlimited passes through the stock')],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      drawThree: readBool(config, 'drawThree', false),
      unlimitedPasses: readBool(config, 'unlimitedPasses', true),
    };
  },

  init(seed, config) {
    const { deal } = solitaireDeal(seed, config);
    return {
      level: config.level,
      drawThree: config.drawThree,
      unlimitedPasses: config.unlimitedPasses,
      seed,
      stock: deal.stock,
      waste: [],
      foundations: [0, 0, 0, 0],
      down: deal.down,
      up: deal.up,
      passes: 0,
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
  },

  parseAction(type, payload) {
    if (type === 'DRAW' || type === 'UNDO' || type === 'HINT' || type === 'FINISH') {
      if (payload !== undefined && payload !== null && !isRecord(payload)) return null;
      return { type, payload: {} } as SolitaireAction;
    }
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const { from, to } = payload;
    const count = payload.count ?? 1;
    if (!isNonNegativeInt(from) || !isNonNegativeInt(to) || !isNonNegativeInt(count)) return null;
    if (from > SOL_STOCK || to > SOL_STOCK || count < 1 || count > 13) return null;
    return { type: 'MOVE', payload: { from, to, count } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action, tMs) {
    if (state.over) return state;
    switch (action.type) {
      case 'DRAW': {
        const t = copyTable(state);
        const steps: SolitaireStep[] = [];
        if (t.stock.length) {
          const n = Math.min(state.drawThree ? 3 : 1, t.stock.length);
          const cards: number[] = [];
          for (let i = 0; i < n; i++) cards.push(t.stock.pop()!);
          t.waste.push(...cards);
          steps.push({ from: SOL_STOCK, to: SOL_WASTE, cards, flipped: -1, auto: false });
        } else if (t.waste.length && state.passes < solitaireRedeals(state)) {
          steps.push({ from: SOL_WASTE, to: SOL_STOCK, cards: t.waste.slice(), flipped: -1, auto: false });
          t.stock = t.waste.reverse();
          t.waste = [];
          t.passes++;
          if (state.unlimitedPasses) t.score += state.drawThree ? RECYCLE.three : RECYCLE.one;
        } else return state;
        return settle(state, t, steps, tMs);
      }
      case 'MOVE': {
        const { from, to, count } = action.payload;
        const cards = solitaireMoveCards(state, from, to, count);
        if (!cards) return state;
        const t = copyTable(state);
        return settle(state, t, [applyMove(t, from, to, cards, false)], tMs);
      }
      case 'FINISH': {
        if (!solitaireCanFinish(state)) return state;
        const t = copyTable(state);
        const steps: SolitaireStep[] = [];
        sendAll(t, steps);
        if (!steps.length) return state;
        return settle(state, t, steps, tMs);
      }
      case 'UNDO': {
        if (!state.history.length) return state;
        const t = restore(state.history[state.history.length - 1]);
        return { ...state, ...t, history: state.history.slice(0, -1), moves: state.moves + 1, undos: state.undos + 1, hint: null, last: [], turn: state.turn + 1, stuck: false };
      }
      case 'HINT': {
        const hint = solitaireHint(state);
        if (!hint) return state;
        return { ...state, hint, hintsUsed: state.hintsUsed + 1, score: state.score + POINTS.hint };
      }
    }
  },

  isOver: (state) => state.over,
  score: (state) => Math.max(0, state.score),
  progress: (state) => state.foundations.reduce((a, b) => a + b, 0) / 52,

  achievements: [
    { id: 'solitaire_win', name: 'Cleared the table', description: 'Win a game of Solitaire', earned: (r) => r.won },
    { id: 'solitaire_clean', name: 'No looking back', description: 'Win without undo or hints', earned: (r) => r.won && r.undos === 0 && r.hintsUsed === 0 },
    { id: 'solitaire_quick', name: 'Quick hands', description: 'Win in under four minutes', earned: (r) => r.won && r.seconds < 240 },
    { id: 'solitaire_three', name: 'Three at a time', description: 'Win a hard deal turning three cards', earned: (r) => r.won && r.drawThree && r.level === 'hard' },
  ],

  result: (state) => ({
    won: state.won,
    moves: state.moves,
    seconds: Math.floor((state.wonAtMs ?? state.elapsedMs) / 1000),
    undos: state.undos,
    hintsUsed: state.hintsUsed,
    level: state.level,
    drawThree: state.drawThree,
    foundationCards: state.foundations.reduce((a, b) => a + b, 0),
  }),

  limits: {
    maxActions: SOLITAIRE_MAX_ACTIONS,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 80,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  dailyConfigs: [{ level: 'medium' }, { level: 'hard' }, { level: 'medium', drawThree: true }, { level: 'easy', unlimitedPasses: false }],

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
