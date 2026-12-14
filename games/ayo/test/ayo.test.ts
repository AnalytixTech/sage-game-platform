import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  applyMove,
  AYO_TOTAL_SEEDS,
  ayoPlayablePits,
  ayoRules,
  AyoState,
  chooseComputerMove,
  legalMoves,
  sow,
} from '@sagegames/game-ayo';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const seedsOnBoard = (s: AyoState) => s.pits.reduce((a, b) => a + b, 0) + s.stores[0] + s.stores[1];
const empty = () => new Array(12).fill(0) as number[];

describe('ayo: config', () => {
  it('defaults to Ayo Olopon at medium', () => {
    expect(ayoRules.parseConfig({})).toEqual({ variant: 'ayo', level: 'medium', mustFeed: true, skipStart: true, chainCapture: true });
    expect(ayoRules.parseConfig({ variant: 'oware', level: 'hard' })).toMatchObject({ variant: 'oware', level: 'hard' });
  });

  it('rejects unknown variants and levels', () => {
    expect(() => ayoRules.parseConfig({ variant: 'bao' })).toThrow();
    expect(() => ayoRules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('starts with four seeds in every pit and nothing captured', () => {
    const s = ayoRules.init('start', ayoRules.parseConfig({}));
    expect(s.pits).toEqual(new Array(12).fill(4));
    expect(s.stores).toEqual([0, 0]);
    expect(ayoPlayablePits(s)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('only accepts SOW on the player\'s own six pits', () => {
    expect(ayoRules.parseAction('SOW', { pit: 2 })).toEqual({ type: 'SOW', payload: { pit: 2 } });
    expect(ayoRules.parseAction('SOW', { pit: 6 })).toBeNull();
    expect(ayoRules.parseAction('SOW', { pit: -1 })).toBeNull();
    expect(ayoRules.parseAction('FLIP', { pit: 1 })).toBeNull();
  });
});

describe('ayo: sowing and captures', () => {
  it('sows counter-clockwise and skips the starting pit on a full lap', () => {
    const pits = empty();
    pits[0] = 12;
    const { pits: after, last } = sow(pits, 0);
    expect(after[0]).toBe(0);
    expect(after[1]).toBe(2);
    expect(after.slice(2)).toEqual(new Array(10).fill(1));
    expect(last).toBe(1);
  });

  it('captures 2s and 3s backwards along the opponent\'s row', () => {
    const pits = empty();
    pits[4] = 3; // lands in 5, 6, 7
    pits[6] = 1;
    pits[7] = 2;
    pits[9] = 5;
    const { pos, captured } = applyMove({ pits, stores: [0, 0], toMove: 0 }, 4, 'ayo');
    expect(captured).toBe(5); // pit 7 (3) and pit 6 (2); stops at the player's own pit 5
    expect(pos.stores).toEqual([5, 0]);
    expect(pos.pits[6]).toBe(0);
    expect(pos.pits[7]).toBe(0);
    expect(pos.pits[9]).toBe(5);
  });

  it('Ayo allows taking every seed; Oware forbids the grand slam', () => {
    const pits = empty();
    pits[5] = 2;
    pits[6] = 1;
    pits[7] = 1;
    expect(applyMove({ pits, stores: [0, 0], toMove: 0 }, 5, 'ayo').captured).toBe(4);
    const oware = applyMove({ pits, stores: [0, 0], toMove: 0 }, 5, 'oware');
    expect(oware.captured).toBe(0);
    expect(oware.pos.pits[6]).toBe(2);
    expect(oware.pos.pits[7]).toBe(2);
  });

  it('must feed an opponent with an empty row', () => {
    const pits = empty();
    pits[0] = 1; // cannot reach the other row
    pits[4] = 3; // reaches pits 6 and 7
    pits[11] = 0;
    expect(legalMoves({ pits, stores: [0, 0], toMove: 0 })).toEqual([4]);
  });
});

describe('ayo: playing against the computer', () => {
  it('the computer answers in the same step, and the seed count never changes', () => {
    const config = ayoRules.parseConfig({});
    const s = ayoRules.init('reply', config);
    const next = ayoRules.reduce(s, { type: 'SOW', payload: { pit: 2 } }, 1000);
    expect(next.moves).toBe(1);
    expect(next.plies).toBe(2);
    expect(next.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
    expect(seedsOnBoard(next)).toBe(AYO_TOTAL_SEEDS);
  });

  it('ignores empty pits and moves after the game is over', () => {
    const config = ayoRules.parseConfig({});
    let s = ayoRules.init('noop', config);
    s = { ...s, pits: [0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 8] };
    expect(ayoRules.reduce(s, { type: 'SOW', payload: { pit: 0 } }, 0)).toBe(s);
    const over = { ...s, over: true };
    expect(ayoRules.reduce(over, { type: 'SOW', payload: { pit: 1 } }, 0)).toBe(over);
  });

  it('the computer is deterministic for a seed and ply', () => {
    const pos = { pits: new Array(12).fill(4), stores: [0, 0] as [number, number], toMove: 1 as const };
    const a = chooseComputerMove(pos, 'ayo', 'hard', 'fixed', 1);
    expect(chooseComputerMove(pos, 'ayo', 'hard', 'fixed', 1)).toBe(a);
    expect(a).toBeGreaterThanOrEqual(6);
    expect(a).toBeLessThanOrEqual(11);
  });

  it('the computer takes a free capture on medium', () => {
    const pits = empty();
    pits[6] = 6; // no capture
    pits[10] = 2; // sows into 11 and 0: pit 0 becomes 2, a capture
    pits[0] = 1;
    pits[3] = 4;
    expect(chooseComputerMove({ pits, stores: [0, 0], toMove: 1 }, 'ayo', 'medium', 'cap', 3)).toBe(10);
  });

  it('a harder computer beats an easier one', () => {
    let hardWins = 0;
    for (let g = 0; g < 6; g++) {
      let s = ayoRules.init(`strength-${g}`, ayoRules.parseConfig({ level: 'hard' }));
      while (!s.over) {
        const pit = chooseComputerMove({ pits: s.pits, stores: s.stores, toMove: 0 }, s.variant, 'easy', `p${g}`, s.plies);
        s = ayoRules.reduce(s, { type: 'SOW', payload: { pit } }, 0);
      }
      if (s.outcome === 'loss') hardWins += 1;
    }
    expect(hardWins).toBeGreaterThanOrEqual(5);
  });

  it('scores captured seeds, the outcome and the level', () => {
    const base = ayoRules.init('score', ayoRules.parseConfig({ level: 'hard' }));
    const won: AyoState = { ...base, stores: [30, 18], pits: empty(), over: true, outcome: 'win' };
    expect(ayoRules.score(won)).toBe(Math.round((300 + 500) * 2));
    expect(ayoRules.result(won)).toEqual({ outcome: 'win', seedsCaptured: 30, opponentSeeds: 18, moves: 0, variant: 'ayo', level: 'hard' });
    expect(ayoRules.progress(won)).toBe(1);
  });

  it('a full game replays identically on the server', () => {
    const { runtime, clock, config } = startGame(ayoRules, 'full', { level: 'medium' });
    let guard = 0;
    while (!runtime.getSnapshot().over && guard++ < 200) {
      const s = runtime.getSnapshot().state;
      const playable = ayoPlayablePits(s);
      clock.wait(400);
      runtime.dispatch('SOW', { pit: playable[guard % playable.length] });
    }
    const snap = runtime.getSnapshot();
    expect(snap.over).toBe(true);
    expect(seedsOnBoard(snap.state)).toBe(AYO_TOTAL_SEEDS);
    expectReplayMatches(runtime, 'full', config);
  });

  it('property: random moves conserve seeds and replay identically', () => {
    fc.assert(
      fc.property(fc.constantFrom('ayo', 'oware'), fc.array(fc.tuple(fc.integer({ min: 0, max: 1500 }), fc.nat(5)), { maxLength: 60 }), (variant, steps) => {
        const { runtime, clock, config } = startGame(ayoRules, 'prop', { variant, level: 'easy' });
        for (const [wait, pit] of steps) {
          clock.wait(wait);
          runtime.dispatch('SOW', { pit });
          expect(seedsOnBoard(runtime.getSnapshot().state)).toBe(AYO_TOTAL_SEEDS);
        }
        const out = expectReplayMatches(runtime, 'prop', config);
        expect(out.score).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 60 }
    );
  });
});

describe('ayo: battle view', () => {
  it('drops the seed and the clock but keeps the board and score', () => {
    let s = ayoRules.init('view', ayoRules.parseConfig({}));
    s = ayoRules.reduce(s, { type: 'SOW', payload: { pit: 0 } }, 500);
    const v = ayoRules.view!(s);
    expect(v.seed).toBe('');
    expect(v.pits).toEqual(s.pits);
    expect(ayoRules.score(v)).toBe(ayoRules.score(s));
    expect(JSON.stringify(ayoRules.view!(ayoRules.advance(s, 9000)))).toBe(JSON.stringify(v));
  });
});
