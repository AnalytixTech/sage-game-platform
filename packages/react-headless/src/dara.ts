/** Dara: events and the status line, for the web and React Native views. */
import { DARA_COLS, DARA_PIECES, DaraCell, DaraState } from '@sagegames/game-dara';
import type { EventDetector, GameEvent } from './events';
import type { SageLabels } from './labels';
import type { PointPickModel } from './pointBoard';

/** Pieces taken by each side since the previous state, and the end of the game. */
export const daraEvents: EventDetector<DaraState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over && next.captured[0] === prev.captured[0] && next.captured[1] === prev.captured[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'piecesCaptured', pieces: gained });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** A point's name for screen readers: columns A to F from the left, rows 1 to 5 from the top ("C2"). */
export const daraPointName = (p: number) => `${'ABCDEF'[p % DARA_COLS]}${Math.floor(p / DARA_COLS) + 1}`;

/** The board as it should look while a move is being tapped: a piece that has stepped into a row shows in its new place. */
export function daraPreview(board: readonly DaraCell[], path: readonly number[]): readonly DaraCell[] {
  if (path.length < 2) return board;
  const next = board.slice();
  next[path[0]] = 0;
  next[path[1]] = 1;
  return next;
}

/** The line under the board: what to do now (null once the game is over). */
export function daraStatus(state: DaraState, pick: PointPickModel, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const left = DARA_PIECES - state.placed[0];
  if (left > 0) return labels.placePiece.replace('{n}', String(left));
  if (pick.path.length >= 2) return labels.pickCapture;
  if (pick.path.length === 1) return labels.pickLanding;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu' && last.path.length === 3) return labels.computerCaptured.replace('{n}', '1');
  if (last?.by === 'cpu' && last.path.length === 2) return labels.computerPlayed;
  return labels.pickPiece;
}
