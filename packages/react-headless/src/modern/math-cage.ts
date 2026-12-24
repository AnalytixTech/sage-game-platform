/** Math Cage: how to play, events and the status line, for the web and React Native views. */
import { MATH_CAGE_GAME_ID, MathCageCage, MathCageState } from '@sagegames/game-math-cage';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import type { SageTheme } from '../theme';

export const mathCageGuide: GameGuide = {
  goal: 'Fill the grid so every row and column holds each number once, and every cage reaches its target.',
  steps: [
    { title: 'Rows and columns', text: 'On a 4 by 4 grid use the numbers 1 to 4, on 5 by 5 use 1 to 5, and so on. Each number appears once in every row and once in every column.' },
    { title: 'Cages', text: 'Coloured cages group the cells. The tag in a cage gives a target and a sign: the cage’s numbers must reach the target that way. A one-cell cage just tells you its number.' },
    { title: 'The signs', text: '+ adds all the numbers and × multiplies them. − and ÷ work on two cells: the larger number take away, or divided by, the smaller one.' },
    { title: 'Notes', text: 'Switch on Notes to pencil in the numbers a cell might hold. A right number clears that note from the rest of its row and column.' },
    { title: 'Your first game', text: 'Start with the one-cell cages, then two-cell cages with few ways to make their target, like 2÷ or 3−. Wrong numbers show in red and cost points.' },
  ],
  switches: {
    'showOps=false': { title: 'Hidden signs', text: 'In this game the cages show only their targets. Work out whether each one adds, takes away, multiplies or divides. There is still just one answer.' },
  },
};

/** Math Cage's own words (a language pack can replace them through labels.gameText). */
export const mathCageText = {
  board: 'Math Cage grid, {size} by {size}',
  cell: 'Row {row}, column {col}',
  empty: 'empty',
  wrongMark: 'wrong',
  notesList: 'notes {notes}',
  cage: 'cage of {cells}: {target}',
  cageSign: 'cage of {cells}: {target} by {op}',
  oneCell: 'one cell',
  cells: '{n, plural, one {# cell} other {# cells}}',
  add: 'adding',
  subtract: 'taking away',
  multiply: 'multiplying',
  divide: 'dividing',
  left: '{n, plural, one {# cell} other {# cells}} to fill',
  wrongHere: 'That number doesn’t belong there',
  solved: 'Solved!',
  keys: 'Arrows move, numbers fill, N toggles notes, Backspace erases',
};

export const mathCageWords = (labels: SageLabels) => gameText(labels, MATH_CAGE_GAME_ID, mathCageText);

const SIGN: Record<MathCageCage['op'], string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '=': '', '?': '' };

/** A cage's tag: its target and sign, like "12×" ("12" with signs hidden). */
export function mathCageLabel(cage: Pick<MathCageCage, 'op' | 'target'>): string {
  return `${cage.target}${SIGN[cage.op]}`;
}

/** The cell that carries a cage's tag: its top-most, then left-most cell. */
export const mathCageAnchor = (cage: Pick<MathCageCage, 'cells'>) => Math.min(...cage.cells);

/** Which sides of a cell are cage walls (the grid's edge counts as a wall). */
export function mathCageWalls(state: Pick<MathCageState, 'size' | 'cageOf'>, cell: number): { top: boolean; right: boolean; bottom: boolean; left: boolean } {
  const n = state.size;
  const r = Math.floor(cell / n);
  const c = cell % n;
  const k = state.cageOf[cell];
  return {
    top: r === 0 || state.cageOf[cell - n] !== k,
    bottom: r === n - 1 || state.cageOf[cell + n] !== k,
    left: c === 0 || state.cageOf[cell - 1] !== k,
    right: c === n - 1 || state.cageOf[cell + 1] !== k,
  };
}

/** A colour index (0..3) for each cage, so cages that touch differ. */
export function mathCageColors(state: Pick<MathCageState, 'size' | 'cages' | 'cageOf'>): number[] {
  const n = state.size;
  const colors = Array<number>(state.cages.length).fill(-1);
  state.cages.forEach((cage, k) => {
    const used = new Set<number>();
    for (const cell of cage.cells) {
      const r = Math.floor(cell / n);
      const c = cell % n;
      for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const other = state.cageOf[rr * n + cc];
        if (other !== k && colors[other] >= 0) used.add(colors[other]);
      }
    }
    let pick = 0;
    while (used.has(pick) && pick < 3) pick++;
    colors[k] = pick;
  });
  return colors;
}

