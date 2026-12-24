/** Guess Five: how to play, events, the status line, mark colours and playback, for the web and React Native views. */
import { GUESS_FIVE_GAME_ID, GUESS_FIVE_TRIES, GuessFiveMark, GuessFiveProblem, GuessFiveState } from '@sagegames/game-guess-five';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';
import { alpha } from '../color';
import type { SageTheme } from '../theme';

export const guessFiveGuide: GameGuide = {
  goal: 'Find the hidden five-letter word in six guesses.',
  steps: [
    { title: 'Guess a word', text: 'Type any real five-letter word and press Enter. You have six guesses.' },
    { title: 'Read the marks', text: 'A blue tile with a diamond means that letter is in the right place. A pink tile with a ring means the word has that letter somewhere else. A plain tile means the letter is not in the word.' },
    { title: 'Doubled letters', text: 'A letter you type twice is only marked twice if the hidden word has it twice.' },
    { title: 'The keyboard', text: 'The keys take the best mark each letter has had, so you can see at a glance what is left to try.' },
    { title: 'Levels', text: 'Easy hides everyday words, Hard hides trickier ones with rarer letters and doubles, and Medium mixes both. Fewer guesses mean more points.' },
  ],
  switches: {
    'useHints=true': { title: 'Use the hints', text: 'In this game every guess must keep each blue letter in its place and include every pink letter.' },
  },
};

/** Guess Five's own words (labels.gameText.game_guess_five_001 replaces any of them). */
export const GUESS_FIVE_TEXT = {
  type: 'Guess {n} of {max}: type a five-letter word',
  last: 'Last guess! Make it count',
  won: 'Found it in {n, plural, one {# guess} other {# guesses}}!',
  wonFirst: 'Found it with your first guess!',
  lost: 'Out of guesses. The word was {word}.',
  length: 'Type five letters',
  not_a_word: '{word} is not in the word list',
  repeat: 'You have guessed {word} already',
  keep_place: 'Keep {letter} in place {n}',
  use_letter: 'Your guess must use {letter}',
  guessesLeft: 'Guesses left',
  enter: 'Enter',
  back: 'Delete',
  backA11y: 'Delete a letter',
  enterA11y: 'Check the guess',
  letters: 'Letters',
  board: 'Your guesses',
  rowA11y: 'Guess {n}: {cells}',
  emptyRow: 'Guess {n}: empty',
  cellLetter: '{letter} {mark}',
  keyA11y: 'Letter {letter}',
  keyMarked: 'Letter {letter}, {mark}',
  place: 'in place',
  elsewhere: 'elsewhere',
  absent: 'not in word',
  placeShort: 'In place',
  elsewhereShort: 'Elsewhere',
  absentShort: 'Not in word',
  keysHint: 'Type letters, Backspace deletes, Enter checks',
};

export type GuessFiveText = typeof GUESS_FIVE_TEXT;

export const guessFiveText = (labels: Pick<SageLabels, 'gameText'>): GuessFiveText => gameText(labels, GUESS_FIVE_GAME_ID, GUESS_FIVE_TEXT);

/** The game's own mark colours (the same in light and dark themes, with white letters on them). */
export const GUESS_FIVE_COLORS: Record<Exclude<GuessFiveMark, 'absent'>, string> = { place: '#2f6fdf', elsewhere: '#d9488f' };
/** A small sign on each marked tile, so the marks can be told apart without colour. */
export const GUESS_FIVE_SIGNS: Record<GuessFiveMark, string> = { place: '◆', elsewhere: '○', absent: '' };

/** A tile's or key's colours: the mark's own colour, a dashed plain tile for a letter not in the word, or the theme for a tile not yet marked. */
export function guessFiveTileLook(mark: GuessFiveMark | undefined, filled: boolean, theme: SageTheme, accent: string): { background: string; border: string; color: string; dashed: boolean } {
  const c = theme.colors;
  if (mark === 'place' || mark === 'elsewhere') return { background: GUESS_FIVE_COLORS[mark], border: GUESS_FIVE_COLORS[mark], color: '#ffffff', dashed: false };
  if (mark === 'absent') return { background: 'transparent', border: alpha(c.textMuted, 0.5), color: c.textMuted, dashed: true };
  return { background: filled ? alpha(accent, 0.12) : c.surface, border: filled ? accent : c.border, color: c.text, dashed: false };
}

