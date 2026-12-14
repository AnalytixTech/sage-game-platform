import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  applyMove,
  chooseComputerMove,
  DRAUGHTS_RULES,
  DraughtsPiece,
  draughtsPlayerMoves,
  draughtsRules,
  DraughtsRuleSet,
  DraughtsState,
  initialBoard,
  isDark,
  legalMoves,
  piecesPerSide,
} from '@sagegames/game-draughts';
import { createRng } from '@sagegames/engine';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const blank = (size: 8 | 10) => new Array(size * size).fill(0) as DraughtsPiece[];
const sq = (size: number, r: number, c: number) => r * size + c;
const onBoard = (s: DraughtsState) => s.board.filter((p) => p !== 0).length;
const withBoard = (rules: DraughtsRuleSet, board: DraughtsPiece[], seed = 'set'): DraughtsState => ({
  ...draughtsRules.init(seed, draughtsRules.parseConfig({ rules })),
  board,
});
const landings = (moves: { path: number[] }[]) => moves.map((m) => m.path[m.path.length - 1]).sort((a, b) => a - b);

describe('draughts: config and setup', () => {
  it('defaults to African rules at medium', () => {
    expect(draughtsRules.parseConfig({})).toEqual({ rules: 'african', level: 'medium', mustCapture: true, flyingKings: true });
    expect(draughtsRules.parseConfig({ rules: 'kenyan', level: 'hard' })).toMatchObject({ rules: 'kenyan', level: 'hard' });
  });

  it('rejects unknown rule sets and levels', () => {
    expect(() => draughtsRules.parseConfig({ rules: 'checkers' })).toThrow();
    expect(() => draughtsRules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('sets up 20 pieces a side on 10x10 and 12 on 8x8, on dark squares only', () => {
    for (const size of [8, 10] as const) {
      const b = initialBoard(size);
      expect(b.filter((p) => p === 1)).toHaveLength(piecesPerSide(size));
      expect(b.filter((p) => p === -1)).toHaveLength(piecesPerSide(size));
      b.forEach((p, i) => {
        if (p !== 0) expect(isDark(size, i)).toBe(true);
      });
    }
    expect(draughtsRules.init('s', draughtsRules.parseConfig({ rules: 'international' })).size).toBe(10);
    expect(draughtsRules.init('s', draughtsRules.parseConfig({ rules: 'tanzanian' })).size).toBe(8);
  });

  it('only accepts MOVE with squares on the board', () => {
    expect(draughtsRules.parseAction('MOVE', { from: 61, path: [50] })).toEqual({ type: 'MOVE', payload: { from: 61, path: [50] } });
    expect(draughtsRules.parseAction('MOVE', { from: 100, path: [50] })).toBeNull();
    expect(draughtsRules.parseAction('MOVE', { from: 61, path: [] })).toBeNull();
    expect(draughtsRules.parseAction('MOVE', { from: 61, path: [-1] })).toBeNull();
    expect(draughtsRules.parseAction('JUMP', { from: 61, path: [50] })).toBeNull();
  });

  it('opens with nine moves for each side on 10x10 and seven on 8x8', () => {
    expect(legalMoves(initialBoard(10), 10, 1, DRAUGHTS_RULES.african)).toHaveLength(9);
    expect(legalMoves(initialBoard(10), 10, -1, DRAUGHTS_RULES.african)).toHaveLength(9);
    expect(legalMoves(initialBoard(8), 8, 1, DRAUGHTS_RULES.tanzanian)).toHaveLength(7);
  });
});

describe('draughts: captures', () => {
  it('makes captures compulsory', () => {
    const b = blank(8);
    b[sq(8, 5, 4)] = 1;
    b[sq(8, 4, 5)] = -1;
    b[sq(8, 6, 1)] = 1;
    const moves = legalMoves(b, 8, 1, DRAUGHTS_RULES.tanzanian);
    expect(moves).toEqual([{ from: sq(8, 5, 4), path: [sq(8, 3, 6)], captured: [sq(8, 4, 5)], crowned: false }]);
  });

  it('lets men capture backwards under African rules but not Tanzanian', () => {
    const at = (size: 8 | 10) => {
      const b = blank(size);
      b[sq(size, 4, 3)] = 1;
      b[sq(size, 5, 4)] = -1;
      return b;
    };
    expect(legalMoves(at(10), 10, 1, DRAUGHTS_RULES.african).map((m) => m.captured)).toEqual([[sq(10, 5, 4)]]);
    expect(legalMoves(at(8), 8, 1, DRAUGHTS_RULES.tanzanian).every((m) => m.captured.length === 0)).toBe(true);
  });

  it('international rules force the capture that takes most pieces', () => {
    const b = blank(10);
    b[sq(10, 7, 2)] = 1;
    b[sq(10, 6, 1)] = -1; // one piece
    b[sq(10, 6, 3)] = -1; // two pieces in a row
    b[sq(10, 4, 5)] = -1;
    const any = legalMoves(b, 10, 1, DRAUGHTS_RULES.african);
    expect(any.map((m) => m.captured.length).sort()).toEqual([1, 2]);
    const most = legalMoves(b, 10, 1, DRAUGHTS_RULES.international);
    expect(most).toHaveLength(1);
    expect(most[0].path).toEqual([sq(10, 5, 4), sq(10, 3, 6)]);
    expect(most[0].captured).toEqual([sq(10, 6, 3), sq(10, 4, 5)]);
  });

  it('Mozambican rules weigh a king as two when choosing the capture', () => {
    const b = blank(8);
    b[sq(8, 5, 2)] = 1;
    b[sq(8, 4, 1)] = -2;
    b[sq(8, 4, 3)] = -1;
    expect(legalMoves(b, 8, 1, DRAUGHTS_RULES.tanzanian)).toHaveLength(2);
    const weighted = legalMoves(b, 8, 1, DRAUGHTS_RULES.mozambican);
    expect(weighted.map((m) => m.captured)).toEqual([[sq(8, 4, 1)]]);
  });

  it('kings fly and land anywhere beyond, except under Kenyan rules', () => {
    const b10 = blank(10);
    b10[sq(10, 9, 0)] = 2;
    b10[sq(10, 6, 3)] = -1;
    const flying = legalMoves(b10, 10, 1, DRAUGHTS_RULES.african);
    expect(flying).toHaveLength(6);
    expect(flying.every((m) => m.captured[0] === sq(10, 6, 3))).toBe(true);

    const b8 = blank(8);
    b8[sq(8, 7, 0)] = 2;
    b8[sq(8, 4, 3)] = -1;
    expect(landings(legalMoves(b8, 8, 1, DRAUGHTS_RULES.tanzanian))).toEqual([sq(8, 3, 4), sq(8, 2, 5), sq(8, 1, 6), sq(8, 0, 7)].sort((a, c) => a - c));
    expect(landings(legalMoves(b8, 8, 1, DRAUGHTS_RULES.kenyan))).toEqual([sq(8, 3, 4)]);
  });

  it('kings move any distance when there is nothing to take', () => {
    const b = blank(8);
    b[sq(8, 7, 0)] = 2;
    expect(legalMoves(b, 8, 1, DRAUGHTS_RULES.tanzanian)).toHaveLength(7);
  });

  it('crowning mid-capture stops the move under African rules and carries on under International', () => {
    const b = blank(10);
    b[sq(10, 2, 1)] = 1;
    b[sq(10, 1, 2)] = -1;
    b[sq(10, 1, 4)] = -1;
    const african = legalMoves(b, 10, 1, DRAUGHTS_RULES.african);
    expect(african).toEqual([{ from: sq(10, 2, 1), path: [sq(10, 0, 3)], captured: [sq(10, 1, 2)], crowned: true }]);
    const intl = legalMoves(b, 10, 1, DRAUGHTS_RULES.international);
    expect(intl).toEqual([{ from: sq(10, 2, 1), path: [sq(10, 0, 3), sq(10, 2, 5)], captured: [sq(10, 1, 2), sq(10, 1, 4)], crowned: false }]);
    expect(applyMove(b, african[0])[sq(10, 0, 3)]).toBe(2);
  });

  it('a piece is never jumped twice in one move', () => {
    const b = blank(10);
    b[sq(10, 9, 0)] = 2;
    b[sq(10, 7, 2)] = -1;
    for (const m of legalMoves(b, 10, 1, DRAUGHTS_RULES.african)) expect(new Set(m.captured).size).toBe(m.captured.length);
  });
});

describe('draughts: the game', () => {
  it('the computer answers in the same step', () => {
    const s = draughtsRules.init('reply', draughtsRules.parseConfig({}));
    const first = draughtsPlayerMoves(s)[0];
    const next = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: first.from, path: first.path } }, 1000);
    expect(next.moves).toBe(1);
    expect(next.plies).toBe(2);
    expect(next.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
    expect(onBoard(next)).toBe(40);
  });

  it('ignores illegal moves and moves after the game is over', () => {
    const s = draughtsRules.init('noop', draughtsRules.parseConfig({}));
    expect(draughtsRules.reduce(s, { type: 'MOVE', payload: { from: sq(10, 6, 1), path: [sq(10, 4, 1)] } }, 0)).toBe(s);
    expect(draughtsRules.reduce(s, { type: 'MOVE', payload: { from: 0, path: [11] } }, 0)).toBe(s);
    const over = { ...s, over: true };
    const m = draughtsPlayerMoves(s)[0];
    expect(draughtsRules.reduce(over, { type: 'MOVE', payload: { from: m.from, path: m.path } }, 0)).toBe(over);
    expect(draughtsPlayerMoves(over)).toEqual([]);
  });

  it('taking the last piece wins', () => {
    const b = blank(8);
    b[sq(8, 5, 4)] = 1;
    b[sq(8, 4, 5)] = -1;
    const s = withBoard('tanzanian', b);
    const next = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: sq(8, 5, 4), path: [sq(8, 3, 6)] } }, 0);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.captured).toEqual([1, 0]);
  });

  it('Ghanaian rules: leaving the opponent one piece wins', () => {
    const b = blank(10);
    b[sq(10, 5, 4)] = 1;
    b[sq(10, 7, 0)] = 1;
    b[sq(10, 4, 5)] = -1;
    b[sq(10, 0, 1)] = -1;
    const action = { type: 'MOVE' as const, payload: { from: sq(10, 5, 4), path: [sq(10, 3, 6)] } };
    const gh = draughtsRules.reduce(withBoard('ghanaian', b), action, 0);
    expect(gh.over).toBe(true);
    expect(gh.outcome).toBe('win');
    expect(gh.endReason).toBe('last_piece');
    const af = draughtsRules.reduce(withBoard('african', b), action, 0);
    expect(af.over).toBe(false);
    expect(af.plies).toBe(2);
  });

  it('a side with no moves loses', () => {
    const b = blank(8);
    b[sq(8, 0, 7)] = -1; // the computer's man is stuck in the corner behind your men
    b[sq(8, 1, 6)] = 1;
    b[sq(8, 2, 5)] = 1;
    b[sq(8, 6, 1)] = 1;
    const s = withBoard('tanzanian', b);
    const next = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: sq(8, 6, 1), path: [sq(8, 5, 0)] } }, 0);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.endReason).toBe('no_moves');
  });

  it('kings shuffling without a capture draw after 50 plies', () => {
    const b = blank(10);
    b[sq(10, 9, 2)] = 2;
    b[sq(10, 0, 1)] = -2; // never on a line through square (8, 1), so it can't capture there
    let s: DraughtsState = { ...withBoard('african', b, 'quiet'), quietPlies: 48 };
    s = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: sq(10, 9, 2), path: [sq(10, 8, 1)] } }, 0);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('draw');
    expect(s.endReason).toBe('no_progress');
  });

  it('Mozambican rules: three kings against one must win within 13 moves', () => {
    const b = blank(8);
    b[sq(8, 7, 0)] = -2;
    b[sq(8, 0, 1)] = 2;
    b[sq(8, 0, 3)] = 2;
    b[sq(8, 0, 5)] = 2;
    let s: DraughtsState = { ...withBoard('mozambican', b, 'kings'), kingsVsKing: 12 };
    const m = draughtsPlayerMoves(s).find((x) => x.captured.length === 0)!;
    s = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: m.from, path: m.path } }, 0);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('draw');
    expect(s.endReason).toBe('kings_limit');
  });

  it('the computer is deterministic for a seed and ply, and only plays legal moves', () => {
    const b = initialBoard(10);
    const spec = DRAUGHTS_RULES.african;
    const a = chooseComputerMove(b, 10, spec, 'hard', 'fixed', 1);
    expect(chooseComputerMove(b, 10, spec, 'hard', 'fixed', 1)).toEqual(a);
    expect(legalMoves(b, 10, -1, spec)).toContainEqual(a);
  });

  it('the computer takes a free piece and avoids giving one away', () => {
    const b = blank(8);
    b[sq(8, 2, 3)] = -1;
    b[sq(8, 3, 4)] = 1; // free to take
    b[sq(8, 7, 0)] = 1;
    b[sq(8, 0, 7)] = -1;
    const m = chooseComputerMove(b, 8, DRAUGHTS_RULES.tanzanian, 'medium', 'cap', 3);
    expect(m.captured).toEqual([sq(8, 3, 4)]);
  });

  it('the computer beats a random player', () => {
    let losses = 0;
    for (let g = 0; g < 4; g++) {
      let s = draughtsRules.init(`strength-${g}`, draughtsRules.parseConfig({ rules: 'tanzanian', level: 'medium' }));
      const rng = createRng(`random-${g}`);
      let guard = 0;
      while (!s.over && guard++ < 300) {
        const moves = draughtsPlayerMoves(s);
        const m = moves[rng.int(moves.length)];
        s = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: m.from, path: m.path } }, 0);
      }
      if (s.outcome === 'loss') losses += 1;
    }
    expect(losses).toBeGreaterThanOrEqual(3);
  });

  it('scores pieces taken, the outcome and the level', () => {
    const base = draughtsRules.init('score', draughtsRules.parseConfig({ level: 'hard' }));
    const won: DraughtsState = { ...base, captured: [20, 6], over: true, outcome: 'win' };
    expect(draughtsRules.score(won)).toBe((400 + 500) * 2);
    expect(draughtsRules.result(won)).toEqual({ outcome: 'win', piecesCaptured: 20, piecesLost: 6, moves: 0, rules: 'african', level: 'hard' });
    expect(draughtsRules.progress(won)).toBe(1);
    const drawn: DraughtsState = { ...base, captured: [10, 10], over: true, outcome: 'draw' };
    expect(draughtsRules.score(drawn)).toBe((200 + 200) * 2);
    expect(draughtsRules.score(base)).toBe(0);
  });

  it('a full game replays identically on the server', () => {
    const { runtime, clock, config } = startGame(draughtsRules, 'full', { rules: 'kenyan', level: 'easy' });
    let guard = 0;
    while (!runtime.getSnapshot().over && guard++ < 250) {
      const moves = draughtsPlayerMoves(runtime.getSnapshot().state);
      const m = moves[guard % moves.length];
      clock.wait(400);
      runtime.dispatch('MOVE', { from: m.from, path: m.path });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expectReplayMatches(runtime, 'full', config);
  });

  it('property: random play never creates pieces and replays identically', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<DraughtsRuleSet>('african', 'ghanaian', 'tanzanian', 'kenyan', 'mozambican', 'international'),
        fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(40)), { maxLength: 25 }),
        (rules, steps) => {
          const { runtime, clock, config } = startGame(draughtsRules, 'prop', { rules, level: 'easy' });
          const total = 2 * piecesPerSide(DRAUGHTS_RULES[rules].size);
          for (const [wait, pick] of steps) {
            clock.wait(wait);
            const moves = draughtsPlayerMoves(runtime.getSnapshot().state);
            if (moves.length === 0) break;
            const m = moves[pick % moves.length];
            runtime.dispatch('MOVE', { from: m.from, path: m.path });
            const s = runtime.getSnapshot().state;
            expect(onBoard(s) + s.captured[0] + s.captured[1]).toBe(total);
          }
          const out = expectReplayMatches(runtime, 'prop', config);
          expect(out.score).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 30 }
    );
  });
});

describe('draughts: battle view', () => {
  it('drops the seed and the clock but keeps the board and score', () => {
    let s = draughtsRules.init('view', draughtsRules.parseConfig({}));
    const m = draughtsPlayerMoves(s)[0];
    s = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: m.from, path: m.path } }, 500);
    const v = draughtsRules.view!(s);
    expect(v.seed).toBe('');
    expect(v.board).toEqual(s.board);
    expect(draughtsRules.score(v)).toBe(draughtsRules.score(s));
    expect(JSON.stringify(draughtsRules.view!(draughtsRules.advance(s, 9000)))).toBe(JSON.stringify(v));
  });
});
