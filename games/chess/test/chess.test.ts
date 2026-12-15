import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  Board,
  CHESS_GAME_ID,
  chessBoard,
  chessCaptured,
  chessMovePayload,
  chessPlayerMoves,
  chessRules as rules,
  ChessLevel,
  ChessPromo,
  ChessState,
  chooseChessMove,
  flipChess,
  fromFen,
  KING,
  KNIGHT,
  playChessMove,
  QUEEN,
  ROOK,
} from '@sagegames/game-chess';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const sq = (name: string) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);
const move = (s: ChessState, from: string, to: string, promo?: ChessPromo) => rules.reduce(s, { type: 'MOVE', payload: promo ? { from: sq(from), to: sq(to), promo } : { from: sq(from), to: sq(to) } }, 0);

/** A game state from a position, you playing White (or the side given). */
function fromPosition(fen: string, extra: Partial<ChessState> = {}): ChessState {
  const data = fromFen(fen);
  const board = new Board(data);
  return {
    ...rules.init('pos', rules.parseConfig({})),
    board: data.board.slice(),
    side: data.side,
    castling: data.castling.slice(),
    ep: data.ep,
    halfmove: data.halfmove,
    trail: [board.key()],
    check: board.inCheck(),
    ...extra,
  };
}

/** A move for whichever side is to move, through the two-person rules (null when illegal). */
function ply(s: ChessState, from: string, to: string, promo?: ChessPromo): ChessState | null {
  const mine = s.side === s.you;
  const played = rules.versus!.ply(mine ? s : flipChess(s), { type: 'MOVE', payload: promo ? { from: sq(from), to: sq(to), promo } : { from: sq(from), to: sq(to) } });
  if (!played) return null;
  return mine ? played.state : flipChess(played.state);
}

describe('chess: setup', () => {
  it('defaults to medium, White, and the usual back row', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', colour: 'white', shuffled: false });
    expect(() => rules.parseConfig({ level: 'master' })).toThrow();
    expect(() => rules.parseConfig({ colour: 'red' })).toThrow();
    expect(() => rules.parseConfig({ shuffled: 'yes' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.backRow).toBe(518);
    expect(s.board.slice(56)).toEqual([ROOK, KNIGHT, 3, QUEEN, KING, 3, KNIGHT, ROOK]);
    expect(s.board.slice(0, 8)).toEqual([-ROOK, -KNIGHT, -3, -QUEEN, -KING, -3, -KNIGHT, -ROOK]);
    expect(chessPlayerMoves(s)).toHaveLength(20);
    expect(s.you).toBe(1);
    expect(CHESS_GAME_ID).toBe('game_chess_001');
  });

  it('playing Black, the computer opens', () => {
    const s = rules.init('b', rules.parseConfig({ colour: 'black' }));
    expect(s.you).toBe(-1);
    expect(s.side).toBe(-1);
    expect(s.plies).toBe(1);
    expect(s.lastMoves[0].by).toBe('cpu');
    expect(chessPlayerMoves(s)).toHaveLength(20);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { from: 52, to: 36 })).toEqual({ type: 'MOVE', payload: { from: 52, to: 36 } });
    expect(rules.parseAction('MOVE', { from: 8, to: 0, promo: 'n' })).toEqual({ type: 'MOVE', payload: { from: 8, to: 0, promo: 'n' } });
    expect(rules.parseAction('MOVE', { from: 8, to: 0, promo: 'k' })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 64, to: 0 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: '1', to: 0 })).toBeNull();
    expect(rules.parseAction('PASS', {})).toBeNull();
  });
});

