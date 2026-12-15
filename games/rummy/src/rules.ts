import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, CardSuit, cardRank, cardSuit, createRng, isPlayingCard, isRecord, LEVEL_RULES_OPTION, makeCard, readBool, readEnum, ruleSwitch, shuffledDeck } from '@sagegames/engine';

export const RUMMY_GAME_ID = 'game_rummy_001';

/**
 * Straight rummy for two: you (seat 0) against the computer or another person (seat 1), ten cards
 * each. On your turn draw the top card of the stock or of the discard pile, lay down sets (three or
 * four of a rank) and runs (three or more in a row in one suit), add cards to melds already down,
 * then discard one card. Empty your hand to win the round and score the cards left in the other
 * hand. The computer's turn is worked out from the seed inside the same step as your discard.
 */
export type RummyLevel = 'easy' | 'medium' | 'hard';

export interface RummyConfig {
  level: RummyLevel;
  /** The game ends when a player reaches this score: 100, or 50 for a shorter game. */
  target: number;
  /** An ace may end a run high (queen, king, ace) as well as start one low (ace, two, three). */
  aceHigh: boolean;
  /** Going out in one turn, with nothing melded before, scores double ("going rummy"). */
  rummyDouble: boolean;
}

export type RummyMeldKind = 'set' | 'run';
export interface RummyMeld {
  /** Cards in order (a run from low to high). */
  cards: number[];
  kind: RummyMeldKind;
  /** Who laid it down. */
  owner: number;
}

export type RummyEventKind = 'draw' | 'take' | 'meld' | 'layoff' | 'discard' | 'out' | 'deal' | 'turnover' | 'void';

export interface RummyLogEntry {
  n: number;
  /** 0 you, 1 the other player; -1 the table. */
  by: number;
  kind: RummyEventKind;
  /** The card taken from the pile, laid off or discarded (a stock draw stays hidden). */
  card?: number;
  /** Cards of a new meld. */
  cards?: number[];
  /** The meld a card was laid off on. */
  meld?: number;
  /** A round won: the points scored, and whether it was rummy (out in one turn). */
  points?: number;
  rummy?: boolean;
}

export interface RummyRoundSummary {
  winner: number | null;
  points: number;
  rummy: boolean;
  /** Cards left in the loser's hand. */
  left: number[];
}

export interface RummyState {
  level: RummyLevel;
  target: number;
  aceHigh: boolean;
  rummyDouble: boolean;
  seed: string;
  /** hands[0] is yours; the other hand is hidden (-1) in views. */
  hands: number[][];
  /** The stock, drawn from the end. Hidden (-1) in views. */
  stock: number[];
  /** The discard pile; the last card is on top. */
  discard: number[];
  melds: RummyMeld[];
  phase: 'draw' | 'play';
  turn: number;
  /** The card taken from the discard pile this turn, which may not be thrown back this turn. */
  taken: number | null;
  /** Whether each player melded or laid off on an earlier turn this round (going rummy needs none). */
  melded: boolean[];
  /** The player to move has melded or laid off this turn. */
  acted: boolean;
  /** Cards each player took from the discard pile and still holds (everyone saw them). */
  known: number[][];
  scores: number[];
  roundNo: number;
  dealer: number;
  lastRound: RummyRoundSummary | null;
  /** Times the discard pile was turned over this round. */
  turnovers: number;
  plies: number;
  /** Your actions. */
  moves: number;
  /** Rounds you won, and won by going rummy. */
  roundsWon: number;
  rummies: number;
  log: RummyLogEntry[];
  logCount: number;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  elapsedMs: number;
}

export interface RummyResult {
  outcome: 'win' | 'loss' | 'draw';
  scores: number[];
  rounds: number;
  roundsWon: number;
  rummies: number;
  level: RummyLevel;
  target: number;
}

export type RummyAction =
  | RulesAction<'DRAW', { from: 'stock' | 'discard' }>
  | RulesAction<'MELD', { cards: number[] }>
  | RulesAction<'LAYOFF', { card: number; meld: number }>
  | RulesAction<'DISCARD', { card: number }>;

