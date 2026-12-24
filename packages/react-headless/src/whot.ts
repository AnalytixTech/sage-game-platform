/**
 * Naija Whot: event detection and the interaction hook shared by the web and React Native views.
 * Kept in its own file so the other games' controllers stay untouched.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canPlay, WHOT_DECK, WHOT_SUITS, WhotLogEntry, WhotState, WhotSuit } from '@sagegames/game-whot';
import type { EventDetector, GameEvent } from './events';
import type { SageLabels } from './labels';

type Dispatch = (type: string, payload?: unknown) => void;

/** Log entries written since the previous state (the log keeps only its latest entries). */
const freshEntries = (prev: WhotState, next: WhotState): WhotLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Cards you had to pick, another player down to their last card, and the end of the round. */
export const whotEvents: EventDetector<WhotState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const fresh = freshEntries(prev, next);
  const picked = fresh.filter((e) => e.by === 0 && (e.kind === 'pick' || e.kind === 'market')).reduce((sum, e) => sum + (e.count ?? 0), 0);
  if (picked > 0) events.push({ kind: 'cardsPicked', cards: picked });
  for (let p = 1; p < next.hands.length; p++) {
    if (next.hands[p].length === 1 && prev.hands[p].length !== 1 && !next.over) events.push({ kind: 'lastCard', player: p });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** Ignore taps briefly after each move, so a double tap can't play a second card by accident. */
export const WHOT_INPUT_LOCK_MS = 450;

const SHAPE_ORDER = [...WHOT_SUITS, 'whot'];
/** Your hand grouped by shape, then by number, so cards don't jump around as it changes. */
export const sortWhotHand = (hand: readonly number[]): number[] =>
  hand.slice().sort((a, b) => {
    const ca = WHOT_DECK[a];
    const cb = WHOT_DECK[b];
    return SHAPE_ORDER.indexOf(ca.shape) - SHAPE_ORDER.indexOf(cb.shape) || ca.number - cb.number || a - b;
  });

/** A card's name for screen readers and the status line: "Star 7", "Whot 20". */
export const whotCardName = (id: number, labels: SageLabels): string => `${labels.whotShapes[WHOT_DECK[id].shape]} ${WHOT_DECK[id].number}`;

/** The name for player `p`: you, or the computer (numbered when there are several). */
export const whotPlayerName = (state: Pick<WhotState, 'opponents'>, p: number, labels: SageLabels): string =>
  p === 0 ? labels.you : state.opponents > 1 ? `${labels.computer} ${p}` : labels.computer;

export interface WhotTableModel {
  /** Your cards, sorted. */
  hand: readonly number[];
  /** Cards you can play now. */
  playable: ReadonlySet<number>;
  /** A Whot card waiting for you to choose the shape to ask for. */
  calling: number | null;
  /** Keyboard cursor: an index into `hand`, or `hand.length` for the market. */
  cursor: number;
  /** Shape under the keyboard cursor while choosing a call. */
  callCursor: number;
  /** What the other players did since your last move, oldest first. */
  since: readonly WhotLogEntry[];
  /** Tap a card in your hand. */
  tapCard: (id: number) => void;
  /** Choose the shape to ask for with the Whot card being played. */
  chooseCall: (suit: WhotSuit) => void;
  /** Go to market (or pick the cards a Pick Two or Pick Three asks for). */
  goToMarket: () => void;
  /** Put the Whot card back without playing it. */
  cancel: () => void;
  /** Handle a key; returns true when it was used (so the view can preventDefault). */
  onKey: (key: string) => boolean;
  /** True briefly after each move while the other players' turns are shown. */
  locked: boolean;
}

export function useWhot(state: WhotState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): WhotTableModel {
  const disabled = !!options.paused || !!options.ended || state.over || state.turn !== 0;
  const hand = useMemo(() => sortWhotHand(state.hands[0]), [state.hands]);
  const playable = useMemo(() => new Set(disabled ? [] : hand.filter((id) => canPlay(state, id))), [hand, state, disabled]);

  const [calling, setCalling] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [callCursor, setCallCursor] = useState(0);

  // What the others did since your last move: the entries after your latest one.
  const since = useMemo(() => {
    const log = state.log;
    let i = log.length - 1;
    while (i >= 0 && log[i].by !== 0) i--;
    return log.slice(i + 1).filter((e) => e.by !== 0 || e.kind === 'tender');
  }, [state.log]);

  // Lock input briefly whenever the table changes because of a move.
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seenMoves = useRef(state.moves);
  useEffect(() => {
    if (state.moves === seenMoves.current) return;
    seenMoves.current = state.moves;
    lockedUntil.current = Date.now() + WHOT_INPUT_LOCK_MS;
    setLocked(true);
    setCalling(null);
    const t = setTimeout(() => setLocked(false), WHOT_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.moves]);

  // Keep the cursor on the hand (or the market) as the hand changes size.
  useEffect(() => setCursor((k) => Math.min(k, hand.length)), [hand.length]);

  const latest = useRef({ hand, playable, calling, disabled });
  latest.current = { hand, playable, calling, disabled };

  const blocked = () => latest.current.disabled || Date.now() < lockedUntil.current;

  const playCard = useCallback(
    (id: number, call?: WhotSuit) => {
      lockedUntil.current = Date.now() + WHOT_INPUT_LOCK_MS;
      setCalling(null);
      dispatch('PLAY', call ? { card: id, call } : { card: id });
    },
    [dispatch]
  );

  const tapCard = useCallback(
    (id: number) => {
      if (blocked()) return;
      const { hand: cards, playable: can } = latest.current;
      setCursor(Math.max(0, cards.indexOf(id)));
      if (!can.has(id)) return;
      if (WHOT_DECK[id].shape === 'whot') {
        setCalling(id);
        setCallCursor(0);
        return;
      }
      playCard(id);
    },
    [playCard]
  );

  const chooseCall = useCallback(
    (suit: WhotSuit) => {
      const id = latest.current.calling;
      if (id === null || blocked()) return;
      playCard(id, suit);
    },
    [playCard]
  );

  const goToMarket = useCallback(() => {
    if (blocked() || latest.current.calling !== null) return;
    lockedUntil.current = Date.now() + WHOT_INPUT_LOCK_MS;
    dispatch('DRAW', {});
  }, [dispatch]);

  const cancel = useCallback(() => setCalling(null), []);

  const cursorRef = useRef({ cursor, callCursor });
  cursorRef.current = { cursor, callCursor };

  const onKey = useCallback(
    (key: string) => {
      if (latest.current.disabled) return false;
      const n = latest.current.hand.length;
      if (latest.current.calling !== null) {
        const digit = Number(key);
        if (Number.isInteger(digit) && digit >= 1 && digit <= WHOT_SUITS.length) {
          chooseCall(WHOT_SUITS[digit - 1]);
          return true;
        }
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          const d = key === 'ArrowLeft' ? -1 : 1;
          setCallCursor((k) => (k + d + WHOT_SUITS.length) % WHOT_SUITS.length);
          return true;
        }
        if (key === 'Enter' || key === ' ') {
          chooseCall(WHOT_SUITS[cursorRef.current.callCursor]);
          return true;
        }
        if (key === 'Escape') {
          cancel();
          return true;
        }
        return false;
      }
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const d = key === 'ArrowLeft' ? -1 : 1;
        setCursor((k) => (k + d + n + 1) % (n + 1));
        return true;
      }
      if (key === 'Enter' || key === ' ') {
        const k = cursorRef.current.cursor;
        if (k >= n) goToMarket();
        else tapCard(latest.current.hand[k]);
        return true;
      }
      if (key === 'm' || key === 'M') {
        goToMarket();
        return true;
      }
      return false;
    },
    [chooseCall, cancel, goToMarket, tapCard]
  );

  return { hand, playable, calling, cursor, callCursor, since, tapCard, chooseCall, goToMarket, cancel, onKey, locked };
}

