/** Peg Solitaire: how to play, events, the status line, the board layout and playback, for the web and React Native views. */
import { PEG_SIZE, PEG_SOLITAIRE_GAME_ID, PegBoard, pegCount, pegHoles, pegLegalJumps, PegSolitaireState } from '@sagegames/game-peg-solitaire';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, type FrameBuilder } from '../playback';

export const pegSolitaireGuide: GameGuide = {
  goal: 'Jump pegs over each other until only one is left.',
  steps: [
    { title: 'Jumping', text: 'A peg can jump over a peg next to it, in a straight line along a row or column, into an empty hole just beyond. The peg it jumps over comes off the board.' },
    { title: 'Making a move', text: 'Tap a peg, then the empty hole it should land in. On a keyboard, move with the arrow keys and press Enter or Space to pick and land.' },
    { title: 'Plan ahead', text: 'Clear the far ends of the arms early: a peg stranded alone in a corner can never be taken. Work in blocks of three and keep pegs together.' },
    { title: 'Help', text: 'Hint shows a jump that still leads to a finish, or tells you how many jumps to undo. Undo takes back a jump. Each costs a few points.' },
    { title: 'Your first game', text: 'Easy puzzles start with about nine pegs, medium with about eighteen, and hard with the whole board. Every puzzle can be finished.' },
  ],
  ruleKey: 'board',
  ruleSets: {
    english: { title: 'English cross', text: 'The classic 33-hole cross: four arms of six holes round a 3 × 3 middle.' },
    european: { title: 'European board', text: 'The 37-hole board: the cross with an extra hole filling each inner corner, which gives more room to manoeuvre but different endings.' },
  },
  switches: {
    'onMark=true': { title: 'Finish on the mark', text: 'The last peg must stop on the ringed hole: the centre on easy and medium, and on the English full board. One peg anywhere else does not count, so undo and try again.' },
    'onMark=false': { title: 'Finish anywhere', text: 'Any single peg left wins, wherever it stands.' },
  },
};

/** The game's own words; a language pack can replace any of them (labels.gameText). */
export const pegSolitaireText = {
  pickPeg: 'Tap a peg that can jump.',
  pickHole: 'Now tap the hole to jump into.',
  goalMark: 'Leave one peg, on the ringed hole.',
  hintJump: 'Hint: jump the glowing peg into the glowing hole.',
  hintUndo: 'No way on that I can see from here: undo {n, plural, one {# jump} other {# jumps}} to get back on track.',
  hintUndoOne: 'No way on that I can see from here: undo the last jump.',
  hintLost: 'This position can no longer be finished: undo {n, plural, one {# jump} other {# jumps}}.',
  hintLostOne: 'This position can no longer be finished: undo the last jump.',
  stuck: 'No jumps left with {n, plural, one {# peg} other {# pegs}}. Undo, or end the game.',
  offMark: 'One peg left, but not on the ring. Undo to try again, or end the game.',
  solved: 'Solved: one peg left!',
  ended: 'Game over with {n, plural, one {# peg} other {# pegs}} left.',
  pegsLeft: 'Pegs left',
  undo: 'Undo',
  end: 'End game',
  board: 'Peg solitaire board',
  hole: 'Row {row}, column {col}',
  mark: 'the ringed hole',
  english: 'English cross',
  european: 'European board',
};

export type PegSolitaireText = typeof pegSolitaireText;

export const pegSolitaireWords = (labels: Pick<SageLabels, 'gameText'>) => gameText(labels, PEG_SOLITAIRE_GAME_ID, pegSolitaireText);

/** The board's holes as points: where each sits (0 to 1 across and down) and the grid lines between them. */
export interface PegLayout {
  /** Grid cell of each point. */
  holes: readonly number[];
  layout: ReadonlyArray<readonly [number, number]>;
  lines: ReadonlyArray<readonly [number, number]>;
  /** Point of each grid cell, or -1 off the board. */
  pointOf: readonly number[];
}

const LAYOUTS = new Map<PegBoard, PegLayout>();

export function pegLayout(board: PegBoard): PegLayout {
  const cached = LAYOUTS.get(board);
  if (cached) return cached;
  const holes = pegHoles(board);
  const pointOf = Array.from({ length: PEG_SIZE * PEG_SIZE }, (_, i) => holes.indexOf(i));
  const layout = holes.map((h) => [(h % PEG_SIZE) / (PEG_SIZE - 1), Math.floor(h / PEG_SIZE) / (PEG_SIZE - 1)] as const);
  const lines: [number, number][] = [];
  holes.forEach((h, p) => {
    if (h % PEG_SIZE < PEG_SIZE - 1 && pointOf[h + 1] >= 0) lines.push([p, pointOf[h + 1]]);
    if (h + PEG_SIZE < PEG_SIZE * PEG_SIZE && pointOf[h + PEG_SIZE] >= 0) lines.push([p, pointOf[h + PEG_SIZE]]);
  });
  const out = { holes, layout, lines, pointOf };
  LAYOUTS.set(board, out);
  return out;
}