/** The tint behind a cage, from the theme. */
export function mathCageTint(theme: SageTheme, accent: string, index: number): string {
  const c = theme.colors;
  return [accent, c.success, c.warning, c.primaryAlt][index % 4];
}

/** Cells in the same row or column as `cell` (itself included). */
export function mathCageLines(size: number, cell: number): number[][] {
  const r = Math.floor(cell / size);
  const c = cell % size;
  return [Array.from({ length: size }, (_, k) => r * size + k), Array.from({ length: size }, (_, k) => k * size + c)];
}

/** Every cell of the group is filled and none is wrong. */
const groupDone = (s: Pick<MathCageState, 'values' | 'wrong'>, cells: readonly number[]) => cells.every((i) => s.values[i] !== 0 && !s.wrong[i]);

/** A number placed, a wrong number, a hint, a cage, row or column finished, and the solve. */
export const mathCageEvents: EventDetector<MathCageState> = (prev, next) => {
  const cell = next.lastCell;
  if (prev === next || cell < 0 || (next.values[cell] === prev.values[cell] && next.completed === prev.completed)) return [];
  const events: GameEvent[] = [];
  if (next.values[cell]) {
    if (next.hintsUsed > prev.hintsUsed) events.push({ kind: 'hint', cell });
    else if (next.wrong[cell]) events.push({ kind: 'mistake', cell });
    else events.push({ kind: 'placed', cell });
  }
  for (const group of [next.cages[next.cageOf[cell]].cells, ...mathCageLines(next.size, cell)]) {
    if (group.length > 1 && groupDone(next, group) && !groupDone(prev, group)) events.push({ kind: 'unitComplete', cells: group.slice() });
  }
  if (next.completed && !prev.completed) events.push({ kind: 'solved' });
  return events;
};

/** The line under the grid. */
export function mathCageStatus(state: MathCageState, labels: SageLabels): string {
  const t = mathCageWords(labels);
  if (state.completed) return t.solved;
  if (state.lastCell >= 0 && state.wrong[state.lastCell]) return t.wrongHere;
  const left = state.values.filter((v, i) => !v || state.wrong[i]).length;
  return fmt(labels, t.left, { n: left });
}

/** How a screen reader names a cage. */
export function mathCageCageName(cage: MathCageCage, labels: SageLabels): string {
  const t = mathCageWords(labels);
  const cells = cage.cells.length === 1 ? t.oneCell : fmt(labels, t.cells, { n: cage.cells.length });
  const op = { '+': t.add, '-': t.subtract, '*': t.multiply, '/': t.divide }[cage.op as '+'];
  return op ? fmt(labels, t.cageSign, { cells, target: cage.target, op }) : fmt(labels, t.cage, { cells, target: cage.target });
}

/** What a screen reader says for a cell: where, what it holds, and its cage. */
export function mathCageCellName(state: MathCageState, cell: number, labels: SageLabels): string {
  const t = mathCageWords(labels);
  const parts = [fmt(labels, t.cell, { row: Math.floor(cell / state.size) + 1, col: (cell % state.size) + 1 })];
  const v = state.values[cell];
  if (v) parts.push(state.wrong[cell] ? `${v}, ${t.wrongMark}` : String(v));
  else {
    const notes = mathCageNotes(state.notes[cell], state.size);
    parts.push(notes.length ? fmt(labels, t.notesList, { notes: notes.join(' ') }) : t.empty);
  }
  parts.push(mathCageCageName(state.cages[state.cageOf[cell]], labels));
  return parts.join(', ');
}

/** The pencil marks in a note mask, in order. */
export function mathCageNotes(mask: number, size: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= size; d++) if (mask & (1 << d)) out.push(d);
  return out;
}

/** Move a keyboard cursor by rows and columns, staying on the grid. */
export function mathCageStep(size: number, cell: number, dr: number, dc: number): number {
  const r = Math.min(size - 1, Math.max(0, Math.floor(cell / size) + dr));
  const c = Math.min(size - 1, Math.max(0, (cell % size) + dc));
  return r * size + c;
}

/** How many of each number are still to place (right entries only count as placed). */
export function mathCageRemaining(state: Pick<MathCageState, 'size' | 'values' | 'wrong'>): number[] {
  const out = Array<number>(state.size + 1).fill(state.size);
  state.values.forEach((v, i) => {
    if (v && !state.wrong[i]) out[v]--;
  });
  return out;
}
