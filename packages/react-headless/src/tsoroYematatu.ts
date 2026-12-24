/** Tsoro Yematatu: events and the status line, for the web and React Native views. */
import { TSORO_PIECES, TsoroState } from '@sagegames/game-tsoro-yematatu';
import type { EventDetector, GameEvent } from './events';
import type { SageLabels } from './labels';
import type { PointPickModel } from './pointBoard';

/** Three in a line for either side ends the game. */
export const tsoroYematatuEvents: EventDetector<TsoroState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now (null once the game is over). */
export function tsoroYematatuStatus(state: TsoroState, pick: PointPickModel, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const left = TSORO_PIECES - state.placed[0];
  if (left > 0) return labels.placePiece.replace('{n}', String(left));
  if (pick.path.length) return labels.pickLanding;
  return state.lastMoves.length && state.lastMoves[state.lastMoves.length - 1].by === 'cpu' && state.moves > TSORO_PIECES ? labels.computerPlayed : labels.pickPiece;
}
