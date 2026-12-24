/** Rummy: how to play, events, the status line, playback and the table hook, for the web and React Native views. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardSuit, cardRank, cardSuit } from '@sagegames/engine';
import {
  RUMMY_GAME_ID,
  rummyBestMelds,
  rummyCanLayOff,
  rummyHandPoints,
  RummyLogEntry,
  RummyMeld,
  rummyMeldKind,
  RummyMeldKind,
  rummyOptions,
  rummySortMeld,
  RummyState,
  sortRummyHand,
} from '@sagegames/game-rummy';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const rummyGuide: GameGuide = {
  goal: 'Be first to the target score by getting rid of your cards before the other player does.',
  steps: [
    { title: 'Melds', text: 'A set is three or four cards of the same rank. A run is three or more cards of one suit in order, like 5, 6 and 7 of hearts.' },
    { title: 'Your turn', text: 'Draw the top card of the stock, or take the top card of the discard pile. Then lay down any melds you like, and end your turn by discarding one card. You can’t throw back the card you just took from the pile.' },
    { title: 'Laying off', text: 'You may add cards to any meld on the table, yours or the other player’s: a fourth card to a set, or the next card at either end of a run.' },
    { title: 'Going out', text: 'The round ends when someone has no cards left, with or without a last discard. If the stock runs out, the discard pile is turned over to make a new one.' },
    { title: 'Scoring', text: 'The player who went out scores the cards left in the other hand: face cards 10, aces 1, the rest their number. Going out in one turn, with nothing melded before, is rummy and scores double.' },
    { title: 'Your first game', text: 'Tap the stock or the discard pile to draw. Tap cards to pick them, then press Meld, tap a glowing meld on the table to lay a card off, or press Discard.' },
  ],
  switches: {
    'aceHigh=false': { title: 'Aces low', text: 'In this game an ace only goes below the 2 in a run: queen, king, ace is not a run.' },
    'rummyDouble=false': { title: 'No double for rummy', text: 'In this game going out in one turn scores the same as any other way out.' },
  },
};

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const rummyText = {
  stock: 'Stock',
  pile: 'Discard pile',
  pileEmpty: 'Empty',
  table: 'Melds on the table',
  noMelds: 'No melds yet',
  meld: 'Meld',
  discard: 'Discard',
  clear: 'Clear',
  set: 'set',
  run: 'run',
  yourMeld: 'Your {kind}',
  theirMeld: '{who}’s {kind}',
  layOffHere: 'lay off here',
  draw: 'Draw a card: tap the stock, or take the {card} from the discard pile.',
  drawStock: 'Draw a card from the stock.',
  play: 'Lay down melds or lay off cards, then discard one card.',
  meldReady: 'Those cards make a {kind}: press Meld.',
  oneCard: 'Discard it, or tap a glowing meld to lay it off.',
  oneCardNoLayoff: 'Press Discard to end your turn.',
  notMeld: 'Those cards don’t make a set or a run.',
  takenBack: 'You can’t throw back the card you just took.',
  deadwood: 'Left in hand',
  drew: '{who} drew from the stock',
  took: '{who} took {card}',
  melded: '{who} laid down {cards}',
  laidOff: '{who} laid off {card}',
  discarded: '{who} discarded {card}',
  out: '{who} went out: +{points}',
  outRummy: '{who} went rummy: +{points}',
  turnedOver: 'The discard pile was turned over',
  voided: 'The stock ran out: no score this round',
  newRound: 'A new round is dealt.',
  round: 'Round',
  target: 'Game to {n}',
  keysHint: '← → choose · Space picks · M meld · D discard · L lay off · S stock · T take',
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
export type RummyText = typeof rummyText;

export const rummyWords = (labels: SageLabels): RummyText => gameText(labels, RUMMY_GAME_ID, rummyText);

export const rummySuitName = (suit: CardSuit, t: RummyText) => t[`suit${suit}` as 'suitS'];
/** "Ace of spades". */
export function rummyCardName(card: number, t: RummyText): string {
  const r = cardRank(card);
  const rank = r === 1 || r > 10 ? t[`rank${r}` as 'rank1'] : String(r);
  return fmt('en', t.cardName, { rank, suit: rummySuitName(cardSuit(card), t).toLowerCase() });
}

