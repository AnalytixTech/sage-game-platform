import { describe, expect, it } from 'vitest';
import { DRAUGHTS_RULES, DraughtsPiece, draughtsPlayerMoves, draughtsRules, draughtsSpec, legalMoves } from '@sagegames/game-draughts';

const blank = (size: 8 | 10) => new Array(size * size).fill(0) as DraughtsPiece[];
const sq = (size: number, r: number, c: number) => r * size + c;

describe('draughts: rule switches', () => {
  it('with must-capture off, plain moves stand beside the capture', () => {
    const b = blank(8);
    b[sq(8, 5, 4)] = 1;
    b[sq(8, 4, 5)] = -1;
    b[sq(8, 6, 1)] = 1;
    const spec = { ...DRAUGHTS_RULES.tanzanian, mustCapture: false };
    const moves = legalMoves(b, 8, 1, spec);
    expect(moves.some((m) => m.captured.length > 0)).toBe(true);
    expect(moves.some((m) => m.captured.length === 0)).toBe(true);
  });

  it('with flying kings off, a king steps and jumps one square', () => {
    const b = blank(8);
    b[sq(8, 7, 0)] = 2;
    expect(legalMoves(b, 8, 1, { ...DRAUGHTS_RULES.tanzanian, flyingKings: false })).toHaveLength(1);
    b[sq(8, 6, 1)] = -1;
    const jumps = legalMoves(b, 8, 1, { ...DRAUGHTS_RULES.tanzanian, flyingKings: false });
    expect(jumps.map((m) => m.path[m.path.length - 1])).toEqual([sq(8, 5, 2)]);
  });

  it('keeps the switches for the game and plays by them', () => {
    const s = draughtsRules.init('s', draughtsRules.parseConfig({ mustCapture: false, flyingKings: false }));
    expect(draughtsSpec(s)).toMatchObject({ mustCapture: false, flyingKings: false });
    expect(draughtsSpec({ rules: 'african' })).toBe(DRAUGHTS_RULES.african);
    expect(draughtsPlayerMoves(s).length).toBeGreaterThan(0);
    expect(() => draughtsRules.parseConfig({ flyingKings: 1 })).toThrow();
  });
});
