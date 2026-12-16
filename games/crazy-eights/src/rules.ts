import { GameRules, RulesAction } from '@sagegames/types';
import {
  asConfigRecord,
  CARD_SUITS,
  CardSuit,
  cardRank,
  cardSuit,
  createRng,
  isPlayingCard,
  isRecord,
  LEVEL_RULES_OPTION,
  makeCard,
  readBool,
  readEnum,
  ruleSwitch,
  shuffledDeck,
} from '@sagegames/engine';

export const CRAZY_EIGHTS_GAME_ID = 'game_crazy_eights_001';

/**
 * Crazy Eights: you against one to three computer players with a standard 52-card pack. Play a
 * card that matches the top card's suit or rank; an eight goes on anything and names the suit to
 * follow. The computers' turns are worked out from the seed inside the same step as your move.
 */
export type CrazyEightsLevel = 'easy' | 'medium' | 'hard';

export interface CrazyEightsConfig {
  /** Computer players: 1 to 3. */
  opponents: number;
  level: CrazyEightsLevel;
  /** A player who draws keeps drawing until they get a card they can play (else: one card). */
  drawUntil: boolean;
  /** A two makes the next player draw two and miss their turn, unless they answer with a two. */
  twosDrawTwo: boolean;
  /** The queen of spades skips the next player. */
  queenSkips: boolean;
}

export type CrazyEightsEventKind = 'play' | 'draw' | 'pick' | 'pass' | 'skip' | 'reshuffle' | 'win' | 'blocked';

/** One thing that happened, for the views to show and animate. Player 0 is you; -1 is the table. */
export interface CrazyEightsLogEntry {
  n: number;
  by: number;
  kind: CrazyEightsEventKind;
  card?: number;
  count?: number;
  /** The suit named with an eight. */
  suit?: CardSuit;
}

export interface CrazyEightsState {
  opponents: number;
  level: CrazyEightsLevel;
  drawUntil: boolean;
  twosDrawTwo: boolean;
  queenSkips: boolean;
  seed: string;
  /** Cards in each hand; hands[0] is yours. Hidden (-1) in other players' views. */
  hands: number[][];
  /** The stock, drawn from the end. Hidden (-1) in views. */
  stock: number[];
  /** The discard pile; the last card is on top. */
  pile: number[];
  /** The suit named with the eight on top, until it is answered. */
  suit: CardSuit | null;
  /** Cards the player to move must draw because of twos (0 when none). */
  pending: number;
  /** The card you just drew and may play now, or pass (null otherwise). */
  drawn: number | null;
  /** The suit in force the last time each player had to draw (public: everyone saw them draw). */
  drewOn: (CardSuit | null)[];
  /** Eights each player has played. */
  eights: number[];
  turn: number;
  /** Cards played, draws and passes by everyone (for the computer's seed). */
  plies: number;
  /** Your actions. */
  moves: number;
  /** Cards you have played. */
  played: number;
  reshuffles: number;
  log: CrazyEightsLogEntry[];
  logCount: number;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  winner?: number;
  endReason?: 'out' | 'blocked';
  /** Points left in the other players' hands when you win. */
  opponentPoints: number;
  elapsedMs: number;
}

export interface CrazyEightsResult {
  outcome: 'win' | 'loss' | 'draw';
  cardsPlayed: number;
  cardsLeft: number;
  opponentPoints: number;
  moves: number;
  opponents: number;
  level: CrazyEightsLevel;
  /** Eights you played. */
  eights: number;
}

export type CrazyEightsAction =
  | RulesAction<'PLAY', { card: number; suit?: CardSuit }>
  | RulesAction<'DRAW', Record<string, never>>
  | RulesAction<'PASS', Record<string, never>>;

const LOG_SIZE = 24;
const MAX_CPU_TURNS = 300;
/** Your moves before a long round is settled by counting. */
export const CRAZY_EIGHTS_MAX_MOVES = 250;
const LEVEL_MULTIPLIER: Record<CrazyEightsLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_BONUS = 400;
const DRAW_BONUS = 150;
const SPEED_BONUS = 300;
const LOSS_POINTS = 100;

