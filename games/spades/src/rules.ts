import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, CardSuit, cardRank, cardSuit, createRng, isPlayingCard, isRecord, LEVEL_RULES_OPTION, makeCard, readBool, readEnum, ruleSwitch, shuffledDeck } from '@sagegames/engine';

export const SPADES_GAME_ID = 'game_spades_001';

/**
 * Spades: you and a computer partner (sitting across, north) against two computers (west and
 * east). Seats go clockwise from you: 0 you, 1 west, 2 north, 3 east; seats 0 and 2 are a team.
 * Each player bids the tricks they expect to take; spades always beat the other suits. A team
 * that makes its bid scores 10 a trick, one that falls short loses as much. The computers bid
 * and play inside the same step as your move, from the seed, so the server's replay matches.
 */
export type SpadesLevel = 'easy' | 'medium' | 'hard';

export interface SpadesConfig {
  level: SpadesLevel;
  /** The game ends when a team reaches this score: 500, or 300 for a shorter game. */
  target: number;
  /** A bid of nothing ("nil"): 100 points if that player takes no trick, else 100 lost. */
  nil: boolean;
  /** Every ten tricks over a team's bids ("bags") costs 100 points. */
  bagPenalty: boolean;
}

export interface SpadesPlay {
  by: number;
  card: number;
}

export type SpadesEventKind = 'bid' | 'play' | 'trick' | 'broken' | 'hand' | 'deal';

export interface SpadesLogEntry {
  n: number;
  /** Seat: 0 you, 1 west, 2 north (your partner), 3 east; -1 the table. */
  by: number;
  kind: SpadesEventKind;
  card?: number;
  bid?: number;
  /** A finished hand: points and bags each team made (yours first), and the totals after it. */
  points?: number[];
  bags?: number[];
  scores?: number[];
}

/** One finished hand, for the score sheet. */
export interface SpadesHandSummary {
  bids: number[];
  tricks: number[];
  /** Points each team made this hand: [your team, theirs]. */
  points: number[];
  /** Overtricks (bags) each team took this hand. */
  bags: number[];
  /** Bag penalties each team paid this hand (100 each). */
  penalties: number[];
}