const LOG_SIZE = 30;
const HAND_SIZE = 10;
/** A round whose discard pile has been turned over this often ends with no score. */
const MAX_TURNOVERS = 2;
/** A game this long ends on the scores as they stand. */
export const RUMMY_MAX_ROUNDS = 30;
const LEVEL_MULTIPLIER: Record<RummyLevel, number> = { easy: 1, medium: 1.5, hard: 2 };

/** Points a card counts in a hand left over: kings, queens and jacks 10, aces 1, others their number. */
export const rummyCardPoints = (card: number) => Math.min(10, cardRank(card));
export const rummyHandPoints = (hand: readonly number[]) => hand.reduce((sum, c) => sum + (c < 0 ? 0 : rummyCardPoints(c)), 0);

const byRank = (a: number, b: number) => cardRank(a) - cardRank(b);

/** Ranks of a run's cards in order, with an ace as 14 when it sits above a king; null if not a run. */
function runRanks(cards: readonly number[], aceHigh: boolean): number[] | null {
  if (cards.length < 3) return null;
  const suit = cardSuit(cards[0]);
  if (cards.some((c) => cardSuit(c) !== suit)) return null;
  const low = cards.map(cardRank).sort((a, b) => a - b);
  const consecutive = (r: number[]) => r.every((v, i) => i === 0 || v === r[i - 1] + 1);
  if (consecutive(low)) return low;
  if (aceHigh && low[0] === 1) {
    const high = [...low.slice(1), 14];
    if (consecutive(high)) return high;
  }
  return null;
}

/** Whether `cards` make a set (three or four of a rank) or a run, and which. */
export function rummyMeldKind(cards: readonly number[], aceHigh: boolean): RummyMeldKind | null {
  if (new Set(cards).size !== cards.length) return null;
  if (cards.length >= 3 && cards.length <= 4 && cards.every((c) => cardRank(c) === cardRank(cards[0]))) return 'set';
  return runRanks(cards, aceHigh) ? 'run' : null;
}

/** A meld's cards in table order: a run from low to high (an ace above a king when high). */
export function rummySortMeld(cards: readonly number[], aceHigh: boolean): number[] {
  const ranks = runRanks(cards, aceHigh);
  if (!ranks) return cards.slice().sort((a, b) => cardSuit(a).localeCompare(cardSuit(b)));
  const suit = cardSuit(cards[0]);
  return ranks.map((r) => makeCard(suit, r === 14 ? 1 : r));
}

/** Whether `card` can be added to `meld`. */
export function rummyCanLayOff(meld: RummyMeld, card: number, aceHigh: boolean): boolean {
  if (meld.cards.includes(card)) return false;
  if (meld.kind === 'set') return meld.cards.length < 4 && cardRank(card) === cardRank(meld.cards[0]);
  return runRanks([...meld.cards, card], aceHigh) !== null;
}

/** Every meld that can be made from `hand`: sets of three or four, and runs of three or more. */
export function rummyPossibleMelds(hand: readonly number[], aceHigh: boolean): number[][] {
  const out: number[][] = [];
  const cards = hand.filter((c) => c >= 0);
  for (let r = 1; r <= 13; r++) {
    const same = cards.filter((c) => cardRank(c) === r);
    if (same.length >= 3) {
      if (same.length === 4) {
        out.push(same.slice());
        for (let skip = 0; skip < 4; skip++) out.push(same.filter((_, i) => i !== skip));
      } else out.push(same.slice());
    }
  }
  for (const suit of ['S', 'H', 'D', 'C'] as CardSuit[]) {
    const has = new Set(cards.filter((c) => cardSuit(c) === suit).map(cardRank));
    const top = aceHigh ? 14 : 13;
    const at = (r: number) => has.has(r === 14 ? 1 : r);
    for (let start = 1; start <= top - 2; start++) {
      if (!at(start)) continue;
      for (let end = start + 1; end <= top && at(end); end++) {
        if (end - start >= 2) {
          const run: number[] = [];
          for (let r = start; r <= end; r++) run.push(makeCard(suit, r === 14 ? 1 : r));
          out.push(run);
        }
      }
    }
  }
  return out;
}