export const isEight = (card: number) => cardRank(card) === 8;
export const isTwo = (card: number) => cardRank(card) === 2;
export const QUEEN_OF_SPADES = makeCard('S', 12);

/** Points a card counts against its holder: eights 50, court cards 10, aces 1, others their number. */
export function crazyEightsCardPoints(card: number): number {
  const r = cardRank(card);
  if (r === 8) return 50;
  if (r >= 11) return 10;
  return r;
}
export const crazyEightsHandPoints = (hand: readonly number[]) => hand.reduce((sum, c) => sum + (c < 0 ? 0 : crazyEightsCardPoints(c)), 0);

type PlayView = Pick<CrazyEightsState, 'pile' | 'suit' | 'pending' | 'twosDrawTwo'>;

/** Whether `card` may be played on the pile now. */
export function crazyEightsCanPlay(state: PlayView, card: number): boolean {
  if (state.pending > 0) return state.twosDrawTwo && isTwo(card);
  if (isEight(card)) return true;
  const top = state.pile[state.pile.length - 1];
  if (state.suit) return cardSuit(card) === state.suit;
  return cardSuit(card) === cardSuit(top) || cardRank(card) === cardRank(top);
}

/** The suit a card must follow now (the named suit, or the top card's). */
export const crazyEightsSuitToMatch = (state: Pick<CrazyEightsState, 'pile' | 'suit'>): CardSuit => state.suit ?? cardSuit(state.pile[state.pile.length - 1]);

/** Your playable cards now (empty when it isn't your turn or the game is over). */
export function crazyEightsPlayable(state: CrazyEightsState): number[] {
  if (state.over || state.turn !== 0) return [];
  if (state.drawn !== null) return crazyEightsCanPlay(state, state.drawn) ? [state.drawn] : [];
  return state.hands[0].filter((c) => crazyEightsCanPlay(state, c));
}

/** Whether a draw is possible: cards in the stock, or a pile to turn over. */
export const crazyEightsCanDraw = (state: Pick<CrazyEightsState, 'stock' | 'pile'>) => state.stock.length > 0 || state.pile.length > 1;

/** What you may do now. */
export function crazyEightsOptions(state: CrazyEightsState): { play: number[]; draw: boolean; pass: boolean } {
  if (state.over || state.turn !== 0) return { play: [], draw: false, pass: false };
  const play = crazyEightsPlayable(state);
  if (state.drawn !== null) return { play, draw: false, pass: true };
  if (state.pending > 0) return { play, draw: true, pass: false };
  const draw = crazyEightsCanDraw(state);
  return { play, draw, pass: !draw && play.length === 0 };
}

const players = (s: CrazyEightsState) => s.opponents + 1;
const nextPlayer = (s: CrazyEightsState, p: number, steps = 1) => (p + steps) % players(s);

function log(s: CrazyEightsState, entry: Omit<CrazyEightsLogEntry, 'n'>): CrazyEightsState {
  const n = s.logCount + 1;
  return { ...s, logCount: n, log: [...s.log, { ...entry, n }].slice(-LOG_SIZE) };
}

function reshuffle(s: CrazyEightsState): CrazyEightsState {
  if (s.pile.length <= 1) return s;
  const rng = createRng(`${s.seed}|reshuffle|${s.reshuffles}`);
  const top = s.pile[s.pile.length - 1];
  const stock = rng.shuffle(s.pile.slice(0, -1));
  return log({ ...s, stock: [...stock, ...s.stock], pile: [top], reshuffles: s.reshuffles + 1 }, { by: -1, kind: 'reshuffle', count: stock.length });
}

/** Player `p` takes one card from the stock (turning the pile over when it runs out). */
function drawOne(s: CrazyEightsState, p: number): { state: CrazyEightsState; card: number | null } {
  let state = s;
  if (state.stock.length === 0) state = reshuffle(state);
  if (state.stock.length === 0) return { state, card: null };
  const stock = state.stock.slice();
  const card = stock.pop()!;
  const hands = state.hands.slice();
  hands[p] = [...hands[p], card];
  return { state: { ...state, stock, hands }, card };
}

