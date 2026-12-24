/** Chess: how to play, events, the status line, move playback and the piece drawings, for the web and React Native views. */
import { CHESS_GAME_ID, chessCaptured, ChessMoveChoice, ChessState, playChessMove } from '@sagegames/game-chess';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const chessGuide: GameGuide = {
  goal: 'Checkmate the other king: attack it so that it has no way out.',
  steps: [
    { title: 'The pieces', text: 'Each side has a king, a queen, two rooks, two bishops, two knights and eight pawns. White moves first, then you take turns, one move each.' },
    { title: 'How they move', text: 'Rooks go any distance along rows and columns, bishops along diagonals, and the queen both ways. The king steps one square any way. Knights jump in an L, two squares then one to the side, over anything in between.' },
    { title: 'Pawns', text: 'A pawn steps straight forward, two squares on its first move, and takes one square diagonally forward. Right after an enemy pawn steps two squares past yours, you may take it as if it had stepped one (en passant). A pawn that reaches the far row becomes the piece you choose.' },
    { title: 'Check and castling', text: 'A king under attack is in check, and you must get it out at once. Once a game, if the king and a rook haven’t moved and the squares between are empty and safe, the king may step two squares towards the rook and the rook jumps over it (castling).' },
    { title: 'How it ends', text: 'Checkmate wins. If the player to move has no legal move but isn’t in check, it’s stalemate, a draw. So is the same position three times, fifty moves each with no capture or pawn move, or too few pieces left for anyone to mate.' },
    { title: 'Your first game', text: 'Tap a piece to see where it can go, then tap the square. Bring out your knights and bishops early, castle to keep your king safe, and look for pieces left unguarded.' },
  ],
  switches: {
    'shuffled=true': {
      title: 'Shuffled back row',
      text: 'In this game the pieces behind the pawns start in a shuffled order, the same for both sides: the bishops on squares of different colours and the king somewhere between the rooks. Castling still ends with the king on the g- or c-file and the rook beside it on the f- or d-file; to castle, move your king onto that rook.',
    },
  },
};

/** This game's own words; a language pack may replace them through labels.gameText. */
export const CHESS_TEXT = {
  yourTurn: 'Your move: you play {colour}',
  replied: '{cpu} played {move}. Your move',
  inCheck: 'Check! Get your king out of danger',
  repliedCheck: '{cpu} played {move}: check! Get your king out of danger',
  theirTurn: 'Waiting for {cpu} to move',
  pickPromotion: 'Choose what your pawn becomes',
  wonMate: 'Checkmate: you win!',
  lostMate: 'Checkmate: {cpu} wins',
  stalemate: 'Stalemate: no legal move, so it’s a draw',
  fifty: 'Fifty moves each with no capture or pawn move: a draw',
  repetition: 'The same position three times: a draw',
  material: 'Too few pieces left to mate: a draw',
  white: 'White',
  black: 'Black',
  youPlay: 'You play',
  moves: 'Moves',
  level: 'Level',
  lead: 'Material',
  even: 'even',
  pawn: 'pawn',
  knight: 'knight',
  bishop: 'bishop',
  rook: 'rook',
  queen: 'queen',
  king: 'king',
  promote: 'Promote to {piece}',
  cancel: 'Cancel',
  a11yBoard: 'Chess board',
  a11yPiece: '{colour} {piece}',
  a11yLost: 'Pieces {colour} has lost',
};

export type ChessText = typeof CHESS_TEXT;

export const chessText = (labels: SageLabels): ChessText => gameText(labels, CHESS_GAME_ID, CHESS_TEXT);

/** A square's name: files a to h from White's left, ranks 1 to 8 from White's side ("e4"). */
export const chessSquareName = (sq: number) => `${'abcdefgh'[sq & 7]}${8 - (sq >> 3)}`;

const PIECE_KEYS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;

/** A piece's name in the game's words (kind 1..6, either sign). */
export const chessPieceName = (text: ChessText, kind: number): string => text[PIECE_KEYS[Math.abs(kind) - 1]] ?? '';