/**
 * The best way to meld `hand`: the melds that leave the fewest points, then the cards left over
 * (deadwood). With `table`, leftover cards that can be laid off on those melds count as melded too.
 */
export function rummyBestMelds(hand: readonly number[], aceHigh: boolean, table: readonly RummyMeld[] = []): { melds: number[][]; deadwood: number[]; layoffs: number[] } {
  const cards = hand.filter((c) => c >= 0);
  const options = rummyPossibleMelds(cards, aceHigh);
  let best: { melds: number[][]; points: number } = { melds: [], points: rummyHandPoints(cards) };
  const search = (from: number, used: Set<number>, chosen: number[][], points: number) => {
    if (points < best.points) best = { melds: chosen.slice(), points };
    for (let i = from; i < options.length; i++) {
      const m = options[i];
      if (m.some((c) => used.has(c))) continue;
      for (const c of m) used.add(c);
      chosen.push(m);
      search(i + 1, used, chosen, points - rummyHandPoints(m));
      chosen.pop();
      for (const c of m) used.delete(c);
    }
  };
  search(0, new Set(), [], rummyHandPoints(cards));
  const inMelds = new Set(best.melds.flat());
  let deadwood = cards.filter((c) => !inMelds.has(c));
  const layoffs: number[] = [];
  if (table.length || best.melds.length) {
    const all: RummyMeld[] = [...table.map((m) => ({ ...m, cards: m.cards.slice() })), ...best.melds.map((m) => ({ cards: m, kind: rummyMeldKind(m, aceHigh)!, owner: -1 }))];
    // Lay off repeatedly: one card added to a run can make room for the next.
    for (let changed = true; changed; ) {
      changed = false;
      for (const c of deadwood) {
        const m = all.find((x) => rummyCanLayOff(x, c, aceHigh));
        if (m) {
          m.cards = m.kind === 'run' ? rummySortMeld([...m.cards, c], aceHigh) : [...m.cards, c];
          layoffs.push(c);
          deadwood = deadwood.filter((x) => x !== c);
          changed = true;
          break;
        }
      }
    }
  }
  return { melds: best.melds, deadwood, layoffs };
}

/** Points left in a hand after its best melds and lay-offs. */
export const rummyDeadwoodPoints = (hand: readonly number[], aceHigh: boolean, table: readonly RummyMeld[] = []) => rummyHandPoints(rummyBestMelds(hand, aceHigh, table).deadwood);

/** What you may do now. */
export function rummyOptions(state: RummyState): { draw: boolean; takeDiscard: boolean; discard: number[] } {
  if (state.over || state.turn !== 0) return { draw: false, takeDiscard: false, discard: [] };
  if (state.phase === 'draw') return { draw: true, takeDiscard: state.discard.length > 0, discard: [] };
  const hand = state.hands[0];
  // The card taken from the pile goes back only when it is the last card in hand.
  return { draw: false, takeDiscard: false, discard: hand.filter((c) => c !== state.taken || hand.length === 1) };
}

function log(s: RummyState, entry: Omit<RummyLogEntry, 'n'>): RummyState {
  const n = s.logCount + 1;
  return { ...s, logCount: n, log: [...s.log, { ...entry, n }].slice(-LOG_SIZE) };
}

/** Sort a hand by suit (spades, hearts, clubs, diamonds), then rank. */
const SUIT_ORDER: readonly CardSuit[] = ['S', 'H', 'C', 'D'];
export const sortRummyHand = (hand: readonly number[]): number[] =>
  hand.slice().sort((a, b) => (a < 0 || b < 0 ? 0 : SUIT_ORDER.indexOf(cardSuit(a)) - SUIT_ORDER.indexOf(cardSuit(b)) || byRank(a, b)));