/** End the round by counting: the lowest total in hand wins. */
function settle(s: CrazyEightsState): CrazyEightsState {
  const totals = s.hands.map(crazyEightsHandPoints);
  const best = Math.min(...totals);
  const leaders = totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
  const outcome = totals[0] === best ? (leaders.length > 1 ? 'draw' : 'win') : 'loss';
  const opponentPoints = outcome === 'win' ? totals.slice(1).reduce((a, b) => a + b, 0) : 0;
  return log(
    { ...s, over: true, outcome, winner: leaders.length === 1 ? leaders[0] : undefined, endReason: 'blocked', opponentPoints, drawn: null, pending: 0 },
    { by: -1, kind: 'blocked' }
  );
}

/** Nobody can play and nothing is left to draw. */
function blocked(s: CrazyEightsState): boolean {
  if (crazyEightsCanDraw(s)) return false;
  return !s.hands.some((h) => h.some((c) => c >= 0 && crazyEightsCanPlay(s, c)));
}

function endTurn(s: CrazyEightsState, p: number, steps = 1): CrazyEightsState {
  const next = { ...s, drawn: null, turn: nextPlayer(s, p, steps) };
  return blocked(next) ? settle(next) : next;
}

function playCard(s: CrazyEightsState, p: number, card: number, suit: CardSuit | undefined): CrazyEightsState {
  const hands = s.hands.slice();
  hands[p] = hands[p].filter((c) => c !== card);
  const eight = isEight(card);
  const named = eight ? suit ?? cardSuit(card) : null;
  const drewOn = s.drewOn.slice();
  drewOn[p] = null;
  const eights = s.eights.slice();
  if (eight) eights[p] += 1;
  let state: CrazyEightsState = { ...s, hands, pile: [...s.pile, card], suit: named, drawn: null, drewOn, eights, plies: s.plies + 1 };
  if (p === 0) state = { ...state, played: state.played + 1 };
  state = log(state, { by: p, kind: 'play', card, suit: named ?? undefined });
  if (hands[p].length === 0) {
    const opponentPoints = p === 0 ? hands.slice(1).reduce((sum, h) => sum + crazyEightsHandPoints(h), 0) : 0;
    return log({ ...state, over: true, outcome: p === 0 ? 'win' : 'loss', winner: p, endReason: 'out', opponentPoints, pending: 0 }, { by: p, kind: 'win' });
  }
  if (state.twosDrawTwo && isTwo(card)) return endTurn({ ...state, pending: state.pending + 2 }, p);
  if (state.queenSkips && card === QUEEN_OF_SPADES) {
    const skipped = nextPlayer(state, p);
    return endTurn(log({ ...state, pending: 0 }, { by: skipped, kind: 'skip' }), p, 2);
  }
  return endTurn({ ...state, pending: 0 }, p);
}

/** Player `p` draws: the cards twos ask for (then the turn passes), or for a card to play. */
function drawCards(s: CrazyEightsState, p: number): CrazyEightsState {
  if (s.pending > 0) {
    let state = s;
    let got = 0;
    for (let i = 0; i < s.pending; i++) {
      const r = drawOne(state, p);
      state = r.state;
      if (r.card === null) break;
      got++;
    }
    state = log({ ...state, pending: 0, plies: state.plies + 1 }, { by: p, kind: 'pick', count: got });
    return endTurn(state, p);
  }
  const need = crazyEightsSuitToMatch(s);
  const drewOn = s.drewOn.slice();
  drewOn[p] = need;
  let state: CrazyEightsState = { ...s, drewOn, plies: s.plies + 1 };
  let got = 0;
  let last: number | null = null;
  for (;;) {
    const r = drawOne(state, p);
    state = r.state;
    if (r.card === null) break;
    got++;
    last = r.card;
    if (!state.drawUntil || crazyEightsCanPlay(state, r.card)) break;
  }
  state = log(state, { by: p, kind: 'draw', count: got });
  if (last !== null && crazyEightsCanPlay(state, last)) return { ...state, drawn: last, turn: p };
  // Nothing to play: the turn passes.
  return endTurn(log(state, { by: p, kind: 'pass' }), p);
}

