/** Drop Four: how to play, events, the status line and move playback, for the web and React Native views. */
import { applyDropFour, DROP_COLS, DROP_FOUR_GAME_ID, DROP_ROWS, DROP_WINDOWS, dropRow, DropFourCell, DropFourState } from '@sagegames/game-drop-four';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const dropFourGuide: GameGuide = {
  goal: 'Be the first to line up four of your discs.',
  steps: [
    { title: 'The frame', text: 'The frame stands upright: seven columns, six rows. You play the bright discs and go first; the computer plays the dark ones.' },
    { title: 'Dropping a disc', text: 'Tap a column to drop a disc into it. The disc falls to the lowest empty cell. A full column takes no more.' },
    { title: 'Four in a row', text: 'Four of your discs in a line across, up and down, or diagonally wins. If the frame fills with no line, it is a draw.' },
    { title: 'Your first game', text: 'The middle column is part of the most lines, so start there. Watch the cell just above each disc: a threat there is ready to use.' },
  ],
  switches: {
    'popOut=true': {
      title: 'Pop out',
      text: 'On your turn you may instead take one of your own discs out of the bottom row; everything above it drops down a cell. A pop that lines up four for both sides wins for the one who popped. A position seen three times is a draw.',
    },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const DROP_FOUR_TEXT = {
  yourTurn: 'Your turn: drop a disc',
  yourTurnPop: 'Your turn: drop a disc or pop one out',
  popPick: 'Pick a column to pop your bottom disc out',
  replied: '{cpu} dropped in column {col}. Your turn',
  repliedPop: '{cpu} popped a disc out of column {col}. Your turn',
  blockNow: '{cpu} can make four in column {col}: block it!',
  level: 'Level',
  discs: 'Discs',
  popOut: 'Pop out',
  dropInstead: 'Drop instead',
  a11yYours: 'your disc',
  a11yTheirs: 'computer’s disc',
  a11yColumn: 'Column {col}, {n} free',
  a11yColumnPop: 'Column {col}: pop out your bottom disc',
  a11yCell: 'Column {col}, row {row}, {who}',
  a11yBoard: 'Drop Four frame',
};

export const dropFourText = (labels: SageLabels) => gameText(labels, DROP_FOUR_GAME_ID, DROP_FOUR_TEXT);

/** Where each column sits, from 0 to 1 across (for the keyboard cursor). */
export const DROP_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from({ length: DROP_COLS }, (_, c) => [c / (DROP_COLS - 1), 0.5] as const);

/** Only the end of the game is worth a fanfare. */
export const dropFourEvents: EventDetector<DropFourState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** Columns where the computer (-1) could drop a disc and make four now: the threats you must block. */
export function dropFourThreats(state: Pick<DropFourState, 'board'>): number[] {
  const b = state.board;
  const out: number[] = [];
  for (let col = 0; col < DROP_COLS; col++) {
    const row = dropRow(b, col);
    if (row < 0) continue;
    const cell = row * DROP_COLS + col;
    if (DROP_WINDOWS.some((w) => w.includes(cell) && w.every((p) => p === cell || b[p] === -1))) out.push(col);
  }
  return out;
}

/** The line under the board: what to do now (null once the game is over). */
export function dropFourStatus(state: DropFourState, labels: SageLabels, popping = false): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = dropFourText(labels);
  if (popping) return text.popPick;
  const threats = dropFourThreats(state);
  if (threats.length) return fmt(labels, text.blockNow, { cpu: labels.computer, col: threats[0] + 1 });
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return fmt(labels, last.pop ? text.repliedPop : text.replied, { cpu: labels.computer, col: last.col + 1 });
  return state.popOut ? text.yourTurnPop : text.yourTurn;
}

/** Your disc, then the computer's reply after a short pause. */
export function dropFourFrames(prev: DropFourState, next: DropFourState): PlaybackFrame<DropFourState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > next.lastMoves.length) return null;
  const turns = next.lastMoves.slice(next.lastMoves.length - k);
  let board = prev.board.slice() as DropFourCell[];
  const frames: PlaybackFrame<DropFourState>[] = [];
  for (let i = 0; i < turns.length; i++) {
    const m = turns[i];
    if (!m.pop && dropRow(board, m.col) !== m.row) return null;
    board = applyDropFour(board, { col: m.col, pop: m.pop }, m.by === 'you' ? 1 : -1);
    const done = turns.slice(0, i + 1);
    frames.push({
      state: {
        ...prev,
        over: false,
        outcome: undefined,
        endReason: undefined,
        line: undefined,
        board,
        plies: prev.plies + i + 1,
        moves: prev.moves + done.filter((d) => d.by === 'you').length,
        lastMoves: [...prev.lastMoves, ...done].slice(-6),
      },
      ms: PLAYBACK_MS.note + (turns[i + 1] && turns[i + 1].by !== m.by ? PLAYBACK_MS.reply : 0),
      by: m.by,
    });
  }
  if (board.some((c, i) => c !== next.board[i])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

/** How many cells are still free in a column. */
export const dropFourFree = (state: Pick<DropFourState, 'board'>, col: number) => dropRow(state.board, col) + 1;

/** A cell's place for screen readers: columns 1 to 7 from the left, rows 1 to 6 from the bottom. */
export const dropFourCellName = (cell: number) => ({ col: (cell % DROP_COLS) + 1, row: DROP_ROWS - Math.floor(cell / DROP_COLS) });