function deal(s: RummyState, roundNo: number): RummyState {
  const rng = createRng(s.seed).fork(`rummy-deal-${roundNo}`);
  const stock = shuffledDeck(rng);
  const hands: number[][] = [[], []];
  // The computer deals the first round; then the deal alternates and the other player starts.
  const dealer = (1 + roundNo) % 2;
  for (let k = 0; k < HAND_SIZE; k++) for (const p of [1 - dealer, dealer]) hands[p].push(stock.pop()!);
  const next: RummyState = {
    ...s,
    hands: hands.map(sortRummyHand),
    stock,
    discard: [stock.pop()!],
    melds: [],
    phase: 'draw',
    turn: 1 - dealer,
    taken: null,
    melded: [false, false],
    acted: false,
    known: [[], []],
    roundNo,
    dealer,
    turnovers: 0,
  };
  return roundNo > 0 ? log(next, { by: -1, kind: 'deal' }) : next;
}

/** End the round: `winner` went out (null: the round was abandoned). */
function endRound(s: RummyState, winner: number | null, rummy: boolean): RummyState {
  let state = s;
  if (winner === null) {
    state = log({ ...state, lastRound: { winner: null, points: 0, rummy: false, left: [] } }, { by: -1, kind: 'void' });
  } else {
    const left = state.hands[1 - winner].slice();
    const points = rummyHandPoints(left) * (rummy && state.rummyDouble ? 2 : 1);
    const scores = state.scores.slice();
    scores[winner] += points;
    state = log(
      {
        ...state,
        scores,
        lastRound: { winner, points, rummy, left },
        roundsWon: state.roundsWon + (winner === 0 ? 1 : 0),
        rummies: state.rummies + (winner === 0 && rummy ? 1 : 0),
      },
      { by: winner, kind: 'out', points, rummy }
    );
  }
  const top = Math.max(...state.scores);
  if ((top >= state.target && state.scores[0] !== state.scores[1]) || state.roundNo + 1 >= RUMMY_MAX_ROUNDS) {
    const outcome = state.scores[0] > state.scores[1] ? 'win' : state.scores[0] < state.scores[1] ? 'loss' : 'draw';
    return { ...state, over: true, outcome, turn: -1, phase: 'draw' };
  }
  return deal(state, state.roundNo + 1);
}

/** Turn the discard pile (all but its top card) over to make a new stock. */
function turnOver(s: RummyState): RummyState {
  if (s.discard.length <= 1) return s;
  const top = s.discard[s.discard.length - 1];
  // Turned over as a pile: the oldest discard becomes the next card drawn.
  const stock = s.discard.slice(0, -1).reverse();
  return log({ ...s, stock, discard: [top], turnovers: s.turnovers + 1 }, { by: -1, kind: 'turnover' });
}

function drawCard(s: RummyState, p: number, from: 'stock' | 'discard'): RummyState {
  let state = s;
  if (from === 'stock' && state.stock.length === 0) {
    if (state.turnovers >= MAX_TURNOVERS || state.discard.length <= 1) return endRound(state, null, false);
    state = turnOver(state);
  }
  const hands = state.hands.slice();
  if (from === 'discard') {
    const card = state.discard[state.discard.length - 1];
    hands[p] = sortRummyHand([...hands[p], card]);
    const known = state.known.slice();
    known[p] = [...known[p], card];
    return log({ ...state, hands, known, discard: state.discard.slice(0, -1), taken: card, phase: 'play', plies: state.plies + 1 }, { by: p, kind: 'take', card });
  }
  const stock = state.stock.slice();
  const card = stock.pop()!;
  hands[p] = sortRummyHand([...hands[p], card]);
  return log({ ...state, hands, stock, taken: null, phase: 'play', plies: state.plies + 1 }, { by: p, kind: 'draw' });
}

/** Cards leave a hand: also forget them from what the table knows of that hand. */
function removeFromHand(s: RummyState, p: number, cards: readonly number[]): Pick<RummyState, 'hands' | 'known'> {
  const hands = s.hands.slice();
  hands[p] = hands[p].filter((c) => !cards.includes(c));
  const known = s.known.slice();
  known[p] = known[p].filter((c) => !cards.includes(c));
  return { hands, known };
}

/** Going out now is going rummy: the whole hand down this turn, nothing melded or laid off before. */
const wentRummy = (s: RummyState, p: number) => !s.melded[p];

