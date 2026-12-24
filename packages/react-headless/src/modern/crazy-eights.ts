/** Crazy Eights: how to play, events, the status line, playback and the table hook, for the web and React Native views. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_SUITS, CardSuit, cardRank, cardSuit } from '@sagegames/engine';
import {
  CRAZY_EIGHTS_GAME_ID,
  crazyEightsCanPlay,
  CrazyEightsLogEntry,
  crazyEightsOptions,
  CrazyEightsState,
  isEight,
  isTwo,
  QUEEN_OF_SPADES,
} from '@sagegames/game-crazy-eights';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const crazyEightsGuide: GameGuide = {
  goal: 'Be the first to play every card in your hand.',
  steps: [
    { title: 'Matching', text: 'Play one card onto the pile that matches the top card’s suit or its rank: a heart on a heart, or a seven on a seven.' },
    { title: 'Eights are wild', text: 'An eight goes on anything. When you play one, you name the suit the next player has to follow.' },
    { title: 'Drawing', text: 'Can’t play, or would rather not? Draw from the stock until you get a card you can play, then play it or pass. When the stock runs out, the pile is shuffled to make a new one.' },
    { title: 'Winning', text: 'Empty your hand first to win. You score the cards left in the other hands: eights 50, kings, queens and jacks 10, aces 1, the rest their number. If nobody can play, the lowest hand wins.' },
    { title: 'Your first game', text: 'Tap a card that glows to play it, or tap the stock to draw.' },
  ],
  switches: {
    'drawUntil=false': { title: 'Draw one card', text: 'In this game you draw just one card. If it fits, you may play it; if not, your turn passes.' },
    'twosDrawTwo=true': { title: 'Twos hit back', text: 'In this game a two makes the next player draw two and miss their turn, unless they answer with a two of their own, which passes the whole lot on.' },
    'queenSkips=true': { title: 'Queen of spades skips', text: 'In this game the queen of spades makes the next player miss their turn.' },
  },
};

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const crazyEightsText = {
  draw: 'Draw',
  pass: 'Pass',
  stock: 'Stock',
  pile: 'Pile',
  chooseSuit: 'Choose the suit to follow',
  putBack: 'Put it back',
  yourTurn: 'Your turn: play a card that matches the suit or rank.',
  noMatch: 'Nothing fits: draw from the stock.',
  noDraw: 'Nothing fits and the stock is empty: pass.',
  drewPlayable: 'You drew {card}: play it or pass.',
  follow: 'Follow {suit}.',
  mustPick: 'Answer with a two, or draw {n}.',
  played: '{who} played {card}',
  playedEight: '{who} played {card} and wants {suit}',
  drew: '{who} drew {n}',
  picked: '{who} picked up {n}',
  passed: '{who} passed',
  skipped: '{who} missed a turn',
  blocked: 'Nobody can play: the lowest hand wins.',
  lastCard: '{who}: last card!',
  lastCardShort: 'Last card!',
  keysHint: '← → choose a card · Enter plays · D draws · P passes · 1–4 picks a suit',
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
export type CrazyEightsText = typeof crazyEightsText;

export const crazyEightsWords = (labels: SageLabels): CrazyEightsText => gameText(labels, CRAZY_EIGHTS_GAME_ID, crazyEightsText);

export const crazyEightsSuitName = (suit: CardSuit, t: CrazyEightsText) => t[`suit${suit}` as 'suitS'];
/** "Queen of hearts". */
export function crazyEightsCardName(card: number, t: CrazyEightsText): string {
  const r = cardRank(card);
  const rank = r === 1 || r > 10 ? t[`rank${r}` as 'rank1'] : String(r);
  return fmt('en', t.cardName, { rank, suit: crazyEightsSuitName(cardSuit(card), t).toLowerCase() });
}

/** The name for player `p`: you, or the computer (numbered when there are several). */
export const crazyEightsPlayerName = (state: Pick<CrazyEightsState, 'opponents'>, p: number, labels: SageLabels): string =>
  p === 0 ? labels.you : state.opponents > 1 ? `${labels.computer} ${p}` : labels.computer;

