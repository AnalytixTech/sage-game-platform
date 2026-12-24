/** Mine Field: how to play, events and the status line, for the web and React Native views. */
import { MINE_FIELD_GAME_ID, MineFieldState } from '@sagegames/game-mine-field';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import type { SageTheme } from '../theme';

export const mineFieldGuide: GameGuide = {
  goal: 'Open every cell that has no mine under it.',
  steps: [
    { title: 'Opening', text: 'Tap a cell to open it. Your first cell is always safe and opens an area around it.' },
    { title: 'Numbers', text: 'An open cell shows how many mines touch it, across, down or diagonally. A blank cell has none, so its neighbours open by themselves.' },
    { title: 'Flags', text: 'When you’re sure a cell hides a mine, flag it: press and hold, right-click, or switch on Flag mode and tap.' },
    { title: 'Sweeping', text: 'Tap a number whose mines are all flagged to open the rest of its neighbours at once. A wrong flag sets off a mine.' },
    { title: 'Your first game', text: 'Start in a corner of what you know: a 1 with only one closed neighbour means that neighbour is a mine.' },
  ],
  switches: {
    'noGuess=true': { title: 'No guessing', text: 'In this game the field is laid so it can be cleared by logic alone from your first cell. You never have to guess.' },
  },
};

/** Mine Field's own words (a language pack can replace them through labels.gameText). */
export const mineFieldText = {
  board: 'Mine field, {rows} rows by {cols} columns',
  closed: 'Row {row}, column {col}: closed',
  flagged: 'Row {row}, column {col}: flagged',
  openEmpty: 'Row {row}, column {col}: open, no mines next to it',
  openNumber: 'Row {row}, column {col}: {n, plural, one {# mine} other {# mines}} next to it',
  mineCell: 'Row {row}, column {col}: mine',
  minesLeft: 'Mines',
  flagMode: 'Flag mode',
  start: 'Open any cell to start: the first one is always safe',
  left: '{n, plural, one {# mine} other {# mines}} left to find',
  won: 'Field cleared!',
  lost: 'A mine went off',
  keys: 'Arrows move, Space or Enter opens, F flags',
};

export const mineFieldWords = (labels: SageLabels) => gameText(labels, MINE_FIELD_GAME_ID, mineFieldText);

const flagsOf = (s: MineFieldState) => s.flag.reduce((n, f, i) => n + (f && !s.open[i] ? 1 : 0), 0);

/** Mines not yet flagged (can go below zero when too many flags are out). */
export const mineFieldMinesLeft = (s: MineFieldState) => s.mines - flagsOf(s);

/** Cells opened, a flag planted, a mine set off, and the end of the game. */
export const mineFieldEvents: EventDetector<MineFieldState> = (prev, next) => {
  if (prev === next || (next.moves === prev.moves && next.over === prev.over)) return [];
  const events: GameEvent[] = [];
  const safe = next.lastOpened.filter((c) => !next.mine[c]);
  if (next.moves > prev.moves && safe.length && next.lastOpened !== prev.lastOpened) events.push({ kind: 'cleared', cells: safe });
  if (next.moves > prev.moves && !next.lastOpened.length) {
    const changed = next.flag.findIndex((f, i) => f !== prev.flag[i]);
    if (changed >= 0 && next.flag[changed]) events.push({ kind: 'placed', cell: changed });
  }
  if (next.exploded !== null && prev.exploded === null) events.push({ kind: 'mistake', cell: next.exploded });
  if (next.over && !prev.over) events.push(next.outcome === 'won' ? { kind: 'solved' } : { kind: 'complete' });
  return events;
};

/** The line under the field. */
export function mineFieldStatus(state: MineFieldState, labels: SageLabels): string {
  const t = mineFieldWords(labels);
  if (state.outcome === 'won') return t.won;
  if (state.outcome === 'lost') return t.lost;
  if (!state.started) return t.start;
  return fmt(labels, t.left, { n: Math.max(0, mineFieldMinesLeft(state)) });
}

/** What a screen reader says for a cell. */
export function mineFieldCellName(state: MineFieldState, cell: number, labels: SageLabels): string {
  const t = mineFieldWords(labels);
  const where = { row: Math.floor(cell / state.cols) + 1, col: (cell % state.cols) + 1 };
  if (!state.open[cell]) return fmt(labels, state.flag[cell] ? t.flagged : state.over && state.mine[cell] ? t.mineCell : t.closed, where);
  if (state.mine[cell]) return fmt(labels, t.mineCell, where);
  return state.counts[cell] ? fmt(labels, t.openNumber, { ...where, n: state.counts[cell] }) : fmt(labels, t.openEmpty, where);
}

/** The colour of a number: each count gets its own, from the theme. */
export function mineFieldNumberColor(theme: SageTheme, n: number): string {
  const c = theme.colors;
  return [c.textMuted, c.primary, c.success, c.danger, c.primaryAlt, c.warning, c.text, c.text, c.text][n] ?? c.text;
}

/** Move a keyboard cursor by rows and columns, staying on the field. */
export function mineFieldStep(state: Pick<MineFieldState, 'rows' | 'cols'>, cell: number, dr: number, dc: number): number {
  const r = Math.min(state.rows - 1, Math.max(0, Math.floor(cell / state.cols) + dr));
  const c = Math.min(state.cols - 1, Math.max(0, (cell % state.cols) + dc));
  return r * state.cols + c;
}

/** Order of each cell in the latest opening (for a ripple), or -1. */
export function mineFieldRipple(state: MineFieldState): Map<number, number> {
  const out = new Map<number, number>();
  state.lastOpened.forEach((cell, i) => out.set(cell, i));
  return out;
}
