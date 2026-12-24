/** Nine Men's Morris: how to play, events, the status line and move playback, for the web and React Native views. */
import { applyNmmMove, NMM_PIECES, NmmCell, nmmFlying, nmmMillAt, nmmPlacing, NmmPlayed, NmmState, nmmTakes } from '@sagegames/game-nine-mens-morris';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { gameText, SageLabels } from '../labels';
import type { PointPickModel } from '../pointBoard';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

const NMM_ID = 'game_nine_mens_morris_001';

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const nineMensMorrisText = {
  place: 'Your turn: place a piece ({n} left)',
  pick: 'Your turn: pick a piece to move',
  land: 'Now tap the point it moves to',
  fly: 'Down to three: fly to any empty point',
  mill: 'Mill! Tap an opponent piece to remove',
  cpuMill: '{cpu} made a mill and removed one of yours. Your turn.',
  cpuMoved: '{cpu} moved. Your turn.',
  inHand: 'In hand',
  removed: 'Removed',
  keys: 'Arrows to move, Enter to pick and place, Esc to cancel',
};
export type NineMensMorrisText = typeof nineMensMorrisText;
export const nineMensMorrisWords = (labels: SageLabels): NineMensMorrisText => gameText(labels, NMM_ID, nineMensMorrisText);

export const nineMensMorrisGuide: GameGuide = {
  goal: 'Leave the other player with two pieces, or with no move.',
  steps: [
    { title: 'Placing', text: 'Each side has nine pieces. Take turns placing one on any empty point of the three squares.' },
    { title: 'Mills', text: 'Three of your pieces in a line along the board is a mill. Making a mill lets you remove one of the other player’s pieces, but not one that stands in a mill of theirs unless all of them do.' },
    { title: 'Moving', text: 'Once all pieces are down, move one piece along a line to the next empty point. Open a mill and close it again to remove another piece.' },
    { title: 'Flying', text: 'A side down to three pieces may fly: move a piece to any empty point on the board.' },
    { title: 'Your first game', text: 'Place a few pieces on the practice board below. Try to build two lines that need the same point.' },
  ],
  switches: {
    'flying=false': { title: 'No flying', text: 'In this game a side with three pieces still moves one step along a line, so being boxed in can lose the game.' },
    'millsSafe=false': { title: 'Mills are not safe', text: 'In this game you may remove any of the other player’s pieces, even one standing in a mill.' },
  },
};

/** Pieces removed by each side since the previous state, and the end of the game. */
export const nineMensMorrisEvents: EventDetector<NmmState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over && next.captured[0] === prev.captured[0] && next.captured[1] === prev.captured[1]) return [];
  const events: GameEvent[] = [];
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'piecesCaptured', pieces: gained });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

const SQUARES = ['outer', 'middle', 'inner'];
const SPOTS = ['top left', 'top middle', 'top right', 'right middle', 'bottom right', 'bottom middle', 'bottom left', 'left middle'];
/** A point's name for screen readers: "middle top right". */
export const nineMensMorrisPointName = (p: number) => `${SQUARES[Math.floor(p / 8)]} ${SPOTS[p % 8]}`;

/** The board while a move is being tapped: a piece placed or moved into a mill shows in its new place. */
export function nineMensMorrisPreview(board: readonly NmmCell[], path: readonly number[], placing: boolean): readonly NmmCell[] {
  if (placing ? path.length < 1 : path.length < 2) return board;
  const next = board.slice();
  if (placing) next[path[0]] = 1;
  else {
    next[path[0]] = 0;
    next[path[1]] = 1;
  }
  return next;
}

/** The line under the board: what to do now (null once the game is over). */
export function nineMensMorrisStatus(state: NmmState, pick: Pick<PointPickModel, 'path'>, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const t = nineMensMorrisWords(labels);
  const placing = nmmPlacing(state);
  if (pick.path.length >= (placing ? 1 : 2)) return t.mill;
  if (placing) return t.place.replace('{n}', String(NMM_PIECES - state.placed[0]));
  if (pick.path.length === 1) return nmmFlying(state) ? t.fly : t.land;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu' && last.took) return t.cpuMill.replace('{cpu}', labels.computer);
  if (last?.by === 'cpu' && last.path.length >= 2 && state.placed[1] === NMM_PIECES && state.moves > NMM_PIECES) return t.cpuMoved.replace('{cpu}', labels.computer);
  return t.pick;
}

/** Where each of the last two moves went (for tinting), leaving out the removed piece. */
export function nineMensMorrisLast(state: Pick<NmmState, 'lastMoves'>): Map<number, 'you' | 'cpu'> {
  const last = new Map<number, 'you' | 'cpu'>();
  for (const m of state.lastMoves.slice(-2)) m.path.slice(0, m.took ? m.path.length - 1 : m.path.length).forEach((p) => last.set(p, m.by));
  return last;
}

/** A piece placed or slid along a line, then any piece removed; the computer's reply after a pause. */
export function nineMensMorrisFrames(prev: NmmState, next: NmmState): PlaybackFrame<NmmState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > 4 || k > next.lastMoves.length) return null;
  const moves: NmmPlayed[] = next.lastMoves.slice(next.lastMoves.length - k);
  const frames: PlaybackFrame<NmmState>[] = [];
  let board = prev.board.slice();
  const placed: [number, number] = [prev.placed[0], prev.placed[1]];
  const captured: [number, number] = [prev.captured[0], prev.captured[1]];
  const running = { over: false, outcome: undefined, endReason: undefined };
  moves.forEach((m, i) => {
    const s = m.by === 'you' ? 0 : 1;
    const side = s === 0 ? 1 : -1;
    const was = placed[s] < NMM_PIECES;
    const to = was ? m.path[0] : m.path[1];
    const work = board.slice() as NmmCell[];
    if (!was) work[m.path[0]] = 0;
    work[to] = side;
    if (was) placed[s] += 1;
    const line = m.took ? nmmMillAt(work, to, side) : undefined;
    const done = moves.slice(0, i + 1);
    const frame = (b: NmmCell[]): NmmState => ({
      ...prev,
      ...running,
      board: b,
      placed: [placed[0], placed[1]],
      captured: [captured[0], captured[1]],
      line,
      plies: prev.plies + i + 1,
      moves: prev.moves + done.filter((d) => d.by === 'you').length,
      lastMoves: [...prev.lastMoves, ...done],
    });
    const shot = m.took ? m.path[m.path.length - 1] : undefined;
    frames.push({ state: frame(work.slice()), ms: (was ? PLAYBACK_MS.note : PLAYBACK_MS.step) + (shot !== undefined ? PLAYBACK_MS.capture : 0), by: m.by, slide: was ? undefined : { from: m.path[0], to }, doomed: shot !== undefined ? [shot] : undefined });
    if (shot !== undefined) {
      work[shot] = 0;
      captured[s] += 1;
      frames.push({ state: frame(work.slice()), ms: PLAYBACK_MS.capture, by: m.by });
    }
    const expected = applyNmmMove(board, m.path, side, was);
    if (expected.some((c, p) => c !== work[p]) || nmmTakes(m.path, was) !== m.took) throw new Error('move replay differs');
    board = expected;
    if (moves[i + 1] && moves[i + 1].by !== m.by) frames[frames.length - 1].ms += PLAYBACK_MS.reply;
  });
  if (board.some((c, p) => c !== next.board[p])) return null;
  frames.push({ state: next, ms: 0, by: moves[moves.length - 1].by });
  return frames;
}
