/** Hangman: how to play, events, frames and the status line, for the web and React Native views. */
import { HANGMAN_CATEGORY_NAMES, HANGMAN_GAME_ID, hangmanGuessing, hangmanSetting, hangmanShown, HangmanState } from '@sagegames/game-hangman';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const hangmanGuide: GameGuide = {
  goal: 'Find the hidden word before the lantern goes out.',
  steps: [
    { title: 'The blanks', text: 'Each blank is one letter of a hidden word. The category above it is a clue to what kind of word it is.' },
    { title: 'Guess a letter', text: 'Tap a letter or type it. If it is in the word, every blank with that letter fills in. If it isn’t, the lantern dims a little: that is a miss.' },
    { title: 'Misses', text: 'Easy gives you 8 misses with words of 5 to 7 letters, Medium 6 misses with 6 to 9 letters, and Hard only 5 misses with short words of 4 to 6 letters, which give away less.' },
    { title: 'Guess the word', text: 'Think you know it? Guess the whole word. Right, and you win at once; wrong, and it counts as a miss.' },
    { title: 'Play a friend', text: 'With a friend, each of you types a secret word (a real word of 3 to 8 letters) for the other to find. Whoever finds theirs with fewer misses wins.' },
    { title: 'Your first game', text: 'Start with the vowels A, E, I, O and U, then the common letters such as R, S, T, L and N.' },
  ],
  switches: {
    'showCategory=false': { title: 'No category', text: 'In this game you are not told what kind of word it is, so the letters are your only clue.' },
    'revealEnds=true': { title: 'First and last letters', text: 'In this game the first and last letters of the word are shown from the start.' },
  },
};

/** Hangman's own words (a language pack may replace them through labels.gameText). */
export const HANGMAN_TEXT = {
  category: 'Category: {name}',
  pickLetter: 'Pick a letter. {n, plural, one {# miss} other {# misses}} left.',
  hit: 'Yes! {letter} is in the word.',
  hitMany: 'Yes! {letter} is in the word {n, plural, one {# time} other {# times}}.',
  miss: 'No {letter} in this word.',
  wrongWord: '“{word}” isn’t it.',
  won: 'You found it!',
  lost: 'The lantern went out. The word was {word}.',
  missesLeft: 'Misses left',
  guessWord: 'Guess the word',
  guessWordPlaceholder: 'Your guess',
  check: 'Guess',
  cancel: 'Cancel',
  setWord: 'Type a secret word for your friend (3 to 8 letters).',
  setWordPlaceholder: 'Secret word',
  setWordGo: 'Set word',
  setWordBad: 'Use a real word of 3 to 8 letters.',
  waitWord: 'Your friend is choosing a word for you.',
  watching: 'Your friend is guessing your word.',
  round: 'Round {n} of 2',
  versusWon: 'You did better than your friend!',
  versusLost: 'Your friend did better this time.',
  versusDraw: 'You both did just as well.',
  a11yLetter: 'Letter {letter}',
  a11yUsed: 'already tried',
  a11yBlank: 'blank',
  a11yWord: 'The word: {pattern}',
  a11yLantern: 'Lantern: {n} of {max} misses left',
  wrongLetters: 'Not in the word',
  letters: 'Letters',
};

export type HangmanText = typeof HANGMAN_TEXT;

export function hangmanText(labels: SageLabels): HangmanText {
  return gameText(labels, HANGMAN_GAME_ID, HANGMAN_TEXT);
}

/** The category's name, or null when the switch hides it. */
export function hangmanCategory(state: HangmanState): string | null {
  if (!state.answer) return null;
  if (state.category !== 'custom' && !state.showCategory) return null;
  return HANGMAN_CATEGORY_NAMES[state.category];
}

/** The word spelt out for screen readers: letters, and "blank" for the rest. */
export function hangmanPattern(state: HangmanState, text: HangmanText): string {
  return hangmanShown(state)
    .map((ch) => (ch ? ch.toUpperCase() : text.a11yBlank))
    .join(', ');
}

