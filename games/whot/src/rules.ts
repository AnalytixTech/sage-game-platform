import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const WHOT_GAME_ID = 'game_whot_001';

/**
 * Naija Whot: you against one to three computer players. Everything the computers do is worked
 * out from the seed inside the same step as your move, so the server's replay reproduces it.
 */
export type WhotShape = 'circle' | 'triangle' | 'cross' | 'square' | 'star' | 'whot';
export type WhotSuit = Exclude<WhotShape, 'whot'>;
export type WhotLevel = 'easy' | 'medium' | 'hard';
export const WHOT_SUITS: readonly WhotSuit[] = ['circle', 'triangle', 'cross', 'square', 'star'];

export interface WhotCard {
  shape: WhotShape;
  number: number;
}

const NUMBERS: Record<WhotShape, number[]> = {
  circle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  triangle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  cross: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  square: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  star: [1, 2, 3, 4, 5, 7, 8],
  whot: [20, 20, 20, 20, 20],
};

/** The 54-card Nigerian pack. A card is its index in this list. */
export const WHOT_DECK: readonly WhotCard[] = (Object.keys(NUMBERS) as WhotShape[]).flatMap((shape) => NUMBERS[shape].map((number) => ({ shape, number })));

export const HOLD_ON = 1;
export const PICK_TWO = 2;
export const PICK_THREE = 5;
export const SUSPENSION = 8;
export const GENERAL_MARKET = 14;
export const WHOT = 20;

/**
 * The special cards a player can switch off before the game, by config key. A card that is
 * switched off plays as an ordinary card of its shape and number.
 */
export const WHOT_SPECIALS = { holdOn: HOLD_ON, pickTwo: PICK_TWO, pickThree: PICK_THREE, suspension: SUSPENSION, generalMarket: GENERAL_MARKET } as const;
export type WhotSpecialKey = keyof typeof WHOT_SPECIALS;
const SPECIAL_KEYS = Object.keys(WHOT_SPECIALS) as WhotSpecialKey[];

/** Whether the card number `n` does its special thing in this game (false when switched off). */
export function whotSpecial(state: { plain?: readonly number[] }, n: number): boolean {
  return !state.plain?.includes(n);
}

export interface WhotConfig {
  /** Computer players: 1 to 3. */
  opponents: number;
  /** Cards dealt to each player: 4 to 7. */
  handSize: number;
  level: WhotLevel;
  /** Pick Two and Pick Three add up when answered with the same card (otherwise they pass on unchanged). */
  stackPicks: boolean;
  /** Each special card, on unless the player switched it off before the game. */
  holdOn: boolean;
  pickTwo: boolean;
  pickThree: boolean;
  suspension: boolean;
  generalMarket: boolean;
}

export interface WhotPending {
  number: 2 | 5;
  /** Cards the next player must pick. */
  count: number;
}

export type WhotEventKind = 'play' | 'draw' | 'pick' | 'market' | 'skip' | 'reshuffle' | 'win' | 'tender';

/** One thing that happened, for the views to show and animate. Player 0 is you. */
export interface WhotLogEntry {
  /** Running number of the entry, so views can tell which are new. */
  n: number;
  by: number;
  kind: WhotEventKind;
  card?: number;
  count?: number;
  call?: WhotSuit;
}

export interface WhotState {
  opponents: number;
  handSize: number;
  level: WhotLevel;
  stackPicks: boolean;
  /** Numbers of the special cards switched off for this game; they play as ordinary cards. Missing means none. */
  plain?: number[];
  seed: string;
  /** Cards in each hand; hands[0] is yours. Hidden (-1) in other players' views. */
  hands: number[][];
  /** The market, drawn from the end. Hidden (-1) in views. */
  stock: number[];
  /** The play pile; the last card is on top. */
  pile: number[];
  /** The shape asked for with a Whot card, until it is answered. */
  call: WhotSuit | null;
  pending: WhotPending | null;
  /** Whose turn it is; always 0 between your moves unless the game is over. */
  turn: number;
  /** Cards you have played, and your actions (plays and draws). */
  played: number;
  moves: number;
  reshuffles: number;
  log: WhotLogEntry[];
  logCount: number;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  winner?: number;
  endReason?: 'empty_hand' | 'tender';
  /** Points left in the other players' hands when you win (for the score). */
  opponentPoints: number;
  elapsedMs: number;
}