describe('chess: moves', () => {
  it('plays your move and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), 'e2', 'e4');
    expect(s.board[sq('e4')]).toBe(1);
    expect(s.plies).toBe(2);
    expect(s.side).toBe(1);
    expect(s.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
    expect(s.lastMoves[0].san).toBe('e4');
  });

  it('ignores illegal moves, the other side’s pieces and moves after the end', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(move(s, 'e2', 'e5')).toBe(s);
    expect(move(s, 'e7', 'e5')).toBe(s);
    expect(move(s, 'e1', 'e2')).toBe(s);
    expect(move(s, 'b1', 'b1')).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, 'e2', 'e4')).toBe(done);
  });

  it('won’t let you leave your king in check', () => {
    // The bishop on b4 pins the knight on c3 to the king on e1.
    const s = fromPosition('4k3/8/8/8/1b6/2N5/8/4K3 w - - 0 1');
    expect(move(s, 'c3', 'e4')).toBe(s);
    expect(move(s, 'e1', 'f1')).not.toBe(s);
  });

  it('castles on either wing, by the king’s square or onto its rook, and loses the right after a king move', () => {
    const s = fromPosition('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
    const kingSide = playChessMove(s, chessPlayerMoves(s).find((m) => m.from === sq('e1') && m.target === sq('g1'))!.move);
    expect(kingSide.board[sq('g1')]).toBe(KING);
    expect(kingSide.board[sq('f1')]).toBe(ROOK);
    expect(kingSide.board[sq('h1')]).toBe(0);
    expect(kingSide.castling.slice(0, 2)).toEqual([-1, -1]);
    expect(kingSide.lastMoves[0].san).toBe('O-O');
    const byRook = ply(s, 'e1', 'a1')!;
    expect(byRook.board[sq('c1')]).toBe(KING);
    expect(byRook.board[sq('d1')]).toBe(ROOK);
    expect(byRook.lastMoves[0].san).toBe('O-O-O');
    const stepped = ply(ply(ply(ply(s, 'e1', 'f1')!, 'a8', 'b8')!, 'f1', 'e1')!, 'b8', 'a8')!;
    expect(stepped.board).toEqual(s.board);
    expect(ply(stepped, 'e1', 'g1')).toBeNull();
  });

  it('may not castle out of, through or into check', () => {
    // The black rook on f8 watches f1, which the king crosses to castle on the king's side.
    const s = fromPosition('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(ply(s, 'e1', 'g1')).toBeNull();
    expect(ply(s, 'e1', 'c1')).not.toBeNull();
    const checked = fromPosition('4k3/4r3/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(ply(checked, 'e1', 'c1')).toBeNull();
    expect(ply(checked, 'e1', 'g1')).toBeNull();
  });

  it('takes en passant only straight after the double step', () => {
    const s = fromPosition('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', { you: -1 });
    const doubled = ply(s, 'd7', 'd5')!;
    expect(doubled.ep).toBe(sq('d6'));
    const took = ply(doubled, 'e5', 'd6')!;
    expect(took.board[sq('d6')]).toBe(1);
    expect(took.board[sq('d5')]).toBe(0);
    expect(took.lastMoves.at(-1)!.san).toBe('exd6');
    expect(took.lastMoves.at(-1)!.captured).toBe(1);
    // A move later the chance has gone.
    const waited = ply(ply(doubled, 'e1', 'f1')!, 'e8', 'f8')!;
    expect(ply(waited, 'e5', 'd6')).toBeNull();
  });

  it('promotes to the piece you choose and needs a choice', () => {
    const s = fromPosition('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(ply(s, 'a7', 'a8')).toBeNull();
    const knight = ply(s, 'a7', 'a8', 'n')!;
    expect(knight.board[sq('a8')]).toBe(KNIGHT);
    expect(knight.lastMoves[0].san).toBe('a8=N');
    expect(ply(s, 'a7', 'a8', 'q')!.board[sq('a8')]).toBe(QUEEN);
    expect(chessPlayerMoves(s).filter((m) => m.from === sq('a7')).map((m) => chessMovePayload(m).promo).sort()).toEqual(['b', 'n', 'q', 'r']);
  });

  it('writes moves in standard notation, telling twin pieces apart', () => {
    const s = fromPosition('4k3/8/8/8/8/8/8/R4RK1 w - - 0 1');
    expect(ply(s, 'a1', 'd1')!.lastMoves[0].san).toBe('Rad1');
    expect(ply(s, 'f1', 'd1')!.lastMoves[0].san).toBe('Rfd1');
    expect(ply(s, 'f1', 'f8')!.lastMoves[0].san).toBe('Rf8+');
    expect(ply(s, 'f1', 'f8')!.check).toBe(true);
  });
});

describe('chess: the end of the game', () => {
  it('checkmate wins, with the score', () => {
    const s = fromPosition('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', { level: 'easy', moves: 9 });
    const won = move(s, 'a1', 'a8');
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.endReason).toBe('checkmate');
    expect(won.lastMoves.at(-1)!.san).toBe('Ra8#');
    // 600 + (400 - 5 x 10) on easy
    expect(rules.score(won)).toBe(950);
    expect(rules.result(won)).toEqual({ outcome: 'win', moves: 10, level: 'easy', endReason: 'checkmate', shuffled: false });
    expect(rules.achievements!.filter((a) => a.earned(rules.result(won), 950)).map((a) => a.id)).toEqual(['chess_first_win', 'chess_quick']);
  });

  it('stalemate is a draw', () => {
    const s = fromPosition('k7/2Q5/8/8/8/8/8/7K w - - 0 1');
    const drawn = move(s, 'c7', 'b6');
    expect(drawn.over).toBe(true);
    expect(drawn.outcome).toBe('draw');
    expect(drawn.endReason).toBe('stalemate');
    expect(rules.score({ ...drawn, level: 'medium' })).toBe(375);
  });

  it('a lone king against king and bishop can’t be mated: a draw', () => {
    const s = fromPosition('7k/8/8/8/8/8/1r6/B6K w - - 0 1');
    const drawn = move(s, 'a1', 'b2');
    expect(drawn.endReason).toBe('material');
    expect(drawn.outcome).toBe('draw');
    // Two knights can still mate (with help), so play goes on.
    expect(new Board(fromFen('7k/8/8/8/8/8/8/NN5K w - - 0 1')).deadPosition()).toBe(false);
    expect(new Board(fromFen('7k/8/8/4b3/8/8/8/B6K w - - 0 1')).deadPosition()).toBe(true);
  });

  it('fifty moves by each side without a capture or pawn move is a draw', () => {
    const s = fromPosition('k7/8/8/8/8/8/8/R6K w - - 99 80');
    const drawn = move(s, 'a1', 'b1');
    expect(drawn.endReason).toBe('fifty');
    expect(drawn.outcome).toBe('draw');
    const fresh = move({ ...s, halfmove: 10 }, 'a1', 'b1');
    expect(fresh.over).toBe(false);
  });

  it('the same position three times is a draw', () => {
    let s: ChessState | null = rules.init('r', rules.parseConfig({}));
    const dance = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
    for (let round = 0; round < 2; round++)
      for (const [from, to] of dance) {
        expect(s!.over).toBe(false);
        s = ply(s!, from, to);
      }
    expect(s!.over).toBe(true);
    expect(s!.endReason).toBe('repetition');
  });

  it('counts the pieces each side has lost', () => {
    const s = fromPosition('4k3/8/8/8/8/8/PPPPPPP1/RNBQKBNR w - - 0 1');
    expect(chessCaptured(s)).toEqual({ white: [1], black: [5, 4, 4, 3, 3, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1] });
  });
});

describe('chess: the shuffled back row', () => {
  it('starts from a back row chosen by the seed, the same for both sides', () => {
    const rows = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const s = rules.init(`shuffle-${i}`, rules.parseConfig({ shuffled: true }));
      rows.add(s.backRow);
      for (let c = 0; c < 8; c++) expect(s.board[c]).toBe(-s.board[56 + c]);
      const king = s.board.slice(56).indexOf(KING);
      expect(s.castling[0] - 56).toBeGreaterThan(king);
      expect(s.castling[1] - 56).toBeLessThan(king);
    }
    expect(rows.size).toBeGreaterThan(8);
    expect(rules.init('shuffle-0', rules.parseConfig({ shuffled: true })).backRow).toBe(rules.init('shuffle-0', rules.parseConfig({ shuffled: true })).backRow);
  });

  it('castles by moving the king onto its own rook, ending on the usual squares', () => {
    const s = fromPosition('r5kr/pppppppp/8/8/8/8/PPPPPPPP/R5KR w HAha - 0 1', { shuffled: true });
    const targets = chessPlayerMoves(s).filter((m) => m.from === sq('g1')).map((m) => m.target);
    expect(targets).toContain(sq('h1'));
    expect(targets).toContain(sq('a1'));
    const short = ply(s, 'g1', 'h1')!;
    expect(short.board[sq('g1')]).toBe(KING);
    expect(short.board[sq('f1')]).toBe(ROOK);
    expect(short.board[sq('h1')]).toBe(0);
    const long = ply(s, 'g1', 'a1')!;
    expect(long.board[sq('c1')]).toBe(KING);
    expect(long.board[sq('d1')]).toBe(ROOK);
    expect(long.board[sq('a1')]).toBe(0);
  });
});