/** Right and wrong guesses, and the end of the word. */
export const hangmanEvents: EventDetector<HangmanState> = (prev, next) => {
  if (next.moves === prev.moves && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  if (next.moves > prev.moves && next.last) {
    if (next.last.kind === 'hit' || next.last.kind === 'word') events.push({ kind: 'goodGuess' });
    if (next.last.kind === 'miss' || next.last.kind === 'wrongWord') events.push({ kind: 'badGuess' });
  }
  if (next.over && !prev.over) {
    if (next.outcome === 'win') events.push({ kind: 'solved' });
    events.push({ kind: 'complete' });
  } else if (next.versus && prev.versus && next.versus.round > prev.versus.round && next.versus.results.you?.solved) {
    events.push({ kind: 'solved' });
  }
  return events;
};

/** The word with only the letters at `show` uncovered (as the masked view has it), the game still running. */
function partial(state: HangmanState, show: ReadonlySet<number>): HangmanState {
  const answer = state.answer
    .split('')
    .map((ch, i) => (show.has(i) ? ch : '?'))
    .join('');
  return { ...state, answer, over: false, outcome: undefined };
}

/**
 * Letters appearing one at a time: the blanks a right guess fills, left to right, and at the end
 * of a lost word the letters that were never found.
 */
export function hangmanFrames(prev: HangmanState, next: HangmanState): PlaybackFrame<HangmanState>[] | null {
  if (prev.answer.length !== next.answer.length || !next.answer || next.moves !== prev.moves + 1) return null;
  const before = hangmanShown(prev);
  const after = hangmanShown(next);
  const shown = new Set<number>();
  before.forEach((ch, i) => {
    if (ch) shown.add(i);
  });
  // Without the end-of-game reveal: what the guess itself uncovered.
  const found = hangmanShown({ ...next, over: false });
  const fresh = found.map((ch, i) => (ch && !before[i] ? i : -1)).filter((i) => i >= 0);
  const late = next.over ? after.map((ch, i) => (ch && !found[i] ? i : -1)).filter((i) => i >= 0) : [];
  if (fresh.length + late.length < 2) return null;
  const frames: PlaybackFrame<HangmanState>[] = [];
  for (const i of [...fresh, ...late]) {
    shown.add(i);
    frames.push({ state: partial(next, new Set(shown)), ms: PLAYBACK_MS.note / 2, by: 'you' });
  }
  frames.push({ state: next, ms: 0, by: 'you' });
  return frames;
}

/** The line under the word: what just happened, or what to do now. */
export function hangmanStatus(state: HangmanState, labels: SageLabels): string {
  const text = hangmanText(labels);
  // Someone watching is neither the one guessing nor the one who set the word.
  const watching = state.versus ? labels.boardOver !== undefined : false;
  if (watching && state.over && labels.boardOver) return labels.boardOver;
  if (watching && !state.over && labels.boardWaiting && (state.versus!.phase === 'set' || !hangmanGuessing(state))) return labels.boardWaiting;
  if (state.versus && !state.over) {
    if (hangmanSetting(state)) return labels.boardWaiting ?? text.setWord;
    if (state.versus.phase === 'set') return text.waitWord;
    if (!hangmanGuessing(state)) return text.watching;
  }
  if (state.over) {
    if (state.versus) return state.outcome === 'win' ? text.versusWon : state.outcome === 'loss' ? text.versusLost : text.versusDraw;
    return state.outcome === 'win' ? text.won : fmt(labels, text.lost, { word: state.answer.toUpperCase() });
  }
  const last = state.last;
  if (last?.kind === 'hit') return fmt(labels, last.count > 1 ? text.hitMany : text.hit, { letter: last.letter.toUpperCase(), n: last.count });
  if (last?.kind === 'miss') return fmt(labels, text.miss, { letter: last.letter.toUpperCase() });
  if (last?.kind === 'wrongWord') return fmt(labels, text.wrongWord, { word: last.word.toUpperCase() });
  return labels.boardWaiting ?? fmt(labels, text.pickLetter, { n: state.maxMisses - state.misses });
}