function passTurn(s: CrazyEightsState, p: number): CrazyEightsState {
  return endTurn(log({ ...s, plies: s.plies + 1 }, { by: p, kind: 'pass' }), p);
}

// ---------------------------------------------------------------- Computer players

export type CrazyEightsChoice = { kind: 'play'; card: number; suit?: CardSuit } | { kind: 'draw' } | { kind: 'pass' };

/** The suit the hand holds most of (ties to the suit the next player seems to lack, then by seed). */
function bestSuit(hand: readonly number[], order: readonly CardSuit[], avoid: CardSuit | null, lacks: CardSuit | null): CardSuit {
  let best = order[0];
  let bestScore = -Infinity;
  for (const suit of order) {
    let score = 0;
    for (const c of hand) if (!isEight(c) && cardSuit(c) === suit) score += 10 + cardRank(c) * 0.1;
    if (suit === lacks) score += 6;
    if (suit === avoid) score -= 4;
    if (score > bestScore) {
      bestScore = score;
      best = suit;
    }
  }
  return best;
}

/**
 * A player's move. Easy plays the first card it finds; medium keeps its eights and sheds high
 * cards; hard also remembers the suit each player last had to draw on, and attacks a player close
 * to going out.
 */
export function chooseCrazyEightsMove(state: CrazyEightsState, p: number, level: CrazyEightsLevel = state.level): CrazyEightsChoice {
  const rng = createRng(`${state.seed}|${state.plies}|${p}`).fork('crazy-eights-cpu');
  const hand = state.hands[p];
  const suits = rng.shuffle(CARD_SUITS.slice());
  if (state.drawn !== null) {
    const card = state.drawn;
    if (!crazyEightsCanPlay(state, card)) return { kind: 'pass' };
    if (level === 'hard' && isEight(card) && hand.length > 3) return { kind: 'pass' };
    return { kind: 'play', card, suit: isEight(card) ? bestSuit(hand.filter((c) => c !== card), suits, null, null) : undefined };
  }
  const legal = rng.shuffle(hand.filter((c) => crazyEightsCanPlay(state, c)));
  const canDraw = crazyEightsCanDraw(state);
  if (state.pending > 0) {
    if (legal.length && (level !== 'easy' || rng.int(3) > 0)) return { kind: 'play', card: legal[0] };
    return { kind: 'draw' };
  }
  if (!legal.length) return canDraw ? { kind: 'draw' } : { kind: 'pass' };
  if (level === 'easy') {
    if (canDraw && rng.int(6) === 0) return { kind: 'draw' };
    const card = legal[0];
    return { kind: 'play', card, suit: isEight(card) ? suits[0] : undefined };
  }
  const hard = level === 'hard';
  const next = nextPlayer(state, p);
  const nextCards = state.hands[next].length;
  const lacks = hard ? state.drewOn[next] : null;
  let best = legal[0];
  let bestScore = -Infinity;
  for (const card of legal) {
    const rest = hand.filter((c) => c !== card);
    let score = isEight(card) ? 0 : crazyEightsCardPoints(card) * 0.4;
    if (isEight(card)) score += rest.length <= 1 ? 30 : hard ? -45 : -30;
    else {
      const suit = cardSuit(card);
      // Stay in a suit you hold plenty of.
      score += rest.filter((c) => !isEight(c) && cardSuit(c) === suit).length * 3;
      if (hard && lacks && suit === lacks) score += 14;
    }
    if (state.twosDrawTwo && isTwo(card)) score += nextCards <= 2 ? 40 : hard ? 2 : 6;
    if (state.queenSkips && card === QUEEN_OF_SPADES) score += nextCards <= 2 ? 35 : 5;
    // Keep a card to follow with.
    if (hard && rest.length && !rest.some((c) => isEight(c) || cardSuit(c) === cardSuit(card) || cardRank(c) === cardRank(card))) score -= 6;
    if (score > bestScore) {
      bestScore = score;
      best = card;
    }
  }
  return {
    kind: 'play',
    card: best,
    suit: isEight(best) ? bestSuit(hand.filter((c) => c !== best), suits, hard ? crazyEightsSuitToMatch(state) : null, lacks) : undefined,
  };
}

