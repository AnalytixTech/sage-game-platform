/** Spades: how to play, events, the status line, playback and the table hook, for the web and React Native views. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardSuit, cardRank, cardSuit } from '@sagegames/engine';
import {
  SPADES_GAME_ID,
  spadesBidChoices,
  spadesHandEstimate,
  SpadesLogEntry,
  SpadesPlay,
  spadesPlayable,
  SpadesState,
  sortSpadesHand,
} from '@sagegames/game-spades';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const spadesGuide: GameGuide = {
  goal: 'With your partner, be the first team to reach the target score.',
  steps: [
    { title: 'Partners', text: 'You and the computer sitting across from you play as a team against the two players either side.' },
    { title: 'Bidding', text: 'After the deal, everyone bids the number of tricks they expect to take. You and your partner add your bids together: that is your team’s contract.' },
    { title: 'Tricks', text: 'Everyone plays one card and must follow the suit led if they can. Spades always win: the highest spade takes the trick, or else the highest card of the suit led. Aces are high. You can’t lead a spade until one has been played on another suit, unless you hold nothing else.' },
    { title: 'Scoring', text: 'Make your contract and score 10 for each trick bid, plus 1 for each extra trick (a bag). Fall short and lose 10 for each trick bid. Every ten bags costs 100 points.' },
    { title: 'Nil', text: 'Bid nil if you think you can take no tricks at all: 100 points if you manage it, 100 lost if you take even one. Your partner’s bid still stands on its own.' },
    { title: 'Your first game', text: 'Pick your bid and press Bid, then tap a glowing card to play it.' },
  ],
  switches: {
    'nil=false': { title: 'No nil bids', text: 'In this game nobody may bid nil: every bid is at least one trick.' },
    'bagPenalty=false': { title: 'No bag penalty', text: 'In this game extra tricks still score a point each, but ten of them cost nothing.' },
  },
};

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const spadesText = {
  west: 'West',
  partner: 'Partner',
  east: 'East',
  yourTeam: 'Your team',
  theirTeam: 'Them',
  nil: 'Nil',
  bid: 'Bid',
  bidButton: 'Bid {n}',
  bidNil: 'Bid nil',
  yourBid: 'Your bid: how many tricks will you take?',
  bidHint: 'Your hand looks good for about {n, plural, one {# trick} other {# tricks}}.',
  partnerBid: 'Your partner bid {bid}.',
  yourLead: 'Your lead.',
  notBroken: 'Spades aren’t broken yet.',
  follow: 'Follow {suit}.',
  cantFollow: 'No {suit} left: trump with a spade or throw any card.',
  contract: 'Your team bid {bid} and has {took}.',
  bidMade: '{who} bid {bid}',
  bidMadeNil: '{who} bid nil',
  played: '{who} played {card}',
  took: '{who} took the trick',
  broken: 'Spades are broken',
  handOver: 'Hand over: your team {us}, them {them}',
  newHand: 'A new hand is dealt.',
  seatBid: 'Bid {bid} · took {took}',
  seatBidNil: 'Nil · took {took}',
  seatWaiting: 'Bidding…',
  hand: 'Hand',
  bags: 'Bags',
  trick: 'Trick',
  scores: 'Scores',
  target: 'Game to {n}',
  tricks: 'Tricks',
  spadesBroken: 'Spades broken',
  spadesWhole: 'Spades not broken',
  keysHint: '← → choose · Enter bids or plays · N bids nil',
  suitS: 'Spades',
  suitH: 'Hearts',
  suitD: 'Diamonds',
  suitC: 'Clubs',
  rank1: 'Ace',
  rank11: 'Jack',
  rank12: 'Queen',
  rank13: 'King',
  cardName: '{rank} of {suit}',
};
export type SpadesText = typeof spadesText;

export const spadesWords = (labels: SageLabels): SpadesText => gameText(labels, SPADES_GAME_ID, spadesText);

export const spadesSuitName = (suit: CardSuit, t: SpadesText) => t[`suit${suit}` as 'suitS'];
/** "Ace of spades". */
export function spadesCardName(card: number, t: SpadesText): string {
  const r = cardRank(card);
  const rank = r === 1 || r > 10 ? t[`rank${r}` as 'rank1'] : String(r);
  return fmt('en', t.cardName, { rank, suit: spadesSuitName(cardSuit(card), t).toLowerCase() });
}

