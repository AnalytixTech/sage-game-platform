/** Word Ladder: how to play, events, frames and the status line, for the web and React Native views. */
import { WORD_LADDER_GAME_ID, WordLadderProblem, WordLadderState } from '@sagegames/game-word-ladder';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const wordLadderGuide: GameGuide = {
  goal: 'Climb from the start word to the target word, one changed letter at a time.',
  steps: [
    { title: 'Rungs', text: 'Each new word, a rung, changes one letter of the word above it, and must be a real word. You can’t use a word twice.' },
    { title: 'Par', text: 'Par is the fewest steps the climb can take. Reach the target in par for a bonus; each extra step costs a little.' },
    { title: 'Levels', text: 'Easy climbs between three-letter words in 3 or 4 steps, Medium between four-letter words in 4 or 5, Hard between five-letter words in 5 to 7.' },
    { title: 'Stuck?', text: 'Undo takes your last rung back. A hint adds the next rung of a shortest climb from where you are, but costs points.' },
    { title: 'Your first climb', text: 'Look at which letters of the target are already in place, and change the others one by one, through words you know.' },
  ],
  switches: {
    'addRemove=true': { title: 'Add or remove a letter', text: 'In this game a rung may also add a letter anywhere or take one out (cold, cord, chord), and the target may be a letter longer or shorter.' },
  },
};

/** Word Ladder's own words (a language pack may replace them through labels.gameText). */
export const WORD_LADDER_TEXT = {
  start: 'Change one letter of {word} to start climbing.',
  startAddRemove: 'Change, add or remove one letter of {word} to start climbing.',
  climbed: '{word}: good. {n, plural, one {# step} other {# steps}} so far.',
  hinted: 'Hint: {word}.',
  undone: 'Took {word} back.',
  deadEnd: 'No way on from {word}: the hint took it back.',
  solved: 'You reached {word} in {n, plural, one {# step} other {# steps}}!',
  solvedPar: 'You reached {word} in {n, plural, one {# step} other {# steps}}, on par!',
  length: 'Words need 3 to 8 letters.',
  notOneStep: 'Change just one letter of {word}.',
  notOneStepAddRemove: 'Change, add or remove just one letter of {word}.',
  notWord: '“{word}” isn’t in the dictionary.',
  repeat: '{word} is already on the ladder.',
  full: 'The ladder is full: take some rungs back.',
  steps: 'Steps',
  par: 'Par',
  hints: 'Hints',
  hint: 'Hint',
  undo: 'Undo',
  go: 'Climb',
  erase: 'Erase',
  more: '{n, plural, one {# more rung} other {# more rungs}}',
  target: 'Target',
  a11yLadder: 'The ladder: {words}',
  a11yRung: 'Rung {n}: {word}',
  a11yTarget: 'Target: {word}',
  a11yDraft: 'Your next word: {word}',
  a11yLetter: 'Type {letter}',
  keys: 'Type a word and press Enter',
};

export type WordLadderText = typeof WORD_LADDER_TEXT;

export function wordLadderText(labels: SageLabels): WordLadderText {
  return gameText(labels, WORD_LADDER_GAME_ID, WORD_LADDER_TEXT);
}

const current = (state: Pick<WordLadderState, 'ladder'>) => state.ladder[state.ladder.length - 1];

/** Positions of `word` that differ from `prev` (the changed or added letter). */
export function wordLadderChanged(prev: string, word: string): number[] {
  if (prev.length === word.length) return word.split('').flatMap((ch, i) => (ch !== prev[i] ? [i] : []));
  if (word.length > prev.length) {
    for (let i = 0; i < word.length; i++) if (word.slice(0, i) + word.slice(i + 1) === prev) return [i];
  }
  return [];
}