/** Apply a player's choice (an impossible one passes). */
export function applyCrazyEightsChoice(s: CrazyEightsState, p: number, choice: CrazyEightsChoice): CrazyEightsState {
  if (choice.kind === 'play' && s.hands[p].includes(choice.card) && crazyEightsCanPlay(s, choice.card) && (s.drawn === null || s.drawn === choice.card)) {
    return playCard(s, p, choice.card, choice.suit);
  }
  if (choice.kind === 'draw' && s.drawn === null && (s.pending > 0 || crazyEightsCanDraw(s))) return drawCards(s, p);
  return passTurn(s, p);
}

function cpuTurns(s: CrazyEightsState): CrazyEightsState {
  let state = s;
  for (let i = 0; i < MAX_CPU_TURNS && !state.over && state.turn !== 0; i++) {
    const p = state.turn;
    state = applyCrazyEightsChoice(state, p, chooseCrazyEightsMove(state, p));
  }
  return !state.over && state.turn !== 0 ? settle(state) : state;
}

/** Your action, without the computers' replies; null when it isn't allowed. */
function yourAction(state: CrazyEightsState, action: CrazyEightsAction): CrazyEightsState | null {
  if (state.over || state.turn !== 0) return null;
  const options = crazyEightsOptions(state);
  if (action.type === 'PLAY') {
    const { card, suit } = action.payload as { card: number; suit?: CardSuit };
    if (!state.hands[0].includes(card) || !options.play.includes(card)) return null;
    if (isEight(card) && !suit && state.hands[0].length > 1) return null;
    return playCard(state, 0, card, suit);
  }
  if (action.type === 'DRAW') return options.draw ? drawCards(state, 0) : null;
  return options.pass ? passTurn(state, 0) : null;
}

// ---------------------------------------------------------------- Game