const fresh = (prev: CrazyEightsState, next: CrazyEightsState): CrazyEightsLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Cards you had to pick up, someone passing, another player on their last card, and the end. */
export const crazyEightsEvents: EventDetector<CrazyEightsState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const entries = fresh(prev, next);
  const picked = entries.filter((e) => e.by === 0 && e.kind === 'pick').reduce((sum, e) => sum + (e.count ?? 0), 0);
  if (picked > 0) events.push({ kind: 'cardsPicked', cards: picked });
  const pass = entries.find((e) => e.kind === 'pass');
  if (pass) events.push({ kind: 'passed', by: pass.by === 0 ? 'you' : 'cpu' });
  for (let p = 1; p < next.hands.length; p++) {
    if (next.hands[p].length === 1 && prev.hands[p].length !== 1 && !next.over) events.push({ kind: 'lastCard', player: p });
  }
  if (next.over && !prev.over) {
    if (next.outcome === 'win') events.push({ kind: 'scored', points: next.opponentPoints });
    events.push({ kind: 'complete' });
  }
  return events;
};

/** One line on what a player did: "Computer played Queen of hearts". */
export function crazyEightsEntryText(state: CrazyEightsState, e: CrazyEightsLogEntry, labels: SageLabels): string | null {
  const t = crazyEightsWords(labels);
  const who = crazyEightsPlayerName(state, e.by, labels);
  switch (e.kind) {
    case 'play':
      if (e.card === undefined) return null;
      return isEight(e.card) && e.suit
        ? fmt(labels, t.playedEight, { who, card: crazyEightsCardName(e.card, t), suit: crazyEightsSuitName(e.suit, t) })
        : fmt(labels, t.played, { who, card: crazyEightsCardName(e.card, t) });
    case 'draw':
      return fmt(labels, t.drew, { who, n: e.count ?? 0 });
    case 'pick':
      return fmt(labels, t.picked, { who, n: e.count ?? 0 });
    case 'pass':
      return fmt(labels, t.passed, { who });
    case 'skip':
      return fmt(labels, t.skipped, { who });
    case 'blocked':
      return t.blocked;
    default:
      return null;
  }
}

/** The line under the table: what you need to do now (null once the round is over). */
export function crazyEightsStatus(state: CrazyEightsState, choosing: boolean, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  if (state.turn !== 0) return null;
  const t = crazyEightsWords(labels);
  if (choosing) return t.chooseSuit;
  const o = crazyEightsOptions(state);
  if (state.drawn !== null) return fmt(labels, t.drewPlayable, { card: crazyEightsCardName(state.drawn, t) });
  if (state.pending > 0) return fmt(labels, t.mustPick, { n: state.pending });
  if (!o.play.length) return o.draw ? t.noMatch : t.noDraw;
  if (state.suit) return `${fmt(labels, t.follow, { suit: crazyEightsSuitName(state.suit, t) })} ${t.yourTurn}`;
  return t.yourTurn;
}

const SUIT_ORDER: readonly CardSuit[] = ['S', 'H', 'C', 'D'];
/** Your hand by suit (black and red alternating), then rank, eights last. */
export const sortCrazyEightsHand = (hand: readonly number[]): number[] =>
  hand.slice().sort((a, b) => Number(isEight(a)) - Number(isEight(b)) || SUIT_ORDER.indexOf(cardSuit(a)) - SUIT_ORDER.indexOf(cardSuit(b)) || cardRank(a) - cardRank(b));

/** Whether a card does something special in this game (for a badge on the card). */
export function crazyEightsSpecial(state: CrazyEightsState, card: number): 'wild' | 'drawTwo' | 'skip' | null {
  if (isEight(card)) return 'wild';
  if (state.twosDrawTwo && isTwo(card)) return 'drawTwo';
  if (state.queenSkips && card === QUEEN_OF_SPADES) return 'skip';
  return null;
}

// ---------------------------------------------------------------- Playback

function takeCard(hand: number[], card: number): boolean {
  let i = hand.indexOf(card);
  if (i < 0) i = hand.indexOf(-1);
  if (i < 0) return false;
  hand.splice(i, 1);
  return true;
}

