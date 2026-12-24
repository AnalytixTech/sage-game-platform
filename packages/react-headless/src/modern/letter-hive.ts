/** Letter Hive: how to play, events, the status line, ranks and playback, for the web and React Native views. */
import {
  LETTER_HIVE_GAME_ID,
  LETTER_HIVE_LEVELS,
  LETTER_HIVE_RANKS,
  letterHiveGoalReached,
  letterHiveRank,
  letterHiveRankPoints,
  LetterHiveRank,
  LetterHiveState,
} from '@sagegames/game-letter-hive';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const letterHiveGuide: GameGuide = {
  goal: 'Make as many words as you can from seven letters, and climb the ranks to your level’s goal.',
  steps: [
    { title: 'The hive', text: 'Seven letters sit in a honeycomb. Make words of four letters or more from them. Every word must use the letter in the centre, and letters may be used more than once.' },
    { title: 'Points', text: 'A four-letter word scores 1 point. Longer words score 1 point for each letter. A word that uses all seven letters earns 7 more.' },
    { title: 'Ranks', text: 'Your rank rises as your points reach a share of what the hive’s word list is worth. Easy wins at Honey maker, Medium at Hive star and Hard at Golden comb, and harder hives hold fewer words.' },
    { title: 'Finishing', text: 'Stop whenever you like with Finish, or find every word. At the end you see the words you missed.' },
    { title: 'Your first game', text: 'Look for short endings and starts such as -ing, -er and re-, and try shuffling the outer letters to see new words.' },
  ],
  switches: {
    'rareWords=false': { title: 'List words only', text: 'In this game only words on the hive’s own list of common words score. Rarer real words are turned away.' },
  },
};

/** Letter Hive's own words (labels.gameText.game_letter_hive_001 replaces any of them). */
export const LETTER_HIVE_TEXT = {
  start: 'Make words of four or more letters with the centre letter {letter}',
  found: '{word} +{n}',
  foundRare: '{word} +{n}: a rare one!',
  foundAll: 'All seven letters! {word} +{n}',
  too_short: 'Too short: four letters at least',
  bad_letter: '{word} uses a letter that is not in the hive',
  no_centre: 'Every word needs the centre letter {letter}',
  not_a_word: '{word} is not in the word list',
  not_listed: '{word} is not on this hive’s list',
  already_found: 'You found {word} already',
  won: 'Goal reached: {rank}! You found {n, plural, one {# word} other {# words}}.',
  lost: 'You reached {rank}. The goal was {goal}.',
  rank: 'Rank',
  points: 'Points',
  words: 'Words',
  goal: 'Goal: {rank}',
  nextRank: '{n, plural, one {# point} other {# points}} to {rank}',
  enter: 'Enter',
  delete: 'Delete',
  shuffle: 'Shuffle',
  finish: 'Finish',
  clear: 'Clear',
  hive: 'The hive',
  centreA11y: 'Centre letter {letter}',
  letterA11y: 'Letter {letter}',
  typed: 'Your word: {word}',
  typedEmpty: 'Your word: empty',
  foundList: 'Found words',
  missedList: 'Words you missed',
  noneYet: 'No words yet',
  keysHint: 'Type letters, Enter submits, Backspace deletes, Space shuffles',
  starter: 'Starter',
  forager: 'Forager',
  combBuilder: 'Comb builder',
  nectarKeeper: 'Nectar keeper',
  honeyMaker: 'Honey maker',
  hiveStar: 'Hive star',
  goldenComb: 'Golden comb',
  fullHive: 'Full hive',
};

export type LetterHiveText = typeof LETTER_HIVE_TEXT;

export const letterHiveText = (labels: Pick<SageLabels, 'gameText'>): LetterHiveText => gameText(labels, LETTER_HIVE_GAME_ID, LETTER_HIVE_TEXT);

/** A rank's name. */
export const letterHiveRankName = (rank: LetterHiveRank, text: LetterHiveText) => text[rank];

/**
 * Where each hive cell sits, in cell widths from the centre: the centre first, then the six outer
 * cells clockwise from the right. Cells are pointy-topped hexagons, so neighbours touch flat sides.
 */
export const LETTER_HIVE_CELLS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 0, y: 0 },
  ...Array.from({ length: 6 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 3), y: Math.sin((i * Math.PI) / 3) })),
];

/** The next rank above the current one and the points it needs, or null at the top. */
export function letterHiveNextRank(state: Pick<LetterHiveState, 'points' | 'total'>): { rank: LetterHiveRank; need: number } | null {
  const now = letterHiveRank(state.points, state.total);
  const i = LETTER_HIVE_RANKS.findIndex((r) => r.id === now);
  const next = LETTER_HIVE_RANKS[i + 1];
  return next ? { rank: next.id, need: Math.max(0, letterHiveRankPoints(next.id, state.total) - state.points) } : null;
}

/** A found word's points, a word that uses all seven letters, a word turned away, the goal rank reached, and the end. */
export const letterHiveEvents: EventDetector<LetterHiveState> = (prev, next) => {
  if (next.moves === prev.moves && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const last = next.last;
  if (next.moves > prev.moves && last && last !== prev.last) {
    if ('rejected' in last) events.push({ kind: 'badGuess' });
    else {
      events.push({ kind: 'scored', points: last.points });
      if (last.allLetters) events.push({ kind: 'goodGuess' });
    }
  }
  if (letterHiveGoalReached(next) && !letterHiveGoalReached(prev)) events.push({ kind: 'solved' });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the hive: what the last word did, or what to do; at the end, the rank reached. */
export function letterHiveStatus(state: LetterHiveState, text: LetterHiveText, labels: Pick<SageLabels, 'locale'>): string {
  const rankName = letterHiveRankName(letterHiveRank(state.points, state.total), text);
  if (state.over) {
    if (state.outcome === 'win') return fmt(labels, text.won, { rank: rankName, n: state.found.length });
    return fmt(labels, text.lost, { rank: rankName, goal: letterHiveRankName(LETTER_HIVE_LEVELS[state.level].goal, text) });
  }
  const last = state.last;
  const L = state.centre.toUpperCase();
  if (!last) return fmt(labels, text.start, { letter: L });
  const word = last.word.toUpperCase();
  if ('rejected' in last) {
    if (last.rejected === 'not_a_word') return fmt(labels, state.rareWords ? text.not_a_word : text.not_listed, { word });
    return fmt(labels, text[last.rejected], { word, letter: L });
  }
  return fmt(labels, last.allLetters ? text.foundAll : last.rare ? text.foundRare : text.found, { word, n: last.points });
}

/** At the end, the words you missed appear a few at a time. */
export function letterHiveFrames(prev: LetterHiveState, next: LetterHiveState): PlaybackFrame<LetterHiveState>[] | null {
  if (!next.over || prev.over || next.answers.length === 0) return null;
  const missed = next.answers.filter((w) => !next.found.includes(w));
  if (missed.length < 2) return null;
  const steps = Math.min(5, missed.length);
  const frames: PlaybackFrame<LetterHiveState>[] = [];
  for (let k = 1; k < steps; k++) {
    const shown = new Set(missed.slice(0, Math.ceil((missed.length * k) / steps)));
    frames.push({ state: { ...next, answers: next.answers.filter((w) => next.found.includes(w) || shown.has(w)) }, ms: PLAYBACK_MS.note / 2, by: 'you' });
  }
  frames.push({ state: next, ms: 0, by: 'you' });
  return frames;
}