/** What a screen reader says for a square: "e4, White knight" or "e4, empty". */
export function chessSquareLabel(text: ChessText, labels: SageLabels, sq: number, piece: number): string {
  if (!piece) return `${chessSquareName(sq)}, ${labels.a11yEmpty}`;
  return `${chessSquareName(sq)}, ${fmt(labels, text.a11yPiece, { colour: piece > 0 ? text.white : text.black, piece: chessPieceName(text, piece) })}`;
}

const LAYOUT_WHITE = Array.from({ length: 64 }, (_, sq) => [(sq & 7) / 7, (sq >> 3) / 7] as const);
const LAYOUT_BLACK = Array.from({ length: 64 }, (_, sq) => [(7 - (sq & 7)) / 7, (7 - (sq >> 3)) / 7] as const);

/** Where each square sits on screen, from 0 to 1 across and down, with your own side at the bottom (for the keyboard cursor). */
export function chessLayout(you: 1 | -1): ReadonlyArray<readonly [number, number]> {
  return you === 1 ? LAYOUT_WHITE : LAYOUT_BLACK;
}

/** Each move once as a tap path (piece, then square); the four promotions share one path and are chosen after. */
export function chessPaths(moves: readonly ChessMoveChoice[]): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const m of moves) {
    const key = m.from * 64 + m.target;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([m.from, m.target]);
  }
  return out;
}