export interface WhotResult {
  outcome: 'win' | 'loss' | 'draw';
  cardsPlayed: number;
  cardsLeft: number;
  opponentPoints: number;
  moves: number;
  opponents: number;
  level: WhotLevel;
}

export type WhotAction = RulesAction<'PLAY', { card: number; call?: WhotSuit }> | RulesAction<'DRAW', Record<string, never>>;

const LOG_SIZE = 16;
/** Computer turns allowed between two of your moves before the round is settled by counting. */
const MAX_CPU_TURNS = 200;
/** Your moves before a long round is settled by counting, well inside the action limit. */
export const WHOT_MAX_MOVES = 200;
const LEVEL_MULTIPLIER: Record<WhotLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_BONUS = 500;
const DRAW_BONUS = 200;
/** A quick win scores up to this much more: 10 less for each of your moves. */
const SPEED_BONUS = 300;
/** A loss still scores this, less the points left in your hand. */
const LOSS_POINTS = 100;

export const cardOf = (id: number): WhotCard => WHOT_DECK[id];
/** Points a card counts when hands are totted up: its number, stars double, Whot 20. */
export const cardPoints = (id: number) => {
  const c = WHOT_DECK[id];
  return c.shape === 'star' ? c.number * 2 : c.number;
};
export const handPoints = (hand: readonly number[]) => hand.reduce((sum, id) => sum + cardPoints(id), 0);

/** Whether `id` may be played on the current pile. */
export function canPlay(state: Pick<WhotState, 'pile' | 'call' | 'pending'>, id: number): boolean {
  const card = WHOT_DECK[id];
  if (state.pending) return card.number === state.pending.number && card.shape !== 'whot';
  if (card.shape === 'whot') return true;
  if (state.call) return card.shape === state.call;
  const top = WHOT_DECK[state.pile[state.pile.length - 1]];
  return card.shape === top.shape || card.number === top.number;
}

/** Your playable cards now (empty when it isn't your turn or the game is over). */
export function whotPlayableCards(state: WhotState): number[] {
  if (state.over || state.turn !== 0) return [];
  return state.hands[0].filter((id) => canPlay(state, id));
}

const players = (s: WhotState) => s.opponents + 1;
const nextPlayer = (s: WhotState, p: number, steps = 1) => (p + steps) % players(s);

function log(s: WhotState, entry: Omit<WhotLogEntry, 'n'>): WhotState {
  const n = s.logCount + 1;
  return { ...s, logCount: n, log: [...s.log, { ...entry, n }].slice(-LOG_SIZE) };
}

/** Turn the play pile (all but its top card) into a new market. */
function reshuffle(s: WhotState): WhotState {
  if (s.pile.length <= 1) return s;
  const rng = createRng(`${s.seed}|reshuffle|${s.reshuffles}`);
  const top = s.pile[s.pile.length - 1];
  const stock = rng.shuffle(s.pile.slice(0, -1));
  return log({ ...s, stock: [...stock, ...s.stock], pile: [top], reshuffles: s.reshuffles + 1 }, { by: -1, kind: 'reshuffle', count: stock.length });
}

/** Player `p` takes up to `n` cards from the market, reshuffling the pile when it runs out. */
function draw(s: WhotState, p: number, n: number): { state: WhotState; drawn: number } {
  let state = s;
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (state.stock.length === 0) state = reshuffle(state);
    if (state.stock.length === 0) break;
    const stock = state.stock.slice();
    const card = stock.pop()!;
    const hands = state.hands.slice();
    hands[p] = [...hands[p], card];
    state = { ...state, stock, hands };
    drawn++;
  }
  return { state, drawn };
}

/** End the round by counting: the lowest total in hand wins. */
function tender(s: WhotState): WhotState {
  const totals = s.hands.map(handPoints);
  const best = Math.min(...totals);
  const leaders = totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
  const mine = totals[0] === best;
  const outcome = mine ? (leaders.length > 1 ? 'draw' : 'win') : 'loss';
  const opponentPoints = outcome === 'win' ? totals.slice(1).reduce((a, b) => a + b, 0) : 0;
  return log({ ...s, over: true, outcome, winner: leaders.length === 1 ? leaders[0] : undefined, endReason: 'tender', opponentPoints }, { by: -1, kind: 'tender' });
}