export interface SpadesState {
  level: SpadesLevel;
  target: number;
  nil: boolean;
  bagPenalty: boolean;
  seed: string;
  /** Hands by seat; the others are hidden (-1) in views. */
  hands: number[][];
  phase: 'bid' | 'play';
  handNo: number;
  dealer: number;
  /** Each seat's bid this hand (null until made). */
  bids: (number | null)[];
  trick: SpadesPlay[];
  lastTrick: SpadesPlay[] | null;
  lastWinner: number | null;
  turn: number;
  spadesBroken: boolean;
  /** Every card played this hand, in order (public). */
  plays: SpadesPlay[];
  tricksWon: number[];
  /** Game totals: [your team, theirs]. */
  scores: number[];
  /** Bags carried towards the next penalty: [your team, theirs]. */
  bagCount: number[];
  lastHand: SpadesHandSummary | null;
  plies: number;
  /** Your actions. */
  moves: number;
  /** Nil bids you made. */
  nilsMade: number;
  /** Hands in which your team fell short of its bid. */
  setHands: number;
  log: SpadesLogEntry[];
  logCount: number;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface SpadesResult {
  outcome: 'win' | 'loss' | 'draw';
  scores: number[];
  hands: number;
  nilsMade: number;
  setHands: number;
  level: SpadesLevel;
  target: number;
}

export type SpadesAction = RulesAction<'BID', { bid: number }> | RulesAction<'PLAY', { card: number }>;

const LOG_SIZE = 40;
/** A game this long ends on the scores as they stand. */
export const SPADES_MAX_HANDS = 40;
const LEVEL_MULTIPLIER: Record<SpadesLevel, number> = { easy: 1, medium: 1.5, hard: 2 };

/** Rank for winning tricks: ace high (14). */
export const spadesRank = (card: number) => (cardRank(card) === 1 ? 14 : cardRank(card));
export const isSpade = (card: number) => cardSuit(card) === 'S';
/** Seats 0 and 2 are team 0 (yours); 1 and 3 team 1. */
export const spadesTeam = (seat: number) => seat % 2;
export const spadesPartner = (seat: number) => (seat + 2) % 4;

/** The seat winning a trick so far: the highest spade, or else the highest card of the suit led. */
export function spadesTrickWinner(trick: readonly SpadesPlay[]): number {
  const led = cardSuit(trick[0].card);
  const power = (c: number) => (isSpade(c) ? 100 : cardSuit(c) === led ? 0 : -100) + spadesRank(c);
  let best = trick[0];
  for (const p of trick) if (power(p.card) > power(best.card)) best = p;
  return best.by;
}

type LegalView = Pick<SpadesState, 'trick' | 'spadesBroken'>;

/** The cards `hand` may play on the trick now. */
export function spadesLegalCards(state: LegalView, hand: readonly number[]): number[] {
  if (state.trick.length === 0) {
    if (state.spadesBroken) return hand.slice();
    const others = hand.filter((c) => !isSpade(c));
    return others.length ? others : hand.slice();
  }
  const led = cardSuit(state.trick[0].card);
  const follow = hand.filter((c) => cardSuit(c) === led);
  return follow.length ? follow : hand.slice();
}

/** Your playable cards now (empty when it isn't your turn to play). */
export function spadesPlayable(state: SpadesState): number[] {
  if (state.over || state.phase !== 'play' || state.turn !== 0) return [];
  return spadesLegalCards(state, state.hands[0]);
}

/** The bids you may make: 1 to 13, and 0 (nil) with nil bids on. */
export function spadesBidChoices(state: Pick<SpadesState, 'nil'>): number[] {
  return Array.from({ length: 14 }, (_, i) => i).filter((b) => b > 0 || state.nil);
}

/** Sort a hand: spades, hearts, clubs, diamonds; low to high (ace high). */
const SUIT_ORDER: readonly CardSuit[] = ['S', 'H', 'C', 'D'];
export const sortSpadesHand = (hand: readonly number[]): number[] =>
  hand.slice().sort((a, b) => SUIT_ORDER.indexOf(cardSuit(a)) - SUIT_ORDER.indexOf(cardSuit(b)) || spadesRank(a) - spadesRank(b));

/**
 * Points for one hand, by team. A team's bid is the sum of its players' bids other than nil; it
 * makes the bid with those players' tricks. Made: 10 a trick bid plus 1 for each extra trick (a
 * bag). Short: 10 a trick bid lost. Nil: 100 won if that player takes no trick, else lost; the
 * tricks a nil player takes count as bags. With the bag penalty, each ten bags costs 100.
 */
export function scoreSpadesHand(
  bids: readonly number[],
  tricks: readonly number[],
  bagCount: readonly number[],
  bagPenalty: boolean
): { points: number[]; bags: number[]; penalties: number[]; bagCount: number[]; set: boolean[] } {
  const points = [0, 0];
  const bags = [0, 0];
  const penalties = [0, 0];
  const counts = bagCount.slice();
  const set = [false, false];
  for (const team of [0, 1]) {
    let contract = 0;
    let made = 0;
    for (const s of [team, team + 2]) {
      if (bids[s] === 0) {
        points[team] += tricks[s] === 0 ? 100 : -100;
        bags[team] += tricks[s];
      } else {
        contract += bids[s];
        made += tricks[s];
      }
    }
    if (contract > 0 && made >= contract) {
      points[team] += 10 * contract;
      bags[team] += made - contract;
    } else if (contract > 0) {
      points[team] -= 10 * contract;
      set[team] = true;
    }
    points[team] += bags[team];
    counts[team] += bags[team];
    while (bagPenalty && counts[team] >= 10) {
      counts[team] -= 10;
      points[team] -= 100;
      penalties[team] += 1;
    }
  }
  return { points, bags, penalties, bagCount: counts, set };
}

function log(s: SpadesState, entry: Omit<SpadesLogEntry, 'n'>): SpadesState {
  const n = s.logCount + 1;
  return { ...s, logCount: n, log: [...s.log, { ...entry, n }].slice(-LOG_SIZE) };
}

function deal(s: SpadesState, handNo: number): SpadesState {
  const rng = createRng(s.seed).fork(`spades-deal-${handNo}`);
  const deck = shuffledDeck(rng);
  const hands = [0, 1, 2, 3].map((p) => sortSpadesHand(deck.slice(p * 13, p * 13 + 13)));
  // East deals the first hand, so you bid and lead first; the deal then passes clockwise.
  const dealer = (3 + handNo) % 4;
  const next: SpadesState = {
    ...s,
    hands,
    handNo,
    dealer,
    phase: 'bid',
    bids: [null, null, null, null],
    trick: [],
    plays: [],
    lastTrick: null,
    lastWinner: null,
    spadesBroken: false,
    tricksWon: [0, 0, 0, 0],
    turn: (dealer + 1) % 4,
  };
  return handNo > 0 ? log(next, { by: -1, kind: 'deal' }) : next;
}

function makeBid(s: SpadesState, p: number, bid: number): SpadesState {
  const bids = s.bids.slice();
  bids[p] = bid;
  const state = log({ ...s, bids, plies: s.plies + 1 }, { by: p, kind: 'bid', bid });
  // Bidding done: the player left of the dealer leads.
  if (bids.every((b) => b !== null)) return { ...state, phase: 'play', turn: (s.dealer + 1) % 4 };
  return { ...state, turn: (p + 1) % 4 };
}

function finishHand(s: SpadesState): SpadesState {
  const bids = s.bids.map((b) => b ?? 0);
  const r = scoreSpadesHand(bids, s.tricksWon, s.bagCount, s.bagPenalty);
  const scores = [s.scores[0] + r.points[0], s.scores[1] + r.points[1]];
  const state = log(
    {
      ...s,
      scores,
      bagCount: r.bagCount,
      lastHand: { bids, tricks: s.tricksWon.slice(), points: r.points, bags: r.bags, penalties: r.penalties },
      nilsMade: s.nilsMade + (bids[0] === 0 && s.tricksWon[0] === 0 ? 1 : 0),
      setHands: s.setHands + (r.set[0] ? 1 : 0),
    },
    { by: -1, kind: 'hand', points: r.points.slice(), bags: r.bags.slice(), scores: scores.slice() }
  );
  // A team at the target wins, unless both are level (then play on).
  const decided = Math.max(...scores) >= s.target && scores[0] !== scores[1];
  if (decided || s.handNo + 1 >= SPADES_MAX_HANDS) {
    const outcome = scores[0] > scores[1] ? 'win' : scores[0] < scores[1] ? 'loss' : 'draw';
    return { ...state, over: true, outcome, turn: -1 };
  }
  return deal(state, s.handNo + 1);
}

function playCard(s: SpadesState, p: number, card: number): SpadesState {
  const hands = s.hands.slice();
  hands[p] = hands[p].filter((c) => c !== card);
  const play = { by: p, card };
  let state: SpadesState = { ...s, hands, trick: [...s.trick, play], plays: [...s.plays, play], plies: s.plies + 1 };
  state = log(state, { by: p, kind: 'play', card });
  if (!s.spadesBroken && isSpade(card)) state = log({ ...state, spadesBroken: true }, { by: p, kind: 'broken' });
  if (state.trick.length < 4) return { ...state, turn: (p + 1) % 4 };
  const winner = spadesTrickWinner(state.trick);
  const tricksWon = state.tricksWon.slice();
  tricksWon[winner] += 1;
  state = log({ ...state, tricksWon, lastTrick: state.trick, lastWinner: winner, trick: [], turn: winner }, { by: winner, kind: 'trick' });
  return state.plays.length === 52 ? finishHand(state) : state;
}

// ---------------------------------------------------------------- Computer players

/** Who has shown out of which suit this hand ("2H": north has no hearts). */
export function spadesVoids(plays: readonly SpadesPlay[]): Set<string> {
  const voids = new Set<string>();
  for (let t = 0; t < plays.length; t += 4) {
    const trick = plays.slice(t, t + 4);
    const led = cardSuit(trick[0].card);
    for (const x of trick.slice(1)) if (cardSuit(x.card) !== led) voids.add(`${x.by}${led}`);
  }
  return voids;
}

/** Tricks a hand should take, counted the usual way: high cards, long spades and short side suits. */
export function spadesHandEstimate(hand: readonly number[]): number {
  const spades = hand.filter(isSpade);
  const n = spades.length;
  let est = 0;
  for (const c of spades) {
    const r = spadesRank(c);
    if (r === 14) est += 1;
    else if (r === 13) est += n >= 2 ? 1 : 0.4;
    else if (r === 12) est += n >= 3 ? 0.8 : 0.25;
    else if (r === 11) est += n >= 4 ? 0.5 : 0;
  }
  est += Math.max(0, n - 3) * 0.85;
  for (const suit of ['H', 'C', 'D'] as const) {
    const cards = hand.filter((c) => cardSuit(c) === suit);
    const len = cards.length;
    for (const c of cards) {
      const r = spadesRank(c);
      if (r === 14) est += len <= 5 ? 0.95 : 0.7;
      else if (r === 13) est += len >= 2 ? (len <= 4 ? 0.75 : 0.5) : 0.2;
      else if (r === 12) est += len >= 3 && len <= 4 ? 0.3 : 0;
    }
    // Short side suits let the spades trump.
    if (n >= 2) est += len === 0 ? Math.min(1.2, (n - 1) * 0.5) : len === 1 ? 0.5 : len === 2 && n >= 3 ? 0.2 : 0;
  }
  return est;
}

/** Whether a hand is safe to bid nil: no high spades, few spades and no aces or kings. */
function nilSafe(hand: readonly number[], hard: boolean): boolean {
  const spades = hand.filter(isSpade);
  if (spades.length > 3 || spades.some((c) => spadesRank(c) >= (hard ? 11 : 10))) return false;
  for (const suit of ['H', 'C', 'D'] as const) {
    const cards = hand.filter((c) => cardSuit(c) === suit).map(spadesRank);
    if (cards.includes(14) || cards.includes(13)) return false;
    // A short suit of high cards leaves nothing low to duck with.
    if (cards.length && cards.length <= 2 && Math.min(...cards) >= 10) return false;
  }
  return true;
}

/**
 * Seat `p`'s bid. Easy counts roughly and never bids nil; medium counts high cards, long spades and
 * short suits, and bids nil with a safe hand; hard also weighs its partner's bid, the total bid
 * round the table and the score.
 */
export function chooseSpadesBid(state: SpadesState, p: number, level: SpadesLevel = state.level): number {
  const hand = state.hands[p];
  const rng = createRng(`${state.seed}|${state.plies}|bid|${p}`).fork('spades-cpu');
  const est = spadesHandEstimate(hand);
  if (level === 'easy') return Math.max(1, Math.min(13, Math.round(est + rng.int(3) - 1)));
  const hard = level === 'hard';
  const partnerBid = state.bids[spadesPartner(p)];
  if (state.nil && est < (hard ? 1.6 : 1.2) && nilSafe(hand, hard) && partnerBid !== 0) return 0;
  let bid = est;
  if (hard) {
    // Partner bid nil: cover for them, so expect a little more.
    if (partnerBid === 0) bid += 0.6;
    const others = state.bids.reduce<number>((sum, b, s) => sum + (s !== p && b !== null ? b : 0), 0);
    // Too many tricks bid round the table: someone will fall short, so trim.
    if (others + bid > 13) bid -= 0.5;
    // Close to the target with the lead: bid safe.
    const team = spadesTeam(p);
    if (state.scores[team] > state.scores[1 - team] && state.scores[team] >= state.target - 100) bid -= 0.4;
  }
  return Math.max(1, Math.min(13, Math.round(bid)));
}

const highest = (cards: readonly number[]) => cards.reduce((a, b) => (spadesRank(b) > spadesRank(a) ? b : a));
const lowest = (cards: readonly number[]) => cards.reduce((a, b) => (spadesRank(b) < spadesRank(a) ? b : a));
/** Cards other than spades, when there are any. */
const sidesFirst = (cards: readonly number[]) => (cards.some((c) => !isSpade(c)) ? cards.filter((c) => !isSpade(c)) : cards.slice());

/**
 * Seat `p`'s card. Easy plays any legal card. Medium plays by the book: low when its partner has
 * the trick, the lowest card that wins when it needs tricks, second hand low and third hand high,
 * trumps a side suit it is out of, and guards a nil (its own or its partner's) or tries to break
 * an opponent's. Hard also counts the cards played this hand, so it knows which cards are the
 * highest left and who is out of a suit, and stops taking tricks it doesn't need when bags cost.
 */
export function chooseSpadesCard(state: SpadesState, p: number, level: SpadesLevel = state.level): number {
  const hand = state.hands[p];
  const legal = spadesLegalCards(state, hand);
  if (legal.length === 1) return legal[0];
  const rng = createRng(`${state.seed}|${state.plies}|${p}`).fork('spades-cpu');
  if (level === 'easy') return rng.pick(legal);
  const hard = level === 'hard';
  const partner = spadesPartner(p);
  const opponents = [(p + 1) % 4, (p + 3) % 4];
  const bids = state.bids.map((b) => b ?? 0);
  const myNil = bids[p] === 0;
  const partnerNil = bids[partner] === 0 && state.tricksWon[partner] === 0;
  const oppNil = opponents.filter((s) => bids[s] === 0 && state.tricksWon[s] === 0);
  const sideNeed = (seats: number[]) => seats.reduce((sum, s) => sum + (bids[s] === 0 ? 0 : bids[s] - state.tricksWon[s]), 0);
  const need = sideNeed([p, partner]);
  const oppNeed = sideNeed(opponents);
  const tricksLeft = 13 - Math.floor(state.plays.length / 4);
  // Hard stops taking tricks once the bid is made, unless the other team can still be set.
  const canSet = oppNeed > 0 && oppNeed > tricksLeft - Math.max(0, need) - 1;
  const wantTricks = !myNil && (need > 0 || !hard || !state.bagPenalty || canSet);
  const played = new Set(state.plays.map((x) => x.card));
  const voids = spadesVoids(state.plays);
  /** No higher card of this suit is left in another hand. */
  const isTop = (c: number) => {
    for (let r = spadesRank(c) + 1; r <= 14; r++) {
      const other = makeCard(cardSuit(c), r === 14 ? 1 : r);
      if (!played.has(other) && !hand.includes(other)) return false;
    }
    return true;
  };
  /** A sure winner as this level sees it: hard counts cards, medium trusts aces. */
  const sure = (c: number) => (hard ? isTop(c) : spadesRank(c) === 14);
  const trick = state.trick;

  if (trick.length === 0) {
    // Leading.
    if (myNil) return lowest(sidesFirst(legal));
    // Lead high so a nil partner can play under it.
    if (partnerNil) return highest(sidesFirst(legal));
    // Lead low to make a nil opponent take something.
    if (oppNil.length) return lowest(legal);
    if (wantTricks) {
      const winners = legal.filter((c) => sure(c) && (isSpade(c) || !opponents.some((s) => voids.has(`${s}${cardSuit(c)}`))));
      if (winners.length) return lowest(winners);
    }
    // Low from a long side suit (keeping spades to trump with), or into the partner's void.
    let best = legal[0];
    let bestScore = -Infinity;
    for (const c of legal) {
      const suit = cardSuit(c);
      const len = hand.filter((x) => cardSuit(x) === suit).length;
      let score = len * 2 - spadesRank(c);
      if (isSpade(c) && wantTricks) score -= 4;
      if (hard && !isSpade(c) && voids.has(`${partner}${suit}`) && !voids.has(`${partner}S`)) score += 8;
      if (hard && !isSpade(c) && opponents.some((s) => voids.has(`${s}${suit}`))) score -= 6;
      score += rng.int(3) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  const winnerSeat = spadesTrickWinner(trick);
  const winningCard = trick.find((x) => x.by === winnerSeat)!.card;
  const last = trick.length === 3;
  const later = Array.from({ length: 3 - trick.length }, (_, k) => (p + k + 1) % 4);
  const winners = legal.filter((c) => spadesTrickWinner([...trick, { by: p, card: c }]) === p);
  const losers = legal.filter((c) => !winners.includes(c));
  const led = cardSuit(trick[0].card);
  const following = legal.every((c) => cardSuit(c) === led);

  if (myNil) {
    // The highest card that still loses; if every card wins, the lowest.
    if (losers.length) return highest(sidesFirst(losers));
    return lowest(legal);
  }
  if (partnerNil && winners.length && (winnerSeat === partner || later.includes(partner))) {
    // Take the trick over the nil partner, or play high before they must play.
    return last ? lowest(winners) : highest(winners);
  }
  if (oppNil.includes(winnerSeat) && losers.length) return highest(losers);
  if (oppNil.some((s) => later.includes(s)) && losers.length) return lowest(losers);

  const partnerWinning = winnerSeat === partner;
  const oppsAfterVoid = later.some((s) => s !== partner && voids.has(`${s}${led}`) && !voids.has(`${s}S`));
  const partnerSafe =
    partnerWinning &&
    (last ||
      (hard
        ? isTop(winningCard) && (isSpade(winningCard) || !oppsAfterVoid)
        : spadesRank(winningCard) >= 13 && (isSpade(winningCard) || cardSuit(winningCard) === led)));
  if (partnerSafe || !wantTricks || !winners.length) {
    // Nothing to win here: shed something cheap.
    const pool = losers.length ? losers : legal;
    if (following) return lowest(pool);
    const sides = pool.filter((c) => !isSpade(c));
    if (!sides.length) return lowest(pool);
    // Discard from the shortest side suit, to trump it later.
    const len = (c: number) => hand.filter((x) => cardSuit(x) === cardSuit(c)).length;
    return sides.reduce((a, b) => (len(b) < len(a) || (len(b) === len(a) && spadesRank(b) < spadesRank(a)) ? b : a));
  }
  // We want this trick.
  if (last) return lowest(winners);
  if (following) {
    const top = winners.filter(sure);
    if (top.length && !(hard && oppsAfterVoid)) return lowest(top);
    // Second hand low; third hand high.
    if (trick.length === 1 && losers.length) return lowest(losers);
    return highest(winners);
  }
  // Trump: the lowest spade that wins, or a higher one if an opponent after may trump too.
  return hard && oppsAfterVoid ? highest(winners) : lowest(winners);
}

/** Computers bid and play until it is your turn (or the game ends). */
function cpuTurns(s: SpadesState): SpadesState {
  let state = s;
  for (let i = 0; i < 400 && !state.over && state.turn !== 0; i++) {
    const p = state.turn;
    state = state.phase === 'bid' ? makeBid(state, p, chooseSpadesBid(state, p)) : playCard(state, p, chooseSpadesCard(state, p));
  }
  return state;
}

// ---------------------------------------------------------------- Game

export const spadesRules: GameRules<SpadesConfig, SpadesState, SpadesAction, SpadesResult> = {
  gameId: SPADES_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'target',
      label: 'Game to',
      choices: [
        { value: 500, label: '500 points' },
        { value: 300, label: '300 points (shorter)' },
      ],
    },
    ruleSwitch('nil', 'Nil bids'),
    ruleSwitch('bagPenalty', 'Bag penalty'),
  ],
  // The device holds the computers' hands in solo play, so solo results stay off public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const target = config.target;
    if (target !== undefined && target !== 500 && target !== 300) throw new Error('target must be 500 or 300');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      target: (target as number | undefined) ?? 500,
      nil: readBool(config, 'nil', true),
      bagPenalty: readBool(config, 'bagPenalty', true),
    };
  },

  init(seed, config) {
    const base: SpadesState = {
      level: config.level,
      target: config.target,
      nil: config.nil,
      bagPenalty: config.bagPenalty,
      seed,
      hands: [[], [], [], []],
      phase: 'bid',
      handNo: 0,
      dealer: 3,
      bids: [null, null, null, null],
      trick: [],
      lastTrick: null,
      lastWinner: null,
      turn: 0,
      spadesBroken: false,
      plays: [],
      tricksWon: [0, 0, 0, 0],
      scores: [0, 0],
      bagCount: [0, 0],
      lastHand: null,
      plies: 0,
      moves: 0,
      nilsMade: 0,
      setHands: 0,
      log: [],
      logCount: 0,
      over: false,
      elapsedMs: 0,
    };
    return cpuTurns(deal(base, 0));
  },

  parseAction(type, payload): SpadesAction | null {
    if (!isRecord(payload)) return null;
    if (type === 'PLAY') return isPlayingCard(payload.card) ? { type: 'PLAY', payload: { card: payload.card } } : null;
    if (type === 'BID') {
      const bid = payload.bid;
      return typeof bid === 'number' && Number.isInteger(bid) && bid >= 0 && bid <= 13 ? { type: 'BID', payload: { bid } } : null;
    }
    return null;
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    if (state.over || state.turn !== 0) return state;
    let next: SpadesState;
    if (action.type === 'BID') {
      const bid = (action.payload as { bid: number }).bid;
      if (state.phase !== 'bid' || !spadesBidChoices(state).includes(bid)) return state;
      next = makeBid(state, 0, bid);
    } else {
      const card = (action.payload as { card: number }).card;
      if (state.phase !== 'play' || !spadesPlayable(state).includes(card)) return state;
      next = playCard(state, 0, card);
    }
    return cpuTurns({ ...next, moves: state.moves + 1 });
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const diff = state.scores[0] - state.scores[1];
    const points = state.outcome === 'win' ? 600 + Math.min(500, diff) : state.outcome === 'draw' ? 300 : Math.max(0, 250 + Math.round(diff / 2));
    return Math.round(points * LEVEL_MULTIPLIER[state.level] * (state.target === 500 ? 1 : 0.6));
  },

  progress: (state) => (state.over ? 1 : Math.min(0.99, Math.max(0, ...state.scores) / state.target)),

  achievements: [
    { id: 'spades_first_win', name: 'Partners', description: 'Win a game of Spades with your partner', earned: (r) => r.outcome === 'win' },
    { id: 'spades_hard_win', name: 'Trump card', description: 'Win against the Hard computers', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'spades_nil', name: 'Nothing at all', description: 'Bid nil and take no tricks', earned: (r) => r.nilsMade > 0 },
    { id: 'spades_never_set', name: 'Every bid made', description: 'Win a game to 500 without your team ever falling short of its bid', earned: (r) => r.outcome === 'win' && r.target === 500 && r.setHands === 0 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    scores: state.scores.slice(),
    hands: state.handNo + 1,
    nilsMade: state.nilsMade,
    setHands: state.setHands,
    level: state.level,
    target: state.target,
  }),

  limits: { maxActions: 1600, maxDurationMs: () => 3 * 60 * 60 * 1000, minActionIntervalMs: 150, allowPause: true },
  race: { ranking: 'score_then_time' },

  // The other hands (your partner's too) are hidden: only how many cards each holds shows.
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    hands: state.hands.map((h, i) => (i === 0 ? h.slice() : h.map(() => -1))),
  }),
};
