/** Hearts: how to play, events, the status line, playback and the table hook, for the web and React Native views. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardSuit, cardRank, cardSuit } from '@sagegames/engine';
import { HEARTS_GAME_ID, HeartsLogEntry, heartsPassTarget, HeartsPlay, heartsPlayable, HeartsState, sortHeartsHand } from '@sagegames/game-hearts';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const heartsGuide: GameGuide = {
  goal: 'Take as few points as you can. When someone reaches the target, the lowest score wins.',
  steps: [
    { title: 'Passing', text: 'Before each hand you pass three cards: to the left, then the right, then across, then a hand with no passing. Pass the cards you least want, such as high hearts or the queen of spades.' },
    { title: 'Tricks', text: 'The two of clubs leads the first trick. Everyone plays one card and must follow the suit led if they can. The highest card of that suit takes the trick and leads the next. Aces are high.' },
    { title: 'Points', text: 'Every heart you take counts 1 point and the queen of spades counts 13. Nobody may throw points on the very first trick.' },
    { title: 'Breaking hearts', text: 'You can’t lead a heart until a heart has been thrown on another suit, unless you hold nothing else.' },
    { title: 'Shooting the moon', text: 'Take all thirteen hearts and the queen of spades in one hand and you score nothing: every other player takes 26 instead.' },
    { title: 'Your first game', text: 'Tap three cards and press Pass, then tap a glowing card to play it.' },
  ],
  switches: {
    'passing=false': { title: 'No passing', text: 'In this game nobody passes cards: every hand is played as it is dealt.' },
    'moon=false': { title: 'No moon', text: 'In this game shooting the moon is off: taking every point simply scores all 26.' },
    'jackMinusTen=true': { title: 'Jack of diamonds', text: 'In this game the jack of diamonds takes 10 points off the score of whoever wins it, so it is worth chasing.' },
  },
};

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const heartsText = {
  west: 'West',
  north: 'North',
  east: 'East',
  passButton: 'Pass to {who}',
  choosePass: 'Choose three cards to pass to {who}: {n} of 3 picked.',
  leadTwo: 'You hold the two of clubs: lead it to start.',
  yourLead: 'Your lead.',
  notBroken: 'Hearts aren’t broken yet.',
  follow: 'Follow {suit}.',
  cantFollow: 'No {suit} left: play any card.',
  firstTrickClean: 'No points on the first trick.',
  received: 'You were passed {cards}.',
  played: '{who} played {card}',
  took: '{who} took the trick',
  tookPoints: '{who} took the trick, {n, plural, one {# point} other {# points}}',
  broken: 'Hearts are broken',
  moon: '{who} shot the moon!',
  handOver: 'Hand over: {points}',
  newHand: 'A new hand is dealt.',
  passedCards: 'Everyone passed three cards.',
  thisHand: 'This hand',
  total: 'Total',
  hand: 'Hand',
  target: 'Game to {n}',
  heartsBroken: 'Hearts broken',
  heartsWhole: 'Hearts not broken',
  seatPoints: '{now} now · {total} total',
  trick: 'Trick',
  scores: 'Scores',
  noPassing: 'No passing',
  passDir: 'Pass {dir}',
  dirleft: 'left',
  dirright: 'right',
  diracross: 'across',
  keysHint: '← → choose a card · Enter plays or picks · P passes the three you picked',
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
export type HeartsText = typeof heartsText;

export const heartsWords = (labels: SageLabels): HeartsText => gameText(labels, HEARTS_GAME_ID, heartsText);

export const heartsSuitName = (suit: CardSuit, t: HeartsText) => t[`suit${suit}` as 'suitS'];
/** "Queen of spades". */
export function heartsCardName(card: number, t: HeartsText): string {
  const r = cardRank(card);
  const rank = r === 1 || r > 10 ? t[`rank${r}` as 'rank1'] : String(r);
  return fmt('en', t.cardName, { rank, suit: heartsSuitName(cardSuit(card), t).toLowerCase() });
}

