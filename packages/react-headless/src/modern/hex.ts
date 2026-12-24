/** Hex: how to play, events, the status line and move playback, for the web and React Native views. */
import { HEX_GAME_ID, hexCanSwap, HexCell, HexState } from '@sagegames/game-hex';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const hexGuide: GameGuide = {
  goal: 'Join the top edge of the board to the bottom edge with an unbroken chain of your stones.',
  steps: [
    { title: 'The board', text: 'A diamond of six-sided cells. Your edges are the top and bottom, marked in your colour; the computer joins the left and right edges. You go first.' },
    { title: 'Making a move', text: 'Place one stone on any empty cell. Stones never move or get taken, and each cell touches six others.' },
    { title: 'The end', text: 'The first chain to join its two edges wins. A game of Hex can never end in a draw: blocking your opponent always builds your own chain.' },
    { title: 'Bridges', text: 'Two stones with two empty cells between them are as good as joined: if your opponent takes one of those cells, take the other.' },
    { title: 'Your first game', text: 'Start near the middle, and use bridges to cross the board quickly instead of laying stones side by side.' },
  ],
  switches: {
    'swapRule=true': {
      title: 'Swap rule',
      text: 'After the first stone, the second player may take it over instead of placing one: it turns into their colour, mirrored to serve their edges. So open with a stone you would be happy to lose; the computer takes strong ones.',
    },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const HEX_TEXT = {
  yourTurn: 'Your turn: join the top edge to the bottom',
  replied: '{cpu} played {cell}. Your turn',
  swapped: '{cpu} took over your first stone, now at {cell}. Your turn',
  canSwap: 'Place a stone, or swap to take over theirs',
  swap: 'Swap',
  swapHint: 'Take over the first stone',
  level: 'Level',
  stones: 'Stones',
  a11yYours: 'your stone',
  a11yTheirs: 'the computer’s stone',
  a11yChain: 'part of the winning chain',
  a11yBoard: 'Hex board: you join top to bottom, the computer joins left to right',
};

export const hexText = (labels: SageLabels) => gameText(labels, HEX_GAME_ID, HEX_TEXT);

/** A cell's name for screen readers: columns a, b, c… from the left, rows 1, 2, 3… from the top ("f6"). */
export const hexCellName = (size: number, p: number) => `${'abcdefghijk'[p % size]}${Math.floor(p / size) + 1}`;

/** Where each cell's middle sits on the slanted board, from 0 to 1 across and down (for the keyboard cursor). */
export function hexLayout(size: number): ReadonlyArray<readonly [number, number]> {
  const wide = size - 1 + (size - 1) / 2;
  return Array.from({ length: size * size }, (_, p) => {
    const r = Math.floor(p / size);
    const c = p % size;
    return [(c + r / 2) / wide, r / (size - 1)] as const;
  });
}

/** The end of the game. */
export const hexEvents: EventDetector<HexState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now (null once the game is over). */
export function hexStatus(state: HexState, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = hexText(labels);
  if (hexCanSwap(state)) return text.canSwap;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return fmt(labels, last.swap ? text.swapped : text.replied, { cpu: labels.computer, cell: hexCellName(state.size, last.cell) });
  return text.yourTurn;
}

/** Your stone, then the computer's reply (or its swap) after a short pause. */
export function hexFrames(prev: HexState, next: HexState): PlaybackFrame<HexState>[] | null {
  const k = next.plies - prev.plies;
  if (k !== 2 || next.lastMoves.length < 2) return null;
  const [mine, reply] = next.lastMoves.slice(-2);
  if (mine.by !== 'you' || reply.by !== 'cpu' || mine.swap || prev.board[mine.cell] !== 0) return null;
  const board = prev.board.slice() as HexCell[];
  board[mine.cell] = 1;
  const placed: HexState = { ...prev, board, plies: prev.plies + 1, moves: prev.moves + 1, lastMoves: [...prev.lastMoves, mine].slice(-6) };
  return [
    { state: placed, ms: PLAYBACK_MS.note + PLAYBACK_MS.reply, by: 'you' },
    { state: next, ms: 0, by: 'cpu' },
  ];
}

/** Open cells, nearest your last stone first (so the keyboard cursor stays where you were playing). */
export function hexOrderedMoves(state: HexState, moves: readonly number[]): number[][] {
  const n = state.size;
  const mid = Math.floor(n / 2) * n + Math.floor(n / 2);
  const mine = [...state.lastMoves].reverse().find((m) => m.by === 'you')?.cell ?? mid;
  const r0 = Math.floor(mine / n);
  const c0 = mine % n;
  // Steps between two cells on the hex grid.
  const dist = (p: number) => {
    const dr = Math.floor(p / n) - r0;
    const dc = (p % n) - c0;
    return (Math.abs(dr) + Math.abs(dc) + Math.abs(dr + dc)) / 2;
  };
  return [...moves].sort((a, b) => dist(a) - dist(b) || a - b).map((p) => [p]);
}