function playCard(s: WhotState, p: number, id: number, call: WhotSuit | undefined): WhotState {
  const card = WHOT_DECK[id];
  const hands = s.hands.slice();
  hands[p] = hands[p].filter((c) => c !== id);
  let state: WhotState = { ...s, hands, pile: [...s.pile, id], call: card.shape === 'whot' ? call ?? 'circle' : null };
  if (p === 0) state = { ...state, played: state.played + 1 };
  state = log(state, { by: p, kind: 'play', card: id, call: card.shape === 'whot' ? state.call! : undefined });

  if (hands[p].length === 0) {
    const opponentPoints = p === 0 ? hands.slice(1).reduce((sum, h) => sum + handPoints(h), 0) : 0;
    return log({ ...state, over: true, outcome: p === 0 ? 'win' : 'loss', winner: p, endReason: 'empty_hand', opponentPoints, pending: null }, { by: p, kind: 'win' });
  }

  switch (whotSpecial(state, card.number) ? card.number : 0) {
    case HOLD_ON:
      return { ...state, turn: p };
    case PICK_TWO:
    case PICK_THREE: {
      if (card.shape === 'whot') break;
      const base = card.number === PICK_TWO ? 2 : 3;
      const count = s.pending && state.stackPicks ? s.pending.count + base : base;
      return { ...state, pending: { number: card.number as 2 | 5, count }, turn: nextPlayer(state, p) };
    }
    case SUSPENSION: {
      const skipped = nextPlayer(state, p);
      return { ...log(state, { by: skipped, kind: 'skip' }), turn: nextPlayer(state, p, 2) };
    }
    case GENERAL_MARKET: {
      let next = state;
      for (let k = 1; k < players(state); k++) {
        const who = nextPlayer(state, p, k);
        const r = draw(next, who, 1);
        next = r.drawn ? log(r.state, { by: who, kind: 'market', count: r.drawn }) : r.state;
      }
      return { ...next, turn: p };
    }
  }
  return { ...state, pending: null, turn: nextPlayer(state, p) };
}

/** Player `p` goes to market: one card, or the cards a pick asks for. The turn passes. */
function goToMarket(s: WhotState, p: number): WhotState {
  const need = s.pending ? s.pending.count : 1;
  const { state, drawn } = draw(s, p, need);
  if (drawn === 0 && !s.pending) return tender(state);
  const next = log({ ...state, pending: null }, { by: p, kind: s.pending ? 'pick' : 'draw', count: drawn });
  return { ...next, turn: nextPlayer(next, p) };
}

// ---------------------------------------------------------------- Computer players

interface Choice {
  card: number | null;
  call?: WhotSuit;
}

/** The shape to ask for with a Whot card: the one the player holds most of. */
function bestCall(hand: readonly number[], rng: ReturnType<typeof createRng>, avoid?: WhotSuit): WhotSuit {
  const counts = new Map<WhotSuit, number>();
  for (const id of hand) {
    const shape = WHOT_DECK[id].shape;
    if (shape !== 'whot') counts.set(shape, (counts.get(shape) ?? 0) + 1);
  }
  const order = rng.shuffle(WHOT_SUITS.slice());
  let best = order[0];
  let bestScore = -Infinity;
  for (const suit of order) {
    const score = (counts.get(suit) ?? 0) * 10 - (suit === avoid ? 5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = suit;
    }
  }
  return best;
}

