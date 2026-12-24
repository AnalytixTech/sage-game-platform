/** Dots and Boxes: how to play, events, the status line and move playback, for the web and React Native views. */
import { DOTS_BOXES_GAME_ID, dotsBoxesCount, DotsBoxesCell, DotsBoxesState, dotsGeometry } from '@sagegames/game-dots-boxes';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const dotsBoxesGuide: GameGuide = {
  goal: 'Claim more boxes than the computer by drawing the last side of each one.',
  steps: [
    { title: 'The grid', text: 'The board is a square of dots. You and the computer take turns drawing one line between two dots next to each other. You go first.' },
    { title: 'Closing a box', text: 'Draw the fourth side of a box and it is yours. Then you must draw another line; one line can close two boxes at once.' },
    { title: 'The end', text: 'When every line is drawn, the player with more boxes wins.' },
    { title: 'Chains', text: 'Late in the game the boxes form chains: draw a line in one and the other player can take the whole chain. Leave the third side of a box alone as long as you can.' },
    { title: 'Your first game', text: 'Count the lines that are still safe. Whoever runs out of safe lines first has to hand over a chain, so try to leave an even number for your opponent.' },
  ],
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const DOTS_BOXES_TEXT = {
  yourTurn: 'Your turn: draw a line between two dots',
  again: 'You closed {n, plural, one {a box} other {# boxes}}: draw again',
  took: '{cpu} took {n, plural, one {a box} other {# boxes}}. Your turn',
  replied: '{cpu} drew a line. Your turn',
  level: 'Level',
  a11yLine: 'Line from {from} to {to}',
  a11yYours: 'drawn by you',
  a11yTheirs: 'drawn by the computer',
  a11yOpen: 'not drawn',
  a11yBox: 'Box {name}, {who}',
  a11yBoxYours: 'yours',
  a11yBoxTheirs: 'the computer’s',
  a11yBoard: 'Dots and Boxes grid',
};

export const dotsBoxesText = (labels: SageLabels) => gameText(labels, DOTS_BOXES_GAME_ID, DOTS_BOXES_TEXT);

/** A dot's name: columns a, b, c… from the left, rows 1, 2, 3… from the top ("b3"). */
export const dotsDotName = (r: number, c: number) => `${'abcdefgh'[c]}${r + 1}`;

/** A line's two dots, by name. */
export function dotsLineEnds(size: number, line: number): { from: string; to: string } {
  const [[r1, c1], [r2, c2]] = dotsGeometry(size).ends(line);
  return { from: dotsDotName(r1, c1), to: dotsDotName(r2, c2) };
}

/** Where the middle of each line sits, from 0 to 1 across and down (for the keyboard cursor). */
export function dotsLayout(size: number): ReadonlyArray<readonly [number, number]> {
  const g = dotsGeometry(size);
  return Array.from({ length: g.lineCount }, (_, l) => {
    const [[r1, c1], [r2, c2]] = g.ends(l);
    return [(c1 + c2) / 2 / size, (r1 + r2) / 2 / size] as const;
  });
}

/** Boxes you closed, boxes the computer closed, and the end of the game. */
export const dotsBoxesEvents: EventDetector<DotsBoxesState> = (prev, next) => {
  const events: GameEvent[] = [];
  const fresh = next.plies > prev.plies ? next.lastMoves.slice(prev.plies) : [];
  const mine = fresh.filter((m) => m.by === 'you').reduce((s, m) => s + m.boxes.length, 0);
  const theirs = fresh.filter((m) => m.by === 'cpu').reduce((s, m) => s + m.boxes.length, 0);
  if (mine) events.push({ kind: 'scored', points: mine });
  if (theirs) events.push({ kind: 'pointsLost', points: theirs });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now (null once the game is over). */
export function dotsBoxesStatus(state: DotsBoxesState, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = dotsBoxesText(labels);
  const moves = state.lastMoves;
  const last = moves[moves.length - 1];
  if (!last) return text.yourTurn;
  if (last.by === 'you') return last.boxes.length ? fmt(labels, text.again, { n: last.boxes.length }) : text.yourTurn;
  // The computer's last turn: the run of its lines at the end.
  let taken = 0;
  for (let i = moves.length - 1; i >= 0 && moves[i].by === 'cpu'; i--) taken += moves[i].boxes.length;
  return taken ? fmt(labels, text.took, { cpu: labels.computer, n: taken }) : fmt(labels, text.replied, { cpu: labels.computer });
}

/** Boxes claimed now: [yours, the computer's]. */
export const dotsBoxesScore = (state: Pick<DotsBoxesState, 'boxes'>) => dotsBoxesCount(state.boxes);

/** A quick step for each box taken in a run, so a long chain doesn't drag. */
const CHAIN_MS = 220;

/** Each line drawn, your lines first, then the computer's after a short pause. */
export function dotsBoxesFrames(prev: DotsBoxesState, next: DotsBoxesState): PlaybackFrame<DotsBoxesState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || next.lastMoves.length !== next.plies || prev.lastMoves.length !== prev.plies) return null;
  const fresh = next.lastMoves.slice(prev.plies);
  let lines = prev.lines.slice() as DotsBoxesCell[];
  let boxes = prev.boxes.slice() as DotsBoxesCell[];
  const frames: PlaybackFrame<DotsBoxesState>[] = fresh.map((m, i) => {
    const side = (m.by === 'you' ? 1 : -1) as DotsBoxesCell;
    lines = lines.slice() as DotsBoxesCell[];
    lines[m.line] = side;
    boxes = boxes.slice() as DotsBoxesCell[];
    for (const b of m.boxes) boxes[b] = side;
    const done = fresh.slice(0, i + 1);
    const pause = fresh[i + 1] && fresh[i + 1].by !== m.by ? PLAYBACK_MS.reply : 0;
    return {
      state: { ...prev, over: false, outcome: undefined, lines, boxes, plies: prev.plies + i + 1, moves: prev.moves + done.filter((d) => d.by === 'you').length, lastMoves: [...prev.lastMoves, ...done] },
      ms: (m.boxes.length ? CHAIN_MS : PLAYBACK_MS.note) + pause,
      by: m.by,
    };
  });
  if (lines.some((c, i) => c !== next.lines[i])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}
