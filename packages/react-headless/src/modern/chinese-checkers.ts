/** Chinese Checkers: how to play, events, the status line and move playback, for the web and React Native views. */
import { CC_COORDS, CC_NEIGHBOURS, CC_ZONE, CcCell, ccInGoalCount, CcMove, CcPlayed, CHINESE_CHECKERS_GAME_ID, ChineseCheckersState } from '@sagegames/game-chinese-checkers';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const chineseCheckersGuide: GameGuide = {
  goal: 'Be first to move your ten pieces across the star into the point opposite your start.',
  steps: [
    { title: 'The star', text: 'Your ten pieces start in the bottom point of the star; the computer’s start in the top point. Each side races to the point the other starts in.' },
    { title: 'Steps', text: 'On your turn move one piece. It can step to an empty point next to it along the lines.' },
    {
      title: 'Jumps',
      text: 'Or it can jump over a piece right next to it, yours or the computer’s, to the empty point straight beyond, and keep jumping from there in any direction in the same turn. Nothing is captured.',
    },
    { title: 'Where pieces stop', text: 'A move can cross the four side points of the star but can’t end in one. Once a piece reaches its goal it stays inside the goal.' },
    { title: 'Winning', text: 'You win when your goal is full and at least one piece in it is yours, so a piece the computer leaves behind can’t block you.' },
    { title: 'Your first game', text: 'Build ladders: pieces spaced one point apart let a later piece jump all the way along them. Don’t leave one piece far behind on its own.' },
  ],
  switches: {
    'longJumps=true': {
      title: 'Long jumps',
      text: 'In this game a jump can also cross a gap: over a piece any distance away along a line, landing just as far beyond it, as long as every point on the way is empty.',
    },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const CHINESE_CHECKERS_TEXT = {
  yourTurn: 'Your turn: pick a piece to move',
  pickTarget: 'Now pick where it goes',
  replied: '{cpu} moved. Your turn',
  cpuJumped: '{cpu} jumped {n, plural, one {# time} other {# times}} in one go. Your turn',
  youChained: 'A chain of {n, plural, one {# jump} other {# jumps}}! Your turn',
  youHome: '{n, plural, one {# piece} other {# pieces}} home. Your turn',
  cpuPassed: '{cpu} had no move and passed. Your turn',
  won: 'All home: you filled the far point first',
  lost: '{cpu} filled its far point first',
  limitWin: 'Move limit reached: you were further ahead',
  limitLoss: 'Move limit reached: {cpu} was further ahead',
  draw: 'Move limit reached: level pegging',
  home: 'Home',
  theirs: 'Theirs',
  level: 'Level',
  pointName: 'Row {row}, point {n}',
  a11yGoal: 'your goal',
  a11yStart: 'your start',
  a11yBoard: 'Chinese Checkers star',
  keys: 'Arrows to move, Enter to pick a piece and where it goes, Esc to put it down',
};

export const chineseCheckersText = (labels: SageLabels) => gameText(labels, CHINESE_CHECKERS_GAME_ID, CHINESE_CHECKERS_TEXT);

const ROW = Math.sqrt(3) / 2;
/** Height of the drawn star as a share of its width (rows are √3/2 apart, with a point's margin all round). */
export const CC_BOARD_ASPECT = (16 * ROW + 2) / 14;

/** Where each point sits, from 0 to 1 across and down, inside a one-point margin (draw it at CC_BOARD_ASPECT). */
export const ccLayout: ReadonlyArray<readonly [number, number]> = CC_COORDS.map(([q, r]) => [(q + r / 2 + 7) / 14, ((r + 8) * ROW + 1) / (16 * ROW + 2)] as const);

/** The board's straight lines, each as its two end points: every row, and every line along the two slants. */
export const ccRuns: ReadonlyArray<readonly [number, number]> = (() => {
  const groups = new Map<string, number[]>();
  CC_COORDS.forEach(([q, r], p) => {
    for (const key of [`r${r}`, `q${q}`, `s${-q - r}`]) groups.set(key, [...(groups.get(key) ?? []), p]);
  });
  return [...groups.values()].filter((ps) => ps.length > 1).map((ps) => [ps[0], ps[ps.length - 1]] as const);
})();

/** A point's row counted from your side (1 is the tip of your start) and its place in the row from the left. */
export function ccRowAndPlace(p: number): { row: number; n: number } {
  const r = CC_COORDS[p][1];
  let n = 1;
  for (let i = p - 1; i >= 0 && CC_COORDS[i][1] === r; i--) n++;
  return { row: 9 - r, n };
}

/** A point's name for screen readers: "Row 5, point 3". */
export const ccPointName = (labels: SageLabels, p: number) => fmt(labels, chineseCheckersText(labels).pointName, ccRowAndPlace(p));

/** Your moves as tap paths [from, to], the furthest-forward pieces first (so the keyboard cursor starts near the front). */
export const ccTapMoves = (moves: readonly CcMove[]): number[][] => moves.map((m) => [m.from, m.to]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

/** The points passed by the latest move of `by` (null when there is none, or it was a pass). */
export function ccLastPath(state: Pick<ChineseCheckersState, 'lastMoves'>, by: 'you' | 'cpu'): number[] | null {
  const last = [...state.lastMoves].reverse().find((m) => m.by === by);
  return last && last.path.length > 1 ? last.path : null;
}

/** Your pieces in your goal, and the other side's in theirs. */
export const chineseCheckersHome = (state: Pick<ChineseCheckersState, 'cells'>) => ({ you: ccInGoalCount(state.cells, 1), cpu: ccInGoalCount(state.cells, -1) });

/** Pieces arriving in their goal, and the end. */
export const chineseCheckersEvents: EventDetector<ChineseCheckersState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const home = ccInGoalCount(next.cells, 1) - ccInGoalCount(prev.cells, 1);
  const theirs = ccInGoalCount(next.cells, -1) - ccInGoalCount(prev.cells, -1);
  if (home > 0) events.push({ kind: 'scored', points: home });
  if (theirs > 0) events.push({ kind: 'pointsLost', points: theirs });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** How many jumps a move made (0 for a step or a pass). */
export const ccJumps = (m: CcPlayed | undefined) => (m && m.path.length > 1 && !CC_NEIGHBOURS[m.path[0]].includes(m.path[1]) ? m.path.length - 1 : 0);

/** The line under the board: what to do now, or how the game ended. `picked` is true while a piece is picked up. */
export function chineseCheckersStatus(state: ChineseCheckersState, labels: SageLabels, picked = false): string {
  const text = chineseCheckersText(labels);
  const cpu = labels.computer;
  if (state.over) {
    // Someone watching hasn't won or lost: a draw says why, anything else who won.
    if (labels.boardOver && state.outcome !== 'draw') return labels.boardOver;
    if (state.endReason === 'move_limit' || state.endReason === 'stuck') return state.outcome === 'win' ? text.limitWin : state.outcome === 'loss' ? fmt(labels, text.limitLoss, { cpu }) : text.draw;
    return state.outcome === 'win' ? text.won : fmt(labels, text.lost, { cpu });
  }
  if (labels.boardWaiting) return labels.boardWaiting;
  if (picked) return text.pickTarget;
  const log = state.lastMoves;
  const last = log[log.length - 1];
  const mine = [...log].reverse().find((m) => m.by === 'you');
  if (!last) return text.yourTurn;
  if (last.by === 'cpu' && last.path.length === 0) return fmt(labels, text.cpuPassed, { cpu });
  if (ccJumps(mine) >= 3) return fmt(labels, text.youChained, { n: ccJumps(mine) });
  if (mine && mine.path.length > 1 && CC_ZONE[mine.path[mine.path.length - 1]] === -1 && CC_ZONE[mine.path[0]] !== -1) return fmt(labels, text.youHome, { n: ccInGoalCount(state.cells, 1) });
  if (last.by === 'cpu' && ccJumps(last) > 1) return fmt(labels, text.cpuJumped, { cpu, n: ccJumps(last) });
  return last.by === 'cpu' ? fmt(labels, text.replied, { cpu }) : text.yourTurn;
}

/** Your piece hopping point by point along its path, then the computer's after a short pause. */
export function chineseCheckersFrames(prev: ChineseCheckersState, next: ChineseCheckersState): PlaybackFrame<ChineseCheckersState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > 3 || k > next.lastMoves.length) return null;
  const played = next.lastMoves.slice(next.lastMoves.length - k);
  let cells = prev.cells.slice();
  const frames: PlaybackFrame<ChineseCheckersState>[] = [];
  const running = { over: false, outcome: undefined, endReason: undefined };
  played.forEach((m, i) => {
    const lastMoves = [...prev.lastMoves, ...played.slice(0, i + 1)].slice(-4);
    for (let h = 1; h < m.path.length; h++) {
      const from = m.path[h - 1];
      const to = m.path[h];
      cells = cells.slice();
      cells[to] = cells[from];
      cells[from] = 0 as CcCell;
      frames.push({ state: { ...prev, ...running, cells, plies: prev.plies + i + 1, lastMoves }, ms: PLAYBACK_MS.step, by: m.by, slide: { from, to } });
    }
    if (frames.length && played[i + 1]?.path.length) frames[frames.length - 1].ms += PLAYBACK_MS.reply;
  });
  if (!frames.length || cells.some((v, p) => v !== next.cells[p])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}
