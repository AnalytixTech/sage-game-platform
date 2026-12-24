/** Fanorona: events, point names and the status line, for the web and React Native views. */
import { FANO_COLS, FanoronaCell, FanoronaState } from '@sagegames/game-fanorona';
import type { EventDetector, GameEvent } from './events';
import type { SageLabels } from './labels';
import type { PointPickModel } from './pointBoard';

/** Pieces taken by each side since the previous state, and the end of the game. */
export const fanoronaEvents: EventDetector<FanoronaState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over && next.captured[0] === prev.captured[0] && next.captured[1] === prev.captured[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'piecesCaptured', pieces: gained });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** A point's name for screen readers: columns A to I from the left, rows 1 to 5 from the top ("E3"). */
export const fanoronaPointName = (p: number) => `${'ABCDEFGHI'[p % FANO_COLS]}${Math.floor(p / FANO_COLS) + 1}`;

/** The board as it should look while a step is being tapped: the moving piece shows where it lands. */
export function fanoronaPreview(board: readonly FanoronaCell[], path: readonly number[]): readonly FanoronaCell[] {
  if (path.length < 2) return board;
  const next = board.slice();
  next[path[0]] = 0;
  next[path[1]] = 1;
  return next;
}

/** Pieces the computer took in its latest turn. */
export function fanoronaComputerTook(state: FanoronaState): number {
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by !== 'cpu') return 0;
  return state.lastMoves.filter((m) => m.by === 'cpu' && m.turn === last.turn).reduce((n, m) => n + m.taken.length, 0);
}

/** The line under the board: what to do now (null once the game is over). */
export function fanoronaStatus(state: FanoronaState, pick: PointPickModel, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  if (pick.path.length >= 2) return labels.fanoChoose;
  if (state.chain) return labels.fanoContinue;
  if (pick.path.length === 1) return labels.pickLanding;
  const took = fanoronaComputerTook(state);
  if (took > 0) return labels.computerCaptured.replace('{n}', String(took));
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return labels.computerPlayed;
  return labels.pickPiece;
}
