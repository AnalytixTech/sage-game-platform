/** Kakuro: how to play, events and the status line, for the web and React Native views. */
import { KAKURO_COMBOS, KAKURO_GAME_ID, KakuroState, maskDigits } from '@sagegames/game-kakuro';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';

export const kakuroGuide: GameGuide = {
  goal: 'Fill every white cell with a digit so each run adds up to its clue.',
  steps: [
    { title: 'Clues', text: 'A dark square holds clues. The number above its diagonal is the sum of the white run to its right; the number below is the sum of the run underneath.' },
    { title: 'Runs', text: 'Use the digits 1 to 9. A digit can’t appear twice in the same run, across or down.' },
    { title: 'Combinations', text: 'Some sums can only be made one way: 3 in two cells is always 1 and 2, and 17 in two cells is 8 and 9. Look for those first.' },
    { title: 'Notes', text: 'Switch on Notes to pencil in the digits a cell might hold. A right digit clears that note from the rest of its runs.' },
    { title: 'Your first game', text: 'Find a short run with a very small or very large sum, and see where it crosses another run. Wrong digits show in red and cost points.' },
  ],
  switches: {
    'showCombos=false': { title: 'No combination lists', text: 'In this game the sets of digits that make each run aren’t listed for you, and the pad doesn’t point out the digits that fit. Solving earns a quarter more.' },
  },
};

/** Kakuro's own words (a language pack can replace them through labels.gameText). */
export const kakuroText = {
  board: 'Kakuro grid, {rows} rows by {cols} columns',
  cell: 'Row {row}, column {col}',
  empty: 'empty',
  wrongMark: 'wrong',
  notesList: 'notes {notes}',
  acrossRun: 'across {sum} in {n}',
  downRun: 'down {sum} in {n}',
  clue: 'Clue square',
  dark: 'Dark square',
  across: 'Across',
  down: 'Down',
  combos: '{sum} in {n}',
  noCombos: 'No set of digits fits what is entered',
  left: '{n, plural, one {# cell} other {# cells}} to fill',
  wrongHere: 'That digit doesn’t belong there',
  solved: 'Solved!',
  keys: 'Arrows move, digits fill, N toggles notes, Backspace erases',
};

export const kakuroWords = (labels: SageLabels) => gameText(labels, KAKURO_GAME_ID, kakuroText);

/** The clues shown on each dark square: across and down sums (0 for none). */
export function kakuroClues(state: Pick<KakuroState, 'runs' | 'white'>): Array<{ across: number; down: number }> {
  const out = state.white.map(() => ({ across: 0, down: 0 }));
  for (const run of state.runs) out[run.clueCell][run.dir] = run.sum;
  return out;
}

/** Right digits already in a run (wrong ones don't count). */
const placedIn = (state: Pick<KakuroState, 'values' | 'wrong'>, cells: readonly number[]) => {
  let mask = 0;
  for (const c of cells) if (state.values[c] && !state.wrong[c]) mask |= 1 << state.values[c];
  return mask;
};

/** The sets of digits that can still make a run, given the right digits already in it. */
export function kakuroRunCombos(state: Pick<KakuroState, 'runs' | 'values' | 'wrong'>, run: number): number[][] {
  const { cells, sum } = state.runs[run];
  const have = placedIn(state, cells);
  return (KAKURO_COMBOS[cells.length]?.[sum] ?? []).filter((m) => (m & have) === have).map(maskDigits);
}

/** Digits that fit a cell: in a set for both its runs, and not already placed in them. */
export function kakuroCandidates(state: Pick<KakuroState, 'runs' | 'values' | 'wrong' | 'white' | 'acrossRun' | 'downRun'>, cell: number): number[] {
  if (!state.white[cell]) return [];
  let mask = 0x3fe;
  for (const k of [state.acrossRun[cell], state.downRun[cell]]) {
    if (k < 0) continue;
    const cells = state.runs[k].cells;
    const have = placedIn(state, cells.filter((c) => c !== cell));
    let union = 0;
    for (const m of KAKURO_COMBOS[cells.length]?.[state.runs[k].sum] ?? []) if ((m & have) === have) union |= m;
    mask &= union & ~have;
  }
  return maskDigits(mask);
}

