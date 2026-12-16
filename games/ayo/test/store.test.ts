import { describe, expect, it } from 'vitest';
import {
  applyMove,
  AYO_TOTAL_SEEDS,
  ayoPlayablePits,
  ayoRules,
  AyoState,
  chooseComputerMove,
  flipAyo,
  lastExtra,
  positionOf,
  sowStore,
} from '@sagegames/game-ayo';
import { createRng, versusInit, versusMove } from '@sagegames/engine';
import { ayoBoardFrames, ayoStoreStatus, defaultLabels } from '@sagegames/react-headless';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const seedsOnBoard = (s: AyoState) => s.pits.reduce((a, b) => a + b, 0) + s.stores[0] + s.stores[1];
const start = (seed = 'store', level: 'easy' | 'medium' | 'hard' = 'medium') => ayoRules.init(seed, ayoRules.parseConfig({ variant: 'store', level }));

describe('ayo: six-pit store rules', () => {
  it('is offered as a rule set', () => {
    expect(ayoRules.options?.find((o) => o.key === 'variant')?.choices.map((c) => c.value)).toContain('store');
    expect(ayoRules.parseConfig({ variant: 'store' })).toMatchObject({ variant: 'store' });
    expect(ayoPlayablePits(start())).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('sows into your own store and skips the other one', () => {
    // 10 seeds from your pit 4: pit 5, your store, the six far pits, then your pits 0 and 1.
    const pits = new Array(12).fill(0);
    pits[4] = 10;
    const sown = sowStore(pits, 4, 0);
    expect(sown.steps).toEqual([5, -1, 6, 7, 8, 9, 10, 11, 0, 1]);
    expect(sown.banked).toBe(1);
    // The computer's sowing passes your store by.
    const far = new Array(12).fill(0);
    far[10] = 4;
    expect(sowStore(far, 10, 1).steps).toEqual([11, -1, 0, 1]);
    // A full lap of 13 or more drops into the starting pit too.
    const lap = new Array(12).fill(0);
    lap[0] = 13;
    expect(sowStore(lap, 0, 0).pits[0]).toBe(1);
  });

  it('a last seed in your store gives you another turn, with no computer reply', () => {
    const s = start();
    // Pit 2 holds four seeds: 3, 4, 5 and the store.
    const next = ayoRules.reduce(s, { type: 'SOW', payload: { pit: 2 } }, 0);
    expect(next.stores[0]).toBe(1);
    expect(next.plies).toBe(1);
    expect(lastExtra(next)).toBe(true);
    expect(ayoStoreStatus(next, defaultLabels)).toMatch(/play again/);
    const after = ayoRules.reduce(next, { type: 'SOW', payload: { pit: 0 } }, 0);
    expect(after.plies).toBeGreaterThanOrEqual(3);
    expect(after.lastMoves[after.lastMoves.length - 1].by).toBe('cpu');
  });

  it('a last seed in an empty pit of yours takes the seeds facing it', () => {
    const pits = new Array(12).fill(0);
    pits[0] = 2;
    pits[9] = 5; // facing pit 2
    pits[7] = 1;
    const r = applyMove({ pits, stores: [0, 0], toMove: 0, mustFeed: false }, 0, 'store');
    expect(r.captured).toBe(6);
    expect(r.pos.pits[2]).toBe(0);
    expect(r.pos.pits[9]).toBe(0);
    expect(r.pos.stores[0]).toBe(6);
    // Nothing facing it: nothing taken.
    const lone = new Array(12).fill(0);
    lone[0] = 2;
    lone[7] = 1;
    expect(applyMove({ pits: lone, stores: [0, 0], toMove: 0 }, 0, 'store').captured).toBe(0);
  });

  it('ends when a row is empty, each side banking its own row', () => {
    const s = start();
    const pits = new Array(12).fill(0);
    pits[5] = 1; // your last seed: it goes to your store and your row is empty
    pits[8] = 3;
    pits[10] = 2;
    const set: AyoState = { ...s, pits, stores: [20, 22] };
    const end = ayoRules.reduce(set, { type: 'SOW', payload: { pit: 5 } }, 0);
    expect(end.over).toBe(true);
    expect(end.endReason).toBe('row_empty');
    expect(end.stores).toEqual([21, 27]);
    expect(end.outcome).toBe('loss');
  });

  it('two people can play, and an extra turn keeps the turn', () => {
    let match = versusInit(ayoRules, 'pvp', { variant: 'store' });
    const m1 = versusMove(ayoRules, match, { seat: 0, action: ['SOW', { pit: 2 }] });
    expect(m1?.turn).toBe(0);
    match = versusMove(ayoRules, m1!, { seat: 0, action: ['SOW', { pit: 0 }] })!;
    expect(match.turn).toBe(1);
    expect(flipAyo(flipAyo(match.s as AyoState))).toEqual(match.s);
  });

  it('the computer plays full games at every level, keeps all 48 seeds, and hard beats easy', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let s = start(`full-${level}`, level);
      const rng = createRng(`r-${level}`);
      let guard = 0;
      while (!s.over && guard++ < 200) {
        const pits = ayoPlayablePits(s);
        const t = performance.now();
        s = ayoRules.reduce(s, { type: 'SOW', payload: { pit: pits[rng.int(pits.length)] } }, 0);
        expect(performance.now() - t).toBeLessThan(250);
        expect(seedsOnBoard(s)).toBe(AYO_TOTAL_SEEDS);
      }
      expect(s.over).toBe(true);
    }
    let hard = 0;
    let easy = 0;
    for (let g = 0; g < 4; g++) {
      let s = start(`hve-${g}`, 'hard');
      let guard = 0;
      while (!s.over && guard++ < 200) {
        const pit = chooseComputerMove(positionOf(flipAyo(s), 1), 'store', 'easy', `e-${g}`, s.plies);
        s = ayoRules.reduce(s, { type: 'SOW', payload: { pit: pit - 6 } }, 0);
      }
      if (s.outcome === 'loss') hard += 1;
      if (s.outcome === 'win') easy += 1;
    }
    expect(hard).toBeGreaterThan(easy);
  });

  it('plays back seed by seed, through the stores and every extra turn', () => {
    let s = start('frames');
    const rng = createRng('frames');
    for (let i = 0; i < 25 && !s.over; i++) {
      const pits = ayoPlayablePits(s);
      const next = ayoRules.reduce(s, { type: 'SOW', payload: { pit: pits[rng.int(pits.length)] } }, 0);
      const frames = ayoBoardFrames(s, next);
      expect(frames).not.toBeNull();
      expect(frames![frames!.length - 1].state).toBe(next);
      s = next;
    }
  });

  it('a full game replays identically on the server', () => {
    const { runtime, clock, config } = startGame(ayoRules, 'store-full', { variant: 'store', level: 'hard' });
    let guard = 0;
    while (!runtime.getSnapshot().over && guard++ < 150) {
      const pits = ayoPlayablePits(runtime.getSnapshot().state);
      clock.wait(400);
      runtime.dispatch('SOW', { pit: pits[guard % pits.length] });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expectReplayMatches(runtime, 'store-full', config);
  });
});
