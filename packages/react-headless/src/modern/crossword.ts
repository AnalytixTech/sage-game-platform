/** Crossword: how to play, events, frames and the status line, for the web and React Native views. */
import { useState } from 'react';
import { CROSSWORD_GAME_ID, crosswordClueAt, CrosswordDir, CrosswordScope, CrosswordState } from '@sagegames/game-crossword';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const crosswordGuide: GameGuide = {
  goal: 'Fill every white square with the right letter.',
  steps: [
    { title: 'Clues', text: 'Each numbered run of white squares, across or down, is the answer to a clue. Answers cross, so one letter can help with two words.' },
    { title: 'Typing', text: 'Tap a square and type. Tap the same square again, or press Space, to switch between across and down. The clue for the word you are in shows above the grid.' },
    { title: 'Moving', text: 'Arrow keys move between squares; Tab or the arrows beside the clue jump to the next or the previous clue.' },
    { title: 'Check and Reveal', text: 'Check marks the wrong letters in a square, a word or the whole grid. Reveal fills in the right letters, but they earn no points.' },
    { title: 'Sizes', text: 'Easy is a 5 by 5 grid, Medium 7 by 7 and Hard 9 by 9. Every grid is new, and the daily grid is the same for everyone.' },
    { title: 'Your first grid', text: 'Start with the short answers you are sure of, then use their letters to crack the longer ones.' },
  ],
  switches: {
    'showMistakes=true': { title: 'Show mistakes', text: 'In this game a wrong letter is marked as soon as you type it.' },
  },
};

/** Crossword's own words (a language pack may replace them through labels.gameText). */
export const CROSSWORD_TEXT = {
  across: 'Across',
  down: 'Down',
  clueLine: '{n} {dir}: {clue}',
  left: '{n, plural, one {# square} other {# squares}} to fill.',
  full: 'The grid is full, but some letters aren’t right yet.',
  checkedAllRight: 'Every letter you checked is right.',
  checkedWrong: '{n} wrong letters marked.',
  checkedOneWrong: '1 wrong letter marked.',
  revealed: 'Revealed {n, plural, one {# square} other {# squares}}.',
  revealedOne: 'Revealed a square.',
  mistake: 'That letter isn’t right.',
  solved: 'Solved! Every square is right.',
  check: 'Check',
  reveal: 'Reveal',
  square: 'Square',
  word: 'Word',
  grid: 'Grid',
  squaresLeft: 'To fill',
  checks: 'Checks',
  revealedStat: 'Revealed',
  prevClue: 'Previous clue',
  nextClue: 'Next clue',
  erase: 'Erase',
  a11yGrid: 'Crossword, {size} by {size}',
  a11yBlack: 'Row {row}, column {col}: black square',
  a11ySquare: 'Row {row}, column {col}{number}: {content}',
  a11yNumber: ', clue {n}',
  a11yEmpty: 'empty',
  a11yWrong: 'marked wrong',
  a11yRevealed: 'revealed',
  a11yLetter: 'Type {letter}',
  a11yScope: '{action} this {scope}',
  keys: 'Type letters; arrows move; Space switches direction; Tab goes to the next clue.',
};

export type CrosswordText = typeof CROSSWORD_TEXT;

export function crosswordText(labels: SageLabels): CrosswordText {
  return gameText(labels, CROSSWORD_GAME_ID, CROSSWORD_TEXT);
}

/** White squares still empty. */
export function crosswordLeft(state: Pick<CrosswordState, 'black' | 'entries'>): number {
  return state.black.reduce((n, b, i) => n + (!b && !state.entries[i] ? 1 : 0), 0);
}

/** Letters typed and marks, checks, reveals and the solved grid. */
export const crosswordEvents: EventDetector<CrosswordState> = (prev, next) => {
  if (prev === next || (next.moves === prev.moves && next.over === prev.over)) return [];
  const events: GameEvent[] = [];
  const last = next.last;
  if (next.moves > prev.moves && last) {
    if (last.kind === 'enter') {
      events.push({ kind: 'placed', cell: last.cell });
      if (next.wrong[last.cell] && !prev.wrong[last.cell]) events.push({ kind: 'mistake', cell: last.cell });
      else if (next.showMistakes && !next.over) {
        // With mistakes shown as you type, a word whose squares are all filled and unmarked is right.
        for (const clue of next.clues) {
          if (!clue.cells.includes(last.cell)) continue;
          if (clue.cells.every((c) => next.entries[c] && !next.wrong[c])) events.push({ kind: 'cleared', cells: clue.cells.slice() });
        }
      }
    }
    if (last.kind === 'check') events.push(last.wrong ? { kind: 'badGuess' } : { kind: 'goodGuess' });
    if (last.kind === 'reveal') for (const cell of last.cells) events.push({ kind: 'hint', cell });
  }
  if (next.over && !prev.over) events.push({ kind: 'solved' }, { kind: 'complete' });
  return events;
};

