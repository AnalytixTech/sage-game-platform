/** Unscramble: how to play, events, the status line, tile picking and playback, for the web and React Native views. */
import { UNSCRAMBLE_GAME_ID, unscrambleHintCost, UnscrambleState } from '@sagegames/game-unscramble';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const unscrambleGuide: GameGuide = {
  goal: 'Put jumbled letters back in order to find the hidden word, round after round, against the clock.',
  steps: [
    { title: 'The jumble', text: 'Each round shows the letters of a word in a mixed-up order. Tap them, or type, to spell the word, then press Enter.' },
    { title: 'Beat the clock', text: 'Every round has a time limit. A solved word scores 10 points a letter, plus 2 for every second left on the clock.' },
    { title: 'Hints', text: 'Stuck? A hint puts the next letter of the word in place, but costs a quarter of the word’s letter points. You can also skip a word.' },
    { title: 'Levels', text: 'Easy deals four- and five-letter words with 45 seconds each, Medium five and six letters with 40 seconds, and Hard seven and eight letters with 35 seconds. A game is eight rounds.' },
  ],
  switches: {
    'anyWord=true': { title: 'Any valid word', text: 'In this game any real word that uses exactly the same letters solves the round, not only the hidden one.' },
    'hints=false': { title: 'No hints', text: 'In this game there are no hints: every word is down to you.' },
  },
};

/** Unscramble's own words (labels.gameText.game_unscramble_001 replaces any of them). */
export const UNSCRAMBLE_TEXT = {
  start: 'Unscramble the letters to make a word',
  solved: '{word}! +{n}',
  letters: 'Use each letter shown exactly once',
  not_a_word: '{word} is not in the word list',
  other_word: '{word} is a word, but not the hidden one',
  hint: 'Hint: the next letter is {letter} (−{n, plural, one {# point} other {# points}})',
  skipped: 'Skipped. The word was {word}.',
  time: 'Time’s up! The word was {word}.',
  done: 'All done! You solved {n} of {m} words.',
  round: 'Word',
  points: 'Points',
  timeLeft: 'Time',
  seconds: '{n}s',
  enter: 'Enter',
  clear: 'Clear',
  shuffle: 'Shuffle',
  hintButton: 'Hint −{n}',
  hintA11y: 'Hint: place the next letter for {n, plural, one {# point} other {# points}}',
  noHints: 'No hints left',
  skip: 'Skip',
  jumble: 'Jumbled letters',
  tileA11y: 'Letter {letter}',
  tileUsed: 'Letter {letter}, used',
  answer: 'Your word: {word}',
  answerEmpty: 'Your word: empty',
  results: 'Words so far',
  resultSolved: '{word}, solved, {n, plural, one {# point} other {# points}}',
  resultMissed: '{word}, missed',
  keysHint: 'Type letters, Enter checks, Backspace deletes, Space shuffles',
};

export type UnscrambleText = typeof UNSCRAMBLE_TEXT;

export const unscrambleText = (labels: Pick<SageLabels, 'gameText'>): UnscrambleText => gameText(labels, UNSCRAMBLE_GAME_ID, UNSCRAMBLE_TEXT);

/** Words solved (points), rounds missed, a wrong word, a hint's cost and the end. */
export const unscrambleEvents: EventDetector<UnscrambleState> = (prev, next) => {
  if (next.moves === prev.moves && next.results.length === prev.results.length && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  for (const r of next.results.slice(prev.results.length)) events.push(r.solved ? { kind: 'scored', points: r.points } : { kind: 'passed', by: 'you' });
  if (next.moves > prev.moves && next.last && next.last !== prev.last) {
    if (next.last.kind === 'rejected') events.push({ kind: 'badGuess' });
    if (next.last.kind === 'hint') events.push({ kind: 'pointsLost', points: next.last.cost });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the letters: what just happened, or what to do; at the end, how many were solved. */
export function unscrambleStatus(state: UnscrambleState, text: UnscrambleText, labels: Pick<SageLabels, 'locale'>): string {
  if (state.over) return fmt(labels, text.done, { n: state.results.filter((r) => r.solved).length, m: state.results.length });
  const last = state.last;
  const ended = state.results[state.results.length - 1];
  if (!last) return text.start;
  switch (last.kind) {
    case 'solved':
      return fmt(labels, text.solved, { word: last.word.toUpperCase(), n: last.points });
    case 'rejected':
      return last.why === 'letters' ? text.letters : fmt(labels, text[last.why], { word: last.word.toUpperCase() });
    case 'hint':
      return fmt(labels, text.hint, { letter: last.letter.toUpperCase(), n: last.cost });
    case 'skipped':
      return fmt(labels, text.skipped, { word: (ended?.word ?? '').toUpperCase() });
    case 'time':
      return fmt(labels, text.time, { word: (ended?.word ?? '').toUpperCase() });
  }
}

/** The hint button's words for the current word. */
export const unscrambleHintLabel = (state: UnscrambleState, text: UnscrambleText, labels: Pick<SageLabels, 'locale'>) =>
  fmt(labels, text.hintButton, { n: unscrambleHintCost(state.scrambles[state.round]?.length ?? 0) });

/** The jumble tiles the given (hint) letters take up: for each given letter, the first free tile with that letter. */
export function unscrambleTilesFor(jumble: string, revealed: string): number[] {
  const used = new Set<number>();
  const out: number[] = [];
  for (const ch of revealed) {
    const i = jumble.split('').findIndex((t, k) => t === ch && !used.has(k));
    if (i < 0) break;
    used.add(i);
    out.push(i);
  }
  return out;
}

/** When a round ends, its word shows in place for a moment before the next jumble. */
export function unscrambleFrames(prev: UnscrambleState, next: UnscrambleState): PlaybackFrame<UnscrambleState>[] | null {
  if (next.results.length !== prev.results.length + 1 || prev.over) return null;
  return [
    { state: { ...next, round: prev.round, roundStartMs: prev.roundStartMs, revealed: '', over: false }, ms: PLAYBACK_MS.note * 2, by: 'you' },
    { state: next, ms: 0, by: 'you' },
  ];
}
