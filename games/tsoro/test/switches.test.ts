import { describe, expect, it } from 'vitest';
import { sowTsoro4, TSORO4_LOOP, tsoro4Moves, tsoro4Switches, tsoroRules as rules } from '@sagegames/game-tsoro';

const empty = () => Array(TSORO4_LOOP).fill(0) as number[];

describe('tsoro: rule switches', () => {
  it('with relays off, the turn ends where the last seed lands', () => {
    const you = empty();
    you[0] = 2;
    you[2] = 1;
    expect(sowTsoro4([you, empty()], 0, 0).holes[0].slice(0, 5)).toEqual([0, 1, 0, 1, 1]);
    expect(sowTsoro4([you, empty()], 0, 0, { relay: false }).holes[0].slice(0, 5)).toEqual([0, 1, 2, 0, 0]);
  });

  it('with relays off, a landing in a full inner hole still captures', () => {
    const you = empty();
    you[13] = 2;
    you[15] = 1;
    const cpu = empty();
    cpu[8] = 3;
    cpu[7] = 4;
    cpu[0] = 1;
    expect(sowTsoro4([you, cpu], 0, 13, { relay: false }).captured).toBe(7);
  });

  it('with singles last off, a single seed may move beside bigger holes', () => {
    const you = empty();
    you[3] = 1;
    you[5] = 2;
    expect(tsoro4Moves([you, empty()], 0)).toEqual([5]);
    expect(tsoro4Moves([you, empty()], 0, { singlesLast: false })).toEqual([3, 5]);
  });

  it('keeps the switches for the game and reads missing ones as on', () => {
    expect(tsoro4Switches(rules.init('s', rules.parseConfig({ relay: false })))).toEqual({ relay: false, singlesLast: true });
    expect(tsoro4Switches({})).toEqual({ relay: true, singlesLast: true });
  });
});
