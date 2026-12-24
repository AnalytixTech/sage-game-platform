/** Cryptogram: how to play, events, frames and the status line, for the web and React Native views. */
import { CRYPTOGRAM_GAME_ID, cryptogramCodeLetters, cryptogramOpen, CryptogramState } from '@sagegames/game-cryptogram';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const cryptogramGuide: GameGuide = {
  goal: 'Crack the secret alphabet and read the hidden proverb.',
  steps: [
    { title: 'The code', text: 'An old proverb is written in a secret alphabet: each letter always stands for one other letter, never itself.' },
    { title: 'Setting letters', text: 'Tap a code letter and type the letter you think it stands for. It fills in everywhere that code letter appears. Each letter can be used once, so typing it again moves it.' },
    { title: 'Levels', text: 'Easy gives you five letters of longer proverbs, Medium gives two, and Hard gives none, with shorter proverbs. A daily puzzle is the same for everyone.' },
    { title: 'Hints', text: 'A hint sets one code letter for you (the one you picked, if it isn’t right yet), but costs points.' },
    { title: 'Your first puzzle', text: 'Look for short words first: a one-letter word is usually A, and a common three-letter word is often THE or AND.' },
  ],
  switches: {
    'showCounts=true': { title: 'Letter counts', text: 'In this game you can see how often each code letter appears. The commonest in English are E, T, A and O.' },
    'hideSpaces=true': { title: 'No word breaks', text: 'In this game the code is written in blocks of five letters, with no spaces or punctuation to show where words end. Solving it scores extra.' },
  },
};

/** Cryptogram's own words (a language pack may replace them through labels.gameText). */
export const CRYPTOGRAM_TEXT = {
  start: 'Tap a code letter, then type the letter it stands for.',
  left: '{n, plural, one {# code letter} other {# code letters}} to work out.',
  set: '{code} is now {letter}.',
  moved: '{code} is now {letter} (moved from {from}).',
  cleared: 'Cleared {code}.',
  hinted: 'Hint: {code} stands for {letter}.',
  full: 'Every letter is set, but some aren’t right yet.',
  solved: 'Solved! The proverb reads: {quote}',
  hint: 'Hint',
  clear: 'Clear',
  hints: 'Hints',
  toFind: 'To find',
  counts: 'Letter counts',
  a11yPuzzle: 'The code: {text}',
  a11yCell: 'Code letter {code}, {guess}',
  a11yGuessNone: 'not set',
  a11yGuess: 'set to {letter}',
  a11yLocked: 'given',
  a11yLetter: 'Set to {letter}',
  a11yCount: 'Code letter {code} appears {n, plural, one {# time} other {# times}}',
  keys: 'Type a letter to set the selected code letter; arrows move; Backspace clears.',
};

export type CryptogramText = typeof CRYPTOGRAM_TEXT;

export function cryptogramText(labels: SageLabels): CryptogramText {
  return gameText(labels, CRYPTOGRAM_GAME_ID, CRYPTOGRAM_TEXT);
}

const upper = (i: number) => String.fromCharCode(65 + i);

/** The proverb as the player reads it now: their letters, and '_' where none is set. */
export function cryptogramReading(state: Pick<CryptogramState, 'code' | 'guesses'>): string {
  return state.code.replace(/[A-Z]/g, (ch) => (state.guesses[ch.charCodeAt(0) - 65] || '_').toUpperCase());
}

/** Letters set, hints, a full grid that isn't right, and the solved proverb. */
export const cryptogramEvents: EventDetector<CryptogramState> = (prev, next) => {
  if (prev === next || (next.moves === prev.moves && next.over === prev.over)) return [];
  const events: GameEvent[] = [];
  const last = next.last;
  if (next.moves > prev.moves && last) {
    if (last.kind === 'set') events.push({ kind: 'placed', cell: last.code });
    if (last.kind === 'hint') events.push({ kind: 'hint', cell: last.code });
    if (!next.over && cryptogramOpen(next) === 0 && cryptogramOpen(prev) > 0) events.push({ kind: 'badGuess' });
  }
  if (next.over && !prev.over) events.push({ kind: 'solved' }, { kind: 'complete' });
  return events;
};

/** A letter moved from one code letter to another: it leaves the old place first, then lands. */
export function cryptogramFrames(prev: CryptogramState, next: CryptogramState): PlaybackFrame<CryptogramState>[] | null {
  const last = next.last;
  if (!last || next.moves !== prev.moves + 1 || last.kind === 'clear') return null;
  const from = last.kind === 'set' ? last.moved : prev.guesses.findIndex((g, i) => g === last.letter && i !== last.code);
  if (from === null || from < 0) return null;
  const guesses = prev.guesses.slice();
  guesses[from] = '';
  return [
    { state: { ...next, guesses, over: false }, ms: PLAYBACK_MS.note / 2, by: 'you' },
    { state: next, ms: 0, by: 'you' },
  ];
}

/** The line under the puzzle. */
export function cryptogramStatus(state: CryptogramState, labels: SageLabels): string {
  const text = cryptogramText(labels);
  if (state.over) return fmt(labels, text.solved, { quote: state.quote || cryptogramReading(state) });
  const last = state.last;
  if (last?.kind === 'hint') return fmt(labels, text.hinted, { code: upper(last.code), letter: last.letter.toUpperCase() });
  const open = cryptogramOpen(state);
  if (!open && last) return text.full;
  if (last?.kind === 'set') {
    const values = { code: upper(last.code), letter: last.letter.toUpperCase() };
    return last.moved !== null ? fmt(labels, text.moved, { ...values, from: upper(last.moved) }) : fmt(labels, text.set, values);
  }
  if (last?.kind === 'clear') return fmt(labels, text.cleared, { code: upper(last.code) });
  return state.moves ? fmt(labels, text.left, { n: open }) : text.start;
}

/** What a screen reader says for a code letter. */
export function cryptogramCellName(state: CryptogramState, code: number, labels: SageLabels): string {
  const text = cryptogramText(labels);
  const g = state.guesses[code];
  let guess = g ? fmt(labels, text.a11yGuess, { letter: g.toUpperCase() }) : text.a11yGuessNone;
  if (state.locked[code]) guess += `, ${text.a11yLocked}`;
  return fmt(labels, text.a11yCell, { code: upper(code), guess });
}

/** The puzzle split into words (or blocks of five), each a list of characters, for drawing with wrapping. */
export function cryptogramWords(state: Pick<CryptogramState, 'code'>): string[][] {
  return state.code.split(' ').filter(Boolean).map((w) => w.split(''));
}

/** The code letter `delta` places on from `code`, in the order they first appear, wrapping round. */
export function cryptogramStep(state: Pick<CryptogramState, 'code' | 'locked'>, code: number | null, delta: number): number | null {
  const order = cryptogramCodeLetters(state.code).filter((c) => !state.locked[c]);
  if (!order.length) return null;
  const at = code === null ? -1 : order.indexOf(code);
  if (at < 0) return delta >= 0 ? order[0] : order[order.length - 1];
  return order[(((at + delta) % order.length) + order.length) % order.length];
}

/** Plain letters already set, so the keys can show them as used. */
export function cryptogramUsed(state: Pick<CryptogramState, 'guesses'>): Set<string> {
  return new Set(state.guesses.filter(Boolean));
}
