import { describe, expect, it } from 'vitest';
import { Board, chessPlayerMoves, chessRules as rules, ChessState, flipChess, fromFen } from '@sagegames/game-chess';
import {
  chessEvents,
  chessFrames,
  chessGuide,
  chessLayout,
  chessLead,
  chessLeadText,
  chessPaths,
  chessPieceName,
  chessPieceSvg,
  chessPieceSymbol,
  chessSquareLabel,
  chessSquareName,
  chessStatus,
  chessText,
  defaultLabels,
  friendLabels,
  guideFor,
} from '@sagegames/react-headless';

const sq = (name: string) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);
const move = (s: ChessState, from: string, to: string) => rules.reduce(s, { type: 'MOVE', payload: { from: sq(from), to: sq(to) } }, 0);
const text = chessText(defaultLabels);

function fromPosition(fen: string, extra: Partial<ChessState> = {}): ChessState {
  const data = fromFen(fen);
  const board = new Board(data);
  return { ...rules.init('pos', rules.parseConfig({})), board: data.board.slice(), side: data.side, castling: data.castling.slice(), ep: data.ep, halfmove: data.halfmove, trail: [board.key()], check: board.inCheck(), ...extra };
}

describe('chess headless', () => {
  it('names squares and pieces for screen readers', () => {
    expect(chessSquareName(0)).toBe('a8');
    expect(chessSquareName(63)).toBe('h1');
    expect(chessSquareName(sq('e4'))).toBe('e4');
    expect(chessPieceName(text, -2)).toBe('knight');
    expect(chessSquareLabel(text, defaultLabels, sq('g1'), 2)).toBe('g1, White knight');
    expect(chessSquareLabel(text, defaultLabels, sq('e4'), 0)).toBe('e4, empty');
  });

  it('puts your own side at the bottom of the keyboard layout', () => {
    expect(chessLayout(1)[sq('a1')]).toEqual([0, 1]);
    expect(chessLayout(-1)[sq('a1')]).toEqual([1, 0]);
    expect(chessLayout(-1)[sq('h8')]).toEqual([0, 1]);
  });

  it('gives each move one tap path, the promotions sharing one', () => {
    const s = fromPosition('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const moves = chessPlayerMoves(s);
    const paths = chessPaths(moves);
    expect(moves.filter((m) => m.from === sq('a7'))).toHaveLength(4);
    expect(paths.filter((p) => p[0] === sq('a7'))).toEqual([[sq('a7'), sq('a8')]]);
  });

  it('reports captures, check and the end of the game', () => {
    const s = fromPosition('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
    const next = rules.versus!.ply(s, { type: 'MOVE', payload: { from: sq('e4'), to: sq('d5') } })!.state;
    expect(chessEvents(s, next)).toEqual([{ kind: 'piecesCaptured', pieces: 1 }]);
    const lostOne = { ...next, lastMoves: next.lastMoves.map((m) => ({ ...m, by: 'cpu' as const })) };
    expect(chessEvents(s, lostOne)).toEqual([{ kind: 'piecesLost', pieces: 1 }]);
    const checking = fromPosition('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    const checked = rules.versus!.ply(checking, { type: 'MOVE', payload: { from: sq('a1'), to: sq('a8') } })!.state;
    expect(chessEvents(checking, checked)).toEqual([{ kind: 'check' }]);
    const promo = fromPosition('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const queened = rules.versus!.ply(promo, { type: 'MOVE', payload: { from: sq('a7'), to: sq('a8'), promo: 'q' } })!.state;
    expect(chessEvents(promo, queened)).toEqual([{ kind: 'crowned' }]);
    expect(chessEvents(s, { ...next, over: true })).toContainEqual({ kind: 'complete' });
  });

  it('says whose move it is, what the computer played, check and how it ended', () => {
    const s = rules.init('s', rules.parseConfig({}));
    expect(chessStatus(s, defaultLabels)).toBe('Your move: you play White');
    const after = move(s, 'e2', 'e4');
    expect(chessStatus(after, defaultLabels)).toBe(`Computer played ${after.lastMoves[1].san}. Your move`);
    expect(chessStatus(flipChess(after), defaultLabels)).toBe('Waiting for Computer to move');
    expect(chessStatus(flipChess(after), friendLabels(defaultLabels, 'Ada'))).toBe('Waiting for Ada to move');
    expect(chessStatus({ ...s, check: true }, defaultLabels)).toBe(text.inCheck);
    expect(chessStatus({ ...s, over: true, outcome: 'win', endReason: 'checkmate' }, defaultLabels)).toBe(text.wonMate);
    expect(chessStatus({ ...s, over: true, outcome: 'loss', endReason: 'checkmate' }, defaultLabels)).toBe('Checkmate: Computer wins');
    for (const end of ['stalemate', 'fifty', 'repetition', 'material'] as const) expect(chessStatus({ ...s, over: true, outcome: 'draw', endReason: end }, defaultLabels)).toBe(text[end]);
    expect(chessStatus(rules.init('b', rules.parseConfig({ colour: 'black' })), defaultLabels)).toMatch(/^Computer played .+\. Your move$/);
  });

  it('plays your move, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({}));
    const next = move(s, 'g1', 'f3');
    const frames = chessFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'cpu']);
    expect(frames[0].state.board[sq('f3')]).toBe(2);
    expect(frames[0].state.plies).toBe(1);
    expect(frames[1].state).toBe(next);
    expect(chessFrames(next, next)).toBeNull();
  });

  it('measures the material lead from your side', () => {
    const s = fromPosition('4k3/8/8/8/8/8/PPPPPPP1/RNBQKBNR w - - 0 1');
    expect(chessLead(s)).toBe(38);
    expect(chessLead({ ...s, you: -1 })).toBe(-38);
    expect(chessLeadText(s, defaultLabels)).toBe('+38');
    expect(chessLeadText({ ...s, you: -1 }, defaultLabels)).toBe('−38');
    expect(chessLeadText(rules.init('e', rules.parseConfig({})), defaultLabels)).toBe('even');
  });

  it('draws every piece in both colours', () => {
    for (let k = 1; k <= 6; k++) {
      expect(chessPieceSvg(k, true)).toContain('#fbf7ee');
      expect(chessPieceSvg(-k, false)).toContain('#2b2723');
      expect(chessPieceSvg(k, true)).not.toMatch(/script|href|url\(/);
      expect(chessPieceSymbol(k)).toHaveLength(2);
    }
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(chessGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_chess_001', { shuffled: true })!.steps.map((s) => s.title)).toContain('Shuffled back row');
    expect(chessGuide.steps.length).toBeGreaterThanOrEqual(3);
    expect(chessGuide.steps.length).toBeLessThanOrEqual(6);
  });
});