/** Every jump as a tap path of points [peg, hole], for usePointPick. */
export function pegPaths(state: Pick<PegSolitaireState, 'board' | 'cells'>): number[][] {
  const { pointOf } = pegLayout(state.board);
  return pegLegalJumps(state).map((j) => [pointOf[j.from], pointOf[j.to]]);
}

/** Pegs (1) and empty holes (0), one per point. */
export const pegPointCells = (state: Pick<PegSolitaireState, 'board' | 'cells'>) => pegLayout(state.board).holes.map((h) => (state.cells[h] === 1 ? 1 : 0));

/** A hole's name for screen readers. */
export function pegPointName(state: Pick<PegSolitaireState, 'board' | 'mark'>, point: number, words: PegSolitaireText, locale = 'en'): string {
  const cell = pegLayout(state.board).holes[point];
  const name = fmt(locale, words.hole, { row: Math.floor(cell / PEG_SIZE) + 1, col: (cell % PEG_SIZE) + 1 });
  return cell === state.mark ? `${name}, ${words.mark}` : name;
}

/** Points to ring: the mark, and a hinted jump. */
export function pegGlow(state: Pick<PegSolitaireState, 'board' | 'mark' | 'hint'>): Set<number> {
  const { pointOf } = pegLayout(state.board);
  const out = new Set<number>();
  if (state.mark !== null) out.add(pointOf[state.mark]);
  if (state.hint?.kind === 'jump') {
    out.add(pointOf[state.hint.from]);
    out.add(pointOf[state.hint.to]);
  }
  return out;
}

/** A jump takes a peg (cleared and scored); a hint, getting stuck, and the end of the game. */
export const pegSolitaireEvents: EventDetector<PegSolitaireState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.history.length === prev.history.length + 1) {
    const last = next.history[next.history.length - 1];
    events.push({ kind: 'cleared', cells: [last.over] }, { kind: 'scored', points: next.score - prev.score });
  }
  if (next.hint && next.hint !== prev.hint) events.push({ kind: 'hint', cell: next.hint.kind === 'jump' ? next.hint.from : -1 });
  if (next.stuck && !prev.stuck) events.push({ kind: 'badGuess' });
  if (next.completed && !prev.completed) events.push({ kind: 'solved' }, { kind: 'complete' });
  else if (next.ended && !prev.ended) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board; `picked` is true while a peg is picked up. */
export function pegSolitaireStatus(state: PegSolitaireState, picked: boolean, labels: Pick<SageLabels, 'gameText' | 'locale'>): string {
  const words = pegSolitaireWords(labels);
  const left = pegCount(state.cells);
  if (state.completed) return words.solved;
  if (state.ended) return fmt(labels, words.ended, { n: left });
  if (state.hint?.kind === 'undo') {
    const one = state.hint.count === 1;
    if (state.hint.lost) return one ? words.hintLostOne : fmt(labels, words.hintLost, { n: state.hint.count });
    return one ? words.hintUndoOne : fmt(labels, words.hintUndo, { n: state.hint.count });
  }
  if (state.stuck) return left === 1 ? words.offMark : fmt(labels, words.stuck, { n: left });
  if (state.hint?.kind === 'jump') return words.hintJump;
  if (picked) return words.pickHole;
  return state.mark !== null && state.history.length === 0 ? words.goalMark : words.pickPeg;
}

/** A jump plays as the peg sliding over (the jumped peg fading), then the board without it. Frames use points. */
export const pegSolitaireFrames: FrameBuilder<PegSolitaireState> = (prev, next) => {
  if (next.history.length !== prev.history.length + 1) return null;
  const { from, over, to } = next.history[next.history.length - 1];
  const { pointOf } = pegLayout(next.board);
  const cells = next.cells.slice();
  cells[over] = 1;
  return [
    { state: { ...next, cells }, ms: PLAYBACK_MS.step, by: 'you', slide: { from: pointOf[from], to: pointOf[to] }, doomed: [pointOf[over]] },
    { state: next, ms: 0, by: 'you' },
  ];
};