function meldCards(s: RummyState, p: number, cards: number[]): RummyState {
  const kind = rummyMeldKind(cards, s.aceHigh)!;
  const sorted = kind === 'run' ? rummySortMeld(cards, s.aceHigh) : cards.slice().sort((a, b) => a - b);
  const state = log({ ...s, ...removeFromHand(s, p, cards), melds: [...s.melds, { cards: sorted, kind, owner: p }], acted: true, plies: s.plies + 1 }, { by: p, kind: 'meld', cards: sorted });
  return state.hands[p].length === 0 ? endRound(state, p, wentRummy(s, p)) : state;
}

function layOff(s: RummyState, p: number, card: number, index: number): RummyState {
  const melds = s.melds.slice();
  const m = melds[index];
  melds[index] = { ...m, cards: m.kind === 'run' ? rummySortMeld([...m.cards, card], s.aceHigh) : [...m.cards, card] };
  const state = log({ ...s, ...removeFromHand(s, p, [card]), melds, acted: true, plies: s.plies + 1 }, { by: p, kind: 'layoff', card, meld: index });
  return state.hands[p].length === 0 ? endRound(state, p, wentRummy(s, p)) : state;
}

function discardCard(s: RummyState, p: number, card: number): RummyState {
  const state = log({ ...s, ...removeFromHand(s, p, [card]), discard: [...s.discard, card], taken: null, plies: s.plies + 1 }, { by: p, kind: 'discard', card });
  if (state.hands[p].length === 0) return endRound(state, p, wentRummy(s, p));
  const melded = state.melded.map((v, i) => (i === p ? v || state.acted : v));
  return { ...state, melded, acted: false, phase: 'draw', turn: 1 - p };
}

// ---------------------------------------------------------------- Rules of a turn