/** You, or the computer (the other player's name in a game with a friend). */
export const rummySeatName = (p: number, labels: SageLabels) => (p === 0 ? labels.you : labels.computer);

/** "Your run", "Computer’s set". */
export function rummyMeldName(meld: RummyMeld, labels: SageLabels): string {
  const t = rummyWords(labels);
  const kind = meld.kind === 'run' ? t.run : t.set;
  return meld.owner === 0 ? fmt(labels, t.yourMeld, { kind }) : fmt(labels, t.theirMeld, { who: rummySeatName(meld.owner, labels), kind });
}

const fresh = (prev: RummyState, next: RummyState): RummyLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Points when you go out, points to the other player when they do, and the end of the game. */
export const rummyEvents: EventDetector<RummyState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  for (const e of fresh(prev, next)) {
    if (e.kind !== 'out' || !e.points) continue;
    events.push(e.by === 0 ? { kind: 'scored', points: e.points } : { kind: 'pointsLost', points: e.points });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** One line on what happened: "Computer took 7 of hearts". */
export function rummyEntryText(e: RummyLogEntry, labels: SageLabels): string | null {
  const t = rummyWords(labels);
  const who = e.by >= 0 ? rummySeatName(e.by, labels) : '';
  const name = (c: number) => rummyCardName(c, t);
  switch (e.kind) {
    case 'draw':
      return fmt(labels, t.drew, { who });
    case 'take':
      return e.card === undefined ? null : fmt(labels, t.took, { who, card: name(e.card) });
    case 'meld':
      return e.cards ? fmt(labels, t.melded, { who, cards: e.cards.map(name).join(', ') }) : null;
    case 'layoff':
      return e.card === undefined ? null : fmt(labels, t.laidOff, { who, card: name(e.card) });
    case 'discard':
      return e.card === undefined ? null : fmt(labels, t.discarded, { who, card: name(e.card) });
    case 'out':
      return fmt(labels, e.rummy ? t.outRummy : t.out, { who, points: e.points ?? 0 });
    case 'turnover':
      return t.turnedOver;
    case 'void':
      return t.voided;
    case 'deal':
      return t.newRound;
    default:
      return null;
  }
}

/** The melds on the table that `card` can be laid off on. */
export function rummyLayoffTargets(state: Pick<RummyState, 'melds' | 'aceHigh'>, card: number): number[] {
  const out: number[] = [];
  state.melds.forEach((m, i) => {
    if (rummyCanLayOff(m, card, state.aceHigh)) out.push(i);
  });
  return out;
}

/** The line under the table: what you need to do now (null when it isn't your turn). */
export function rummyStatus(state: RummyState, selected: readonly number[], labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  if (state.turn !== 0) return null;
  const t = rummyWords(labels);
  if (state.phase === 'draw') {
    const top = state.discard[state.discard.length - 1];
    return top === undefined ? t.drawStock : fmt(labels, t.draw, { card: rummyCardName(top, t).toLowerCase() });
  }
  if (selected.length >= 3) {
    const kind = rummyMeldKind(selected, state.aceHigh);
    return kind ? fmt(labels, t.meldReady, { kind: kind === 'run' ? t.run : t.set }) : t.notMeld;
  }
  if (selected.length === 2) return t.notMeld;
  if (selected.length === 1) {
    const card = selected[0];
    if (rummyLayoffTargets(state, card).length) return t.oneCard;
    return card === state.taken && state.hands[0].length > 1 ? t.takenBack : t.oneCardNoLayoff;
  }
  return t.play;
}

/** Points your hand would leave if you melded it as well as you can now (with lay-offs on the table). */
export const rummyYourDeadwood = (state: Pick<RummyState, 'hands' | 'aceHigh' | 'melds'>) =>
  rummyHandPoints(rummyBestMelds(state.hands[0].filter((c) => c >= 0), state.aceHigh, state.melds).deadwood);

// ---------------------------------------------------------------- Playback

function takeCard(hand: number[], card: number): boolean {
  let i = hand.indexOf(card);
  if (i < 0) i = hand.indexOf(-1);
  if (i < 0) return false;
  hand.splice(i, 1);
  return true;
}

/**
 * The other player's draw, each meld and lay-off, and the discard show in turn; a round that ends
 * shows its points before the next deal. The table is worked out forwards from the old state
 * until a deal, which comes from the new state.
 */
export function rummyFrames(prev: RummyState, next: RummyState): PlaybackFrame<RummyState>[] | null {
  const entries = fresh(prev, next);
  if (entries.length < 2 || entries.length !== next.logCount - prev.logCount) return null;
  let hands = prev.hands.map((h) => h.slice());
  let stock = prev.stock.slice();
  let discard = prev.discard.slice();
  let melds: RummyMeld[] = prev.melds.map((m) => ({ ...m, cards: m.cards.slice() }));
  let scores = prev.scores.slice();
  let lastRound = prev.lastRound;
  let phase = prev.phase;
  let taken = prev.taken;
  let dealt = false;
  let log = prev.log.slice();
  const keep = Math.max(next.log.length, 1);
  const frames: PlaybackFrame<RummyState>[] = [];
  const frame = (e: RummyLogEntry, ms: number) => {
    log = [...log, e].slice(-keep);
    frames.push({
      state: {
        ...prev,
        hands: hands.map((h) => h.slice()),
        stock: stock.slice(),
        discard: discard.slice(),
        melds: melds.map((m) => ({ ...m, cards: m.cards.slice() })),
        scores: scores.slice(),
        lastRound,
        phase,
        taken,
        turn: -1,
        over: false,
        outcome: undefined,
        roundNo: dealt ? next.roundNo : prev.roundNo,
        dealer: dealt ? next.dealer : prev.dealer,
        log,
        logCount: e.n,
      },
      ms,
      by: e.by < 0 ? undefined : e.by === 0 ? 'you' : 'cpu',
    });
  };
  for (const e of entries) {
    const p = e.by;
    if (dealt) {
      // After a deal the new round's opening moves come straight from the new state.
      scores = next.scores.slice();
      melds = next.melds.map((m) => ({ ...m, cards: m.cards.slice() }));
      hands = next.hands.map((h) => h.slice());
      stock = next.stock.slice();
      discard = next.discard.slice();
      phase = next.phase;
      taken = next.taken;
      frame(e, PLAYBACK_MS.card);
      continue;
    }
    switch (e.kind) {
      case 'draw': {
        if (p < 0 || !stock.length) return null;
        const card = stock.pop()!;
        if (p === 0 && card < 0) return null;
        hands[p] = p === 0 ? sortRummyHand([...hands[p], card]) : [...hands[p], card];
        phase = 'play';
        taken = null;
        frame(e, PLAYBACK_MS.card);
        break;
      }
      case 'take': {
        if (p < 0 || e.card === undefined || discard[discard.length - 1] !== e.card) return null;
        discard = discard.slice(0, -1);
        hands[p] = p === 0 ? sortRummyHand([...hands[p], e.card]) : [...hands[p], e.card];
        phase = 'play';
        taken = e.card;
        frame(e, PLAYBACK_MS.card);
        break;
      }
      case 'meld': {
        if (p < 0 || !e.cards) return null;
        for (const c of e.cards) if (!takeCard(hands[p], c)) return null;
        const kind: RummyMeldKind = rummyMeldKind(e.cards, prev.aceHigh) ?? 'set';
        melds = [...melds, { cards: e.cards.slice(), kind, owner: p }];
        frame(e, PLAYBACK_MS.card);
        break;
      }
      case 'layoff': {
        const i = e.meld ?? -1;
        const m = melds[i];
        if (p < 0 || e.card === undefined || !m || !takeCard(hands[p], e.card)) return null;
        melds = melds.slice();
        melds[i] = { ...m, cards: m.kind === 'run' ? rummySortMeld([...m.cards, e.card], prev.aceHigh) : [...m.cards, e.card] };
        frame(e, PLAYBACK_MS.card);
        break;
      }
      case 'discard':
        if (p < 0 || e.card === undefined || !takeCard(hands[p], e.card)) return null;
        discard = [...discard, e.card];
        phase = 'draw';
        taken = null;
        frame(e, PLAYBACK_MS.card);
        break;
      case 'turnover':
        if (discard.length < 2) return null;
        stock = discard.slice(0, -1).reverse();
        discard = discard.slice(-1);
        frame(e, PLAYBACK_MS.note);
        break;
      case 'out':
        if (p >= 0) {
          scores = scores.slice();
          scores[p] += e.points ?? 0;
          if (next.lastRound && next.lastRound.winner === p) lastRound = next.lastRound;
        }
        frame(e, PLAYBACK_MS.card * 3);
        break;
      case 'void':
        lastRound = { winner: null, points: 0, rummy: false, left: [] };
        frame(e, PLAYBACK_MS.card * 2);
        break;
      case 'deal':
        // The new round as the new state has it (with any opening moves already made).
        dealt = true;
        hands = next.hands.map((h) => h.slice());
        stock = next.stock.slice();
        discard = next.discard.slice();
        melds = next.melds.map((m) => ({ ...m, cards: m.cards.slice() }));
        phase = next.phase;
        taken = next.taken;
        frame(e, PLAYBACK_MS.note);
        break;
      default:
        frame(e, PLAYBACK_MS.note);
    }
  }
  if (!frames.length) return null;
  if (!next.over && (hands.some((h, k) => h.length !== next.hands[k].length) || discard.length !== next.discard.length || melds.length !== next.melds.length)) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

// ---------------------------------------------------------------- Table hook

type Dispatch = (type: string, payload?: unknown) => void;
/** Ignore taps briefly after each move, so a double tap can't do a second thing by accident. */
export const RUMMY_INPUT_LOCK_MS = 300;

export interface RummyTableModel {
  hand: readonly number[];
  /** Cards picked for the next meld, lay-off or discard. */
  selected: readonly number[];
  /** It is your turn to draw. */
  drawing: boolean;
  /** It is your turn to meld, lay off and discard. */
  playing: boolean;
  canTake: boolean;
  /** The picked cards make a meld. */
  canMeld: boolean;
  /** The one picked card can be discarded. */
  canDiscard: boolean;
  /** The melds the one picked card can be laid off on. */
  layoffTargets: readonly number[];
  /** Keyboard cursor: an index into `hand`. */
  cursor: number;
  /** What happened since your last discard, oldest first. */
  since: readonly RummyLogEntry[];
  tapCard: (card: number) => void;
  tapMeld: (index: number) => void;
  drawStock: () => void;
  takeDiscard: () => void;
  meld: () => void;
  discard: () => void;
  clear: () => void;
  onKey: (key: string) => boolean;
  locked: boolean;
}

export function useRummy(state: RummyState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): RummyTableModel {
  const disabled = !!options.paused || !!options.ended || state.over || state.turn !== 0;
  const hand = useMemo(() => sortRummyHand(state.hands[0].filter((c) => c >= 0)), [state.hands]);
  const [picked, setPicked] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seen = useRef(state.plies);

  const drawing = !disabled && state.phase === 'draw';
  const playing = !disabled && state.phase === 'play';
  const selected = useMemo(() => (playing ? picked.filter((c) => hand.includes(c)) : []), [picked, hand, playing]);
  const allowed = useMemo(() => rummyOptions(state), [state]);
  const canTake = drawing && allowed.takeDiscard;
  const canMeld = playing && selected.length >= 3 && rummyMeldKind(selected, state.aceHigh) !== null;
  const canDiscard = playing && selected.length === 1 && allowed.discard.includes(selected[0]);
  const layoffTargets = useMemo(() => (playing && selected.length === 1 ? rummyLayoffTargets(state, selected[0]) : []), [state, selected, playing]);

  const since = useMemo(() => {
    const log = state.log;
    let i = log.length - 1;
    while (i >= 0 && !(log[i].by === 0 && log[i].kind === 'discard')) i--;
    return log.slice(i + 1);
  }, [state.log]);

  useEffect(() => {
    if (state.plies === seen.current) return;
    seen.current = state.plies;
    lockedUntil.current = Date.now() + RUMMY_INPUT_LOCK_MS;
    setLocked(true);
    const t = setTimeout(() => setLocked(false), RUMMY_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.plies]);
  // Cards that have left the hand drop out of the pick.
  useEffect(() => setPicked((p) => (p.every((c) => hand.includes(c)) ? p : p.filter((c) => hand.includes(c)))), [hand]);
  useEffect(() => setCursor((k) => Math.min(k, Math.max(0, hand.length - 1))), [hand.length]);

  const latest = useRef({ hand, selected, drawing, playing, canTake, canMeld, canDiscard, layoffTargets, cursor, disabled });
  latest.current = { hand, selected, drawing, playing, canTake, canMeld, canDiscard, layoffTargets, cursor, disabled };
  const blocked = () => latest.current.disabled || Date.now() < lockedUntil.current;

  const send = useCallback(
    (type: string, payload: unknown) => {
      lockedUntil.current = Date.now() + RUMMY_INPUT_LOCK_MS;
      dispatch(type, payload);
    },
    [dispatch]
  );

  const tapCard = useCallback((card: number) => {
    const l = latest.current;
    setCursor(Math.max(0, l.hand.indexOf(card)));
    if (!l.playing) return;
    setPicked((p) => (p.includes(card) ? p.filter((c) => c !== card) : [...p.filter((c) => l.hand.includes(c)), card]));
  }, []);
  const drawStock = useCallback(() => {
    if (!blocked() && latest.current.drawing) send('DRAW', { from: 'stock' });
  }, [send]);
  const takeDiscard = useCallback(() => {
    if (!blocked() && latest.current.canTake) send('DRAW', { from: 'discard' });
  }, [send]);
  const meld = useCallback(() => {
    const l = latest.current;
    if (blocked() || !l.canMeld) return;
    send('MELD', { cards: l.selected.slice() });
    setPicked([]);
  }, [send]);
  const discard = useCallback(() => {
    const l = latest.current;
    if (blocked() || !l.canDiscard) return;
    send('DISCARD', { card: l.selected[0] });
    setPicked([]);
  }, [send]);
  const tapMeld = useCallback(
    (index: number) => {
      const l = latest.current;
      if (blocked() || !l.layoffTargets.includes(index)) return;
      send('LAYOFF', { card: l.selected[0], meld: index });
      setPicked([]);
    },
    [send]
  );
  const clear = useCallback(() => setPicked([]), []);

  const onKey = useCallback(
    (key: string) => {
      const l = latest.current;
      if (l.disabled) return false;
      const k = key.length === 1 ? key.toLowerCase() : key;
      if (l.drawing) {
        if (k === 's' || k === 'Enter' || k === ' ') {
          drawStock();
          return true;
        }
        if (k === 't') {
          takeDiscard();
          return true;
        }
        return false;
      }
      const n = l.hand.length;
      switch (k) {
        case 'ArrowLeft':
        case 'ArrowRight':
          if (n) setCursor((c) => (c + (k === 'ArrowLeft' ? -1 : 1) + n) % n);
          return true;
        case ' ':
          if (n) tapCard(l.hand[Math.min(l.cursor, n - 1)]);
          return true;
        case 'm':
          meld();
          return true;
        case 'd':
          discard();
          return true;
        case 'l':
          if (l.layoffTargets.length) tapMeld(l.layoffTargets[0]);
          return true;
        case 'Escape':
          setPicked([]);
          return true;
        case 'Enter':
          if (l.canMeld) meld();
          else if (l.canDiscard) discard();
          return true;
        default:
          return false;
      }
    },
    [drawStock, takeDiscard, tapCard, meld, discard, tapMeld]
  );

  return { hand, selected, drawing, playing, canTake, canMeld, canDiscard, layoffTargets, cursor, since, tapCard, tapMeld, drawStock, takeDiscard, meld, discard, clear, onKey, locked };
}