/** Every card played or drawn shows in turn: the card onto the pile, cards into a hand. */
export function crazyEightsFrames(prev: CrazyEightsState, next: CrazyEightsState): PlaybackFrame<CrazyEightsState>[] | null {
  const entries = fresh(prev, next);
  if (!entries.length || entries.length !== next.logCount - prev.logCount || next.hands.length !== prev.hands.length) return null;
  const players = prev.hands.length;
  // Cards that came into each hand: what it ends with plus what it played, less what it had.
  const arrivals: number[][] = [];
  for (let p = 0; p < players; p++) {
    const pool = [...next.hands[p], ...entries.filter((e) => e.by === p && e.kind === 'play' && e.card !== undefined).map((e) => e.card!)];
    for (const c of prev.hands[p]) {
      const i = pool.indexOf(c);
      if (i >= 0) pool.splice(i, 1);
    }
    const playedLater = new Set(entries.filter((e) => e.by === p && e.kind === 'play').map((e) => e.card));
    arrivals.push([...pool.filter((c) => playedLater.has(c)), ...pool.filter((c) => !playedLater.has(c))]);
  }
  const hands = prev.hands.map((h) => h.slice());
  let pile = prev.pile.slice();
  let stock = prev.stock.slice();
  let suit = prev.suit;
  let pending = prev.pending;
  let log = prev.log.slice();
  const frames: PlaybackFrame<CrazyEightsState>[] = [];
  for (const e of entries) {
    let ms: number = PLAYBACK_MS.note;
    switch (e.kind) {
      case 'play':
        if (e.card === undefined || !takeCard(hands[e.by], e.card)) return null;
        pile = [...pile, e.card];
        suit = isEight(e.card) ? e.suit ?? null : null;
        pending = prev.twosDrawTwo && isTwo(e.card) ? pending + 2 : 0;
        ms = PLAYBACK_MS.card;
        break;
      case 'draw':
      case 'pick': {
        const n = e.count ?? 0;
        if (n > arrivals[e.by].length) return null;
        hands[e.by].push(...arrivals[e.by].splice(0, n));
        stock = stock.slice(0, Math.max(0, stock.length - n));
        if (e.kind === 'pick') pending = 0;
        ms = PLAYBACK_MS.card;
        break;
      }
      case 'reshuffle':
        if (pile.length > 1) {
          stock = [...pile.slice(0, -1), ...stock];
          pile = pile.slice(-1);
        }
        break;
      default:
        break;
    }
    log = [...log, e].slice(-Math.max(next.log.length, 1));
    frames.push({
      state: { ...prev, over: false, outcome: undefined, endReason: undefined, winner: undefined, drawn: null, hands: hands.map((h) => h.slice()), pile, stock, suit, pending, log, logCount: e.n, turn: -1 },
      ms,
      by: e.by < 0 ? undefined : e.by === 0 ? 'you' : 'cpu',
    });
  }
  if (hands.some((h, p) => h.length !== next.hands[p].length)) return null;
  if (pile[pile.length - 1] !== next.pile[next.pile.length - 1]) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

// ---------------------------------------------------------------- Table hook

type Dispatch = (type: string, payload?: unknown) => void;
/** Ignore taps briefly after each move, so a double tap can't play a second card by accident. */
export const CRAZY_EIGHTS_INPUT_LOCK_MS = 400;

export interface CrazyEightsTableModel {
  hand: readonly number[];
  playable: ReadonlySet<number>;
  canDraw: boolean;
  canPass: boolean;
  /** An eight waiting for you to name a suit. */
  choosing: number | null;
  /** Keyboard cursor: an index into `hand`, or `hand.length` for the stock. */
  cursor: number;
  suitCursor: number;
  /** What the others did since your last move, oldest first. */
  since: readonly CrazyEightsLogEntry[];
  tapCard: (card: number) => void;
  chooseSuit: (suit: CardSuit) => void;
  draw: () => void;
  pass: () => void;
  cancel: () => void;
  onKey: (key: string) => boolean;
  locked: boolean;
}

export function useCrazyEights(state: CrazyEightsState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): CrazyEightsTableModel {
  const disabled = !!options.paused || !!options.ended || state.over || state.turn !== 0;
  const hand = useMemo(() => sortCrazyEightsHand(state.hands[0]), [state.hands]);
  const opts = useMemo(() => (disabled ? { play: [] as number[], draw: false, pass: false } : crazyEightsOptions(state)), [state, disabled]);
  const playable = useMemo(() => new Set(opts.play), [opts]);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [suitCursor, setSuitCursor] = useState(0);
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seen = useRef(state.moves);

  const since = useMemo(() => {
    const log = state.log;
    let i = log.length - 1;
    while (i >= 0 && log[i].by !== 0) i--;
    return log.slice(i + 1).filter((e) => e.by !== 0);
  }, [state.log]);

  useEffect(() => {
    if (state.moves === seen.current) return;
    seen.current = state.moves;
    lockedUntil.current = Date.now() + CRAZY_EIGHTS_INPUT_LOCK_MS;
    setLocked(true);
    setChoosing(null);
    const t = setTimeout(() => setLocked(false), CRAZY_EIGHTS_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.moves]);

  useEffect(() => setCursor((k) => Math.min(k, hand.length)), [hand.length]);

  const latest = useRef({ hand, playable, choosing, disabled, opts, cursor, suitCursor });
  latest.current = { hand, playable, choosing, disabled, opts, cursor, suitCursor };
  const blocked = () => latest.current.disabled || Date.now() < lockedUntil.current;

  const send = useCallback(
    (type: string, payload: unknown) => {
      lockedUntil.current = Date.now() + CRAZY_EIGHTS_INPUT_LOCK_MS;
      setChoosing(null);
      dispatch(type, payload);
    },
    [dispatch]
  );

  const tapCard = useCallback(
    (card: number) => {
      if (blocked()) return;
      const { hand: cards, playable: can } = latest.current;
      setCursor(Math.max(0, cards.indexOf(card)));
      if (!can.has(card)) return;
      if (isEight(card) && cards.length > 1) {
        setChoosing(card);
        setSuitCursor(Math.max(0, CARD_SUITS.indexOf(cardSuit(card))));
        return;
      }
      send('PLAY', { card });
    },
    [send]
  );
  const chooseSuit = useCallback(
    (suit: CardSuit) => {
      const card = latest.current.choosing;
      if (card === null || blocked()) return;
      send('PLAY', { card, suit });
    },
    [send]
  );
  const draw = useCallback(() => {
    if (blocked() || latest.current.choosing !== null || !latest.current.opts.draw) return;
    send('DRAW', {});
  }, [send]);
  const pass = useCallback(() => {
    if (blocked() || latest.current.choosing !== null || !latest.current.opts.pass) return;
    send('PASS', {});
  }, [send]);
  const cancel = useCallback(() => setChoosing(null), []);

  const onKey = useCallback(
    (key: string) => {
      const l = latest.current;
      if (l.disabled) return false;
      if (l.choosing !== null) {
        const digit = Number(key);
        if (Number.isInteger(digit) && digit >= 1 && digit <= 4) {
          chooseSuit(CARD_SUITS[digit - 1]);
          return true;
        }
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          setSuitCursor((k) => (k + (key === 'ArrowLeft' ? 3 : 1)) % 4);
          return true;
        }
        if (key === 'Enter' || key === ' ') {
          chooseSuit(CARD_SUITS[l.suitCursor]);
          return true;
        }
        if (key === 'Escape') {
          cancel();
          return true;
        }
        return false;
      }
      const n = l.hand.length;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        setCursor((k) => (k + (key === 'ArrowLeft' ? -1 : 1) + n + 1) % (n + 1));
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        if (l.cursor >= n) draw();
        else tapCard(l.hand[l.cursor]);
        return true;
      }
      if (key === 'd' || key === 'D') {
        draw();
        return true;
      }
      if (key === 'p' || key === 'P') {
        pass();
        return true;
      }
      return false;
    },
    [chooseSuit, cancel, draw, pass, tapCard]
  );

  return { hand, playable, canDraw: opts.draw, canPass: opts.pass, choosing, cursor, suitCursor, since, tapCard, chooseSuit, draw, pass, cancel, onKey, locked };
}

/** Whether `card` could go on the pile now, ignoring whose turn it is (for dimming cards while others play). */
export const crazyEightsFits = (state: CrazyEightsState, card: number) => crazyEightsCanPlay(state, card);
