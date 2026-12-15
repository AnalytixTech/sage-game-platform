import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, cardRank, cardSuit, CardSuit, createRng, isPlayingCard, isRecord, LEVEL_RULES_OPTION, makeCard, readBool, readEnum, ruleSwitch, shuffledDeck } from '@sagegames/engine';

export const HEARTS_GAME_ID = 'game_hearts_001';

/**
 * Hearts: you against three computer players, each for themselves. Seats go clockwise from you:
 * 0 you (south), 1 west, 2 north, 3 east. Avoid taking hearts (1 point each) and the queen of
 * spades (13). When someone reaches the target, the lowest score wins. The computers pass and
 * play inside the same step as your move, from the seed, so the server's replay matches.
 */
export type HeartsLevel = 'easy' | 'medium' | 'hard';
export type HeartsPassDir = 'left' | 'right' | 'across' | 'none';

export interface HeartsConfig {
  level: HeartsLevel;
  /** The game ends when someone reaches this score: 100, or 50 for a shorter game. */
  target: number;
  /** Pass three cards before each hand: left, right, across, then a hand with no passing. */
  passing: boolean;
  /** Taking every heart and the queen of spades gives everyone else 26 instead. */
  moon: boolean;
  /** The jack of diamonds takes 10 points off whoever wins it. */
  jackMinusTen: boolean;
}

export interface HeartsPlay {
  by: number;
  card: number;
}

export type HeartsEventKind = 'pass' | 'play' | 'trick' | 'broken' | 'hand' | 'moon' | 'deal';

export interface HeartsLogEntry {
  n: number;
  /** Seat: 0 you, 1 west, 2 north, 3 east; -1 the table. */
  by: number;
  kind: HeartsEventKind;
  card?: number;
  /** Points in a trick just won. */
  points?: number;
  /** Totals after a hand. */
  scores?: number[];
  /** Points each seat took in a finished hand (after the moon rule). */
  hand?: number[];
}

