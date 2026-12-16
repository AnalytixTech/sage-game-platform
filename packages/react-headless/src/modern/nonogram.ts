/** Nonogram: how to play, events and the status line, for the web and React Native views. */
import { BLANK, CROSS, FILL, lineClue, NONOGRAM_GAME_ID, NonogramMark, NonogramState, PATTERN_NAME } from '@sagegames/game-nonogram';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';

export const nonogramGuide: GameGuide = {
  goal: 'Fill in the right cells to reveal the hidden picture.',
  steps: [
    { title: 'Clues', text: 'The numbers beside a row, or above a column, are the lengths of its runs of filled cells, in order. “3 1” means three filled cells, a gap of at least one, then one more.' },
    { title: 'Filling', text: 'Tap a cell to fill it, or drag along a row or column to fill several. Tap a filled cell again to clear it.' },
    { title: 'Marking empty', text: 'Switch to Mark empty (or right-click) to put a dot in cells you know stay empty. Dots help you count the gaps.' },
    { title: 'Overlaps', text: 'In a row of 10, a run of 8 must cover the middle six cells wherever it sits. Start with long runs and full lines.' },
    { title: 'Your first game', text: 'A clue that adds up to the whole line (with its gaps) fits only one way: fill those lines first, then work across.' },
  ],
  switches: {
    'showMistakes=false': { title: 'Mistakes hidden', text: 'In this game wrong marks aren’t pointed out. The picture is only checked when it’s complete, and solving earns a quarter more.' },
  },
};

/** Nonogram's own words (a language pack can replace them through labels.gameText). */
export const nonogramText = {
  board: 'Nonogram grid, {rows} rows by {cols} columns',
  cell: 'Row {row}, column {col}',
  blank: 'blank',
  filled: 'filled',
  crossed: 'marked empty',
  corrected: 'set right after a mistake',
  rowClue: 'Row {n} clue: {clue}',
  colClue: 'Column {n} clue: {clue}',
  none: 'none',
  fillTool: 'Fill',
  crossTool: 'Mark empty',
  lines: '{done} of {total} lines done',
  start: 'Read the clues and start filling',
  wrongHere: 'That cell was wrong: set right',
  solvedPicture: 'Solved! It’s a {name}.',
  solved: 'Solved!',
  keys: 'Arrows move, Space fills, X marks empty',
};

export const nonogramWords = (labels: SageLabels) => gameText(labels, NONOGRAM_GAME_ID, nonogramText);

/** The cells of a row or a column. */
export function nonogramLine(state: Pick<NonogramState, 'rows' | 'cols'>, dir: 'row' | 'col', index: number): number[] {
  return dir === 'row' ? Array.from({ length: state.cols }, (_, c) => index * state.cols + c) : Array.from({ length: state.rows }, (_, r) => r * state.cols + index);
}

/** A line whose filled cells already match its clue. */
export function nonogramLineDone(state: Pick<NonogramState, 'rows' | 'cols' | 'marks' | 'rowClues' | 'colClues'>, dir: 'row' | 'col', index: number): boolean {
  const clue = dir === 'row' ? state.rowClues[index] : state.colClues[index];
  const got = lineClue(nonogramLine(state, dir, index).map((c) => state.marks[c] === FILL));
  return got.length === clue.length && got.every((n, i) => n === clue[i]);
}

/** How many rows and columns already match their clues. */
export function nonogramLinesDone(state: NonogramState): number {
  let n = 0;
  for (let r = 0; r < state.rows; r++) if (nonogramLineDone(state, 'row', r)) n++;
  for (let c = 0; c < state.cols; c++) if (nonogramLineDone(state, 'col', c)) n++;
  return n;
}