/** A player's action, checked; null when it isn't allowed. */
function act(state: RummyState, p: number, action: RummyAction): RummyState | null {
  if (state.over || state.turn !== p) return null;
  const hand = state.hands[p];
  switch (action.type) {
    case 'DRAW': {
      if (state.phase !== 'draw') return null;
      const { from } = action.payload as { from: 'stock' | 'discard' };
      if (from === 'discard' && state.discard.length === 0) return null;
      return drawCard(state, p, from);
    }
    case 'MELD': {
      if (state.phase !== 'play') return null;
      const { cards } = action.payload as { cards: number[] };
      if (!cards.every((c) => hand.includes(c)) || !rummyMeldKind(cards, state.aceHigh)) return null;
      return meldCards(state, p, cards);
    }
    case 'LAYOFF': {
      if (state.phase !== 'play') return null;
      const { card, meld } = action.payload as { card: number; meld: number };
      const m = state.melds[meld];
      if (!m || !hand.includes(card) || !rummyCanLayOff(m, card, state.aceHigh)) return null;
      return layOff(state, p, card, meld);
    }
    case 'DISCARD': {
      if (state.phase !== 'play') return null;
      const { card } = action.payload as { card: number };
      if (!hand.includes(card) || (card === state.taken && hand.length > 1)) return null;
      return discardCard(state, p, card);
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- Computer player

/** Cards nobody can draw any more: in the discard pile below the top, or in melds on the table. */
function deadCards(state: RummyState): Set<number> {
  return new Set([...state.discard.slice(0, -1), ...state.melds.flatMap((m) => m.cards)]);
}

/**
 * How much a card is worth keeping: pairs and near-runs it belongs to, counting only partners
 * that may still turn up (hard), and lower if it is a high card.
 */
function keepScore(card: number, hand: readonly number[], state: RummyState, level: RummyLevel): number {
  const dead = level === 'hard' ? deadCards(state) : new Set<number>();
  const suit = cardSuit(card);
  const r = cardRank(card);
  let score = -rummyCardPoints(card);
  const sameRank = hand.filter((c) => c !== card && cardRank(c) === r);
  if (sameRank.length) {
    const live = [0, 1, 2, 3].map((s) => s * 13 + r - 1).filter((c) => c !== card && !hand.includes(c) && !dead.has(c)).length;
    score += live > 0 ? 6 + live : 1;
  }
  for (const d of [1, 2]) {
    for (const nr of [r - d, r + d]) {
      const rank = nr === 14 && state.aceHigh ? 1 : nr;
      if (rank < 1 || rank > 13) continue;
      const neighbour = makeCard(suit, rank);
      if (!hand.includes(neighbour)) continue;
      // The card(s) that would join the two.
      const gaps = d === 1 ? [Math.min(r, nr) - 1, Math.max(r, nr) + 1] : [(r + nr) / 2];
      const live = gaps.filter((g) => g >= 1 && g <= (state.aceHigh ? 14 : 13)).map((g) => makeCard(suit, g === 14 ? 1 : g)).filter((c) => !hand.includes(c) && !dead.has(c)).length;
      score += live ? (d === 1 ? 5 : 3) : 0;
    }
  }
  return score;
}

/** The computer's discard: the least useful card left over, which the other player can't use (hard). */
function chooseDiscard(state: RummyState, p: number, level: RummyLevel, rng: ReturnType<typeof createRng>): number {
  const hand = state.hands[p];
  const allowed = hand.filter((c) => c !== state.taken || hand.length === 1);
  if (level === 'easy') {
    const { deadwood } = rummyBestMelds(hand, state.aceHigh);
    const pool = deadwood.filter((c) => allowed.includes(c));
    return rng.pick(pool.length ? pool : allowed);
  }
  const { melds } = rummyBestMelds(hand, state.aceHigh);
  const inMeld = new Set(melds.flat());
  let best = allowed[0];
  let bestScore = Infinity;
  for (const c of allowed) {
    let score = keepScore(c, hand, state, level);
    if (inMeld.has(c)) score += 40;
    if (level === 'hard') {
      // Don't feed the other player: cards they took from the pile, or cards that fit a meld.
      const theirs = state.known[1 - p];
      if (theirs.some((k) => cardRank(k) === cardRank(c) || (cardSuit(k) === cardSuit(c) && Math.abs(cardRank(k) - cardRank(c)) <= 2))) score += 7;
      if (state.melds.some((m) => rummyCanLayOff(m, c, state.aceHigh))) score += 6;
    }
    score += rng.int(3) * 0.01;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/** Whether to take the top discard: it completes a meld or a lay-off (and, for hard, cuts the deadwood). */
function wantsDiscard(state: RummyState, p: number, level: RummyLevel, rng: ReturnType<typeof createRng>): boolean {
  const top = state.discard[state.discard.length - 1];
  if (top === undefined) return false;
  const hand = state.hands[p];
  const withTop = [...hand, top];
  const plan = rummyBestMelds(withTop, state.aceHigh, state.melds);
  const uses = !plan.deadwood.includes(top);
  if (level === 'easy') return uses && rng.int(2) === 0;
  if (uses) return true;
  if (level === 'hard') {
    // A low card that makes a strong pair or near-run, when the deadwood drops enough.
    const before = rummyDeadwoodPoints(hand, state.aceHigh, state.melds);
    const after = Math.min(...withTop.filter((c) => c !== top).map((d) => rummyDeadwoodPoints(withTop.filter((x) => x !== d), state.aceHigh, state.melds)));
    return before - after >= 6 && keepScore(top, withTop, state, level) > 2;
  }
  return false;
}

/** The computer's whole turn: draw, meld, lay off, discard. */
function cpuTurn(s: RummyState, p: number): RummyState {
  const rng = createRng(`${s.seed}|${s.plies}`).fork('rummy-cpu');
  const level = s.level;
  let state = drawCard(s, p, wantsDiscard(s, p, level, rng) ? 'discard' : 'stock');
  if (state.over || state.turn !== p || state.phase !== 'play') return state;
  // Meld: easy lays down whatever it sees first; the others the best melds of the hand.
  const plan = level === 'easy' ? { melds: firstMelds(state.hands[p], state.aceHigh) } : rummyBestMelds(state.hands[p], state.aceHigh);
  for (const m of plan.melds) {
    if (state.over || state.turn !== p || state.phase !== 'play') return state;
    if (!m.every((c) => state.hands[p].includes(c))) continue;
    state = meldCards(state, p, m);
  }
  // A meld that went out ends the round (and may deal the next with this player to draw).
  if (state.over || state.turn !== p || state.phase !== 'play') return state;
  // Lay off: easy now and then, the others every card that fits.
  for (let changed = true; changed && !state.over && state.turn === p && state.phase === 'play'; ) {
    changed = false;
    for (const c of state.hands[p]) {
      const i = state.melds.findIndex((m) => rummyCanLayOff(m, c, state.aceHigh));
      if (i < 0 || (level === 'easy' && rng.int(2) === 0)) continue;
      state = layOff(state, p, c, i);
      changed = true;
      break;
    }
  }
  if (state.over || state.turn !== p || state.phase !== 'play') return state;
  return discardCard(state, p, chooseDiscard(state, p, level, rng));
}

/** Easy's melds: the first ones it finds, not the best split. */
function firstMelds(hand: readonly number[], aceHigh: boolean): number[][] {
  const used = new Set<number>();
  const out: number[][] = [];
  for (const m of rummyPossibleMelds(hand, aceHigh)) {
    if (m.some((c) => used.has(c))) continue;
    for (const c of m) used.add(c);
    out.push(m);
  }
  return out;
}

/** Your move as a level of the computer would make it (for hints and tests): one action. */
export function chooseRummyAction(state: RummyState, p: number, level: RummyLevel = state.level): RummyAction | null {
  if (state.over || state.turn !== p) return null;
  const rng = createRng(`${state.seed}|${state.plies}|${p}`).fork('rummy-cpu');
  if (state.phase === 'draw') return { type: 'DRAW', payload: { from: wantsDiscard(state, p, level, rng) ? 'discard' : 'stock' } };
  const hand = state.hands[p];
  const plan = level === 'easy' ? firstMelds(hand, state.aceHigh) : rummyBestMelds(hand, state.aceHigh).melds;
  if (plan.length) return { type: 'MELD', payload: { cards: plan[0] } };
  for (const c of hand) {
    const i = state.melds.findIndex((m) => rummyCanLayOff(m, c, state.aceHigh));
    if (i >= 0 && (level !== 'easy' || rng.int(2) === 0)) return { type: 'LAYOFF', payload: { card: c, meld: i } };
  }
  return { type: 'DISCARD', payload: { card: chooseDiscard(state, p, level, rng) } };
}

/** The computer plays until it is your turn again (or the game ends). */
function cpuTurns(s: RummyState): RummyState {
  let state = s;
  for (let i = 0; i < 4 && !state.over && state.turn === 1; i++) state = cpuTurn(state, 1);
  return state;
}

// ---------------------------------------------------------------- Game

export const rummyRules: GameRules<RummyConfig, RummyState, RummyAction, RummyResult> = {
  gameId: RUMMY_GAME_ID,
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
    ruleSwitch('aceHigh', 'Ace high or low in runs'),
    ruleSwitch('rummyDouble', 'Going out in one turn scores double'),
  ],
  // The device holds the computer's hand in solo play, so solo results stay off public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    const target = config.target;
    if (target !== undefined && target !== 100 && target !== 50) throw new Error('target must be 100 or 50');
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      target: (target as number | undefined) ?? 100,
      aceHigh: readBool(config, 'aceHigh', true),
      rummyDouble: readBool(config, 'rummyDouble', true),
    };
  },

  init(seed, config) {
    const base: RummyState = {
      level: config.level,
      target: config.target,
      aceHigh: config.aceHigh,
      rummyDouble: config.rummyDouble,
      seed,
      hands: [[], []],
      stock: [],
      discard: [],
      melds: [],
      phase: 'draw',
      turn: 0,
      taken: null,
      melded: [false, false],
      acted: false,
      known: [[], []],
      scores: [0, 0],
      roundNo: 0,
      dealer: 1,
      lastRound: null,
      turnovers: 0,
      plies: 0,
      moves: 0,
      roundsWon: 0,
      rummies: 0,
      log: [],
      logCount: 0,
      over: false,
      elapsedMs: 0,
    };
    return deal(base, 0);
  },

  parseAction(type, payload): RummyAction | null {
    if (!isRecord(payload)) return null;
    switch (type) {
      case 'DRAW':
        return payload.from === 'stock' || payload.from === 'discard' ? { type: 'DRAW', payload: { from: payload.from } } : null;
      case 'MELD': {
        const cards = payload.cards;
        if (!Array.isArray(cards) || cards.length < 3 || cards.length > 13 || !cards.every(isPlayingCard) || new Set(cards).size !== cards.length) return null;
        return { type: 'MELD', payload: { cards: cards.slice() as number[] } };
      }
      case 'LAYOFF': {
        const meld = payload.meld;
        if (!isPlayingCard(payload.card) || typeof meld !== 'number' || !Number.isInteger(meld) || meld < 0 || meld > 20) return null;
        return { type: 'LAYOFF', payload: { card: payload.card, meld } };
      }
      case 'DISCARD':
        return isPlayingCard(payload.card) ? { type: 'DISCARD', payload: { card: payload.card } } : null;
      default:
        return null;
    }
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    const next = act(state, 0, action);
    if (!next) return state;
    return cpuTurns({ ...next, moves: state.moves + 1 });
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const diff = state.scores[0] - state.scores[1];
    const points = state.outcome === 'win' ? 500 + Math.min(300, 3 * diff) : state.outcome === 'draw' ? 200 : Math.max(0, 150 + diff);
    return Math.round(points * LEVEL_MULTIPLIER[state.level] * (state.target === 100 ? 1 : 0.6));
  },

  progress: (state) => (state.over ? 1 : Math.min(0.99, Math.max(...state.scores) / state.target)),

  achievements: [
    { id: 'rummy_first_win', name: 'Melded', description: 'Win a game of Rummy', earned: (r) => r.outcome === 'win' },
    { id: 'rummy_hard_win', name: 'Card counter', description: 'Win against the Hard computer', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'rummy_rummy', name: 'All at once', description: 'Go out in one turn with nothing melded before', earned: (r) => r.rummies > 0 },
    { id: 'rummy_shutout', name: 'Shutout', description: 'Win a game while the other player scores nothing', earned: (r) => r.outcome === 'win' && r.scores[1] === 0 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    scores: state.scores.slice(),
    rounds: state.roundNo + 1,
    roundsWon: state.roundsWon,
    rummies: state.rummies,
    level: state.level,
    target: state.target,
  }),

  limits: { maxActions: 2000, maxDurationMs: () => 2 * 60 * 60 * 1000, minActionIntervalMs: 150, allowPause: true },
  race: { ranking: 'score_then_time' },

  // The other hand and the stock are hidden: only their sizes show.
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    hands: state.hands.map((h, i) => (i === 0 ? h.slice() : h.map(() => -1))),
    stock: state.stock.map(() => -1),
  }),

  versus: {
    ply(state, action) {
      const next = act(state, 0, action);
      if (!next) return null;
      const moved = { ...next, moves: state.moves + 1 };
      return { state: moved, turnOver: moved.over || moved.turn !== 0 };
    },
    flip: flipRummy,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** Two players: the game from the other player's side, their hand first. */
export function flipRummy(state: RummyState): RummyState {
  const swap = (p: number) => (p === 0 ? 1 : p === 1 ? 0 : p);
  const outcome = state.outcome === 'win' ? 'loss' : state.outcome === 'loss' ? 'win' : state.outcome;
  return {
    ...state,
    hands: [state.hands[1], state.hands[0]],
    melds: state.melds.map((m) => ({ ...m, owner: swap(m.owner) })),
    turn: swap(state.turn),
    melded: [state.melded[1], state.melded[0]],
    known: [state.known[1], state.known[0]],
    scores: [state.scores[1], state.scores[0]],
    dealer: swap(state.dealer),
    lastRound: state.lastRound ? { ...state.lastRound, winner: state.lastRound.winner === null ? null : swap(state.lastRound.winner) } : null,
    log: state.log.map((e) => ({ ...e, by: swap(e.by) })),
    outcome,
  };
}