/** You, West, North or East. */
export function heartsSeatName(seat: number, labels: SageLabels): string {
  const t = heartsWords(labels);
  return seat === 0 ? labels.you : seat === 1 ? t.west : seat === 2 ? t.north : t.east;
}

const fresh = (prev: HeartsState, next: HeartsState): HeartsLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Tricks you took (with or without points) or lost, the moon, and the end of the game. */
export const heartsEvents: EventDetector<HeartsState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  for (const e of fresh(prev, next)) {
    if (e.kind === 'trick') {
      if (e.by !== 0) events.push({ kind: 'trickLost' });
      else if ((e.points ?? 0) > 0) events.push({ kind: 'pointsLost', points: e.points ?? 0 });
      else events.push({ kind: 'trickWon', by: 'you' });
    } else if (e.kind === 'moon' && e.by === 0) events.push({ kind: 'scored', points: 26 });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** One line on what happened: "West played Queen of spades", "North took the trick, 3 points". */
export function heartsEntryText(e: HeartsLogEntry, labels: SageLabels): string | null {
  const t = heartsWords(labels);
  const who = e.by >= 0 ? heartsSeatName(e.by, labels) : '';
  switch (e.kind) {
    case 'play':
      return e.card === undefined ? null : fmt(labels, t.played, { who, card: heartsCardName(e.card, t) });
    case 'trick':
      return e.points ? fmt(labels, t.tookPoints, { who, n: e.points }) : fmt(labels, t.took, { who });
    case 'broken':
      return t.broken;
    case 'moon':
      return fmt(labels, t.moon, { who });
    case 'pass':
      return t.passedCards;
    case 'deal':
      return t.newHand;
    case 'hand':
      return e.hand ? fmt(labels, t.handOver, { points: e.hand.map((p, s) => `${heartsSeatName(s, labels)} ${p}`).join(', ') }) : null;
    default:
      return null;
  }
}

/** Where your passed cards go this hand: "Pass left", or "No passing". */
export function heartsPassLabel(state: Pick<HeartsState, 'passDir'>, labels: SageLabels): string {
  const t = heartsWords(labels);
  if (state.passDir === 'none') return t.noPassing;
  return fmt(labels, t.passDir, { dir: t[`dir${state.passDir}` as 'dirleft'] });
}

/** The line under the table: what you need to do now (null when it isn't your turn). */
export function heartsStatus(state: HeartsState, picked: number, labels: SageLabels): string | null {
  if (state.over || state.turn !== 0) return null;
  const t = heartsWords(labels);
  if (state.phase === 'pass') return fmt(labels, t.choosePass, { who: heartsSeatName(heartsPassTarget(0, state.passDir), labels), n: picked });
  const received = state.received.length ? `${fmt(labels, t.received, { cards: state.received.map((c) => heartsCardName(c, t)).join(', ') })} ` : '';
  if (state.trick.length === 0) {
    if (state.plays.length === 0) return `${received}${t.leadTwo}`;
    return `${received}${t.yourLead}${state.heartsBroken ? '' : ` ${t.notBroken}`}`;
  }
  const led = cardSuit(state.trick[0].card);
  const suit = heartsSuitName(led, t).toLowerCase();
  const canFollow = state.hands[0].some((c) => c >= 0 && cardSuit(c) === led);
  const first = state.plays.length < 4 && !canFollow ? ` ${t.firstTrickClean}` : '';
  return `${received}${canFollow ? fmt(labels, t.follow, { suit }) : fmt(labels, t.cantFollow, { suit })}${first}`;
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
 * Each card played shows in turn, a full trick stays a moment before it is gathered, and the end
 * of a hand shows its points before the next deal. Hands before a deal or a pass are worked out
 * forwards from the old state; after one, backwards from the new state.
 */
export function heartsFrames(prev: HeartsState, next: HeartsState): PlaybackFrame<HeartsState>[] | null {
  const entries = fresh(prev, next);
  if (!entries.length || entries.length !== next.logCount - prev.logCount) return null;
  // The last deal or pass in this step: after it, hands come from the new state.
  let anchor = -1;
  entries.forEach((e, i) => {
    if (e.kind === 'deal' || e.kind === 'pass') anchor = i;
  });
  /** Hands just after entry i (at or after the anchor): the new hands plus the cards played later. */
  const handsAt = (i: number): number[][] =>
    next.hands.map((h, p) => {
      const hidden = h.includes(-1) || prev.hands[p].includes(-1);
      const later = entries
        .slice(i + 1)
        .filter((e) => e.by === p && e.kind === 'play' && e.card !== undefined)
        .map((e) => (hidden ? -1 : e.card!));
      return hidden ? [...h, ...later] : sortHeartsHand([...h, ...later]);
    });
  let hands = prev.hands.map((h) => h.slice());
  let trick: HeartsPlay[] = prev.trick.slice();
  let lastTrick = prev.lastTrick;
  let lastWinner = prev.lastWinner;
  let handPoints = prev.handPoints.slice();
  let tricksWon = prev.tricksWon.slice();
  let scores = prev.scores.slice();
  let broken = prev.heartsBroken;
  let received = prev.received;
  let plays = prev.plays.slice();
  let lastHand = prev.lastHand;
  let log = prev.log.slice();
  const keep = Math.max(next.log.length, 1);
  const frames: PlaybackFrame<HeartsState>[] = [];
  const frame = (e: HeartsLogEntry, ms: number) => {
    log = [...log, e].slice(-keep);
    frames.push({
      state: {
        ...prev,
        phase: 'play',
        over: false,
        outcome: undefined,
        turn: -1,
        hands: hands.map((h) => h.slice()),
        trick: trick.slice(),
        lastTrick,
        lastWinner,
        handPoints: handPoints.slice(),
        tricksWon: tricksWon.slice(),
        scores: scores.slice(),
        heartsBroken: broken,
        received,
        plays,
        lastHand,
        log,
        logCount: e.n,
      },
      ms,
      by: e.by < 0 ? undefined : e.by === 0 ? 'you' : 'cpu',
    });
  };
  const moon = entries.find((x) => x.kind === 'moon');
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    switch (e.kind) {
      case 'pass':
        hands = handsAt(i);
        received = next.received;
        trick = [];
        plays = [];
        frame(e, PLAYBACK_MS.card);
        break;
      case 'play': {
        if (e.card === undefined) return null;
        if (anchor >= 0 && i > anchor) hands = handsAt(i);
        else if (!takeCard(hands[e.by], e.card)) return null;
        const play = { by: e.by, card: e.card };
        trick = [...trick, play];
        plays = [...plays, play];
        if (e.by === 0) received = [];
        frame(e, PLAYBACK_MS.card);
        break;
      }
      case 'broken':
        broken = true;
        if (frames.length) {
          // Same moment as the heart that broke them.
          const last = frames[frames.length - 1];
          log = [...log, e].slice(-keep);
          last.state = { ...last.state, heartsBroken: true, log, logCount: e.n };
        } else frame(e, PLAYBACK_MS.note);
        break;
      case 'trick':
        lastTrick = trick;
        lastWinner = e.by;
        handPoints = handPoints.slice();
        handPoints[e.by] += e.points ?? 0;
        tricksWon = tricksWon.slice();
        tricksWon[e.by] += 1;
        trick = [];
        frame(e, PLAYBACK_MS.note);
        break;
      case 'hand':
        if (e.scores) scores = e.scores.slice();
        if (e.hand) lastHand = { points: e.hand.slice(), moon: moon ? moon.by : null };
        frame(e, PLAYBACK_MS.card * 2);
        break;
      case 'deal':
        hands = handsAt(i);
        trick = [];
        plays = [];
        lastTrick = null;
        lastWinner = null;
        handPoints = [0, 0, 0, 0];
        tricksWon = [0, 0, 0, 0];
        broken = false;
        received = [];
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
export const HEARTS_INPUT_LOCK_MS = 400;

export interface HeartsTableModel {
  hand: readonly number[];
  playable: ReadonlySet<number>;
  /** Cards picked to pass (while passing). */
  picked: readonly number[];
  /** Three cards picked and you may pass them now. */
  canPass: boolean;
  /** You are choosing cards to pass now. */
  passing: boolean;
  /** Keyboard cursor: an index into `hand`. */
  cursor: number;
  /** What happened since your last card or pass, oldest first. */
  since: readonly HeartsLogEntry[];
  tapCard: (card: number) => void;
  pass: () => void;
  onKey: (key: string) => boolean;
  locked: boolean;
}

export function useHearts(state: HeartsState, dispatch: Dispatch, options: { paused?: boolean; ended?: boolean } = {}): HeartsTableModel {
  const disabled = !!options.paused || !!options.ended || state.over || state.turn !== 0;
  const hand = useMemo(() => sortHeartsHand(state.hands[0].filter((c) => c >= 0)), [state.hands]);
  const passing = state.phase === 'pass' && !disabled;
  const playable = useMemo(() => new Set(disabled || state.phase !== 'play' ? [] : heartsPlayable(state)), [state, disabled]);
  const [picked, setPicked] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [locked, setLocked] = useState(false);
  const lockedUntil = useRef(0);
  const seen = useRef(state.moves);

  const since = useMemo(() => {
    const log = state.log;
    let i = log.length - 1;
    while (i >= 0 && !(log[i].by === 0 && (log[i].kind === 'play' || log[i].kind === 'pass'))) i--;
    return log.slice(i + 1);
  }, [state.log]);

  useEffect(() => {
    if (state.moves === seen.current) return;
    seen.current = state.moves;
    lockedUntil.current = Date.now() + HEARTS_INPUT_LOCK_MS;
    setLocked(true);
    setPicked([]);
    const t = setTimeout(() => setLocked(false), HEARTS_INPUT_LOCK_MS);
    return () => clearTimeout(t);
  }, [state.moves]);

  useEffect(() => setCursor((k) => Math.min(k, Math.max(0, hand.length - 1))), [hand.length]);

  const latest = useRef({ hand, playable, picked, disabled, passing, cursor });
  latest.current = { hand, playable, picked, disabled, passing, cursor };
  const blocked = () => latest.current.disabled || Date.now() < lockedUntil.current;

  const send = useCallback(
    (type: string, payload: unknown) => {
      lockedUntil.current = Date.now() + HEARTS_INPUT_LOCK_MS;
      dispatch(type, payload);
    },
    [dispatch]
  );

  const tapCard = useCallback(
    (card: number) => {
      if (blocked()) return;
      const l = latest.current;
      setCursor(Math.max(0, l.hand.indexOf(card)));
      if (l.passing) {
        setPicked((p) => (p.includes(card) ? p.filter((c) => c !== card) : p.length >= 3 ? p : [...p, card]));
        return;
      }
      if (l.playable.has(card)) send('PLAY', { card });
    },
    [send]
  );
  const pass = useCallback(() => {
    const l = latest.current;
    if (blocked() || !l.passing || l.picked.length !== 3) return;
    send('PASS', { cards: l.picked.slice() });
  }, [send]);

  const onKey = useCallback(
    (key: string) => {
      const l = latest.current;
      if (l.disabled) return false;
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
      if (key === 'p' || key === 'P') {
        pass();
        return true;
      }
      return false;
    },
    [pass, tapCard]
  );

  return { hand, playable, picked, canPass: passing && picked.length === 3, passing, cursor, since, tapCard, pass, onKey, locked };
}