/** A revealed word or grid fills in one square at a time. */
export function crosswordFrames(prev: CrosswordState, next: CrosswordState): PlaybackFrame<CrosswordState>[] | null {
  const last = next.last;
  if (!last || last.kind !== 'reveal' || last.cells.length < 2 || next.moves !== prev.moves + 1 || prev.entries.length !== next.entries.length) return null;
  const frames: PlaybackFrame<CrosswordState>[] = [];
  const entries = prev.entries.slice();
  const revealed = prev.revealed.slice();
  const wrong = prev.wrong.slice();
  const each = Math.max(40, Math.min(PLAYBACK_MS.note / 3, 1600 / last.cells.length));
  for (const cell of last.cells) {
    entries[cell] = next.entries[cell];
    revealed[cell] = true;
    wrong[cell] = false;
    frames.push({ state: { ...next, entries: entries.slice(), revealed: revealed.slice(), wrong: wrong.slice(), over: false }, ms: each, by: 'you' });
  }
  frames.push({ state: next, ms: 0, by: 'you' });
  return frames;
}

/** The line under the grid: what just happened, or how much is left. */
export function crosswordStatus(state: CrosswordState, labels: SageLabels): string {
  const text = crosswordText(labels);
  if (state.over) return text.solved;
  const last = state.last;
  if (last?.kind === 'check') {
    if (!last.wrong) return text.checkedAllRight;
    return last.wrong === 1 ? text.checkedOneWrong : fmt(labels, text.checkedWrong, { n: last.wrong });
  }
  if (last?.kind === 'reveal') return last.cells.length === 1 ? text.revealedOne : fmt(labels, text.revealed, { n: last.cells.length });
  if (last?.kind === 'enter' && state.wrong[last.cell]) return text.mistake;
  const left = crosswordLeft(state);
  return left ? fmt(labels, text.left, { n: left }) : text.full;
}

/** "3 Across: Woods" for the clue at `index`. */
export function crosswordClueLine(state: CrosswordState, index: number, labels: SageLabels): string {
  const clue = state.clues[index];
  if (!clue) return '';
  const text = crosswordText(labels);
  return fmt(labels, text.clueLine, { n: clue.number, dir: clue.dir === 'across' ? text.across : text.down, clue: clue.clue });
}

/** What a screen reader says for a square. */
export function crosswordCellName(state: CrosswordState, cell: number, labels: SageLabels): string {
  const text = crosswordText(labels);
  const where = { row: Math.floor(cell / state.size) + 1, col: (cell % state.size) + 1 };
  if (state.black[cell]) return fmt(labels, text.a11yBlack, where);
  const entry = state.entries[cell];
  let content = entry ? entry.toUpperCase() : text.a11yEmpty;
  if (entry && state.wrong[cell]) content += `, ${text.a11yWrong}`;
  if (state.revealed[cell]) content += `, ${text.a11yRevealed}`;
  const number = state.numbers[cell] ? fmt(labels, text.a11yNumber, { n: state.numbers[cell] }) : '';
  return fmt(labels, text.a11ySquare, { ...where, number, content });
}

/** The next white square from `cell` going `dr` rows and `dc` columns, jumping black squares; `cell` itself if none. */
export function crosswordStep(state: Pick<CrosswordState, 'size' | 'black'>, cell: number, dr: number, dc: number): number {
  const n = state.size;
  let r = Math.floor(cell / n) + dr;
  let c = (cell % n) + dc;
  while (r >= 0 && c >= 0 && r < n && c < n) {
    if (!state.black[r * n + c]) return r * n + c;
    r += dr;
    c += dc;
  }
  return cell;
}

