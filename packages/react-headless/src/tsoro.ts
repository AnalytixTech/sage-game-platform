/** Tsoro (four rows): events, the board's drawing order and the status line, for the web and React Native views. */
import { TSORO4_COLS, TSORO4_LOOP, tsoro4Column, tsoro4Row, Tsoro4State } from '@sagegames/game-tsoro';
import type { EventDetector, GameEvent } from './events';
import { defaultLabels, fmt, type SageLabels } from './labels';

/** Seeds captured by each side since the previous state, and the end of the game. */
export const tsoroEvents: EventDetector<Tsoro4State> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over && next.captured[0] === prev.captured[0] && next.captured[1] === prev.captured[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'seedsCaptured', seeds: gained });
  if (lost > 0) events.push({ kind: 'seedsLost', seeds: lost });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

export interface TsoroHoleRef {
  side: 0 | 1;
  hole: number;
}

/** The board's four rows from the top, each listing its holes from the left. */
export const TSORO_ROWS: ReadonlyArray<ReadonlyArray<TsoroHoleRef>> = (() => {
  const rows: TsoroHoleRef[][] = [[], [], [], []];
  for (const side of [0, 1] as const)
    for (let hole = 0; hole < TSORO4_LOOP; hole++) rows[tsoro4Row(side, hole)][tsoro4Column(side, hole)] = { side, hole };
  return rows;
})();

/** Where your 16 holes sit, from 0 to 1 across and down, for the arrow keys. */
export const TSORO_KEY_LAYOUT: ReadonlyArray<readonly [number, number]> = Array.from(
  { length: TSORO4_LOOP },
  (_, hole) => [(tsoro4Column(0, hole) + 0.5) / TSORO4_COLS, tsoro4Row(0, hole) === 3 ? 1 : 0] as const
);

/** A hole's name for screen readers: "Your inner row, pit 3, 4 seeds". */
export function tsoroHoleName(side: 0 | 1, hole: number, seeds: number, labels: SageLabels = defaultLabels): string {
  const inner = hole >= TSORO4_COLS;
  return fmt(labels, side === 0 ? labels.a11yTsoroYourPit : labels.a11yTsoroComputerPit, {
    row: inner ? labels.a11yInnerRow : labels.a11yOuterRow,
    pit: tsoro4Column(side, hole) + 1,
    n: seeds,
  });
}

/** The line under the board (null once the game is over). */
export function tsoroStatus(state: Tsoro4State, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return last.captured > 0 ? labels.computerCaptured.replace('{n}', String(last.captured)) : labels.computerPlayed;
  return labels.yourTurn;
}
