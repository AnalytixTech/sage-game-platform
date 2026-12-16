/** Snakes and Ladders: how to play, events, the status line and roll playback, for the web and React Native views. */
import { SNAKES_LADDERS_SQUARES, SnakesLaddersPlayed, SnakesLaddersState } from '@sagegames/game-snakes-ladders';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import type { PlaybackFrame } from '../playback';

export const SNAKES_LADDERS_ID = 'game_snakes_ladders_001';

export const snakesLaddersGuide: GameGuide = {
  goal: 'Be the first to reach square 100, at the top of the board.',
  steps: [
    { title: 'Rolling', text: 'Tap Roll. Your token moves that many squares along the numbers, left to right on one row and right to left on the next.' },
    { title: 'Ladders', text: 'Land exactly on the foot of a ladder and you climb straight up to its top.' },
    { title: 'Snakes', text: 'Land on a snake’s head and you slide down to the end of its tail.' },
    { title: 'Taking turns', text: 'After your roll each computer player rolls in turn. Nobody chooses anything: the dice decide the race.' },
    { title: 'Your first game', text: 'The level picks the board: Easy has many ladders and short snakes, Hard has few ladders and long snakes near the top.' },
  ],
  switches: {
    'exactFinish=false': { title: 'Any roll finishes', text: 'In this game any roll that reaches or passes 100 wins.' },
    'sixAgain=false': { title: 'No extra roll for a six', text: 'In this game a six is just a six: the turn passes on after it.' },
  },
};

/** The game's own words; a language pack can replace them through labels.gameText. */
export const SNAKES_LADDERS_TEXT = {
  roll: 'Roll',
  rollPrompt: 'Your turn: roll the die',
  rollAgain: 'A six: roll again',
  needExact: 'You need exactly {n} to finish',
  stuck: '{n} is too many: you stay put',
  rolled: '{name} rolled {n}',
  climbed: '{name} climbed a ladder to {square}',
  slid: '{name} slid down a snake to {square}',
  computerN: 'Computer {n}',
  square: 'Square',
  ladders: 'Ladders',
  snakes: 'Snakes',
  rolls: 'Rolls',
  start: 'the start',
  board: 'Snakes and Ladders board',
  cellName: 'Square {n}',
  ladderTo: 'ladder up to {n}',
  snakeTo: 'snake down to {n}',
  tokenName: '{name}, on {where}',
  keysHint: 'Space or R rolls.',
};
export type SnakesLaddersText = typeof SNAKES_LADDERS_TEXT;
export const snakesLaddersText = (labels: Pick<SageLabels, 'gameText'>): SnakesLaddersText => gameText(labels, SNAKES_LADDERS_ID, SNAKES_LADDERS_TEXT);

/** Token colours by player: you, then the computers. */
export const SNAKES_LADDERS_COLOURS = ['#2563eb', '#e11d48', '#059669', '#d97706'] as const;
/** Snake bodies, in turn. */
export const SNAKES_LADDERS_SNAKE_COLOURS = ['#16a34a', '#9333ea', '#dc2626', '#0d9488', '#ca8a04'] as const;
export const SNAKES_LADDERS_LADDER_COLOUR = '#a16207';

/** A player's name: You, Computer, or Computer 1 to 3. */
export function snakesLaddersPlayerName(state: Pick<SnakesLaddersState, 'opponents'>, p: number, labels: SageLabels): string {
  if (p === 0) return labels.you;
  return state.opponents > 1 ? fmt(labels, snakesLaddersText(labels).computerN, { n: p }) : labels.computer;
}

/** A token's name for screen readers ("You, on square 14"). */
export function snakesLaddersTokenName(state: Pick<SnakesLaddersState, 'opponents' | 'positions'>, p: number, labels: SageLabels): string {
  const text = snakesLaddersText(labels);
  const at = state.positions[p];
  const where = at === 0 ? text.start : fmt(labels, text.cellName, { n: at }).toLowerCase();
  return fmt(labels, text.tokenName, { name: snakesLaddersPlayerName(state, p, labels), where });
}

/** A square's name for screen readers ("Square 27, ladder up to 56"). */
export function snakesLaddersCellName(square: number, jump: number | undefined, labels: SageLabels): string {
  const text = snakesLaddersText(labels);
  const name = fmt(labels, text.cellName, { n: square });
  if (jump === undefined) return name;
  return `${name}, ${fmt(labels, jump > square ? text.ladderTo : text.snakeTo, { n: jump })}`;
}