export interface HeartsState {
  level: HeartsLevel;
  target: number;
  passing: boolean;
  moon: boolean;
  jackMinusTen: boolean;
  seed: string;
  /** Hands by seat; others are hidden (-1) in views. */
  hands: number[][];
  phase: 'pass' | 'play';
  /** Hands dealt so far, less one. */
  handNo: number;
  passDir: HeartsPassDir;
  /** Cards you were passed this hand (shown until you play). */
  received: number[];
  /** The trick on the table, in the order played. */
  trick: HeartsPlay[];
  /** The last finished trick and who took it. */
  lastTrick: HeartsPlay[] | null;
  lastWinner: number | null;
  turn: number;
  heartsBroken: boolean;
  /** Every card played this hand, in order (public). */
  plays: HeartsPlay[];
  /** Points each seat has taken this hand. */
  handPoints: number[];
  tricksWon: number[];
  /** Game totals. */
  scores: number[];
  /** The previous hand: points each seat took, and who shot the moon. */
  lastHand: { points: number[]; moon: number | null } | null;
  plies: number;
  /** Your actions. */
  moves: number;
  /** Times you shot the moon. */
  moonShots: number;
  /** Hands in which you took no points. */
  cleanHands: number;
  log: HeartsLogEntry[];
  logCount: number;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface HeartsResult {
  outcome: 'win' | 'loss' | 'draw';
  scores: number[];
  hands: number;
  moonShots: number;
  cleanHands: number;
  level: HeartsLevel;
  target: number;
}

export type HeartsAction = RulesAction<'PASS', { cards: number[] }> | RulesAction<'PLAY', { card: number }>;

export const TWO_OF_CLUBS = makeCard('C', 2);
export const QUEEN_OF_SPADES = makeCard('S', 12);
export const JACK_OF_DIAMONDS = makeCard('D', 11);
const PASS_CYCLE: readonly HeartsPassDir[] = ['left', 'right', 'across', 'none'];
const LOG_SIZE = 40;
/** A game this long ends on the scores as they stand. */
export const HEARTS_MAX_HANDS = 40;
const LEVEL_MULTIPLIER: Record<HeartsLevel, number> = { easy: 1, medium: 1.5, hard: 2 };

/** Rank for winning tricks: ace high (14). */
export const heartsRank = (card: number) => (cardRank(card) === 1 ? 14 : cardRank(card));
export const isHeart = (card: number) => cardSuit(card) === 'H';
/** Points a card is worth to whoever takes it. */
export function heartsCardPoints(card: number, jackMinusTen: boolean): number {
  if (isHeart(card)) return 1;
  if (card === QUEEN_OF_SPADES) return 13;
  if (jackMinusTen && card === JACK_OF_DIAMONDS) return -10;
  return 0;
}
const trickPoints = (trick: readonly HeartsPlay[], jack: boolean) => trick.reduce((sum, p) => sum + heartsCardPoints(p.card, jack), 0);
/** Seat that receives seat `p`'s passed cards. */
export function heartsPassTarget(p: number, dir: HeartsPassDir): number {
  return dir === 'left' ? (p + 1) % 4 : dir === 'right' ? (p + 3) % 4 : dir === 'across' ? (p + 2) % 4 : p;
}

/** The seat winning a trick so far. */
export function heartsTrickWinner(trick: readonly HeartsPlay[]): number {
  const led = cardSuit(trick[0].card);
  let best = trick[0];
  for (const p of trick) if (cardSuit(p.card) === led && heartsRank(p.card) > heartsRank(best.card)) best = p;
  return best.by;
}

type LegalView = Pick<HeartsState, 'trick' | 'plays' | 'heartsBroken'>;

/** The cards `hand` may play on the trick now. */
export function heartsLegalCards(state: LegalView, hand: readonly number[]): number[] {
  const firstTrick = state.plays.length < 4;
  if (state.trick.length === 0) {
    if (firstTrick && hand.includes(TWO_OF_CLUBS)) return [TWO_OF_CLUBS];
    if (state.heartsBroken) return hand.slice();
    const nonHearts = hand.filter((c) => !isHeart(c));
    return nonHearts.length ? nonHearts : hand.slice();
  }
  const led = cardSuit(state.trick[0].card);
  const follow = hand.filter((c) => cardSuit(c) === led);
  if (follow.length) return follow;
  if (firstTrick) {
    // No points on the first trick, unless the hand holds nothing else.
    const clean = hand.filter((c) => !isHeart(c) && c !== QUEEN_OF_SPADES);
    if (clean.length) return clean;
  }
  return hand.slice();
}

/** Your playable cards now (empty when it isn't your turn). */
export function heartsPlayable(state: HeartsState): number[] {
  if (state.over || state.phase !== 'play' || state.turn !== 0) return [];
  return heartsLegalCards(state, state.hands[0]);
}

function log(s: HeartsState, entry: Omit<HeartsLogEntry, 'n'>): HeartsState {
  const n = s.logCount + 1;
  return { ...s, logCount: n, log: [...s.log, { ...entry, n }].slice(-LOG_SIZE) };
}

/** Sort a hand: spades, hearts, clubs, diamonds; low to high (ace high). */
const SUIT_ORDER: readonly CardSuit[] = ['S', 'H', 'C', 'D'];
export const sortHeartsHand = (hand: readonly number[]): number[] =>
  hand.slice().sort((a, b) => SUIT_ORDER.indexOf(cardSuit(a)) - SUIT_ORDER.indexOf(cardSuit(b)) || heartsRank(a) - heartsRank(b));

function deal(s: HeartsState, handNo: number): HeartsState {
  const rng = createRng(s.seed).fork(`hearts-deal-${handNo}`);
  const deck = shuffledDeck(rng);
  const hands = [0, 1, 2, 3].map((p) => sortHeartsHand(deck.slice(p * 13, p * 13 + 13)));
  const passDir = s.passing ? PASS_CYCLE[handNo % 4] : 'none';
  let next: HeartsState = {
    ...s,
    hands,
    handNo,
    passDir,
    phase: passDir === 'none' ? 'play' : 'pass',
    received: [],
    trick: [],
    plays: [],
    heartsBroken: false,
    handPoints: [0, 0, 0, 0],
    tricksWon: [0, 0, 0, 0],
    turn: 0,
  };
  if (handNo > 0) next = log(next, { by: -1, kind: 'deal' });
  return next.phase === 'play' ? startPlay(next) : next;
}

function startPlay(s: HeartsState): HeartsState {
  const leader = s.hands.findIndex((h) => h.includes(TWO_OF_CLUBS));
  return { ...s, phase: 'play', turn: leader < 0 ? 0 : leader };
}

/** Everyone passes three cards at once. `mine` are yours. */
function exchange(s: HeartsState, mine: number[]): HeartsState {
  const chosen = [mine, ...[1, 2, 3].map((p) => chooseHeartsPass(s, p))];
  const hands = s.hands.map((h, p) => h.filter((c) => !chosen[p].includes(c)));
  let received: number[] = [];
  for (let p = 0; p < 4; p++) {
    const to = heartsPassTarget(p, s.passDir);
    hands[to] = [...hands[to], ...chosen[p]];
    if (to === 0) received = chosen[p].slice();
  }
  const next = log({ ...s, hands: hands.map(sortHeartsHand), received, plies: s.plies + 1 }, { by: 0, kind: 'pass' });
  return startPlay(next);
}

function finishHand(s: HeartsState): HeartsState {
  let points = s.handPoints.slice();
  let moonBy: number | null = null;
  // The moon: all 13 hearts and the queen of spades in one seat's tricks.
  for (let p = 0; p < 4; p++) {
    const took = s.plays.length === 52 ? takenBy(s, p) : [];
    if (took.filter(isHeart).length === 13 && took.includes(QUEEN_OF_SPADES)) moonBy = p;
  }
  let state = s;
  if (moonBy !== null && s.moon) {
    const jack = s.jackMinusTen ? jackHolder(s) : -1;
    points = [0, 1, 2, 3].map((p) => (p === moonBy ? 0 : 26) + (p === jack ? -10 : 0));
    state = log(state, { by: moonBy, kind: 'moon' });
  }
  const scores = state.scores.map((v, p) => v + points[p]);
  state = log(
    {
      ...state,
      scores,
      lastHand: { points, moon: moonBy !== null && s.moon ? moonBy : null },
      moonShots: state.moonShots + (moonBy === 0 && s.moon ? 1 : 0),
      cleanHands: state.cleanHands + (points[0] <= 0 && moonBy === null ? 1 : 0),
    },
    { by: -1, kind: 'hand', scores: scores.slice(), hand: points.slice() }
  );
  const top = Math.max(...scores);
  if (top >= state.target || state.handNo + 1 >= HEARTS_MAX_HANDS) return endGame(state);
  return deal(state, state.handNo + 1);
}

function endGame(s: HeartsState): HeartsState {
  const low = Math.min(...s.scores);
  const lows = s.scores.filter((v) => v === low).length;
  const outcome = s.scores[0] === low ? (lows > 1 ? 'draw' : 'win') : 'loss';
  return { ...s, over: true, outcome, turn: -1 };
}

/** The cards seat `p` has taken in tricks this hand. */
function takenBy(s: Pick<HeartsState, 'plays'>, p: number): number[] {
  const out: number[] = [];
  for (let t = 0; t + 4 <= s.plays.length; t += 4) {
    const trick = s.plays.slice(t, t + 4);
    if (heartsTrickWinner(trick) === p) out.push(...trick.map((x) => x.card));
  }
  return out;
}
function jackHolder(s: HeartsState): number {
  for (let p = 0; p < 4; p++) if (takenBy(s, p).includes(JACK_OF_DIAMONDS)) return p;
  return -1;
}

function playCard(s: HeartsState, p: number, card: number): HeartsState {
  const hands = s.hands.slice();
  hands[p] = hands[p].filter((c) => c !== card);
  const play = { by: p, card };
  let state: HeartsState = { ...s, hands, trick: [...s.trick, play], plays: [...s.plays, play], plies: s.plies + 1, received: p === 0 ? [] : s.received };
  state = log(state, { by: p, kind: 'play', card });
  if (!s.heartsBroken && isHeart(card)) state = log({ ...state, heartsBroken: true }, { by: p, kind: 'broken' });
  if (state.trick.length < 4) return { ...state, turn: (p + 1) % 4 };
  const winner = heartsTrickWinner(state.trick);
  const points = trickPoints(state.trick, state.jackMinusTen);
  const handPoints = state.handPoints.slice();
  handPoints[winner] += points;
  const tricksWon = state.tricksWon.slice();
  tricksWon[winner] += 1;
  state = log({ ...state, handPoints, tricksWon, lastTrick: state.trick, lastWinner: winner, trick: [], turn: winner }, { by: winner, kind: 'trick', points });
  return state.plays.length === 52 ? finishHand(state) : state;
}

// ---------------------------------------------------------------- Computer players

/** What a player can work out from the cards played this hand: who is out of which suit. */
export function heartsVoids(plays: readonly HeartsPlay[]): Set<string> {
  const voids = new Set<string>();
  for (let t = 0; t < plays.length; t += 4) {
    const trick = plays.slice(t, t + 4);
    const led = cardSuit(trick[0].card);
    for (const x of trick.slice(1)) if (cardSuit(x.card) !== led) voids.add(`${x.by}${led}`);
  }
  return voids;
}

/** Three cards for seat `p` to pass: the queen of spades and high spades, high hearts, and short suits to empty. */
export function chooseHeartsPass(state: HeartsState, p: number, level: HeartsLevel = state.level): number[] {
  const hand = state.hands[p];
  const rng = createRng(`${state.seed}|${state.plies}|pass|${p}`).fork('hearts-cpu');
  if (level === 'easy') return rng.shuffle(hand).slice(0, 3);
  const bySuit = (s: CardSuit) => hand.filter((c) => cardSuit(c) === s);
  const spades = bySuit('S');
  const hasQueen = hand.includes(QUEEN_OF_SPADES);
  const lowSpades = spades.filter((c) => heartsRank(c) < 12).length;
  const scored = hand.map((c) => {
    const r = heartsRank(c);
    const suit = cardSuit(c);
    let danger = r;
    if (c === QUEEN_OF_SPADES) danger = level === 'hard' && lowSpades >= 4 ? 6 : 60;
    else if (suit === 'S' && r > 12) danger = hasQueen || lowSpades < 3 ? 40 + r : 8;
    else if (suit === 'S') danger = r * 0.4;
    else if (suit === 'H') danger = r * 1.6;
    else {
      const len = bySuit(suit).length;
      // Emptying a short suit lets you throw points later.
      if (len <= 2) danger += level === 'hard' ? 14 - len * 2 : 6;
      if (c === TWO_OF_CLUBS) danger -= 4;
    }
    if (state.jackMinusTen && c === JACK_OF_DIAMONDS) danger = -20;
    return { c, danger };
  });
  scored.sort((a, b) => b.danger - a.danger || a.c - b.c);
  return scored.slice(0, 3).map((x) => x.c);
}

/**
 * Seat `p`'s card. Easy plays any legal card. Medium ducks under the winning card, throws the queen
 * and high hearts when it can't follow, and knows who has run out of a suit. Hard also counts the
 * cards played this hand: it knows when its card is the highest left, hunts the queen of spades
 * with low spades, and stops another player from taking every point.
 */
export function chooseHeartsCard(state: HeartsState, p: number, level: HeartsLevel = state.level): number {
  const hand = state.hands[p];
  const legal = heartsLegalCards(state, hand);
  if (legal.length === 1) return legal[0];
  const rng = createRng(`${state.seed}|${state.plies}|${p}`).fork('hearts-cpu');
  if (level === 'easy') return rng.pick(legal);
  const hard = level === 'hard';
  const jack = state.jackMinusTen;
  const voids = heartsVoids(state.plays);
  const played = new Set(state.plays.map((x) => x.card));
  const queenOut = !played.has(QUEEN_OF_SPADES) && !hand.includes(QUEEN_OF_SPADES);
  // Hard watches for a player taking every point (shooting the moon).
  const taken = state.handPoints;
  const pointsSoFar = state.plays.filter((x, i) => i < state.plays.length - state.trick.length && heartsCardPoints(x.card, false) > 0).length;
  const shooter = hard && state.moon ? [0, 1, 2, 3].find((q) => q !== p && taken[q] >= 8 && taken.every((v, k) => k === q || v <= 0) && pointsSoFar > 0) : undefined;
  /** Higher cards of the same suit still out in other hands. */
  const higherOut = (c: number) => {
    let n = 0;
    for (let r = heartsRank(c) + 1; r <= 14; r++) {
      const other = makeCard(cardSuit(c), r === 14 ? 1 : r);
      if (!played.has(other) && !hand.includes(other)) n++;
    }
    return n;
  };
  const trick = state.trick;

  if (trick.length === 0) {
    // Leading.
    let best = legal[0];
    let bestCost = Infinity;
    for (const c of legal) {
      const suit = cardSuit(c);
      const r = heartsRank(c);
      let cost = r;
      const othersVoid = [1, 2, 3].some((k) => voids.has(`${(p + k) % 4}${suit}`));
      if (suit === 'S' && hand.includes(QUEEN_OF_SPADES)) cost += c === QUEEN_OF_SPADES ? 40 : 12;
      if (suit === 'S' && r > 12 && (queenOut || (!hard && !played.has(QUEEN_OF_SPADES)))) cost += 30;
      if (suit === 'H') cost += 3;
      if (othersVoid) cost += r > 8 ? 20 : 6;
      if (hard) {
        const out = higherOut(c);
        if (out === 0) cost += suit === 'H' ? 15 : othersVoid ? 25 : 8;
        // Flush the queen out with a low spade.
        if (suit === 'S' && queenOut && r < 12) cost -= 8;
        if (shooter !== undefined && suit === 'H' && out > 0) cost -= 6;
      }
      cost += rng.int(3) * 0.1;
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
    }
    return best;
  }

  const led = cardSuit(trick[0].card);
  const winnerSeat = heartsTrickWinner(trick);
  const winning = trick.find((x) => x.by === winnerSeat)!.card;
  const pts = trickPoints(trick, jack);
  const last = trick.length === 3;
  const following = cardSuit(legal[0]) === led && legal.every((c) => cardSuit(c) === led);

  if (following) {
    const under = legal.filter((c) => heartsRank(c) < heartsRank(winning));
    const over = legal.filter((c) => heartsRank(c) > heartsRank(winning));
    // Stop a moon: take a trick with points from the shooter.
    if (shooter !== undefined && winnerSeat === shooter && pts > 0 && over.length) return lowest(over.filter((c) => c !== QUEEN_OF_SPADES).length ? over.filter((c) => c !== QUEEN_OF_SPADES) : over);
    if (led === 'S' && hand.includes(QUEEN_OF_SPADES) && heartsRank(winning) > 12) return QUEEN_OF_SPADES;
    if (under.length) {
      // Duck as high as you safely can, but keep the queen of spades out of your own trick.
      const safe = under.filter((c) => c !== QUEEN_OF_SPADES);
      return highest(safe.length ? safe : under);
    }
    // Every card wins: if last with no points, win with the highest; otherwise the lowest.
    const noQueen = over.filter((c) => c !== QUEEN_OF_SPADES);
    const pool = noQueen.length ? noQueen : over;
    if (last && pts <= 0) return highest(pool);
    if (hard && !last && pts <= 0 && led !== 'H' && ![1, 2, 3].slice(trick.length).some((k) => voids.has(`${(p + k) % 4}${led}`))) return highest(pool);
    return lowest(pool);
  }

  // Can't follow: throw something away.
  if (shooter !== undefined && winnerSeat === shooter) {
    const harmless = legal.filter((c) => heartsCardPoints(c, jack) <= 0);
    if (harmless.length) return highest(harmless);
  }
  if (legal.includes(QUEEN_OF_SPADES)) return QUEEN_OF_SPADES;
  if (jack && legal.includes(JACK_OF_DIAMONDS) && legal.length > 1) {
    // Keep the jack of diamonds to win later.
    const rest = legal.filter((c) => c !== JACK_OF_DIAMONDS);
    return discardChoice(rest, hand, state, hard, queenOut, played);
  }
  return discardChoice(legal, hand, state, hard, queenOut, played);
}

function discardChoice(legal: number[], hand: readonly number[], state: HeartsState, hard: boolean, queenOut: boolean, played: Set<number>): number {
  const highSpades = legal.filter((c) => cardSuit(c) === 'S' && heartsRank(c) > 12);
  if (highSpades.length && (queenOut || (!hard && !played.has(QUEEN_OF_SPADES) && !hand.includes(QUEEN_OF_SPADES)))) return highest(highSpades);
  const hearts = legal.filter(isHeart);
  if (hearts.length) return highest(hearts);
  // The highest card, from the shortest suit.
  let best = legal[0];
  let bestScore = -Infinity;
  for (const c of legal) {
    const len = hand.filter((x) => cardSuit(x) === cardSuit(c)).length;
    const score = heartsRank(c) * 2 - len * (hard ? 2 : 1);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  void state;
  return best;
}

const highest = (cards: readonly number[]) => cards.reduce((a, b) => (heartsRank(b) > heartsRank(a) ? b : a));
const lowest = (cards: readonly number[]) => cards.reduce((a, b) => (heartsRank(b) < heartsRank(a) ? b : a));

/** Computers play until it is your turn (or the game ends). */
function cpuTurns(s: HeartsState): HeartsState {
  let state = s;
  for (let i = 0; i < 400 && !state.over && state.phase === 'play' && state.turn !== 0; i++) {
    state = playCard(state, state.turn, chooseHeartsCard(state, state.turn));
  }
  return state;
}

// ---------------------------------------------------------------- Game

export const heartsRules: GameRules<HeartsConfig, HeartsState, HeartsAction, HeartsResult> = {
  gameId: HEARTS_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'target',
      label: 'Game to',
      choices: [
        { value: 100, label: '100 points' },
        { value: 50, label: '50 points (shorter)' },
      ],
    },
    ruleSwitch('passing', 'Pass three cards'),
    ruleSwitch('moon', 'Shooting the moon'),
    ruleSwitch('jackMinusTen', 'Jack of diamonds minus ten', false),
  ],
  // The device holds the computers' hands in solo play, so solo results stay off public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const target = config.target;
    if (target !== undefined && target !== 100 && target !== 50) throw new Error('target must be 100 or 50');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      target: (target as number | undefined) ?? 100,
      passing: readBool(config, 'passing', true),
      moon: readBool(config, 'moon', true),
      jackMinusTen: readBool(config, 'jackMinusTen', false),
    };
  },

  init(seed, config) {
    const base: HeartsState = {
      level: config.level,
      target: config.target,
      passing: config.passing,
      moon: config.moon,
      jackMinusTen: config.jackMinusTen,
      seed,
      hands: [[], [], [], []],
      phase: 'pass',
      handNo: 0,
      passDir: 'left',
      received: [],
      trick: [],
      lastTrick: null,
      lastWinner: null,
      turn: 0,
      heartsBroken: false,
      plays: [],
      handPoints: [0, 0, 0, 0],
      tricksWon: [0, 0, 0, 0],
      scores: [0, 0, 0, 0],
      lastHand: null,
      plies: 0,
      moves: 0,
      moonShots: 0,
      cleanHands: 0,
      log: [],
      logCount: 0,
      over: false,
      elapsedMs: 0,
    };
    return cpuTurns(deal(base, 0));
  },

  parseAction(type, payload): HeartsAction | null {
    if (!isRecord(payload)) return null;
    if (type === 'PLAY') return isPlayingCard(payload.card) ? { type: 'PLAY', payload: { card: payload.card } } : null;
    if (type === 'PASS') {
      const cards = payload.cards;
      if (!Array.isArray(cards) || cards.length !== 3 || !cards.every(isPlayingCard) || new Set(cards).size !== 3) return null;
      return { type: 'PASS', payload: { cards: cards.slice() as number[] } };
    }
    return null;
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over || state.turn !== 0) return state;
    let next: HeartsState;
    if (action.type === 'PASS') {
      if (state.phase !== 'pass') return state;
      const cards = (action.payload as { cards: number[] }).cards;
      if (!cards.every((c) => state.hands[0].includes(c))) return state;
      next = exchange(state, cards);
    } else {
      const card = (action.payload as { card: number }).card;
      if (state.phase !== 'play' || !heartsPlayable(state).includes(card)) return state;
      next = playCard(state, 0, card);
    }
    return cpuTurns({ ...next, moves: state.moves + 1 });
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const mine = state.scores[0];
    const others = state.scores.slice(1);
    const bestOther = Math.min(...others);
    const low = Math.min(...state.scores);
    const points =
      state.outcome === 'win' ? 600 + 10 * (bestOther - mine) : state.outcome === 'draw' ? 300 : Math.max(0, 250 - 5 * (mine - low));
    return Math.round(points * LEVEL_MULTIPLIER[state.level] * (state.target === 100 ? 1 : 0.6));
  },

  progress: (state) => (state.over ? 1 : Math.min(0.99, Math.max(...state.scores) / state.target)),

  achievements: [
    { id: 'hearts_first_win', name: 'Lowest score', description: 'Win a game of Hearts', earned: (r) => r.outcome === 'win' },
    { id: 'hearts_hard_win', name: 'Heartbreaker', description: 'Win against the Hard computers', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'hearts_moon', name: 'Over the moon', description: 'Take every heart and the queen of spades in one hand', earned: (r) => r.moonShots > 0 },
    { id: 'hearts_clean', name: 'Clean sweep', description: 'Win a game to 100 with three hands where you took no points', earned: (r) => r.outcome === 'win' && r.target === 100 && r.cleanHands >= 3 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    scores: state.scores.slice(),
    hands: state.handNo + 1,
    moonShots: state.moonShots,
    cleanHands: state.cleanHands,
    level: state.level,
    target: state.target,
  }),

  limits: { maxActions: 1200, maxDurationMs: () => 2 * 60 * 60 * 1000, minActionIntervalMs: 150, allowPause: true },
  race: { ranking: 'score_then_time' },

  // The computers' hands are hidden: only how many cards each holds shows.
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    hands: state.hands.map((h, i) => (i === 0 ? h.slice() : h.map(() => -1))),
  }),
};
