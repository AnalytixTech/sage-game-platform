/** Five Dice: how to play, events, the status line and the computer's turn played back, for the web and React Native views. */
import { FIVE_DICE_BOXES, FIVE_DICE_ROLLS, FiveDiceBox, FiveDiceCard, fiveDiceTotal, FiveDiceState } from '@sagegames/game-five-dice';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import type { PlaybackFrame } from '../playback';

export const FIVE_DICE_ID = 'game_five_dice_001';

export const fiveDiceGuide: GameGuide = {
  goal: 'Fill all thirteen boxes of your score card and finish with more points than the computer (or, alone, reach the level’s target).',
  steps: [
    { title: 'Rolling', text: 'Each turn you may roll the five dice up to three times. Tap a die to hold it, so it stays put when you roll again.' },
    { title: 'Scoring', text: 'After any roll, pick an open box to write the dice in. Every box is used once, and a box that does not fit scores nothing.' },
    { title: 'The top half', text: 'Ones to Sixes score the dice showing that number. Reach 63 in the top half (three of each) for a bonus of 35.' },
    { title: 'The bottom half', text: 'Trio and Quartet (three or four alike) score all five dice. Pair and trio 25, Short run (four in a row) 30, Long run (five in a row) 40, Five alike 50, and Free pick the total of the dice.' },
    { title: 'Your first game', text: 'Aim for the top bonus early, keep Free pick for a bad turn, and when a turn goes wrong, write a zero in the box you are least likely to fill.' },
  ],
  switches: {
    'fiveBonus=false': { title: 'No extra five-alike bonus', text: 'In this game a second five alike earns no extra points and only scores as plain dice.' },
    'inOrder=true': { title: 'Boxes in order', text: 'In this game you must fill the boxes from top to bottom: Ones first, Free pick last.' },
  },
  ruleKey: 'opponent',
  ruleSets: {
    none: { title: 'Playing alone', text: 'You play all thirteen turns yourself and win by reaching the target score: 150 on Easy, 200 on Medium, 240 on Hard.' },
  },
};

/** The game's own words; a language pack can replace them through labels.gameText. */
export const FIVE_DICE_TEXT = {
  roll: 'Roll',
  rollsLeft: '{n} left',
  rollPrompt: 'Roll the dice',
  holdPrompt: 'Tap dice to hold them, then roll again ({n} left), or pick a box',
  scorePrompt: 'Pick a box to score',
  rolled: '{name} rolled',
  scoredIn: '{name} scored {n} in {box}',
  yourTurn: 'your roll',
  you: 'You',
  total: 'Total',
  topHalf: 'Top half',
  topBonus: 'Bonus (63+)',
  extraBonus: 'Extra five-alike',
  round: 'Round',
  target: 'Target',
  card: 'Score card',
  die: 'Die {n}: {value}',
  held: 'held',
  boxButton: '{box}: score {n}',
  boxFilled: '{box}: {n}',
  boxOpen: '{box}: open',
  keysHint: 'R rolls; 1 to 5 hold dice; Tab to a box and press Enter to score.',
  ones: 'Ones',
  twos: 'Twos',
  threes: 'Threes',
  fours: 'Fours',
  fives: 'Fives',
  sixes: 'Sixes',
  trio: 'Trio',
  quartet: 'Quartet',
  pairTrio: 'Pair and trio',
  shortRun: 'Short run',
  longRun: 'Long run',
  fiveAlike: 'Five alike',
  freePick: 'Free pick',
};
export type FiveDiceText = typeof FIVE_DICE_TEXT;
export const fiveDiceText = (labels: Pick<SageLabels, 'gameText'>): FiveDiceText => gameText(labels, FIVE_DICE_ID, FIVE_DICE_TEXT);

/** A box's name ("Pair and trio"). */
export const fiveDiceBoxName = (box: number, labels: Pick<SageLabels, 'gameText'>) => fiveDiceText(labels)[FIVE_DICE_BOXES[box] as FiveDiceBox];