/** One line on what another player did: "Computer played Star 7", "Computer 2 went to market". */
export function whotEntryText(state: WhotState, e: WhotLogEntry, labels: SageLabels): string | null {
  const who = whotPlayerName(state, e.by, labels);
  switch (e.kind) {
    case 'play':
      return e.card === undefined
        ? null
        : WHOT_DECK[e.card].shape === 'whot' && e.call
          ? labels.whotPlayedWhot.replace('{who}', who).replace('{shape}', labels.whotShapes[e.call])
          : labels.whotPlayed.replace('{who}', who).replace('{card}', whotCardName(e.card, labels));
    case 'draw':
      return labels.whotWentToMarket.replace('{who}', who);
    case 'pick':
    case 'market':
      return labels.whotPicked.replace('{who}', who).replace('{n}', String(e.count ?? 0));
    case 'skip':
      return labels.whotSkipped.replace('{who}', who);
    default:
      return null;
  }
}

/** The line under the table: what you need to do now (null once the round is over). */
export function whotStatus(state: WhotState, table: WhotTableModel, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  if (table.calling !== null) return labels.whotChooseShape;
  if (state.pending) {
    const pick = labels.whotMustPick.replace('{n}', String(state.pending.count));
    return table.playable.size ? labels.whotPickOrDefend.replace('{n}', String(state.pending.count)).replace('{number}', String(state.pending.number)) : pick;
  }
  if (state.call) return labels.whotCalled.replace('{shape}', labels.whotShapes[state.call]);
  return table.playable.size ? labels.whotYourTurn : labels.whotNoMatch;
}