/** You play at `you` with the computer's own search, against the computer at `cpu`. */
function playMatch(seed: string, you: ChessLevel, cpu: ChessLevel, colour: 'white' | 'black' = 'white') {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, colour }));
  let slowest = 0;
  while (!s.over && s.plies < 400) {
    const m = chooseChessMove(s, you, `you-${seed}`);
    const before = s;
    const payload = chessMovePayload(chessPlayerMoves(s).find((c) => c.move === m)!);
    const t0 = performance.now();
    s = rules.reduce(s, { type: 'MOVE', payload }, 0);
    slowest = Math.max(slowest, performance.now() - t0);
    expect(s).not.toBe(before);
  }
  return { s, slowest };
}

describe('chess: computer strength and speed', () => {
  it('plays legal full games at every level, and hard beats easy', () => {
    // Warm up the engine once so the timing below is the steady speed.
    chooseChessMove(rules.init('warm', rules.parseConfig({ level: 'hard' })));
    let slowestHard = 0;
    for (let g = 0; g < 3; g++) {
      const hardCpu = playMatch(`e${g}`, 'easy', 'hard', g % 2 ? 'black' : 'white');
      expect(hardCpu.s.outcome).toBe('loss');
      slowestHard = Math.max(slowestHard, hardCpu.slowest);
      const easyCpu = playMatch(`h${g}`, 'hard', 'easy');
      expect(easyCpu.s.outcome).toBe('win');
    }
    const medium = playMatch('m0', 'medium', 'medium');
    expect(medium.s.plies).toBeGreaterThan(10);
    // Each timed step is your move plus the computer's hard reply.
    expect(slowestHard).toBeLessThan(200);
  }, 120_000);

  it('the computer takes a free queen and mates when it can', () => {
    const queen = fromPosition('4k3/8/8/3Q4/8/8/3r4/4K3 b - - 0 1', { you: 1 });
    for (const level of ['medium', 'hard'] as const) expect(chooseChessMove({ ...queen, level })).toBe(chessBoard(queen).legal().find((m) => (m & 63) === sq('d2') && ((m >> 6) & 63) === sq('d5')));
    const mate = fromPosition('r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', { you: 1 });
    const m = chooseChessMove({ ...mate, level: 'hard' });
    expect(playChessMove(mate, m).endReason).toBe('checkmate');
  });
});