/** Every cell of the run is filled and none is wrong. */
const runDone = (s: Pick<KakuroState, 'values' | 'wrong'>, cells: readonly number[]) => cells.every((i) => s.values[i] !== 0 && !s.wrong[i]);

/** A digit placed, a wrong digit, a hint, a run finished, and the solve. */
export const kakuroEvents: EventDetector<KakuroState> = (prev, next) => {
  const cell = next.lastCell;
  if (prev === next || cell < 0 || (next.values[cell] === prev.values[cell] && next.completed === prev.completed)) return [];
  const events: GameEvent[] = [];
  if (next.values[cell]) {
    if (next.hintsUsed > prev.hintsUsed) events.push({ kind: 'hint', cell });
    else if (next.wrong[cell]) events.push({ kind: 'mistake', cell });
    else events.push({ kind: 'placed', cell });
  }
  for (const k of [next.acrossRun[cell], next.downRun[cell]]) {
    if (k < 0) continue;
    const cells = next.runs[k].cells;
    if (runDone(next, cells) && !runDone(prev, cells)) events.push({ kind: 'unitComplete', cells: cells.slice() });
  }
  if (next.completed && !prev.completed) events.push({ kind: 'solved' });
  return events;
};

/** The line under the grid. */
export function kakuroStatus(state: KakuroState, labels: SageLabels): string {
  const t = kakuroWords(labels);
  if (state.completed) return t.solved;
  if (state.lastCell >= 0 && state.wrong[state.lastCell]) return t.wrongHere;
  const left = state.white.filter((w, i) => w && (!state.values[i] || state.wrong[i])).length;
  return fmt(labels, t.left, { n: left });
}

/** The pencil marks in a note mask, in order. */
export const kakuroNotes = (mask: number): number[] => maskDigits(mask);

/** What a screen reader says for a cell. */
export function kakuroCellName(state: KakuroState, cell: number, labels: SageLabels): string {
  const t = kakuroWords(labels);
  const where = fmt(labels, t.cell, { row: Math.floor(cell / state.cols) + 1, col: (cell % state.cols) + 1 });
  if (!state.white[cell]) {
    const clue = kakuroClues(state)[cell];
    const parts = [where, clue.across || clue.down ? t.clue : t.dark];
    if (clue.across) parts.push(`${t.across} ${clue.across}`);
    if (clue.down) parts.push(`${t.down} ${clue.down}`);
    return parts.join(', ');
  }
  const parts = [where];
  const v = state.values[cell];
  if (v) parts.push(state.wrong[cell] ? `${v}, ${t.wrongMark}` : String(v));
  else {
    const notes = kakuroNotes(state.notes[cell]);
    parts.push(notes.length ? fmt(labels, t.notesList, { notes: notes.join(' ') }) : t.empty);
  }
  const a = state.runs[state.acrossRun[cell]];
  const d = state.runs[state.downRun[cell]];
  if (a) parts.push(fmt(labels, t.acrossRun, { sum: a.sum, n: a.cells.length }));
  if (d) parts.push(fmt(labels, t.downRun, { sum: d.sum, n: d.cells.length }));
  return parts.join(', ');
}

/** Move a cursor to the next white cell in a direction, staying put when there is none. */
export function kakuroStep(state: Pick<KakuroState, 'rows' | 'cols' | 'white'>, cell: number, dr: number, dc: number): number {
  let r = Math.floor(cell / state.cols) + dr;
  let c = (cell % state.cols) + dc;
  while (r >= 0 && c >= 0 && r < state.rows && c < state.cols) {
    if (state.white[r * state.cols + c]) return r * state.cols + c;
    r += dr;
    c += dc;
  }
  return cell;
}

/** The first white cell (where the cursor starts). */
export const kakuroFirstCell = (state: Pick<KakuroState, 'white'>) => Math.max(0, state.white.indexOf(true));