/** Rungs climbed, hints, and the target reached. */
export const wordLadderEvents: EventDetector<WordLadderState> = (prev, next) => {
  if (prev === next || (next.moves === prev.moves && next.over === prev.over)) return [];
  const events: GameEvent[] = [];
  if (next.moves > prev.moves && next.last) {
    if (next.last.kind === 'step') events.push({ kind: 'goodGuess' });
    if (next.last.kind === 'hint') events.push({ kind: 'hint', cell: next.ladder.length - 1 });
    if (next.last.kind === 'back') events.push({ kind: 'badGuess' });
  }
  if (next.over && !prev.over) events.push({ kind: 'solved' }, { kind: 'complete' });
  return events;
};

/** Reaching the target: the climb lights up rung by rung, then the finished ladder shows. */
export function wordLadderFrames(prev: WordLadderState, next: WordLadderState): PlaybackFrame<WordLadderState>[] | null {
  if (!next.over || prev.over || next.ladder.length < 3 || next.ladder.length !== prev.ladder.length + 1) return null;
  const frames: PlaybackFrame<WordLadderState>[] = [];
  const each = Math.max(60, Math.min(PLAYBACK_MS.note / 3, 1500 / next.ladder.length));
  for (let n = 1; n < next.ladder.length; n++) frames.push({ state: { ...next, ladder: next.ladder.slice(0, n), over: false }, ms: each, by: 'you' });
  frames.push({ state: next, ms: 0, by: 'you' });
  return frames;
}

/** The line under the ladder: what just happened, or what to do. */
export function wordLadderStatus(state: WordLadderState, labels: SageLabels): string {
  const text = wordLadderText(labels);
  const steps = state.ladder.length - 1;
  const word = current(state).toUpperCase();
  if (state.over) return fmt(labels, steps <= state.par ? text.solvedPar : text.solved, { word, n: steps });
  const last = state.last;
  if (last?.kind === 'step') return fmt(labels, text.climbed, { word, n: steps });
  if (last?.kind === 'hint') return fmt(labels, text.hinted, { word });
  if (last?.kind === 'undo') return fmt(labels, text.undone, { word: last.word.toUpperCase() });
  if (last?.kind === 'back') return fmt(labels, text.deadEnd, { word: last.word.toUpperCase() });
  return fmt(labels, state.addRemove ? text.startAddRemove : text.start, { word });
}

/** Why a typed word can't be the next rung, in words. */
export function wordLadderProblemText(state: WordLadderState, problem: WordLadderProblem, word: string, labels: SageLabels): string {
  const text = wordLadderText(labels);
  const values = { word: word.toUpperCase() };
  if (problem === 'notOneStep') return fmt(labels, state.addRemove ? text.notOneStepAddRemove : text.notOneStep, { word: current(state).toUpperCase() });
  return fmt(labels, text[problem], values);
}

/** The ladder spelt out for screen readers. */
export function wordLadderSpoken(state: WordLadderState, labels: SageLabels): string {
  const text = wordLadderText(labels);
  return fmt(labels, text.a11yLadder, { words: state.ladder.map((w) => w.toUpperCase()).join(', ') });
}

/**
 * Rungs to draw: the start word, then the latest ones (older middle rungs fold into a count, so a
 * long climb still fits). Each is [index on the ladder, word].
 */
export function wordLadderVisible(state: Pick<WordLadderState, 'ladder'>, keep = 6): { rungs: Array<[number, string]>; hidden: number } {
  const all = state.ladder.map((w, i) => [i, w] as [number, string]);
  if (all.length <= keep + 1) return { rungs: all, hidden: 0 };
  return { rungs: [all[0], ...all.slice(all.length - keep)], hidden: all.length - keep - 1 };
}

/** Empty rungs to draw between the current word and the target: at least the steps par still asks for. */
export function wordLadderGap(state: Pick<WordLadderState, 'ladder' | 'par' | 'over'>): number {
  if (state.over) return 0;
  return Math.max(0, state.par - (state.ladder.length - 1) - 1);
}
