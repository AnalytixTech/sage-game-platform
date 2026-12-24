/** Five in a Row: how to play, events, the status line and move playback, for the web and React Native views. */
import { FIAR_SIZE, FIVE_IN_A_ROW_GAME_ID, FiveInARowCell, FiveInARowState } from '@sagegames/game-five-in-a-row';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const fiveInARowGuide: GameGuide = {
  goal: 'Be the first to make an unbroken line of five of your stones.',
  steps: [
    { title: 'The board', text: 'Stones go where the lines cross on a 15 by 15 board. You play dark stones and go first; the computer plays light ones.' },
    { title: 'Taking turns', text: 'Tap an empty point to place a stone. Stones never move and are never taken.' },
    { title: 'Five in a row', text: 'Five of your stones in an unbroken line across, down or diagonally wins. A line of six or more counts too.' },
    { title: 'Fours and threes', text: 'Four in a row with both ends open can’t be stopped, so block an open three before it grows. Two threats at once usually win.' },
    { title: 'Your first game', text: 'Start near the middle and keep your stones close together so they can join up in several directions.' },
  ],
  switches: {
    'exactFive=true': { title: 'Exactly five', text: 'In this game only a line of exactly five wins. Six or more in a row doesn’t count, for you or the computer.' },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const FIVE_IN_A_ROW_TEXT = {
  yourTurn: 'Your turn: place a stone',
  replied: '{cpu} played {point}. Your turn',
  blockNow: '{cpu} has four in a row: block it!',
  level: 'Level',
  stones: 'Stones',
  a11yDark: 'dark stone',
  a11yLight: 'light stone',
  a11yBoard: 'Five in a Row board',
};

export const fiveInARowText = (labels: SageLabels) => gameText(labels, FIVE_IN_A_ROW_GAME_ID, FIVE_IN_A_ROW_TEXT);

/** Where each point sits, from 0 to 1 across and down (for the keyboard cursor). */
export const FIAR_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from({ length: FIAR_SIZE * FIAR_SIZE }, (_, p) => [(p % FIAR_SIZE) / (FIAR_SIZE - 1), Math.floor(p / FIAR_SIZE) / (FIAR_SIZE - 1)] as const);

/** A point's name for screen readers: columns A to O from the left, rows 1 to 15 from the top ("H8"). */
export const fiveInARowPointName = (p: number) => `${'ABCDEFGHIJKLMNO'[p % FIAR_SIZE]}${Math.floor(p / FIAR_SIZE) + 1}`;

/** Only the end of the game is worth a fanfare. */
export const fiveInARowEvents: EventDetector<FiveInARowState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** Points where the computer (-1) would complete five now: the threats you must block. */
export function fiveInARowThreats(state: Pick<FiveInARowState, 'board'>): number[] {
  const b = state.board;
  const out = new Set<number>();
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < FIAR_SIZE; r++)
    for (let c = 0; c < FIAR_SIZE; c++)
      for (const [dr, dc] of dirs) {
        const er = r + dr * 4;
        const ec = c + dc * 4;
        if (er < 0 || er >= FIAR_SIZE || ec < 0 || ec >= FIAR_SIZE) continue;
        let cpu = 0;
        let gap = -1;
        for (let k = 0; k < 5; k++) {
          const p = (r + dr * k) * FIAR_SIZE + c + dc * k;
          if (b[p] === -1) cpu++;
          else if (b[p] === 0) gap = p;
        }
        if (cpu === 4 && gap >= 0) out.add(gap);
      }
  return [...out];
}

/** The line under the board: what to do now (null once the game is over). */
export function fiveInARowStatus(state: FiveInARowState, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = fiveInARowText(labels);
  if (fiveInARowThreats(state).length) return fmt(labels, text.blockNow, { cpu: labels.computer });
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return fmt(labels, text.replied, { cpu: labels.computer, point: fiveInARowPointName(last.point) });
  return text.yourTurn;
}

/** Your stone, then the computer's reply after a short pause. */
export function fiveInARowFrames(prev: FiveInARowState, next: FiveInARowState): PlaybackFrame<FiveInARowState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > next.lastMoves.length) return null;
  const stones = next.lastMoves.slice(next.lastMoves.length - k);
  let board = prev.board.slice() as FiveInARowCell[];
  const frames: PlaybackFrame<FiveInARowState>[] = stones.map((m, i) => {
    board = board.slice() as FiveInARowCell[];
    board[m.point] = m.by === 'you' ? 1 : -1;
    const done = stones.slice(0, i + 1);
    return {
      state: { ...prev, over: false, outcome: undefined, endReason: undefined, line: undefined, board, plies: prev.plies + i + 1, moves: prev.moves + done.filter((d) => d.by === 'you').length, lastMoves: [...prev.lastMoves, ...done].slice(-6) },
      ms: PLAYBACK_MS.note + (stones[i + 1] && stones[i + 1].by !== m.by ? PLAYBACK_MS.reply : 0),
      by: m.by,
    };
  });
  if (board.some((c, i) => c !== next.board[i])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

/** Your legal points, nearest your last stone first (so the keyboard cursor stays where you were playing). */
export function fiveInARowOrderedMoves(state: FiveInARowState, moves: readonly number[]): number[][] {
  const mine = [...state.lastMoves].reverse().find((m) => m.by === 'you')?.point ?? Math.floor((FIAR_SIZE * FIAR_SIZE) / 2);
  const r0 = Math.floor(mine / FIAR_SIZE);
  const c0 = mine % FIAR_SIZE;
  const dist = (p: number) => Math.max(Math.abs(Math.floor(p / FIAR_SIZE) - r0), Math.abs((p % FIAR_SIZE) - c0)) * 100 + p;
  return [...moves].sort((a, b) => dist(a) - dist(b)).map((p) => [p]);
}