describe('chess: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard', shuffled: true });
    for (let k = 0; k < 10 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(800);
      const open = chessPlayerMoves(runtime.getSnapshot().state);
      runtime.dispatch('MOVE', chessMovePayload(open[(k * 7) % open.length]));
    }
    expect(runtime.getSnapshot().state.plies).toBe(20);
    expectReplayMatches(runtime, 'replay', config);
    const a = move(rules.init('same', rules.parseConfig({ level: 'medium' })), 'd2', 'd4');
    const b = move(rules.init('same', rules.parseConfig({ level: 'medium' })), 'd2', 'd4');
    expect(a).toEqual(b);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), 'e2', 'e4');
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns; the second player is Black and can win', () => {
    let m = versusInit(rules, 'vs', rules.parseConfig({ colour: 'black' }));
    expect((m.s as ChessState).you).toBe(-1);
    // Two-person play always gives seat 0 White, whatever the host asked for.
    m = versusInit(rules, 'vs', rules.parseConfig({ ...{ colour: 'black' }, ...rules.versus!.config }));
    const at = (from: string, to: string) => ['MOVE', { from: sq(from), to: sq(to) }] as [string, unknown];
    m = versusMove(rules, m, { seat: 0, action: at('f2', 'f3') })!;
    expect(versusMove(rules, m, { seat: 0, action: at('e2', 'e4') })).toBeNull();
    expect(versusMove(rules, m, { seat: 1, action: at('e2', 'e4') })).toBeNull();
    m = versusMove(rules, m, { seat: 1, action: at('e7', 'e5') })!;
    m = versusMove(rules, m, { seat: 0, action: at('g2', 'g4') })!;
    m = versusMove(rules, m, { seat: 1, action: at('d8', 'h4') })!;
    expect(m.winner).toBe(1);
    const s = m.s as ChessState;
    expect(s.endReason).toBe('checkmate');
    expect(s.outcome).toBe('loss');
    expect(flipChess(flipChess(s))).toEqual(s);
    expect(flipChess(s).outcome).toBe('win');
  });
});
