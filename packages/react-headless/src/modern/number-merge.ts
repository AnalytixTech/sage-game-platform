/** Number Merge: how to play, events and the status line, for the web and React Native views. */
import { NUMBER_MERGE_GAME_ID, NumberMergeDir, NumberMergeState } from '@sagegames/game-number-merge';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { alpha, mix, readableOn, shiftHue } from '../color';
import { gameAccent, SageTheme } from '../theme';

export const numberMergeGuide: GameGuide = {
  goal: 'Merge equal tiles until one of them reaches the target number.',
  steps: [
    { title: 'Sliding', text: 'Swipe, or press an arrow key, to slide every tile as far as it goes that way.' },
    { title: 'Merging', text: 'Two tiles with the same number that bump into each other become one tile with double the number. You score the new number.' },
    { title: 'New tiles', text: 'After every move a new 2 (now and then a 4) appears on an empty cell. A slide that moves nothing does not count.' },
    { title: 'The end', text: 'Make the target tile to win. When the grid is full and no two neighbours match, the game is over.' },
    { title: 'Your first game', text: 'Keep your biggest tile in a corner and build towards it, so small tiles don’t get trapped.' },
  ],
  switches: {
    'undo=true': { title: 'Undo is on', text: 'In this game you may take back your last move, once per move, with the Undo button or the U key.' },
    'fours=false': { title: 'Twos only', text: 'In this game every new tile is a 2, so the grid fills a little more slowly.' },
  },
};

/** Number Merge's own words (a language pack can replace them through labels.gameText). */
export const numberMergeText = {
  title: 'Number Merge',
  board: 'Number Merge grid, {size} by {size}',
  tile: 'Row {row}, column {col}: {value}',
  empty: 'Row {row}, column {col}: empty',
  target: 'Target',
  best: 'Best tile',
  undo: 'Undo',
  hint: 'Swipe or use the arrow keys to slide the tiles',
  aim: 'Make a {target} tile',
  merged: 'Merged for {points} points',
  won: 'You made {target}!',
  stuck: 'No moves left',
  slideUp: 'Slide up',
  slideDown: 'Slide down',
  slideLeft: 'Slide left',
  slideRight: 'Slide right',
};

export const numberMergeWords = (labels: SageLabels) => gameText(labels, NUMBER_MERGE_GAME_ID, numberMergeText);

/** Points scored by a move, a tile reaching the target, and the end of the game. */
export const numberMergeEvents: EventDetector<NumberMergeState> = (prev, next) => {
  if (prev === next || (next.moves === prev.moves && next.over === prev.over && next.undos === prev.undos)) return [];
  const events: GameEvent[] = [];
  if (next.moves > prev.moves && next.gain > 0) events.push({ kind: 'scored', points: next.gain });
  if (next.undos > prev.undos) events.push({ kind: 'pointsLost', points: Math.max(0, prev.score - next.score) });
  if (next.over && !prev.over) events.push(next.outcome === 'won' ? { kind: 'solved' } : { kind: 'complete' });
  return events;
};

/** The line under the grid: what to aim for, or how the last move went. */
export function numberMergeStatus(state: NumberMergeState, labels: SageLabels): string {
  const t = numberMergeWords(labels);
  const fill = (s: string, v: Record<string, string | number>) => fmt(labels, s, v);
  if (state.outcome === 'won') return fill(t.won, { target: state.target });
  if (state.outcome === 'stuck') return t.stuck;
  if (state.moves === 0) return t.hint;
  if (state.gain > 0) return fill(t.merged, { points: state.gain });
  return fill(t.aim, { target: state.target });
}

/** Key names the views map to slides. */
export const NUMBER_MERGE_KEYS: Record<string, NumberMergeDir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

/** The direction of a swipe from its movement in pixels, or null when it is too short. */
export function swipeDir(dx: number, dy: number, min = 24): NumberMergeDir | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** Index of a tile's number on the ladder 2, 4, 8, …: 0 for 2, 1 for 4. */
export const tileRank = (value: number) => Math.max(0, Math.round(Math.log2(value)) - 1);

/** A tile's colours: pale accent for small numbers, deeper and warmer as they grow; big tiles glow. */
export function numberMergeTileColors(theme: SageTheme, value: number): { bg: string; fg: string; glow: string | null } {
  const accent = gameAccent(theme, NUMBER_MERGE_GAME_ID);
  const k = tileRank(value);
  const hue = shiftHue(accent, -k * 17);
  const bg = mix(theme.colors.surfaceAlt, hue, Math.min(1, 0.22 + k * 0.085));
  return { bg, fg: readableOn(bg), glow: k >= 7 ? alpha(hue, 0.55) : null };
}
