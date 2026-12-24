/** Tic-Tac-Toe: how to play, events, the status line and move playback, for the web and React Native views. */
import { TIC_TAC_TOE_GAME_ID, TicTacToeCell, TicTacToeState } from '@sagegames/game-tic-tac-toe';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const ticTacToeGuide: GameGuide = {
  goal: 'Line up three of your crosses before the computer lines up three rings.',
  steps: [
    { title: 'The grid', text: 'The board is three squares by three. You play crosses and go first; the computer plays rings.' },
    { title: 'Taking turns', text: 'Tap an empty square to mark it. The computer answers straight away.' },
    { title: 'Three in a row', text: 'Three of your marks in a line across, down or corner to corner wins. A full grid with no line is a draw.' },
    { title: 'Your first game', text: 'The middle square is part of four lines, so it is a strong first move. Watch for two-way threats.' },
  ],
  switches: {
    'misere=true': { title: 'Misère', text: 'In this game the rule turns round: whoever completes three in a row loses. Make the computer fill the last line.' },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const TIC_TAC_TOE_TEXT = {
  yourTurn: 'Your turn: tap an empty square',
  yourTurnMisere: 'Your turn: avoid three in a row',
  replied: '{cpu} played {cell}. Your turn',
  level: 'Level',
  a11yCross: 'cross',
  a11yRing: 'ring',
  a11yBoard: 'Tic-tac-toe grid',
};

export const ticTacToeText = (labels: SageLabels) => gameText(labels, TIC_TAC_TOE_GAME_ID, TIC_TAC_TOE_TEXT);

/** Where each square sits, from 0 to 1 across and down (for the keyboard cursor). */
export const TTT_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from({ length: 9 }, (_, i) => [(i % 3) / 2, Math.floor(i / 3) / 2] as const);

/** A square's name for screen readers: columns A to C, rows 1 to 3 from the top ("B2"). */
export const ticTacToeCellName = (cell: number) => `${'ABC'[cell % 3]}${Math.floor(cell / 3) + 1}`;

/** Only the end of the game is worth a fanfare. */
export const ticTacToeEvents: EventDetector<TicTacToeState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now (null once the game is over). */
export function ticTacToeStatus(state: TicTacToeState, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = ticTacToeText(labels);
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return fmt(labels, text.replied, { cpu: labels.computer, cell: ticTacToeCellName(last.cell) });
  return state.misere ? text.yourTurnMisere : text.yourTurn;
}

/** Your mark, then the computer's reply after a short pause. */
export function ticTacToeFrames(prev: TicTacToeState, next: TicTacToeState): PlaybackFrame<TicTacToeState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > next.lastMoves.length) return null;
  const marks = next.lastMoves.slice(next.lastMoves.length - k);
  let board = prev.board.slice() as TicTacToeCell[];
  const frames: PlaybackFrame<TicTacToeState>[] = marks.map((m, i) => {
    board = board.slice() as TicTacToeCell[];
    board[m.cell] = m.by === 'you' ? 1 : -1;
    const done = marks.slice(0, i + 1);
    const ms = PLAYBACK_MS.note + (marks[i + 1] && marks[i + 1].by !== m.by ? PLAYBACK_MS.reply : 0);
    return {
      state: { ...prev, over: false, outcome: undefined, endReason: undefined, line: undefined, board, plies: prev.plies + i + 1, moves: prev.moves + done.filter((d) => d.by === 'you').length, lastMoves: [...prev.lastMoves, ...done].slice(-4) },
      ms,
      by: m.by,
    };
  });
  if (board.some((c, i) => c !== next.board[i])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}
