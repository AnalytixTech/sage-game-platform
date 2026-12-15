import { describe, expect, it } from 'vitest';
import { backRowFromNumber, Board, BISHOP, fromFen, KING, perft, ROOK, searchBest, startPosition } from '@sagegames/game-chess';

const perftOf = (fen: string, depth: number) => perft(new Board(fromFen(fen)), depth);

describe('chess engine: move generator', () => {
  it('counts the known move trees from the start', () => {
    const b = new Board(startPosition());
    expect([1, 2, 3].map((d) => perft(b, d))).toEqual([20, 400, 8902]);
    expect(perft(b, 4)).toBe(197281);
  });

  it('handles castling, en passant, promotion and pins in tricky positions', () => {
    expect(perftOf('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3)).toBe(97862);
    expect(perftOf('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4)).toBe(43238);
    expect(perftOf('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3)).toBe(9467);
    expect(perftOf('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3)).toBe(62379);
  });

  it('castles correctly from shuffled back rows', () => {
    expect(perftOf('bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9', 3)).toBe(12189);
    expect(perftOf('2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe - 1 9', 3)).toBe(18002);
  });

  it('makes and unmakes moves without trace', () => {
    const b = new Board(fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'));
    const before = { data: b.data(), key: b.key() };
    for (const m of b.legal()) {
      b.make(m);
      b.unmake(m);
      expect(b.key()).toBe(before.key);
    }
    expect(b.data()).toEqual(before.data);
  });

  it('builds all 960 back rows with bishops on both colours and the king between the rooks', () => {
    const rows = new Set<string>();
    for (let n = 0; n < 960; n++) {
      const row = backRowFromNumber(n);
      rows.add(row.join(''));
      const bishops = row.map((p, i) => (p === BISHOP ? i % 2 : -1)).filter((x) => x >= 0);
      expect(bishops.sort()).toEqual([0, 1]);
      const rooks = row.map((p, i) => (p === ROOK ? i : -1)).filter((x) => x >= 0);
      const king = row.indexOf(KING);
      expect(rooks[0] < king && king < rooks[1]).toBe(true);
    }
    expect(rows.size).toBe(960);
    expect(backRowFromNumber(518)).toEqual([ROOK, 2, BISHOP, 5, KING, BISHOP, 2, ROOK]);
  });
});

describe('chess engine: search', () => {
  it('finds mates on the back row', () => {
    const one = new Board(fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'));
    const r1 = searchBest(one, { maxDepth: 3, nodes: 20000 });
    expect(r1.move & 63).toBe(56);
    expect((r1.move >> 6) & 63).toBe(0);
    // The rook mates on the back row while the king guards the escape squares.
    const two = new Board(fromFen('5k2/8/5K2/8/8/8/8/1R6 w - - 0 1'));
    const r2 = searchBest(two, { maxDepth: 5, nodes: 60000 });
    expect(r2.score).toBeGreaterThan(29000);
  });

  it('takes a hanging queen and is deterministic', () => {
    const b = new Board(fromFen('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1'));
    const r = searchBest(b, { maxDepth: 3, nodes: 5000 });
    expect((r.move >> 6) & 63).toBe(27);
    expect(searchBest(new Board(fromFen('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1')), { maxDepth: 3, nodes: 5000 })).toEqual(r);
  });
});