/** A computer player's move. Deterministic for a seed and log position, so replays match. */
export function chooseComputerCard(state: WhotState, p: number): Choice {
  const rng = createRng(`${state.seed}|cpu|${state.logCount}|${p}`);
  const hand = state.hands[p];
  const legal = rng.shuffle(hand.filter((id) => canPlay(state, id)));
  if (!legal.length) return { card: null };

  const lastShapeOfYours = [...state.log].reverse().find((e) => e.by === 0 && e.kind === 'play' && e.card !== undefined);
  const avoid = lastShapeOfYours ? (WHOT_DECK[lastShapeOfYours.card!].shape as WhotSuit) : undefined;

  if (state.level === 'easy') {
    // An easy player sometimes goes to market when it could play, and plays the first card it sees.
    if (!state.pending && rng.int(8) === 0) return { card: null };
    const card = legal[0];
    return { card, call: WHOT_DECK[card].shape === 'whot' ? WHOT_SUITS[rng.int(WHOT_SUITS.length)] : undefined };
  }

  const next = nextPlayer(state, p);
  const nextCards = state.hands[next].length;
  const youCards = state.hands[0].length;
  const hard = state.level === 'hard';
  let best = legal[0];
  let bestScore = -Infinity;
  for (const id of legal) {
    const card = WHOT_DECK[id];
    const rest = hand.filter((c) => c !== id);
    let score = cardPoints(id) * 0.5; // shed heavy cards first
    // Keep the cards that follow this one.
    score += rest.filter((c) => WHOT_DECK[c].shape === card.shape || WHOT_DECK[c].number === card.number).length * 3;
    if (card.shape === 'whot') score += rest.length <= 1 ? 40 : -60;
    const special = whotSpecial(state, card.number);
    const attack = special && (card.number === PICK_TWO || card.number === PICK_THREE || card.number === SUSPENSION);
    if (attack && card.shape !== 'whot') score += nextCards <= 2 ? 50 : 6;
    if (special && (card.number === HOLD_ON || card.number === GENERAL_MARKET) && card.shape !== 'whot') score += rest.some((c) => c !== id) ? 12 : 0;
    if (hard) {
      // Watch you most of all: hit you when you're close to finishing.
      if (attack && next === 0 && youCards <= 3) score += 60;
      if (special && card.number === GENERAL_MARKET && youCards <= 2) score += 45;
      // Leave yourself a follow-up.
      if (rest.length && !rest.some((c) => canPlay({ pile: [id], call: null, pending: null }, c))) score -= 8;
    }
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  const call = WHOT_DECK[best].shape === 'whot' ? bestCall(hand.filter((c) => c !== best), rng, hard ? avoid : undefined) : undefined;
  return { card: best, call };
}

function cpuTurns(s: WhotState): WhotState {
  let state = s;
  for (let i = 0; i < MAX_CPU_TURNS && !state.over && state.turn !== 0; i++) {
    const p = state.turn;
    const choice = chooseComputerCard(state, p);
    state = choice.card === null ? goToMarket(state, p) : playCard(state, p, choice.card, choice.call);
  }
  return !state.over && state.turn !== 0 ? tender(state) : state;
}

// ---------------------------------------------------------------- Game

export const whotRules: GameRules<WhotConfig, WhotState, WhotAction, WhotResult> = {
  gameId: WHOT_GAME_ID,
  rulesVersion: 1,
  options: [
    {
      key: 'opponents',
      label: 'Computer players',
      choices: [
        { value: 1, label: '1' },
        { value: 2, label: '2' },
        { value: 3, label: '3' },
      ],
    },
    LEVEL_RULES_OPTION,
    ruleSwitch('holdOn', 'Hold On (1)'),
    ruleSwitch('pickTwo', 'Pick Two (2)'),
    ruleSwitch('pickThree', 'Pick Three (5)'),
    ruleSwitch('suspension', 'Suspension (8)'),
    ruleSwitch('generalMarket', 'General Market (14)'),
    ruleSwitch('stackPicks', 'Add up Pick Two and Pick Three'),
  ],
  // The device holds the computer's hands in solo play, so solo results stay off public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const int = (key: string, min: number, max: number, fallback: number) => {
      const v = config[key];
      if (v === undefined) return fallback;
      if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Error(`${key} must be a whole number from ${min} to ${max}`);
      return v;
    };
    const stack = config.stackPicks;
    if (stack !== undefined && typeof stack !== 'boolean') throw new Error('stackPicks must be true or false');
    return {
      opponents: int('opponents', 1, 3, 1),
      handSize: int('handSize', 4, 7, 5),
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      stackPicks: stack ?? true,
      holdOn: readBool(config, 'holdOn', true),
      pickTwo: readBool(config, 'pickTwo', true),
      pickThree: readBool(config, 'pickThree', true),
      suspension: readBool(config, 'suspension', true),
      generalMarket: readBool(config, 'generalMarket', true),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('whot-deal');
    const stock = rng.shuffle(WHOT_DECK.map((_, i) => i));
    const hands: number[][] = Array.from({ length: config.opponents + 1 }, () => []);
    for (let k = 0; k < config.handSize; k++) for (const hand of hands) hand.push(stock.pop()!);
    // The first card of the pile is never a Whot; specials on it have no effect.
    let first = stock.pop()!;
    while (WHOT_DECK[first].shape === 'whot') {
      stock.unshift(first);
      first = stock.pop()!;
    }
    return {
      opponents: config.opponents,
      handSize: config.handSize,
      level: config.level,
      stackPicks: config.stackPicks,
      plain: SPECIAL_KEYS.filter((k) => config[k] === false).map((k) => WHOT_SPECIALS[k]),
      seed,
      hands,
      stock,
      pile: [first],
      call: null,
      pending: null,
      turn: 0,
      played: 0,
      moves: 0,
      reshuffles: 0,
      log: [],
      logCount: 0,
      over: false,
      opponentPoints: 0,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): WhotAction | null {
    if (type === 'DRAW') return { type: 'DRAW', payload: {} as Record<string, never> };
    if (type !== 'PLAY' || !isRecord(payload) || !isNonNegativeInt(payload.card) || payload.card >= WHOT_DECK.length) return null;
    const call = payload.call;
    if (call !== undefined && !WHOT_SUITS.includes(call as WhotSuit)) return null;
    return { type: 'PLAY', payload: call === undefined ? { card: payload.card } : { card: payload.card, call: call as WhotSuit } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over || state.turn !== 0) return state;
    let next: WhotState;
    if (action.type === 'DRAW') {
      next = goToMarket(state, 0);
    } else {
      const { card, call } = action.payload as { card: number; call?: WhotSuit };
      if (!state.hands[0].includes(card) || !canPlay(state, card)) return state;
      if (WHOT_DECK[card].shape === 'whot' && !call) return state;
      next = playCard(state, 0, card, call);
    }
    const after = cpuTurns({ ...next, moves: state.moves + 1 });
    return !after.over && after.moves >= WHOT_MAX_MOVES ? tender(after) : after;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    const points =
      state.outcome === 'win'
        ? WIN_BONUS + state.opponentPoints + Math.max(0, SPEED_BONUS - 10 * state.moves)
        : state.outcome === 'draw'
          ? DRAW_BONUS
          : Math.max(0, LOSS_POINTS - handPoints(state.hands[0]));
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.99, state.played / Math.max(1, state.played + state.hands[0].length))),

  achievements: [
    { id: 'whot_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'whot_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'whot_full_table', name: 'Full table', description: 'Win against three computer players', earned: (r) => r.outcome === 'win' && r.opponents >= 3 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    cardsPlayed: state.played,
    cardsLeft: state.hands[0].length,
    opponentPoints: state.opponentPoints,
    moves: state.moves,
    opponents: state.opponents,
    level: state.level,
  }),

  limits: {
    maxActions: 400,
    maxDurationMs: () => 30 * 60 * 1000,
    minActionIntervalMs: 250,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Other players' hands and the market are hidden: only their sizes are shown.
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    hands: state.hands.map((h, i) => (i === 0 ? h.slice() : h.map(() => -1))),
    stock: state.stock.map(() => -1),
  }),

  versus: {
    config: { opponents: 1 },
    ply(state, action) {
      if (state.over || state.turn !== 0 || state.opponents !== 1) return null;
      let next: WhotState;
      if (action.type === 'DRAW') {
        next = goToMarket(state, 0);
      } else {
        const { card, call } = action.payload as { card: number; call?: WhotSuit };
        if (!state.hands[0].includes(card) || !canPlay(state, card)) return null;
        if (WHOT_DECK[card].shape === 'whot' && !call) return null;
        next = playCard(state, 0, card, call);
      }
      next = { ...next, moves: state.moves + 1 };
      // Both players' moves count here, so the limit is twice the solo one.
      if (!next.over && next.moves >= WHOT_MAX_MOVES * 2) next = tender(next);
      // Hold on, Suspension and General Market (with two players) give the same player another go.
      return { state: next, turnOver: next.over || next.turn !== 0 };
    },
    flip: flipWhot,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** Two players: the game from the other player's side, their hand first. */
export function flipWhot(state: WhotState): WhotState {
  const swap = (p: number) => (p === 0 ? 1 : p === 1 ? 0 : p);
  const hands = [state.hands[1], state.hands[0]];
  const outcome = state.outcome === 'win' ? 'loss' : state.outcome === 'loss' ? 'win' : state.outcome;
  const known = !hands[1].includes(-1);
  return {
    ...state,
    hands,
    turn: swap(state.turn),
    log: state.log.map((e) => ({ ...e, by: swap(e.by) })),
    winner: state.winner === undefined ? undefined : swap(state.winner),
    outcome,
    opponentPoints: state.over && outcome === 'win' && known ? handPoints(hands[1]) : state.over ? 0 : state.opponentPoints,
  };
}