/** Where the cursor goes after typing in `cell` of clue `index`: the next square of the word that can take a letter. */
export function crosswordAfterTyping(state: Pick<CrosswordState, 'clues' | 'entries' | 'revealed'>, index: number, cell: number): number {
  const cells = state.clues[index]?.cells;
  if (!cells) return cell;
  const ahead = cells.slice(cells.indexOf(cell) + 1).filter((c) => !state.revealed[c]);
  return ahead.find((c) => !state.entries[c]) ?? ahead[0] ?? cell;
}

/** The square before `cell` in clue `index` that can be changed, or `cell` at the start of the word. */
export function crosswordBackCell(state: Pick<CrosswordState, 'clues' | 'revealed'>, index: number, cell: number): number {
  const cells = state.clues[index]?.cells;
  if (!cells) return cell;
  for (let i = cells.indexOf(cell) - 1; i >= 0; i--) if (!state.revealed[cells[i]]) return cells[i];
  return cell;
}

/** The clue `delta` places on from `index`, wrapping round (across clues, then down clues). */
export function crosswordNextClue(state: Pick<CrosswordState, 'clues'>, index: number, delta: number): number {
  const n = state.clues.length;
  return n ? (((index + delta) % n) + n) % n : 0;
}

/** The square of a clue to start typing in: its first empty square, or its first square. */
export function crosswordClueStart(state: Pick<CrosswordState, 'clues' | 'entries'>, index: number): number {
  const cells = state.clues[index]?.cells ?? [];
  return cells.find((c) => !state.entries[c]) ?? cells[0] ?? 0;
}

/**
 * The cursor shared by the web and React Native views: the selected square, the direction, and
 * what typing, erasing, moving and the help buttons do from there.
 */
export function useCrosswordCursor(state: CrosswordState, dispatch: (type: string, payload?: unknown) => void, active: boolean) {
  const [cursor, setCursor] = useState<{ cell: number; dir: CrosswordDir }>(() => ({ cell: crosswordClueStart(state, 0), dir: 'across' }));
  // A new grid (or a square that is no longer white) puts the cursor back on the first clue.
  const valid = cursor.cell < state.black.length && !state.black[cursor.cell];
  const cell = valid ? cursor.cell : crosswordClueStart(state, 0);
  const clue = crosswordClueAt(state, cell, cursor.dir);
  const dir: CrosswordDir = clue >= 0 ? state.clues[clue].dir : cursor.dir;
  const word = new Set(clue >= 0 ? state.clues[clue].cells : []);

  const go = (next: number, nextDir: CrosswordDir = dir) => setCursor({ cell: next, dir: nextDir });
  const select = (target: number) => {
    if (state.black[target]) return;
    if (target === cell) go(target, dir === 'across' ? 'down' : 'across');
    else go(target, dir);
  };
  const toggle = () => go(cell, dir === 'across' ? 'down' : 'across');
  const type = (letter: string) => {
    if (!active || state.revealed[cell]) return;
    dispatch('ENTER', { cell, letter });
    const after = { ...state, entries: state.entries.map((e, i) => (i === cell ? letter : e)) };
    go(crosswordAfterTyping(after, clue, cell));
  };
  const back = () => {
    if (!active) return;
    if (state.entries[cell] && !state.revealed[cell]) {
      dispatch('ERASE', { cell });
      return;
    }
    const prev = crosswordBackCell(state, clue, cell);
    if (prev !== cell && state.entries[prev]) dispatch('ERASE', { cell: prev });
    go(prev);
  };
  const move = (dr: number, dc: number) => {
    const axis: CrosswordDir = dc !== 0 ? 'across' : 'down';
    // The first arrow across a word turns the cursor that way, as on paper.
    if (axis !== dir && crosswordClueAt(state, cell, axis) >= 0 && state.clues[crosswordClueAt(state, cell, axis)].dir === axis) {
      go(cell, axis);
      return;
    }
    go(crosswordStep(state, cell, dr, dc), axis);
  };
  const jump = (delta: number) => {
    const next = crosswordNextClue(state, Math.max(0, clue), delta);
    go(crosswordClueStart(state, next), state.clues[next]?.dir ?? 'across');
  };
  const pickClue = (index: number) => go(crosswordClueStart(state, index), state.clues[index]?.dir ?? 'across');
  const help = (type: 'CHECK' | 'REVEAL', scope: CrosswordScope) => {
    if (active) dispatch(type, { scope, cell, dir });
  };
  return { cell, dir, clue, word, select, toggle, type, back, move, jump, pickClue, help };
}
