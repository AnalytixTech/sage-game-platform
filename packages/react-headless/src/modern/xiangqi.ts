/** Xiangqi: how to play, events, the status line, move playback and the piece faces, for the web and React Native views. */
import { playXiangqiMove, XIANGQI_GAME_ID, xiangqiCaptured, xiangqiPointName, XiangqiState } from '@sagegames/game-xiangqi';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const xiangqiGuide: GameGuide = {
  goal: 'Trap the other general so that it can’t escape capture, or leave the other side with no legal move.',
  steps: [
    { title: 'The board', text: 'Pieces stand on the points where the lines cross, on a board of 9 by 10. A river runs across the middle, and each side has a palace of nine points marked with a cross. Red moves first.' },
    { title: 'General and advisors', text: 'The general steps one point along a line and the advisors one point diagonally, both without leaving the palace. The two generals may never face each other on a file with nothing between them.' },
    { title: 'Elephants and horses', text: 'An elephant moves exactly two points diagonally and never crosses the river. A horse moves one point along a line, then one diagonally outwards. Either is blocked by a piece on the point it passes.' },
    { title: 'Chariots and cannons', text: 'A chariot moves any distance along a line. A cannon moves the same way, but to capture it must jump over exactly one piece of either side.' },
    { title: 'Soldiers', text: 'A soldier steps one point forward. Once across the river it may also step sideways, but never back.' },
    { title: 'How it ends', text: 'A side with no legal move loses, in check or not. When a position comes round for the third time, a player who gave check with every move since loses; otherwise it’s a draw. So are sixty moves each with no capture, or a board where no piece left can cross the river.' },
  ],
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const XIANGQI_TEXT = {
  yourTurn: 'Your move: you play {colour}',
  replied: '{cpu} played {move}. Your move',
  inCheck: 'Check! Protect your general',
  repliedCheck: '{cpu} played {move}: check! Protect your general',
  theirTurn: 'Waiting for {cpu} to move',
  wonMate: 'Checkmate: you win!',
  lostMate: 'Checkmate: {cpu} wins',
  wonStuck: '{cpu} has no legal move left: you win!',
  lostStuck: 'You have no legal move left: {cpu} wins',
  wonPerpetual: '{cpu} kept checking round in a circle and loses: you win!',
  lostPerpetual: 'Checking round in a circle is not allowed: {cpu} wins',
  repetition: 'The same position three times: a draw',
  sixty: 'Sixty moves each with no capture: a draw',
  material: 'No piece left can cross the river: a draw',
  red: 'Red',
  black: 'Black',
  youPlay: 'You play',
  moves: 'Moves',
  level: 'Level',
  lead: 'Material',
  even: 'even',
  soldier: 'soldier',
  advisor: 'advisor',
  elephant: 'elephant',
  horse: 'horse',
  cannon: 'cannon',
  chariot: 'chariot',
  general: 'general',
  a11yBoard: 'Xiangqi board',
  a11yPiece: '{colour} {piece}',
  a11yLost: 'Pieces {colour} has lost',
};

export type XiangqiText = typeof XIANGQI_TEXT;

export const xiangqiText = (labels: SageLabels): XiangqiText => gameText(labels, XIANGQI_GAME_ID, XIANGQI_TEXT);

const PIECE_KEYS = ['soldier', 'advisor', 'elephant', 'horse', 'cannon', 'chariot', 'general'] as const;

/** A piece's name in the game's words (kind 1..7, either sign). */
export const xiangqiPieceName = (text: XiangqiText, kind: number): string => text[PIECE_KEYS[Math.abs(kind) - 1]] ?? '';

/** The traditional character on each piece's face, Red's and Black's (kinds 1..7). */
const FACES_RED = ['兵', '仕', '相', '傌', '炮', '俥', '帥'];
const FACES_BLACK = ['卒', '士', '象', '馬', '砲', '車', '將'];
export const xiangqiPieceFace = (piece: number) => (piece > 0 ? FACES_RED : FACES_BLACK)[Math.abs(piece) - 1] ?? '';

/** What a screen reader says for a point: "e1, Red general" or "e5, empty". */
export function xiangqiPointLabel(text: XiangqiText, labels: SageLabels, p: number, piece: number): string {
  if (!piece) return `${xiangqiPointName(p)}, ${labels.a11yEmpty}`;
  return `${xiangqiPointName(p)}, ${fmt(labels, text.a11yPiece, { colour: piece > 0 ? text.red : text.black, piece: xiangqiPieceName(text, piece) })}`;
}

const LAYOUT_RED = Array.from({ length: 90 }, (_, p) => [(p % 9) / 8, Math.floor(p / 9) / 9] as const);
const LAYOUT_BLACK = Array.from({ length: 90 }, (_, p) => [(8 - (p % 9)) / 8, (9 - Math.floor(p / 9)) / 9] as const);

/** Where each point sits on screen, from 0 to 1 across and down, with your own side at the bottom (for the keyboard cursor). */
export function xiangqiLayout(you: 1 | -1): ReadonlyArray<readonly [number, number]> {
  return you === 1 ? LAYOUT_RED : LAYOUT_BLACK;
}

/** Captures, check, and the end of the game. */
export const xiangqiEvents: EventDetector<XiangqiState> = (prev, next) => {
  const events: GameEvent[] = [];
  const k = next.plies - prev.plies;
  if (k > 0) {
    for (const m of next.lastMoves.slice(-Math.min(k, next.lastMoves.length))) {
      if (m.captured) events.push(m.by === 'you' ? { kind: 'piecesCaptured', pieces: 1 } : { kind: 'piecesLost', pieces: 1 });
    }
    if (next.check && !next.over) events.push({ kind: 'check' });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: whose move, what the other side just played, check, and how the game ended. */
export function xiangqiStatus(state: XiangqiState, labels: SageLabels): string {
  const text = xiangqiText(labels);
  const cpu = labels.computer;
  const won = state.outcome === 'win';
  if (state.over) {
    // Someone watching hasn't won or lost: a draw says why, anything else who won.
    if (labels.boardOver && state.outcome !== 'draw') return labels.boardOver;
    switch (state.endReason) {
      case 'checkmate':
        return won ? text.wonMate : fmt(labels, text.lostMate, { cpu });
      case 'stalemate':
        return fmt(labels, won ? text.wonStuck : text.lostStuck, { cpu });
      case 'perpetual':
        return fmt(labels, won ? text.wonPerpetual : text.lostPerpetual, { cpu });
      case 'repetition':
        return text.repetition;
      case 'sixty':
        return text.sixty;
      default:
        return text.material;
    }
  }
  if (state.side !== state.you) return fmt(labels, text.theirTurn, { cpu });
  if (labels.boardWaiting) return labels.boardWaiting;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return fmt(labels, state.check ? text.repliedCheck : text.replied, { cpu, move: last.notation });
  if (state.check) return text.inCheck;
  return fmt(labels, text.yourTurn, { colour: state.you === 1 ? text.red : text.black });
}

/** Your move, then the computer's reply after a short pause. */
export function xiangqiFrames(prev: XiangqiState, next: XiangqiState): PlaybackFrame<XiangqiState>[] | null {
  if (prev.over || next.plies - prev.plies !== 2 || next.lastMoves.length < 2) return null;
  const mine = next.lastMoves[next.lastMoves.length - 2];
  if (mine.by !== 'you' || prev.side !== prev.you) return null;
  const first = playXiangqiMove(prev, mine.move);
  if (first.lastMoves[first.lastMoves.length - 1].notation !== mine.notation) return null;
  return [
    { state: first, ms: PLAYBACK_MS.step + PLAYBACK_MS.reply, by: 'you' },
    { state: next, ms: 0, by: 'cpu' },
  ];
}

/** How far ahead in material the side you play is (soldier 1, advisor and elephant 2, horse 4, cannon 5, chariot 9). */
export function xiangqiLead(state: Pick<XiangqiState, 'board' | 'you'>): number {
  const worth = [0, 1, 2, 2, 4, 5, 9, 0];
  const lost = xiangqiCaptured(state);
  const sum = (list: number[]) => list.reduce((t, k) => t + worth[k], 0);
  const lead = sum(lost.black) - sum(lost.red);
  return state.you === 1 ? lead : -lead;
}

/** The lead as shown: "+4", "−1" or the word for even. */
export function xiangqiLeadText(state: Pick<XiangqiState, 'board' | 'you'>, labels: SageLabels): string {
  const lead = xiangqiLead(state);
  return lead > 0 ? `+${lead}` : lead < 0 ? `−${-lead}` : xiangqiText(labels).even;
}

/** The colours of a piece's face: a cream disc with red or dark ink. */
export const XIANGQI_INK = { face: '#f6ecd6', red: '#b42318', black: '#1f2328', rim: '#8a6a43' };
