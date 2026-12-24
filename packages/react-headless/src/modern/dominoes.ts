/** Dominoes: how to play, events, the status line, playback frames and the line's layout, for the web and React Native views. */
import { useCallback, useEffect, useState } from 'react';
import { DOMINO_TILES, dominoEndsFor, DominoEnd, DominoesState, dominoOptions, DominoLogEntry, PlacedDomino } from '@sagegames/game-dominoes';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const DOMINOES_ID = 'game_dominoes_001';

export const dominoesGuide: GameGuide = {
  goal: 'Empty your hand first, or hold the lighter hand when the line is blocked, and score the pips the other player is left with.',
  steps: [
    { title: 'The tiles', text: 'There are 28 tiles, each with two ends showing 0 to 6 pips. You and the computer get seven each; the rest stay face down in the boneyard.' },
    { title: 'Matching', text: 'Play one tile a turn at either end of the line. The half you put down must show the same number as the end it joins. A double is laid crosswise.' },
    { title: 'Stuck?', text: 'If nothing fits, draw from the boneyard until something does. When the boneyard is empty you pass.' },
    { title: 'Scoring', text: 'Play your last tile and you score every pip left in the other hand. If nobody can play, the lighter hand wins and scores the heavier one. The first hand is opened with the highest double.' },
    { title: 'Your first game', text: 'Tap a tile that fits, then the end it goes on if it fits both. Keep a spread of numbers so you are never stuck.' },
  ],
  switches: {
    'draw=false': { title: 'Block game', text: 'In this game nobody draws. If nothing in your hand fits, you pass, and the boneyard stays out of play.' },
    'allFives=true': { title: 'All fives', text: 'Whenever the two open ends add up to 5, 10, 15 or 20 (a double at an end counts both halves), the player who made it scores that many at once. Hand wins are rounded to the nearest five.' },
  },
};

/** Words used by Dominoes only; a language pack can replace any of them (labels.gameText). */
export const dominoesText = {
  boneyard: 'Boneyard',
  hand: 'Hand {n}',
  target: 'Play to {n}',
  oneHand: 'One hand',
  draw: 'Draw',
  pass: 'Pass',
  nextHand: 'Next hand',
  left: 'Left end',
  right: 'Right end',
  playLeft: 'Play on the left ({n})',
  playRight: 'Play on the right ({n})',
  yourTurn: 'Your turn: play a tile that matches an end',
  openWith: 'Open the game with your {tile}',
  mustDraw: 'Nothing fits. Draw from the boneyard.',
  mustPass: 'Nothing fits. Pass.',
  pickEnd: 'It fits both ends: pick one',
  cpuPassed: '{cpu} passed. Your turn.',
  cpuDrew: '{cpu} drew {n, plural, one {# tile} other {# tiles}}. Your turn.',
  scoredFives: 'You scored {n}!',
  cpuScoredFives: '{cpu} scored {n}',
  wonHand: 'You won the hand: +{n}',
  lostHand: '{cpu} won the hand: +{n}',
  tiedHand: 'Blocked, and the hands weigh the same: no score',
  blocked: 'The line is blocked.',
  dealNext: 'Deal the next hand when you are ready.',
  tile: '{a}–{b}',
  tileName: 'Tile {a} and {b}',
  doubleName: 'Double {a}',
  hidden: 'Face-down tile',
  cpuTiles: '{n, plural, one {# tile} other {# tiles}} in {cpu}’s hand',
  keysHint: 'Arrows to choose a tile, Enter to play, L or R for an end, D to draw, P to pass',
  canPlay: 'can be played',
} as const;
export type DominoesText = { [K in keyof typeof dominoesText]: string };

export const dominoesWords = (labels: SageLabels): DominoesText => gameText(labels, DOMINOES_ID, dominoesText as DominoesText);

/** A tile's spoken name: "Tile 3 and 5", "Double 6". */
export function dominoName(t: number, labels: SageLabels): string {
  const w = dominoesWords(labels);
  if (t < 0) return w.hidden;
  const [a, b] = DOMINO_TILES[t];
  return a === b ? fmt(labels, w.doubleName, { a }) : fmt(labels, w.tileName, { a, b });
}

/** Log entries written since the previous state. */
const fresh = (prev: DominoesState, next: DominoesState): DominoLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Points you and the computer scored, passes, and the end of the game. */
export const dominoesEvents: EventDetector<DominoesState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const gained = next.scores[0] - prev.scores[0];
  const lost = next.scores[1] - prev.scores[1];
  if (gained > 0) events.push({ kind: 'scored', points: gained });
  if (lost > 0) events.push({ kind: 'pointsLost', points: lost });
  for (const e of fresh(prev, next)) if (e.kind === 'pass') events.push({ kind: 'passed', by: e.by === 0 ? 'you' : 'cpu' });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the table: what to do now (null once the game is over). */