/** Captures, your promotions, check, and the end of the game. */
export const chessEvents: EventDetector<ChessState> = (prev, next) => {
  const events: GameEvent[] = [];
  const k = next.plies - prev.plies;
  if (k > 0) {
    for (const m of next.lastMoves.slice(-Math.min(k, next.lastMoves.length))) {
      if (m.captured) events.push(m.by === 'you' ? { kind: 'piecesCaptured', pieces: 1 } : { kind: 'piecesLost', pieces: 1 });
      if (m.promo && m.by === 'you') events.push({ kind: 'crowned' });
    }
    if (next.check && !next.over) events.push({ kind: 'check' });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: whose move, what the other side just played, check, and how the game ended. */
export function chessStatus(state: ChessState, labels: SageLabels): string {
  const text = chessText(labels);
  const cpu = labels.computer;
  if (state.over) {
    // Someone watching hasn't won or lost: a draw says why, anything else who won.
    if (labels.boardOver && state.outcome !== 'draw') return labels.boardOver;
    switch (state.endReason) {
      case 'checkmate':
        return state.outcome === 'win' ? text.wonMate : fmt(labels, text.lostMate, { cpu });
      case 'stalemate':
        return text.stalemate;
      case 'fifty':
        return text.fifty;
      case 'repetition':
        return text.repetition;
      default:
        return text.material;
    }
  }
  if (state.side !== state.you) return fmt(labels, text.theirTurn, { cpu });
  if (labels.boardWaiting) return labels.boardWaiting;
  const last = state.lastMoves[state.lastMoves.length - 1];
  if (last?.by === 'cpu') return fmt(labels, state.check ? text.repliedCheck : text.replied, { cpu, move: last.san });
  if (state.check) return text.inCheck;
  return fmt(labels, text.yourTurn, { colour: state.you === 1 ? text.white : text.black });
}

/** Your move, then the computer's reply after a short pause. */
export function chessFrames(prev: ChessState, next: ChessState): PlaybackFrame<ChessState>[] | null {
  if (prev.over || next.plies - prev.plies !== 2 || next.lastMoves.length < 2) return null;
  const mine = next.lastMoves[next.lastMoves.length - 2];
  if (mine.by !== 'you' || prev.side !== prev.you) return null;
  const first = playChessMove(prev, mine.move);
  if (first.lastMoves[first.lastMoves.length - 1].san !== mine.san) return null;
  return [
    { state: first, ms: PLAYBACK_MS.step + PLAYBACK_MS.reply, by: 'you' },
    { state: next, ms: 0, by: 'cpu' },
  ];
}

/** How far ahead in material the side you play is (pawn 1, knight and bishop 3, rook 5, queen 9). */
export function chessLead(state: Pick<ChessState, 'board' | 'you'>): number {
  const worth = [0, 1, 3, 3, 5, 9, 0];
  const lost = chessCaptured(state);
  const sum = (list: number[]) => list.reduce((t, k) => t + worth[k], 0);
  const lead = sum(lost.black) - sum(lost.white);
  return state.you === 1 ? lead : -lead;
}

/** The lead as shown: "+3", "−1" or the word for even. */
export function chessLeadText(state: Pick<ChessState, 'board' | 'you'>, labels: SageLabels): string {
  const lead = chessLead(state);
  return lead > 0 ? `+${lead}` : lead < 0 ? `−${-lead}` : chessText(labels).even;
}

const INK = { white: '#fbf7ee', whiteLine: '#2b2723', black: '#2b2723', blackLine: '#efe7d6' };

// Original silhouettes on a 40 by 40 box, each standing on the same base.
const BASE = '<path d="M10.5 31.5h19a1.5 1.5 0 0 1 1.5 1.5v2a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1v-2a1.5 1.5 0 0 1 1.5-1.5z"/>';
const SHAPES: Record<number, string> = {
  1: '<circle cx="20" cy="12.5" r="5"/><path d="M15.5 19.5h9l-2.2 2.6c2.4 2.8 3.8 6.1 4.6 9.4H13.1c.8-3.3 2.2-6.6 4.6-9.4z"/>',
  2: '<path d="M13 31.5c-.4-5 1.6-8.4 5.8-11.4-2.9-.2-5.4.9-7.2 2.9l-2.4-2.8c1.4-5.2 5.4-10 11.3-11.4l.8-3.8 2.6 4.1c4.6 2.1 7.5 7.4 6.6 14.6l-1.3 7.8z"/>{eye}',
  3: '<circle cx="20" cy="6.5" r="2.3"/><path d="M20 9.2c-4.6 3.6-6.9 7.4-6.4 11 .3 2 1.6 3.4 3.3 4.2l-1.9 7.1h10l-1.9-7.1c1.7-.8 3-2.2 3.3-4.2.4-2.6-.6-5.3-2.6-7.8l-4.2 5.4-1.6-1.3 4.3-5.4c-.8-.7-1.4-1.3-2.3-1.9z"/>',
  4: '<path d="M11.5 8.5h4.2v3.2h2.4V8.5h3.8v3.2h2.4V8.5h4.2v6.4l-3.2 2.6v11.8l2.2 2.2H12.5l2.2-2.2V17.5l-3.2-2.6z"/>',
  5: '<circle cx="9.5" cy="11" r="2"/><circle cx="15" cy="7.8" r="2"/><circle cx="20" cy="6.5" r="2"/><circle cx="25" cy="7.8" r="2"/><circle cx="30.5" cy="11" r="2"/><path d="M10 13.2l4.4 12.6h11.2L30 13.2l-5.2 6-1.2-9.4-3.6 9-3.6-9-1.2 9.4zM13.6 27.6h12.8l1.2 3.9H12.4z"/>',
  6: '<path d="M18.4 2.8h3.2v3h3v3.1h-3v3.2h-3.2V8.9h-3V5.8h3z"/><path d="M13.2 31.5c-.3-4.5-3.8-7.5-3.6-11.6.3-3.6 5.4-4.6 10.4-.6 5-4 10.1-3 10.4.6.2 4.1-3.3 7.1-3.6 11.6z"/>',
};

/** A piece drawn as SVG markup for a 0 0 40 40 box (kind 1..6, White when `white`). */
export function chessPieceSvg(kind: number, white: boolean): string {
  const fill = white ? INK.white : INK.black;
  const line = white ? INK.whiteLine : INK.blackLine;
  const shape = (SHAPES[Math.abs(kind)] ?? '').replace('{eye}', `<circle cx="19" cy="14.2" r="1.3" fill="${line}" stroke="none"/>`);
  return `<g fill="${fill}" stroke="${line}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${shape}${BASE}</g>`;
}

/** A plain-text stand-in for a piece where SVG can't be drawn (the chess symbols, kept as text rather than emoji). */
export function chessPieceSymbol(kind: number): string {
  return `${'♟♞♝♜♛♚'[Math.abs(kind) - 1] ?? ''}︎`;
}