/** Why a guess can't be made, in words. */
export function guessFiveProblemText(problem: GuessFiveProblem, word: string, text: GuessFiveText, labels: Pick<SageLabels, 'locale'>): string {
  const w = word.toUpperCase();
  switch (problem.kind) {
    case 'length':
      return text.length;
    case 'not_a_word':
      return fmt(labels, text.not_a_word, { word: w });
    case 'repeat':
      return fmt(labels, text.repeat, { word: w });
    case 'keep_place':
      return fmt(labels, text.keep_place, { letter: problem.letter.toUpperCase(), n: problem.position });
    case 'use_letter':
      return fmt(labels, text.use_letter, { letter: problem.letter.toUpperCase() });
  }
}

/** A new guess: solved, a new letter found in place, a guess with no marks at all, and the end. */
export const guessFiveEvents: EventDetector<GuessFiveState> = (prev, next) => {
  if (next.guesses.length <= prev.guesses.length) return [];
  const events: GameEvent[] = [];
  const row = next.marks[next.marks.length - 1] ?? [];
  const placedBefore = new Set<number>();
  prev.marks.forEach((r) => r.forEach((m, i) => m === 'place' && placedBefore.add(i)));
  if (next.outcome === 'win') events.push({ kind: 'solved' });
  else if (row.length && row.every((m) => m === 'absent')) events.push({ kind: 'badGuess' });
  else if (row.some((m, i) => m === 'place' && !placedBefore.has(i))) events.push({ kind: 'goodGuess' });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: why the typed guess can't be made, or what to do; at the end, how it went. */
export function guessFiveStatus(state: GuessFiveState, text: GuessFiveText, labels: Pick<SageLabels, 'locale'>, problem?: { problem: GuessFiveProblem; word: string } | null): string {
  if (state.over) {
    if (state.outcome === 'win') return state.guesses.length === 1 ? text.wonFirst : fmt(labels, text.won, { n: state.guesses.length });
    return fmt(labels, text.lost, { word: state.answer.toUpperCase() });
  }
  if (problem) return guessFiveProblemText(problem.problem, problem.word, text, labels);
  if (state.guesses.length === GUESS_FIVE_TRIES - 1) return text.last;
  return fmt(labels, text.type, { n: state.guesses.length + 1, max: GUESS_FIVE_TRIES });
}

/** A row read out for screen readers: each letter with its mark. */
export function guessFiveRowLabel(guess: string, marks: readonly GuessFiveMark[], n: number, text: GuessFiveText, labels: Pick<SageLabels, 'locale'>): string {
  if (!guess) return fmt(labels, text.emptyRow, { n });
  const cells = guess
    .split('')
    .map((ch, i) => fmt(labels, text.cellLetter, { letter: ch.toUpperCase(), mark: marks[i] ? text[marks[i]] : '' }).trim())
    .join(', ');
  return fmt(labels, text.rowA11y, { n, cells });
}

/** The newest guess's marks turning over one letter at a time. */
export function guessFiveFrames(prev: GuessFiveState, next: GuessFiveState): PlaybackFrame<GuessFiveState>[] | null {
  if (next.guesses.length !== prev.guesses.length + 1 || next.marks.length !== next.guesses.length) return null;
  const row = next.marks[next.marks.length - 1];
  const frames: PlaybackFrame<GuessFiveState>[] = [];
  for (let k = 0; k < row.length; k++) {
    frames.push({
      state: { ...next, marks: [...next.marks.slice(0, -1), row.slice(0, k)], over: false, outcome: undefined, answer: prev.answer },
      ms: PLAYBACK_MS.note / 2,
      by: 'you',
    });
  }
  frames.push({ state: next, ms: 0, by: 'you' });
  return frames;
}