export function dominoesStatus(state: DominoesState, labels: SageLabels, choosingEnd = false): string | null {
  if (state.over) return null;
  const w = dominoesWords(labels);
  if (state.phase === 'handOver') {
    const h = state.lastHand;
    const head = !h || h.winner === null ? w.tiedHand : h.winner === 0 && labels.boardOver === undefined ? fmt(labels, w.wonHand, { n: h.points }) : fmt(labels, w.lostHand, { cpu: h.winner === 0 ? labels.you : labels.computer, n: h.points });
    return `${head}. ${w.dealNext}`;
  }
  if (labels.boardWaiting) return labels.boardWaiting;
  if (state.turn !== 0) return null;
  if (choosingEnd) return w.pickEnd;
  const o = dominoOptions(state, 0);
  if (o.draw) return w.mustDraw;
  if (o.pass) return w.mustPass;
  if (state.opening !== null) return fmt(labels, w.openWith, { tile: dominoName(state.opening, labels) });
  const since = state.log.filter((e) => e.by === 1 && e.n > lastOwn(state));
  if (since.some((e) => e.kind === 'pass')) return fmt(labels, w.cpuPassed, { cpu: labels.computer });
  const drew = since.filter((e) => e.kind === 'draw').length;
  if (drew) return fmt(labels, w.cpuDrew, { cpu: labels.computer, n: drew });
  return w.yourTurn;
}

const lastOwn = (state: DominoesState) => state.log.reduce((n, e) => (e.by === 0 && e.kind !== 'deal' ? e.n : n), 0);

// ---------------------------------------------------------------- Playback

const sortHand = (hand: number[]) => hand.sort((p, q) => p - q);

/** The state before one log entry, from the state after it. Throws when it doesn't fit. */
function undo(s: DominoesState, e: DominoLogEntry): DominoesState {
  const hands: [number[], number[]] = [s.hands[0].slice(), s.hands[1].slice()];
  const base = { ...s, log: s.log.filter((x) => x.n !== e.n), logCount: e.n - 1 };
  switch (e.kind) {
    case 'play': {
      const line = s.line.slice();
      const at = e.end === 'left' && line[0]?.t === e.tile ? 0 : line.length - 1;
      if (line[at]?.t !== e.tile) throw new Error('play not at the end');
      line.splice(at, 1);
      hands[e.by] = hands[e.by].includes(-1) ? [...hands[e.by], -1] : sortHand([...hands[e.by], e.tile!]);
      return { ...base, line, hands, plies: s.plies - 1, turn: e.by };
    }
    case 'draw': {
      const idx = e.tile !== undefined && e.tile >= 0 && hands[e.by].includes(e.tile) ? hands[e.by].indexOf(e.tile) : hands[e.by].indexOf(-1);
      if (idx < 0) throw new Error('drawn tile not in hand');
      const [t] = hands[e.by].splice(idx, 1);
      return { ...base, hands, boneyard: [...s.boneyard, t], plies: s.plies - 1, turn: e.by };
    }
    case 'pass':
      return { ...base, passes: Math.max(0, s.passes - 1), plies: s.plies - 1, turn: e.by };
    case 'score': {
      const scores: [number, number] = [s.scores[0], s.scores[1]];
      scores[e.by] -= e.points ?? 0;
      return { ...base, scores };
    }
    case 'domino':
    case 'block': {
      const scores: [number, number] = [s.scores[0], s.scores[1]];
      if (s.lastHand?.winner !== null && s.lastHand?.winner !== undefined) scores[s.lastHand.winner] -= e.points ?? 0;
      const handsWon: [number, number] = [s.handsWon[0], s.handsWon[1]];
      if (s.lastHand?.winner !== null && s.lastHand?.winner !== undefined) handsWon[s.lastHand.winner] -= 1;
      return { ...base, scores, handsWon, phase: 'play', lastHand: null, over: false, outcome: undefined };
    }
    default:
      throw new Error('cannot undo');
  }
}

