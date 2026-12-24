/** Sliding Puzzle: how to play, events, the status line and playback, for the web and React Native views. */
import { SLIDING_PICTURES, SLIDING_PUZZLE_GAME_ID, SlidingDirection, slidingLine, SlidingPuzzleState } from '@sagegames/game-sliding-puzzle';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import type { FrameBuilder, PlaybackFrame } from '../playback';

export const slidingPuzzleGuide: GameGuide = {
  goal: 'Slide the tiles back into order, with the gap in the bottom right corner.',
  steps: [
    { title: 'The gap', text: 'One cell is empty. A tile next to the gap can slide into it, which moves the gap to where the tile was.' },
    { title: 'Sliding', text: 'Tap a tile in the same row or column as the gap to slide it, along with any tiles between it and the gap. On a keyboard, the arrow keys slide the tile next to the gap that way.' },
    { title: 'Order', text: 'Tile 1 goes in the top left corner, then left to right and row by row. Easy is 3 × 3, medium 4 × 4 and hard 5 × 5.' },
    { title: 'A way in', text: 'Finish the top row, then the left column, and keep going until a 2 × 2 corner is left: then circle the last tiles round until they click into place.' },
    { title: 'Your first game', text: 'Every shuffle here can be solved. Fewer moves score more points; under par earns a badge.' },
  ],
  switches: {
    'pictureTiles=true': { title: 'Picture tiles', text: 'The tiles show pieces of a drawing instead of numbers. Rebuild the picture: a small copy of it sits beside the board.' },
    'pictureTiles=false': { title: 'Number tiles', text: 'Each tile shows its number. Put them in order, 1 in the top left corner.' },
  },
};

/** The game's own words; a language pack can replace any of them (labels.gameText). */
export const slidingPuzzleText = {
  goalNumbers: 'Slide the tiles into order, 1 to {n}.',
  goalPicture: 'Slide the tiles to rebuild the picture.',
  solved: 'Solved in {moves, plural, one {# move} other {# moves}}!',
  par: 'Par',
  preview: 'The finished picture: {name}',
  board: 'Sliding puzzle, {size} by {size}',
  tile: 'Tile {n}, row {row}, column {col}',
  gap: 'Gap, row {row}, column {col}',
  inPlace: 'in place',
  keysHint: 'Arrow keys slide the tile next to the gap.',
  size: '{size} × {size}',
  slideUp: 'Slide a tile up into the gap',
  slideDown: 'Slide a tile down into the gap',
  slideLeft: 'Slide a tile left into the gap',
  slideRight: 'Slide a tile right into the gap',
};

/** Keys that slide a tile: arrows and W A S D. */
export const SLIDING_PUZZLE_KEYS: Readonly<Record<string, SlidingDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

export type SlidingPuzzleText = typeof slidingPuzzleText;

export const slidingPuzzleWords = (labels: Pick<SageLabels, 'gameText'>) => gameText(labels, SLIDING_PUZZLE_GAME_ID, slidingPuzzleText);

/** Tiles that slid onto their own cell, and the solve. */
export const slidingPuzzleEvents: EventDetector<SlidingPuzzleState> = (prev, next) => {
  if (next.moves === prev.moves) return [];
  const events: GameEvent[] = [];
  next.tiles.forEach((t, i) => {
    if (t !== 0 && t === i + 1 && prev.tiles[i] !== t) events.push({ kind: 'placed', cell: i });
  });
  if (next.completed && !prev.completed) events.push({ kind: 'solved' }, { kind: 'complete' });
  return events;
};

/** The line under the board. */
export function slidingPuzzleStatus(state: SlidingPuzzleState, labels: Pick<SageLabels, 'gameText' | 'locale'>): string {
  const words = slidingPuzzleWords(labels);
  if (state.completed) return fmt(labels, words.solved, { moves: state.moves });
  if (state.picture !== null) return words.goalPicture;
  return fmt(labels, words.goalNumbers, { n: state.tiles.length - 1 });
}

/** A tile's or the gap's name for screen readers. */
export function slidingCellName(state: SlidingPuzzleState, cell: number, words: SlidingPuzzleText, locale = 'en'): string {
  const row = Math.floor(cell / state.size) + 1;
  const col = (cell % state.size) + 1;
  const t = state.tiles[cell];
  if (t === 0) return fmt(locale, words.gap, { row, col });
  const name = fmt(locale, words.tile, { n: t, row, col });
  return t === cell + 1 ? `${name}, ${words.inPlace}` : name;
}

/** The drawing on picture tiles (null for numbers). */
export const slidingPicture = (state: Pick<SlidingPuzzleState, 'picture'>) => (state.picture === null ? null : SLIDING_PICTURES[state.picture] ?? null);

/** The view box showing tile t's slice of a 100 × 100 drawing. */
export function slidingSliceBox(tile: number, size: number): string {
  const w = 100 / size;
  const home = tile - 1;
  return `${((home % size) * w).toFixed(3)} ${(Math.floor(home / size) * w).toFixed(3)} ${w.toFixed(3)} ${w.toFixed(3)}`;
}

/** A slide of several tiles plays one tile at a time, nearest the gap first. */
export const slidingPuzzleFrames: FrameBuilder<SlidingPuzzleState> = (prev, next) => {
  if (next.moves <= prev.moves || next.lastSlid.length < 2) return null;
  const gap = prev.tiles.indexOf(0);
  const cell = next.tiles.indexOf(0);
  const line = slidingLine(prev.tiles, prev.size, cell);
  if (line.length !== next.lastSlid.length) return null;
  const frames: PlaybackFrame<SlidingPuzzleState>[] = [];
  let tiles = prev.tiles.slice();
  let hole = gap;
  for (let k = 0; k < line.length; k++) {
    const from = line[k];
    tiles = tiles.slice();
    tiles[hole] = tiles[from];
    tiles[from] = 0;
    const last = k === line.length - 1;
    frames.push({ state: last ? next : { ...prev, tiles }, ms: last ? 0 : 70, by: 'you', slide: { from, to: hole } });
    hole = from;
  }
  return frames;
};