/** You, West, Partner or East. */
export function spadesSeatName(seat: number, labels: SageLabels): string {
  const t = spadesWords(labels);
  return seat === 0 ? labels.you : seat === 1 ? t.west : seat === 2 ? t.partner : t.east;
}

/** "Nil" or the number. */
export const spadesBidName = (bid: number, t: SpadesText) => (bid === 0 ? t.nil : String(bid));

/** A seat's bid and tricks so far: "Bid 3 · took 1". */
export function spadesSeatLine(state: Pick<SpadesState, 'bids' | 'tricksWon'>, seat: number, labels: SageLabels): string {
  const t = spadesWords(labels);
  const bid = state.bids[seat];
  if (bid === null) return t.seatWaiting;
  return bid === 0 ? fmt(labels, t.seatBidNil, { took: state.tricksWon[seat] }) : fmt(labels, t.seatBid, { bid, took: state.tricksWon[seat] });
}

/** A team's contract (bids other than nil) and the tricks its bidders have taken. */
export function spadesTeamContract(state: Pick<SpadesState, 'bids' | 'tricksWon'>, team: number): { bid: number; took: number } {
  let bid = 0;
  let took = 0;
  for (const s of [team, team + 2]) {
    const b = state.bids[s];
    if (b === null) continue;
    took += state.tricksWon[s];
    if (b > 0) bid += b;
  }
  return { bid, took };
}

