/** Reversi: how to play, events, the status line and move playback, for the web and React Native views. */
import { REVERSI_GAME_ID, REVERSI_SIZE, ReversiCell, reversiCount, ReversiState } from '@sagegames/game-reversi';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const reversiGuide: GameGuide = {
  goal: 'Have more discs of your colour than the computer when neither of you can move.',
  steps: [
    { title: 'The board', text: 'Eight by eight squares, with two dark and two light discs crossed in the middle. You play dark and go first.' },
    { title: 'Making a move', text: 'Place a disc so that one or more straight lines of light discs sit between it and another dark disc. Every light disc in those lines turns dark.' },
    { title: 'Passing', text: 'If you have no square that turns a disc over, you pass and the computer plays again. The dots show where you can play.' },
    { title: 'The end', text: 'When neither side can move, the side with more discs wins.' },
    { title: 'Your first game', text: 'Corners can never be turned back, so they are gold. Avoid the squares right next to an empty corner, and keep your own choices open.' },
  ],
  switches: {
    'anti=true': { title: 'Anti', text: 'In this game the side with fewer discs at the end wins. Turning over lots of discs early usually backfires.' },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const REVERSI_TEXT = {
  yourTurn: 'Your turn: place a disc to turn some over',
  yourTurnAnti: 'Your turn: aim to end with fewer discs',
  replied: '{cpu} played {cell} and turned {n}. Your turn',
  cpuPassed: '{cpu} has no move. Your turn again',
  youPassed: 'You had no move, so {cpu} played again. Your turn',
  level: 'Level',
  a11yDark: 'dark disc',
  a11yLight: 'light disc',
  a11yCanPlay: 'empty, you can play here',
  a11yBoard: 'Reversi board',
};

export const reversiText = (labels: SageLabels) => gameText(labels, REVERSI_GAME_ID, REVERSI_TEXT);

/** Where each square sits, from 0 to 1 across and down (for the keyboard cursor). */
export const REVERSI_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from(
  { length: REVERSI_SIZE * REVERSI_SIZE },
  (_, p) => [(p % REVERSI_SIZE) / (REVERSI_SIZE - 1), Math.floor(p / REVERSI_SIZE) / (REVERSI_SIZE - 1)] as const
);

/** A square's name for screen readers: columns a to h from the left, rows 1 to 8 from the top ("d3"). */
export const reversiCellName = (p: number) => `${'abcdefgh'[p % REVERSI_SIZE]}${Math.floor(p / REVERSI_SIZE) + 1}`;

/** The turns taken between two states (moves and passes), oldest first; null when they can't be told. */
function newTurns(prev: ReversiState, next: ReversiState) {
  const k = next.turns - prev.turns;
  if (k <= 0 || k > next.lastMoves.length) return null;
  return next.lastMoves.slice(next.lastMoves.length - k);
}

/** Passes, and the end of the game. */
export const reversiEvents: EventDetector<ReversiState> = (prev, next) => {
  const events: GameEvent[] = [];
  for (const t of newTurns(prev, next) ?? []) if (t.cell < 0) events.push({ kind: 'passed', by: t.by });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now (null once the game is over). */
export function reversiStatus(state: ReversiState, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = reversiText(labels);
  const last = state.lastMoves[state.lastMoves.length - 1];
  const before = state.lastMoves[state.lastMoves.length - 2];
  if (last?.by === 'cpu' && last.cell < 0) return fmt(labels, text.cpuPassed, { cpu: labels.computer });
  if (last?.by === 'cpu' && before?.by === 'you' && before.cell < 0) return fmt(labels, text.youPassed, { cpu: labels.computer });
  if (last?.by === 'cpu') return fmt(labels, text.replied, { cpu: labels.computer, cell: reversiCellName(last.cell), n: last.flipped.length });
  return state.anti ? text.yourTurnAnti : text.yourTurn;
}

/** Discs of each side now: [yours, the computer's]. */
export const reversiDiscs = (state: Pick<ReversiState, 'board'>) => reversiCount(state.board);

/** Each disc placed, then the discs it turns over, then the computer's reply after a short pause. */
export function reversiFrames(prev: ReversiState, next: ReversiState): PlaybackFrame<ReversiState>[] | null {
  const turns = newTurns(prev, next);
  if (!turns) return null;
  let board = prev.board.slice() as ReversiCell[];
  let base: ReversiState = { ...prev, over: false, outcome: undefined };
  const frames: PlaybackFrame<ReversiState>[] = [];
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    const side = t.by === 'you' ? 1 : -1;
    const pause = turns[i + 1] && turns[i + 1].by !== t.by ? PLAYBACK_MS.reply : 0;
    const lastMoves = [...base.lastMoves, t].slice(-8);
    if (t.cell < 0) {
      base = { ...base, turns: base.turns + 1, lastMoves };
      frames.push({ state: base, ms: PLAYBACK_MS.note + pause, by: t.by });
      continue;
    }
    if (board[t.cell] !== 0 || t.flipped.some((q) => board[q] !== -side)) return null;
    board = board.slice() as ReversiCell[];
    board[t.cell] = side;
    const placed = { ...base, board, plies: base.plies + 1, moves: base.moves + (side === 1 ? 1 : 0), turns: base.turns + 1, lastMoves };
    frames.push({ state: placed, ms: PLAYBACK_MS.capture, by: t.by, doomed: t.flipped });
    board = board.slice() as ReversiCell[];
    for (const q of t.flipped) board[q] = side as ReversiCell;
    base = { ...placed, board };
    frames.push({ state: base, ms: PLAYBACK_MS.note + pause, by: t.by });
  }
  if (board.some((c, i) => c !== next.board[i])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

/** Your legal squares, nearest your last disc first (so the keyboard cursor stays where you were playing). */
export function reversiOrderedMoves(state: ReversiState, moves: readonly number[]): number[][] {
  const mine = [...state.lastMoves].reverse().find((m) => m.by === 'you' && m.cell >= 0)?.cell ?? 27;
  const r0 = Math.floor(mine / REVERSI_SIZE);
  const c0 = mine % REVERSI_SIZE;
  const dist = (p: number) => Math.max(Math.abs(Math.floor(p / REVERSI_SIZE) - r0), Math.abs((p % REVERSI_SIZE) - c0)) * 100 + p;
  return [...moves].sort((a, b) => dist(a) - dist(b)).map((p) => [p]);
}
