import { describe, expect, it } from 'vitest';
import { applyMove, ayoRules, legalMoves, positionOf, sow } from '@sagegames/game-ayo';

describe('ayo: rule switches', () => {
  it('a big sowing skips its starting pit unless that switch is off', () => {
    const pits = new Array(12).fill(0);
    pits[0] = 12;
    const skipped = sow(pits, 0);
    expect(skipped.pits[0]).toBe(0);
    expect(skipped.pits[1]).toBe(2);
    expect(skipped.last).toBe(1);
    const kept = sow(pits, 0, false);
    expect(kept.pits[0]).toBe(1);
    expect(kept.pits[1]).toBe(1);
    expect(kept.last).toBe(0);
  });

  it('captures run back along the row unless chain captures are off', () => {
    const pits = [1, 1, 1, 1, 1, 2, 1, 2, 4, 4, 4, 4];
    const pos = { pits, stores: [0, 0] as [number, number], toMove: 0 as const };
    expect(applyMove(pos, 5, 'ayo').captured).toBe(5);
    expect(applyMove({ ...pos, chainCapture: false }, 5, 'ayo').captured).toBe(3);
  });

  it('must-feed off lets a side leave the other row empty', () => {
    // Pit 5 reaches the other row; pit 4 only reaches pit 5.
    const pits = [0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0];
    const pos = { pits, stores: [0, 0] as [number, number], toMove: 0 as const };
    expect(legalMoves(pos)).toEqual([5]);
    expect(legalMoves({ ...pos, mustFeed: false })).toEqual([4, 5]);
  });

  it('the switches picked before the game are kept in the game and read as on when missing', () => {
    const s = ayoRules.init('s', ayoRules.parseConfig({ skipStart: false, chainCapture: false, mustFeed: false }));
    expect(positionOf(s, 0)).toMatchObject({ mustFeed: false, skipStart: false, chainCapture: false });
    const old = { ...s, mustFeed: undefined as unknown as boolean, skipStart: undefined, chainCapture: undefined };
    expect(positionOf(old, 0)).toMatchObject({ mustFeed: true, skipStart: true, chainCapture: true });
  });
});