/** Dice rolled, points you scored, and the end of the game. */
export const fiveDiceEvents: EventDetector<FiveDiceState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.rolls > prev.rolls && next.dice.every((d) => d > 0)) events.push({ kind: 'diceRolled', dice: next.dice.slice() });
  const gained = fiveDiceTotal(next.cards[0]) - fiveDiceTotal(prev.cards[0]);
  if (gained > 0) events.push({ kind: 'scored', points: gained });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line by the dice: what to do now, or what the computer's turn on show did (null once the game is over). */
export function fiveDiceStatus(state: FiveDiceState, labels: SageLabels, playing = false): string | null {
  if (state.over) return null;
  if (!playing && labels.boardWaiting) return labels.boardWaiting;
  const text = fiveDiceText(labels);
  const last = state.log[state.log.length - 1];
  const scored = (by: 0 | 1) => fmt(labels, text.scoredIn, { name: by === 1 ? labels.computer : labels.boardOver === undefined ? text.you : labels.you, n: last.points + last.extra, box: fiveDiceBoxName(last.box, labels) });
  if (playing && state.turn === 1) {
    if (state.rollsLeft === FIVE_DICE_ROLLS && last?.by === 1) return scored(1);
    return fmt(labels, text.rolled, { name: labels.computer });
  }
  if (state.rollsLeft === FIVE_DICE_ROLLS) return last?.by === 1 ? `${scored(1)}: ${text.yourTurn}` : text.rollPrompt;
  if (state.rollsLeft === 0) return text.scorePrompt;
  return fmt(labels, text.holdPrompt, { n: state.rollsLeft });
}

/** Time to show the computer's holds, each roll, and the box it scores. */
export const FIVE_DICE_MS = { hold: 380, roll: 620, score: 900 } as const;

/**
 * The computer's turn played back: each roll (holds first, then the new dice), then the box it
 * scores, before the dice clear for you. Null when the computer did not play.
 */
export function fiveDiceFrames(prev: FiveDiceState, next: FiveDiceState): PlaybackFrame<FiveDiceState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > next.log.length || next.cards.length < 2) return null;
  const e = next.log[next.log.length - 1];
  if (e.by !== 1 || !e.rolls.length) return null;
  const before: FiveDiceCard = { boxes: next.cards[1].boxes.map((v, i) => (i === e.box ? null : v)), extra: next.cards[1].extra - e.extra };
  const cards = [next.cards[0], before];
  const log = next.log.slice(0, -1);
  const base = { ...next, over: false, outcome: undefined, turn: 1 as const, log, plies: next.plies - 1, cards };
  const frames: PlaybackFrame<FiveDiceState>[] = [];
  e.rolls.forEach((r, j) => {
    const rolls = next.rolls - (e.rolls.length - 1 - j);
    if (j > 0) frames.push({ state: { ...base, dice: e.rolls[j - 1].dice, held: r.held, rollsLeft: FIVE_DICE_ROLLS - j, rolls: rolls - 1 }, ms: FIVE_DICE_MS.hold, by: 'cpu' });
    frames.push({ state: { ...base, dice: r.dice, held: r.held, rollsLeft: FIVE_DICE_ROLLS - j - 1, rolls }, ms: FIVE_DICE_MS.roll, by: 'cpu' });
  });
  const lastRoll = e.rolls[e.rolls.length - 1];
  frames.push({ state: { ...base, cards: next.cards, log: next.log, plies: next.plies, dice: lastRoll.dice, held: lastRoll.held, rollsLeft: FIVE_DICE_ROLLS, rolls: next.rolls }, ms: FIVE_DICE_MS.score, by: 'cpu', slide: { from: e.box, to: e.box } });
  frames.push({ state: next, ms: 0, by: 'cpu' });
  return frames;
}