const fresh = (prev: SpadesState, next: SpadesState): SpadesLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Tricks your team won or lost, the points a hand made or cost, and the end of the game. */
export const spadesEvents: EventDetector<SpadesState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  for (const e of fresh(prev, next)) {
    if (e.kind === 'trick') {
      if (e.by === 0) events.push({ kind: 'trickWon', by: 'you' });
      else if (e.by === 2) events.push({ kind: 'trickWon', by: 'partner' });
      else events.push({ kind: 'trickLost' });
    } else if (e.kind === 'hand' && e.points) {
      if (e.points[0] > 0) events.push({ kind: 'scored', points: e.points[0] });
      else if (e.points[0] < 0) events.push({ kind: 'pointsLost', points: -e.points[0] });
    }
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** One line on what happened: "Partner bid 4", "East played Ace of hearts". */
export function spadesEntryText(e: SpadesLogEntry, labels: SageLabels): string | null {
  const t = spadesWords(labels);
  const who = e.by >= 0 ? spadesSeatName(e.by, labels) : '';
  switch (e.kind) {
    case 'bid':
      return e.bid === 0 ? fmt(labels, t.bidMadeNil, { who }) : fmt(labels, t.bidMade, { who, bid: e.bid ?? 0 });
    case 'play':
      return e.card === undefined ? null : fmt(labels, t.played, { who, card: spadesCardName(e.card, t) });
    case 'trick':
      return fmt(labels, t.took, { who });
    case 'broken':
      return t.broken;
    case 'deal':
      return t.newHand;
    case 'hand':
      return e.points ? fmt(labels, t.handOver, { us: e.points[0], them: e.points[1] }) : null;
    default:
      return null;
  }
}

/** The line under the table: what you need to do now (null when it isn't your turn). */
export function spadesStatus(state: SpadesState, labels: SageLabels): string | null {
  if (state.over || state.turn !== 0) return null;
  const t = spadesWords(labels);
  if (state.phase === 'bid') {
    const partner = state.bids[2];
    const hint = fmt(labels, t.bidHint, { n: Math.max(0, Math.round(spadesHandEstimate(state.hands[0]))) });
    return `${t.yourBid} ${partner !== null ? `${fmt(labels, t.partnerBid, { bid: spadesBidName(partner, t).toLowerCase() })} ` : ''}${hint}`;
  }
  const team = spadesTeamContract(state, 0);
  const contract = fmt(labels, t.contract, { bid: team.bid, took: team.took });
  if (state.trick.length === 0) return `${t.yourLead}${state.spadesBroken ? '' : ` ${t.notBroken}`} ${contract}`;
  const led = cardSuit(state.trick[0].card);
  const suit = spadesSuitName(led, t).toLowerCase();
  const canFollow = state.hands[0].some((c) => c >= 0 && cardSuit(c) === led);
  return `${canFollow ? fmt(labels, t.follow, { suit }) : fmt(labels, t.cantFollow, { suit })} ${contract}`;
}

// ---------------------------------------------------------------- Playback

function takeCard(hand: number[], card: number): boolean {
  let i = hand.indexOf(card);
  if (i < 0) i = hand.indexOf(-1);
  if (i < 0) return false;
  hand.splice(i, 1);
  return true;
}

/**
 * Each bid and card shows in turn, a full trick stays a moment before it is gathered, and the end
 * of a hand shows its points before the next deal. Hands before a deal are worked out forwards
 * from the old state; after it, from the new state.
 */
export function spadesFrames(prev: SpadesState, next: SpadesState): PlaybackFrame<SpadesState>[] | null {
  const entries = fresh(prev, next);
  if (!entries.length || entries.length !== next.logCount - prev.logCount) return null;
  let hands = prev.hands.map((h) => h.slice());
  let phase = prev.phase;
  let bids = prev.bids.slice();
  let trick: SpadesPlay[] = prev.trick.slice();
  let lastTrick = prev.lastTrick;
  let lastWinner = prev.lastWinner;
  let tricksWon = prev.tricksWon.slice();
  let scores = prev.scores.slice();
  let broken = prev.spadesBroken;
  let plays = prev.plays.slice();
  let log = prev.log.slice();
  let dealt = false;
  const keep = Math.max(next.log.length, 1);
  const frames: PlaybackFrame<SpadesState>[] = [];
  const frame = (e: SpadesLogEntry, ms: number) => {
    log = [...log, e].slice(-keep);
    frames.push({
      state: {
        ...prev,
        phase,
        over: false,
        outcome: undefined,
        turn: -1,
        hands: hands.map((h) => h.slice()),
        bids: bids.slice(),
        trick: trick.slice(),
        lastTrick,
        lastWinner,
        tricksWon: tricksWon.slice(),
        scores: scores.slice(),
        spadesBroken: broken,
        plays,
        dealer: dealt ? next.dealer : prev.dealer,
        handNo: dealt ? next.handNo : prev.handNo,
        log,
        logCount: e.n,
      },
      ms,
      by: e.by < 0 ? undefined : e.by === 0 ? 'you' : 'cpu',
    });
  };
  for (const e of entries) {
    switch (e.kind) {
      case 'bid':
        if (e.by < 0 || e.bid === undefined) return null;
        bids[e.by] = e.bid;
        if (bids.every((b) => b !== null)) phase = 'play';
        frame(e, PLAYBACK_MS.note);
        break;
      case 'play': {
        if (e.card === undefined || dealt || !takeCard(hands[e.by], e.card)) return null;
        phase = 'play';
        const play = { by: e.by, card: e.card };
        trick = [...trick, play];
        plays = [...plays, play];
        frame(e, PLAYBACK_MS.card);
        break;
      }
      case 'broken':
        broken = true;
        if (frames.length) {
          // Same moment as the spade that broke them.
          const last = frames[frames.length - 1];
          log = [...log, e].slice(-keep);
          last.state = { ...last.state, spadesBroken: true, log, logCount: e.n };
        } else frame(e, PLAYBACK_MS.note);
        break;
      case 'trick':
        lastTrick = trick;
        lastWinner = e.by;
        tricksWon = tricksWon.slice();
        tricksWon[e.by] += 1;
        trick = [];
        frame(e, PLAYBACK_MS.note);
        break;
      case 'hand':
        if (e.scores) scores = e.scores.slice();
        frame(e, PLAYBACK_MS.card * 2);
        break;
      case 'deal':
        // A new hand: the cards come from the new state (nobody plays before you bid).
        dealt = true;
        hands = next.hands.map((h) => h.slice());
        phase = 'bid';
        bids = [null, null, null, null];
        trick = [];
        plays = [];
        lastTrick = null;
        lastWinner = null;
        tricksWon = [0, 0, 0, 0];
        broken = false;
        frame(e, PLAYBACK_MS.note);
        break;
      default:
        frame(e, PLAYBACK_MS.note);
    }
  }
  if (!frames.length) return null;
  if (hands.some((h, p) => h.length !== next.hands[p].length)) return null;
  if (trick.length !== next.trick.length || trick.some((x, k) => x.card !== next.trick[k].card)) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

// ---------------------------------------------------------------- Table hook

type Dispatch = (type: string, payload?: unknown) => void;
/** Ignore taps briefly after each move, so a double tap can't play a second card by accident. */
export const SPADES_INPUT_LOCK_MS = 400;

export interface SpadesTableModel {
  hand: readonly number[];
  playable: ReadonlySet<number>;
  /** You are bidding now. */
  bidding: boolean;
  /** The bids you may make (0 is nil). */
  bidChoices: readonly number[];
  /** The bid picked, waiting for you to confirm it. */
  bid: number;
  pickBid: (bid: number) => void;
  confirmBid: () => void;
  /** Keyboard cursor: an index into `hand`. */
  cursor: number;
  /** What happened since your last bid or card, oldest first. */
  since: readonly SpadesLogEntry[];
  tapCard: (card: number) => void;
  onKey: (key: string) => boolean;
  locked: boolean;
}

export function useSpades(state: SpadesState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): SpadesTableModel {
  const disabled = !!options.paused || !!options.ended || state.over || state.turn !== 0;
  const hand = useMemo(() => sortSpadesHand(state.hands[0].filter((c) => c >= 0)), [state.hands]);
  const bidding = state.phase === 'bid' && !disabled;
  const playable = useMemo(() => new Set(disabled || state.phase !== 'play' ? [] : spadesPlayable(state)), [state, disabled]);
  const bidChoices = useMemo(() => spadesBidChoices(state), [state]);
  const suggested = useMemo(() => Math.max(1, Math.min(13, Math.round(spadesHandEstimate(state.hands[0].filter((c) => c >= 0))))), [state.hands]);
  const [bid, setBid] = useState(suggested);
  const [cursor, setCursor] = useState(0);
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seen = useRef(state.moves);

  const since = useMemo(() => {
    const log = state.log;
    let i = log.length - 1;
    while (i >= 0 && !(log[i].by === 0 && (log[i].kind === 'play' || log[i].kind === 'bid'))) i--;
    return log.slice(i + 1);
  }, [state.log]);

  useEffect(() => {
    if (state.moves === seen.current) return;
    seen.current = state.moves;
    lockedUntil.current = Date.now() + SPADES_INPUT_LOCK_MS;
    setLocked(true);
    const t = setTimeout(() => setLocked(false), SPADES_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.moves]);

  // A new hand to bid on: start the picker at the hand's likely tricks.
  useEffect(() => setBid(suggested), [suggested, state.handNo]);
  useEffect(() => setCursor((k) => Math.min(k, Math.max(0, hand.length - 1))), [hand.length]);

  const latest = useRef({ hand, playable, disabled, bidding, cursor, bid, bidChoices });
  latest.current = { hand, playable, disabled, bidding, cursor, bid, bidChoices };
  const blocked = () => latest.current.disabled || Date.now() < lockedUntil.current;

  const send = useCallback(
    (type: string, payload: unknown) => {
      lockedUntil.current = Date.now() + SPADES_INPUT_LOCK_MS;
      dispatch(type, payload);
    },
    [dispatch]
  );

  const pickBid = useCallback((b: number) => {
    if (latest.current.bidChoices.includes(b)) setBid(b);
  }, []);
  const confirmBid = useCallback(() => {
    const l = latest.current;
    if (blocked() || !l.bidding || !l.bidChoices.includes(l.bid)) return;
    send('BID', { bid: l.bid });
  }, [send]);
  const tapCard = useCallback(
    (card: number) => {
      if (blocked()) return;
      const l = latest.current;
      setCursor(Math.max(0, l.hand.indexOf(card)));
      if (l.playable.has(card)) send('PLAY', { card });
    },
    [send]
  );

  const onKey = useCallback(
    (key: string) => {
      const l = latest.current;
      if (l.disabled) return false;
      if (l.bidding) {
        const k = l.bidChoices.indexOf(l.bid);
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          const n = l.bidChoices.length;
          setBid(l.bidChoices[(Math.max(0, k) + (key === 'ArrowLeft' ? n - 1 : 1)) % n]);
          return true;
        }
        if ((key === 'n' || key === 'N') && l.bidChoices.includes(0)) {
          setBid(0);
          return true;
        }
        if (key === 'Enter' || key === ' ') {
          confirmBid();
          return true;
        }
        return false;
      }
      const n = l.hand.length;
      if (!n) return false;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        setCursor((k) => (k + (key === 'ArrowLeft' ? -1 : 1) + n) % n);
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        tapCard(l.hand[Math.min(l.cursor, n - 1)]);
        return true;
      }
      return false;
    },
    [confirmBid, tapCard]
  );

  return { hand, playable, bidding, bidChoices, bid, pickBid, confirmBid, cursor, since, tapCard, onKey, locked };
}