export const crazyEightsRules: GameRules<CrazyEightsConfig, CrazyEightsState, CrazyEightsAction, CrazyEightsResult> = {
  gameId: CRAZY_EIGHTS_GAME_ID,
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
    ruleSwitch('drawUntil', 'Draw until you can play'),
    ruleSwitch('twosDrawTwo', 'Twos make the next player draw two', false),
    ruleSwitch('queenSkips', 'Queen of spades skips', false),
  ],
  // The device holds the computers' hands in solo play, so solo results stay off public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const opponents = config.opponents;
    if (opponents !== undefined && (typeof opponents !== 'number' || !Number.isInteger(opponents) || opponents < 1 || opponents > 3)) {
      throw new Error('opponents must be a whole number from 1 to 3');
    }
    return {
      opponents: (opponents as number | undefined) ?? 1,
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      drawUntil: readBool(config, 'drawUntil', true),
      twosDrawTwo: readBool(config, 'twosDrawTwo', false),
      queenSkips: readBool(config, 'queenSkips', false),
    };
  },

  init(seed, config) {
    const rng = createRng(seed).fork('crazy-eights-deal');
    const stock = shuffledDeck(rng);
    const count = config.opponents === 1 ? 7 : 5;
    const hands: number[][] = Array.from({ length: config.opponents + 1 }, () => []);
    for (let k = 0; k < count; k++) for (const hand of hands) hand.push(stock.pop()!);
    // An eight turned up first goes back into the stock and the next card is turned.
    let first = stock.pop()!;
    while (isEight(first)) {
      stock.unshift(first);
      first = stock.pop()!;
    }
    return {
      opponents: config.opponents,
      level: config.level,
      drawUntil: config.drawUntil,
      twosDrawTwo: config.twosDrawTwo,
      queenSkips: config.queenSkips,
      seed,
      hands,
      stock,
      pile: [first],
      suit: null,
      pending: 0,
      drawn: null,
      drewOn: hands.map(() => null),
      eights: hands.map(() => 0),
      turn: 0,
      plies: 0,
      moves: 0,
      played: 0,
      reshuffles: 0,
      log: [],
      logCount: 0,
      over: false,
      opponentPoints: 0,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): CrazyEightsAction | null {
    if (type === 'DRAW') return { type: 'DRAW', payload: {} as Record<string, never> };
    if (type === 'PASS') return { type: 'PASS', payload: {} as Record<string, never> };
    if (type !== 'PLAY' || !isRecord(payload) || !isPlayingCard(payload.card)) return null;
    const suit = payload.suit;
    if (suit !== undefined && !CARD_SUITS.includes(suit as CardSuit)) return null;
    return { type: 'PLAY', payload: suit === undefined ? { card: payload.card } : { card: payload.card, suit: suit as CardSuit } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    const next = yourAction(state, action);
    if (!next) return state;
    const after = cpuTurns({ ...next, moves: state.moves + 1 });
    return !after.over && after.moves >= CRAZY_EIGHTS_MAX_MOVES ? settle(after) : after;
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points =
      state.outcome === 'win'
        ? WIN_BONUS + state.opponentPoints + Math.max(0, SPEED_BONUS - 10 * state.moves)
        : state.outcome === 'draw'
          ? DRAW_BONUS
          : Math.max(0, LOSS_POINTS - crazyEightsHandPoints(state.hands[0]));
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.99, state.played / Math.max(1, state.played + state.hands[0].length))),

  achievements: [
    { id: 'crazy_eights_first_win', name: 'Out first', description: 'Win a round of Crazy Eights', earned: (r) => r.outcome === 'win' },
    { id: 'crazy_eights_hard_win', name: 'Card shark', description: 'Win against the Hard computer', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'crazy_eights_no_eights', name: 'No wild cards', description: 'Win without playing an eight', earned: (r) => r.outcome === 'win' && r.eights === 0 },
    { id: 'crazy_eights_full_table', name: 'Full table', description: 'Win against three computer players', earned: (r) => r.outcome === 'win' && r.opponents >= 3 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    cardsPlayed: state.played,
    cardsLeft: state.hands[0].length,
    opponentPoints: state.opponentPoints,
    moves: state.moves,
    opponents: state.opponents,
    level: state.level,
    eights: state.eights[0],
  }),

  limits: { maxActions: 600, maxDurationMs: () => 30 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },
  race: { ranking: 'score_then_time' },

  // Other players' hands and the stock are hidden: only their sizes show.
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
      if (state.opponents !== 1) return null;
      let next = yourAction(state, action);
      if (!next) return null;
      next = { ...next, moves: state.moves + 1 };
      if (!next.over && next.moves >= CRAZY_EIGHTS_MAX_MOVES * 2) next = settle(next);
      return { state: next, turnOver: next.over || next.turn !== 0 };
    },
    flip: flipCrazyEights,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** Two players: the game from the other player's side, their hand first. */
export function flipCrazyEights(state: CrazyEightsState): CrazyEightsState {
  const swap = (p: number) => (p === 0 ? 1 : p === 1 ? 0 : p);
  const hands = [state.hands[1], state.hands[0]];
  const outcome = state.outcome === 'win' ? 'loss' : state.outcome === 'loss' ? 'win' : state.outcome;
  const known = !hands[1].includes(-1);
  return {
    ...state,
    hands,
    drewOn: [state.drewOn[1], state.drewOn[0]],
    eights: [state.eights[1], state.eights[0]],
    turn: swap(state.turn),
    log: state.log.map((e) => ({ ...e, by: swap(e.by) })),
    winner: state.winner === undefined ? undefined : swap(state.winner),
    outcome,
    opponentPoints: state.over && outcome === 'win' && known ? crazyEightsHandPoints(hands[1]) : state.over ? 0 : state.opponentPoints,
  };
}
