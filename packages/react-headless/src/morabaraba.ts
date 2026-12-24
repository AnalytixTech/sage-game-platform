/** Morabaraba: events and the status line, for the web and React Native views. */
import { MORA_PIECES, MoraCell, moraPlacing, MoraState } from '@sagegames/game-morabaraba';
import type { EventDetector, GameEvent } from './events';
import type { SageLabels } from './labels';
import type { PointPickModel } from './pointBoard';

/** Pieces shot by each side since the previous state, and the end of the game. */
export const morabarabaEvents: EventDetector<MoraState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over && next.captured[0] === prev.captured[0] && next.captured[1] === prev.captured[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'piecesCaptured', pieces: gained });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

const SQUARES = ['outer', 'middle', 'inner'];
const SPOTS = ['top left', 'top middle', 'top right', 'right middle', 'bottom right', 'bottom middle', 'bottom left', 'left middle'];
/** A point's name for screen readers: "outer top left". */
export const morabarabaPointName = (p: number) => `${SQUARES[Math.floor(p / 8)]} ${SPOTS[p % 8]}`;

/** The board as it should look while a move is being tapped: a piece placed or moved into a mill shows in its new place. */
export function morabarabaPreview(board: readonly MoraCell[], path: readonly number[], placing: boolean): readonly MoraCell[] {
  if (placing ? path.length < 1 : path.length < 2) return board;
  const next = board.slice();
  if (placing) next[path[0]] = 1;
  else {
    next[path[0]] = 0;
    next[path[1]] = 1;
  }
  return next;
}

/** The line under the board: what to do now (null once the game is over). */
export function morabarabaStatus(state: MoraState, pick: PointPickModel, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const placing = moraPlacing(state);
  if (pick.path.length >= (placing ? 1 : 2)) return labels.pickCapture;
  if (placing) return labels.placePiece.replace('{n}', String(MORA_PIECES - state.placed[0]));
  if (pick.path.length === 1) return state.flying !== false && state.board.filter((c) => c === 1).length === 3 ? labels.flyAnywhere : labels.pickLanding;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu' && last.shot) return labels.computerCaptured.replace('{n}', '1');
  if (last?.by === 'cpu' && last.path.length >= 2 && state.moves > MORA_PIECES) return labels.computerPlayed;
  return labels.pickPiece;
}