/** Dice rolled, your ladders and snakes, and the end of the game. */
export const snakesLaddersEvents: EventDetector<SnakesLaddersState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.rolls > prev.rolls && next.die) events.push({ kind: 'diceRolled', dice: [next.die] });
  const last = next.log[next.log.length - 1];
  if (next.climbs > prev.climbs) events.push({ kind: 'scored', points: last && last.by === 0 ? last.end - last.to : 1 });
  if (next.slides > prev.slides) events.push({ kind: 'pointsLost', points: last && last.by === 0 ? last.to - last.end : 1 });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

const stuckRoll = (e: SnakesLaddersPlayed | undefined) => !!e && e.to === e.from && e.from > 0;

/** The line under the board: what to do now, or what the roll on show did (null once the game is over). */
export function snakesLaddersStatus(state: SnakesLaddersState, labels: SageLabels, playing = false): string | null {
  if (state.over) return null;
  const text = snakesLaddersText(labels);
  const last: SnakesLaddersPlayed | undefined = state.log[state.log.length - 1];
  if (playing && last) {
    const name = snakesLaddersPlayerName(state, last.by, labels);
    const at = state.positions[last.by];
    if (last.end !== last.to && at === last.end) return fmt(labels, last.end > last.to ? text.climbed : text.slid, { name, square: last.end });
    if (last.by === 0 && stuckRoll(last)) return fmt(labels, text.stuck, { n: last.roll });
    return fmt(labels, text.rolled, { name, n: last.roll });
  }
  if (last && last.by === 0 && last.roll === 6 && state.sixAgain && state.turn === 0) return text.rollAgain;
  const need = SNAKES_LADDERS_SQUARES - state.positions[0];
  if (state.exactFinish && need <= 6) {
    const exact = fmt(labels, text.needExact, { n: need });
    const own = [...state.log].reverse().find((e) => e.by === 0);
    return stuckRoll(own) && own!.from === state.positions[0] ? `${fmt(labels, text.stuck, { n: own!.roll })}. ${exact}` : exact;
  }
  return text.rollPrompt;
}

/** Time to show a roll, per square walked, for a climb or slide, and between players. */
export const SNAKES_LADDERS_MS = { roll: 360, step: 120, jump: 620, reply: 220 } as const;

/**
 * Each roll since `prev` played back: the die shows, the token walks square by square, then climbs
 * or slides. The jump frame carries `slide` (from the square walked to, to where it ends). Null
 * unless the replay ends on `next`'s positions.
 */
export function snakesLaddersFrames(prev: SnakesLaddersState, next: SnakesLaddersState): PlaybackFrame<SnakesLaddersState>[] | null {
  const k = next.rolls - prev.rolls;
  if (k <= 0 || k > next.log.length) return null;
  const entries = next.log.slice(next.log.length - k);
  const frames: PlaybackFrame<SnakesLaddersState>[] = [];
  let positions = prev.positions.slice();
  let log = prev.log.slice();
  let climbs = prev.climbs;
  let slides = prev.slides;
  entries.forEach((e, i) => {
    const by = e.by === 0 ? ('you' as const) : ('cpu' as const);
    const frame = (ms: number, slide?: { from: number; to: number }): PlaybackFrame<SnakesLaddersState> => ({
      state: { ...prev, over: false, outcome: undefined, winner: undefined, positions: positions.slice(), die: e.roll, turn: e.by, rolls: prev.rolls + i + 1, log, climbs, slides },
      ms,
      by,
      slide,
    });
    log = [...log, e];
    frames.push(frame(SNAKES_LADDERS_MS.roll));
    for (let sq = e.from + 1; sq <= e.to; sq++) {
      positions = positions.slice();
      positions[e.by] = sq;
      frames.push(frame(SNAKES_LADDERS_MS.step));
    }
    if (e.end !== e.to) {
      positions = positions.slice();
      positions[e.by] = e.end;
      if (e.by === 0) {
        if (e.end > e.to) climbs++;
        else slides++;
      }
      frames.push(frame(SNAKES_LADDERS_MS.jump, { from: e.to, to: e.end }));
    }
    if (entries[i + 1] && entries[i + 1].by !== e.by) frames[frames.length - 1].ms += SNAKES_LADDERS_MS.reply;
  });
  if (!positions.every((p, i) => p === next.positions[i])) return null;
  frames.push({ state: next, ms: 0, by: entries[entries.length - 1].by === 0 ? 'you' : 'cpu' });
  return frames;
}
