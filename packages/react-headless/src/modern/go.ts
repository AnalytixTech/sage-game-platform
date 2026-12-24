/** Go: how to play, events, the status line and move playback, for the web and React Native views. */
import { GO_GAME_ID, GoBoard, GoCell, goGeom, goMargin, GoPlayed, GoState } from '@sagegames/game-go';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const goGuide: GameGuide = {
  goal: 'Surround more of the board than the other side: your stones plus the empty points only you enclose.',
  steps: [
    { title: 'The board', text: 'Stones go where the lines cross. You play Black and go first; the computer plays White. Stones never move once placed.' },
    { title: 'Liberties and capture', text: 'Stones joined along the lines share their empty neighbours, their liberties. Fill a group’s last liberty and it is captured and taken off.' },
    {
      title: 'No suicide, and ko',
      text: 'You can’t play where your stone would have no liberty unless it captures. When one stone is taken, the other side can’t take straight back at once: play elsewhere first.',
    },
    {
      title: 'Ending and counting',
      text: 'Pass when nothing is left to gain; two passes in a row end the game. Each side scores its stones plus the empty points it surrounds. White gets 7.5 points of komi for moving second.',
    },
    {
      title: 'Dead stones',
      text: 'At the end, stones that can’t escape are counted as captured: the position is played out at random many times, and stones lost in most of those games are taken off. Capture them yourself to be sure.',
    },
    { title: 'Your first game', text: 'Start near the corners, then the sides: corners are easiest to surround. Keep your stones connected, and look for groups with one liberty left.' },
  ],
  switches: {
    'komi=false': { title: 'No komi', text: 'In this game White gets no extra points, so Black’s first move is a real edge and an equal count is a draw.' },
    'superko=true': { title: 'Superko', text: 'In this game no move may bring back any earlier position of the whole board, not just the simple ko, so long repeating fights are ruled out.' },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const GO_TEXT = {
  yourTurn: 'Your turn: place a stone, or pass',
  replied: '{cpu} played {point}. Your turn',
  cpuPassed: '{cpu} passed. Pass too to end and count, or play on',
  youTook: 'You captured {n}! Your turn',
  theyTook: '{cpu} captured {n} of yours. Your turn',
  atari: 'Careful: a group of yours has one liberty left',
  ko: 'Ko: you can’t retake at once, play elsewhere first',
  pass: 'Pass',
  passA11y: 'Pass your turn',
  captured: 'Captured',
  lost: 'Lost',
  level: 'Level',
  count: 'Count',
  komi: 'komi',
  resultLine: 'Black {black}, White {white}',
  a11yBlack: 'black stone',
  a11yWhite: 'white stone',
  a11yDead: 'dead',
  a11yBoard: 'Go board, {size} by {size}',
  keys: 'Arrows to move, Enter to place a stone, P to pass',
};

export const goText = (labels: SageLabels) => gameText(labels, GO_GAME_ID, GO_TEXT);

/** Column letters: A to T, skipping I as Go boards do. */
const COLS = 'ABCDEFGHJKLMNOPQRST';

/** A point's name for screen readers: column letter from the left, row number from the bottom ("D4"). */
export const goPointName = (size: number, p: number) => `${COLS[p % size]}${size - Math.floor(p / size)}`;

const LAYOUTS = new Map<number, ReadonlyArray<readonly [number, number]>>();
/** Where each point sits, from 0 to 1 across and down (for the keyboard cursor). */
export function goLayout(size: number): ReadonlyArray<readonly [number, number]> {
  let layout = LAYOUTS.get(size);
  if (!layout) {
    layout = Array.from({ length: size * size }, (_, p) => [(p % size) / (size - 1), Math.floor(p / size) / (size - 1)] as const);
    LAYOUTS.set(size, layout);
  }
  return layout;
}

/** Your legal points, nearest your last stone (or the middle) first, so the keyboard cursor starts where you play. */
export function goOrderedMoves(state: GoState, points: readonly number[]): number[][] {
  const s = state.size;
  const mine = [...state.lastMoves].reverse().find((m) => m.by === 'you' && m.point >= 0)?.point ?? Math.floor((s * s) / 2);
  const r0 = Math.floor(mine / s);
  const c0 = mine % s;
  const dist = (p: number) => Math.max(Math.abs(Math.floor(p / s) - r0), Math.abs((p % s) - c0)) * 1000 + p;
  return [...points].sort((a, b) => dist(a) - dist(b)).map((p) => [p]);
}

/** Captures each way, passes and the end of the game. */
export const goEvents: EventDetector<GoState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const took = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (took > 0) events.push({ kind: 'piecesCaptured', pieces: took });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  const fresh = next.lastMoves.slice(Math.max(0, next.lastMoves.length - (next.plies - prev.plies)));
  const cpuPass = fresh.find((m) => m.point < 0 && m.by === 'cpu');
  if (cpuPass) events.push({ kind: 'passed', by: 'cpu' });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** Your stones in groups with a single liberty (to ring in warning). */
export function goInAtari(state: Pick<GoState, 'board' | 'size'>): number[] {
  const board = new GoBoard(goGeom(state.size), state.board);
  const seen = new Uint8Array(state.board.length);
  const out: number[] = [];
  for (let p = 0; p < state.board.length; p++) {
    if (state.board[p] !== 1 || seen[p]) continue;
    const chain = board.chain(p);
    for (const q of chain) seen[q] = 1;
    if (board.libs(p, 2) === 1) out.push(...chain);
  }
  return out.sort((a, b) => a - b);
}

/** The line under the board: what to do now (null once the game is over). */
export function goStatus(state: GoState, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const text = goText(labels);
  const last = state.lastMoves[state.lastMoves.length - 1];
  const mine = state.lastMoves[state.lastMoves.length - 2];
  if (last?.by === 'cpu' && last.point < 0) return fmt(labels, text.cpuPassed, { cpu: labels.computer });
  if (goInAtari(state).length) return text.atari;
  if (last?.by === 'cpu' && last.taken.length) return fmt(labels, text.theyTook, { cpu: labels.computer, n: last.taken.length });
  if (mine?.by === 'you' && mine.taken.length) return fmt(labels, text.youTook, { n: mine.taken.length });
  if (state.koPoint >= 0) return text.ko;
  if (last?.by === 'cpu') return fmt(labels, text.replied, { cpu: labels.computer, point: goPointName(state.size, last.point) });
  return text.yourTurn;
}

/** The final count in one line: "Black 45, White 36 + 7.5 komi". */
export function goResultLine(state: GoState, labels: SageLabels): string | null {
  if (!state.count) return null;
  const text = goText(labels);
  const { you, cpu, komi } = state.count;
  const show = (n: number, k: number) => (k > 0 ? `${n} + ${k} ${text.komi}` : String(n));
  const black = state.black ? show(you, Math.max(0, komi)) : show(cpu, Math.max(0, -komi));
  const white = state.black ? show(cpu, Math.max(0, -komi)) : show(you, Math.max(0, komi));
  return fmt(labels, text.resultLine, { black, white });
}

/** Your count minus the other side's, komi included (null before the end). */
export const goFinalMargin = (state: GoState) => (state.count ? goMargin(state.count) : null);

/** Your stone (with any stones it takes about to go), then the computer's reply after a short pause. */
export function goFrames(prev: GoState, next: GoState): PlaybackFrame<GoState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > 2 || k > next.lastMoves.length) return null;
  const moves: GoPlayed[] = next.lastMoves.slice(next.lastMoves.length - k);
  let board = prev.board.slice() as GoCell[];
  const captured: [number, number] = [prev.captured[0], prev.captured[1]];
  const frames: PlaybackFrame<GoState>[] = [];
  const running = { over: false, outcome: undefined, endReason: undefined, count: undefined };
  moves.forEach((m, i) => {
    const side = m.by === 'you' ? 1 : -1;
    const done = moves.slice(0, i + 1);
    const frame = (b: GoCell[]): GoState => ({
      ...prev,
      ...running,
      board: b,
      captured: [captured[0], captured[1]],
      koPoint: -1,
      plies: prev.plies + i + 1,
      lastMoves: [...prev.lastMoves, ...done].slice(-6),
    });
    if (m.point >= 0) {
      board = board.slice() as GoCell[];
      board[m.point] = side as GoCell;
      frames.push({ state: frame(board), ms: PLAYBACK_MS.note + (m.taken.length ? PLAYBACK_MS.capture : 0), by: m.by, doomed: m.taken.length ? m.taken : undefined });
      if (m.taken.length) {
        board = board.slice() as GoCell[];
        for (const q of m.taken) board[q] = 0;
        captured[side === 1 ? 0 : 1] += m.taken.length;
        frames.push({ state: frame(board), ms: PLAYBACK_MS.capture, by: m.by });
      }
    } else frames.push({ state: frame(board), ms: PLAYBACK_MS.note, by: m.by });
    if (moves[i + 1]) frames[frames.length - 1].ms += PLAYBACK_MS.reply;
  });
  if (board.some((c, p) => c !== next.board[p])) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}