/** Your tile, then the computer's draws, passes and tiles, one at a time. */
export function dominoesFrames(prev: DominoesState, next: DominoesState): PlaybackFrame<DominoesState>[] | null {
  const entries = fresh(prev, next);
  if (!entries.length || entries[0].n !== prev.logCount + 1) return null;
  const dealAt = entries.map((e) => e.kind).lastIndexOf('deal');
  const replayed = dealAt >= 0 ? entries.slice(dealAt + 1) : entries;
  // Walk back from the new state to the start of the replayed entries.
  const states: DominoesState[] = [next];
  let s = next;
  for (let i = replayed.length - 1; i >= 0; i--) {
    s = undo(s, replayed[i]);
    states.unshift(s);
  }
  if (dealAt < 0) {
    const same = s.line.length === prev.line.length && s.line.every((d, i) => d.t === prev.line[i].t) && s.hands[0].join() === prev.hands[0].join() && s.scores.join() === prev.scores.join();
    if (!same) return null;
  }
  const frames: PlaybackFrame<DominoesState>[] = [];
  const show = { over: false, outcome: undefined } as const;
  // The new deal shows first, before the computer's lead.
  if (dealAt >= 0) frames.push({ state: { ...states[0], ...show }, ms: PLAYBACK_MS.reply, by: 'cpu' });
  replayed.forEach((e, i) => {
    if (e.kind === 'score' || e.kind === 'domino' || e.kind === 'block') {
      if (frames.length) frames[frames.length - 1] = { ...frames[frames.length - 1], state: { ...states[i + 1], ...show } };
      return;
    }
    const by = e.by === 0 ? ('you' as const) : ('cpu' as const);
    const ms = e.kind === 'play' ? PLAYBACK_MS.card : e.kind === 'draw' ? PLAYBACK_MS.step : PLAYBACK_MS.note;
    const nextBy = replayed.slice(i + 1).find((x) => x.kind === 'play' || x.kind === 'draw' || x.kind === 'pass')?.by;
    frames.push({ state: { ...states[i + 1], ...show }, ms: ms + (nextBy !== undefined && nextBy !== e.by ? PLAYBACK_MS.reply : 0), by });
  });
  if (frames.length < 2) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

// ---------------------------------------------------------------- Laying out the line

/** One tile of the line on the table, in tile units (a tile is 2 by 1). */
export interface DominoSpot {
  t: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Pips on the left (or top) half and the right (or bottom) half as drawn. */
  first: number;
  second: number;
  /** Index in the line, from the left end. */
  i: number;
}

/**
 * The line laid out as a snake that fits `cols` units across: left to right, then down a turn and
 * back right to left, and so on. Doubles lie crosswise. Returns spots in units and the size used.
 */
export function dominoSnake(line: readonly PlacedDomino[], cols: number): { spots: DominoSpot[]; width: number; height: number } {
  const W = Math.max(5, Math.floor(cols));
  const spots: DominoSpot[] = [];
  let x = 0;
  let dir = 1;
  let cy = 0;
  line.forEach((d, i) => {
    const dbl = d.a === d.b;
    const len = dbl ? 1 : 2;
    const fits = dir === 1 ? x + len <= W : x - len >= 0;
    if (fits || i === 0) {
      const left = dir === 1 ? x : x - len;
      if (dbl) spots.push({ t: d.t, x: left, y: cy - 1, w: 1, h: 2, first: d.a, second: d.b, i });
      else spots.push({ t: d.t, x: left, y: cy - 0.5, w: 2, h: 1, first: dir === 1 ? d.a : d.b, second: dir === 1 ? d.b : d.a, i });
      x += dir * len;
      return;
    }
    // The turn: an upright tile under the end of the row, leading into the next row going back.
    const col = dir === 1 ? x - 1 : x;
    spots.push({ t: d.t, x: col, y: cy + 1, w: 1, h: 2, first: d.a, second: d.b, i });
    cy += 2.5;
    x = dir === 1 ? col : col + 1;
    dir = -dir;
  });
  if (!spots.length) return { spots, width: 0, height: 0 };
  const minX = Math.min(...spots.map((s) => s.x));
  const minY = Math.min(...spots.map((s) => s.y));
  const maxX = Math.max(...spots.map((s) => s.x + s.w));
  const maxY = Math.max(...spots.map((s) => s.y + s.h));
  return { spots: spots.map((s) => ({ ...s, x: s.x - minX, y: s.y - minY })), width: maxX - minX, height: maxY - minY };
}

// ---------------------------------------------------------------- Picking a tile

/** Which tile of your hand the keyboard is on, and a tile waiting for you to pick its end. */
export function useDominoPick(state: DominoesState, hand: readonly number[], dispatch: (type: string, payload?: unknown) => void, off: boolean) {
  const [cursor, setCursor] = useState(0);
  const [choosing, setChoosing] = useState<number | null>(null);
  useEffect(() => {
    setChoosing(null);
    setCursor((i) => Math.min(i, Math.max(0, hand.length - 1)));
  }, [state.logCount, hand.length]);
  const tap = useCallback(
    (t: number) => {
      if (off) return;
      const ends = dominoEndsFor(state, t);
      if (!ends.length) return;
      if (ends.length === 1) {
        setChoosing(null);
        dispatch('PLAY', { tile: t, end: ends[0] });
      } else setChoosing((c) => (c === t ? null : t));
    },
    [state, dispatch, off]
  );
  const end = useCallback(
    (e: DominoEnd) => {
      if (choosing === null || off) return;
      dispatch('PLAY', { tile: choosing, end: e });
      setChoosing(null);
    },
    [choosing, dispatch, off]
  );
  return { cursor, setCursor, choosing, setChoosing, tap, end };
}