/** Cells filled, a mistake caught, a hint, a row or column finished, and the solve. */
export const nonogramEvents: EventDetector<NonogramState> = (prev, next) => {
  if (prev === next || next.lastCells === prev.lastCells || !next.lastCells.length) return [];
  const events: GameEvent[] = [];
  const first = next.lastCells[0];
  const caught = next.lastCells.find((c) => next.wrong[c] && !prev.wrong[c]);
  if (next.hintsUsed > prev.hintsUsed) events.push({ kind: 'hint', cell: first });
  else if (caught !== undefined) events.push({ kind: 'mistake', cell: caught });
  else if (next.marks[first] === FILL) events.push({ kind: 'placed', cell: first });
  if (!next.completed) {
    const seen = new Set<string>();
    for (const cell of next.lastCells) {
      for (const [dir, index] of [['row', Math.floor(cell / next.cols)], ['col', cell % next.cols]] as const) {
        const key = `${dir}${index}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const clue = dir === 'row' ? next.rowClues[index] : next.colClues[index];
        if (clue.length && nonogramLineDone(next, dir, index) && !nonogramLineDone(prev, dir, index)) events.push({ kind: 'unitComplete', cells: nonogramLine(next, dir, index) });
      }
    }
  }
  if (next.completed && !prev.completed) events.push({ kind: 'solved' });
  return events;
};

/** The line under the grid. */
export function nonogramStatus(state: NonogramState, labels: SageLabels): string {
  const t = nonogramWords(labels);
  if (state.completed) return state.picture && state.picture !== PATTERN_NAME ? fmt(labels, t.solvedPicture, { name: state.picture.toLowerCase() }) : t.solved;
  if (state.lastCells.some((c) => state.wrong[c])) return t.wrongHere;
  if (!state.moves && !state.hintsUsed) return t.start;
  return fmt(labels, t.lines, { done: nonogramLinesDone(state), total: state.rows + state.cols });
}

/** A clue as text: "3 1 2", or "0" for an empty line. */
export const nonogramClueText = (clue: readonly number[]) => (clue.length ? clue.join(' ') : '0');

/** What a screen reader says for a cell. */
export function nonogramCellName(state: NonogramState, cell: number, labels: SageLabels): string {
  const t = nonogramWords(labels);
  const where = fmt(labels, t.cell, { row: Math.floor(cell / state.cols) + 1, col: (cell % state.cols) + 1 });
  const m = state.marks[cell];
  const what = m === FILL ? t.filled : m === CROSS ? t.crossed : t.blank;
  return state.wrong[cell] ? `${where}, ${what}, ${t.corrected}` : `${where}, ${what}`;
}

/** What a screen reader says for a clue. */
export function nonogramClueName(state: NonogramState, dir: 'row' | 'col', index: number, labels: SageLabels): string {
  const t = nonogramWords(labels);
  const clue = dir === 'row' ? state.rowClues[index] : state.colClues[index];
  return fmt(labels, dir === 'row' ? t.rowClue : t.colClue, { n: index + 1, clue: clue.length ? clue.join(', ') : t.none });
}

/** The mark a stroke starting on a cell puts down with a tool: the tool's mark, or blank to clear it. */
export function nonogramStrokeMark(current: NonogramMark, tool: typeof FILL | typeof CROSS): NonogramMark {
  return current === tool ? BLANK : tool;
}

/** Cells of a stroke from one cell toward another, kept to the first cell's row or column. */
export function nonogramStrokeCells(state: Pick<NonogramState, 'cols'>, from: number, to: number): number[] {
  const r0 = Math.floor(from / state.cols);
  const c0 = from % state.cols;
  const r1 = Math.floor(to / state.cols);
  const c1 = to % state.cols;
  const out: number[] = [];
  if (Math.abs(c1 - c0) >= Math.abs(r1 - r0)) {
    const step = c1 >= c0 ? 1 : -1;
    for (let c = c0; c !== c1 + step; c += step) out.push(r0 * state.cols + c);
  } else {
    const step = r1 >= r0 ? 1 : -1;
    for (let r = r0; r !== r1 + step; r += step) out.push(r * state.cols + c0);
  }
  return out;
}

/** Move a keyboard cursor by rows and columns, staying on the grid. */
export function nonogramStep(state: Pick<NonogramState, 'rows' | 'cols'>, cell: number, dr: number, dc: number): number {
  const r = Math.min(state.rows - 1, Math.max(0, Math.floor(cell / state.cols) + dr));
  const c = Math.min(state.cols - 1, Math.max(0, (cell % state.cols) + dc));
  return r * state.cols + c;
}
