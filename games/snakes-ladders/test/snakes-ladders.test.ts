import { describe, expect, it } from 'vitest';
import {
  SNAKES_LADDERS_BOARDS,
  snakesLaddersCell,
  snakesLaddersJumps,
  snakesLaddersRules as rules,
  snakesLaddersStep,
  SnakesLaddersLevel,
  SnakesLaddersState,
} from '@sagegames/game-snakes-ladders';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const roll = (s: SnakesLaddersState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const LEVELS: SnakesLaddersLevel[] = ['easy', 'medium', 'hard'];
const play = (seed: string, cfg: Record<string, unknown>) => {
  let s = rules.init(seed, rules.parseConfig(cfg));
  for (let i = 0; i < 600 && !s.over; i++) s = roll(s);
  return s;
};

/** A published board this game must not copy (ladders then snakes). */
const PUBLISHED = new Set(['1-38', '4-14', '9-31', '21-42', '28-84', '36-44', '51-67', '71-91', '80-100', '16-6', '47-26', '49-11', '56-53', '62-19', '64-60', '87-24', '93-73', '95-75', '98-78']);

describe('snakes and ladders: boards', () => {
  it('every board is sound: squares used once, ladders go up, snakes go down, nothing on 1 or 100', () => {
    for (const level of LEVELS) {
      const { ladders, snakes } = SNAKES_LADDERS_BOARDS[level];
      const used = [...ladders, ...snakes].flat();
      expect(new Set(used).size, level).toBe(used.length);
      expect(used.every((sq) => sq > 1 && sq < 100)).toBe(true);
      expect(ladders.every(([a, b]) => b > a)).toBe(true);
      expect(snakes.every(([a, b]) => b < a)).toBe(true);
      for (const [a, b] of [...ladders, ...snakes]) expect(PUBLISHED.has(`${a}-${b}`)).toBe(false);
    }
  });

  it('gets harder: fewer ladders and more, longer snakes', () => {
    const drop = (level: SnakesLaddersLevel) => SNAKES_LADDERS_BOARDS[level].snakes.reduce((n, [a, b]) => n + a - b, 0);
    const climb = (level: SnakesLaddersLevel) => SNAKES_LADDERS_BOARDS[level].ladders.reduce((n, [a, b]) => n + b - a, 0);
    expect(drop('easy')).toBeLessThan(drop('medium'));
    expect(drop('medium')).toBeLessThan(drop('hard'));
    expect(climb('easy')).toBeGreaterThan(climb('hard'));
    // And takes longer to win, on average.
    const avg = (level: SnakesLaddersLevel) => {
      let total = 0;
      for (let g = 0; g < 20; g++) total += play(`avg${g}`, { level }).rolls;
      return total / 20;
    };
    expect(avg('easy')).toBeLessThan(avg('hard'));
  });

  it('numbers the squares back and forth from the bottom left', () => {
    expect(snakesLaddersCell(1)).toEqual([9.5, 0.5]);
    expect(snakesLaddersCell(10)).toEqual([9.5, 9.5]);
    expect(snakesLaddersCell(11)).toEqual([8.5, 9.5]);
    expect(snakesLaddersCell(100)).toEqual([0.5, 0.5]);
  });
});

describe('snakes and ladders: play', () => {
  it('reads the options and rejects bad ones', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', opponents: 1, exactFinish: true, sixAgain: true });
    expect(() => rules.parseConfig({ opponents: 0 })).toThrow();
    expect(() => rules.parseConfig({ sixAgain: 1 })).toThrow();
    expect(rules.parseAction('ROLL', {})).toEqual({ type: 'ROLL', payload: {} });
    expect(rules.parseAction('MOVE', {})).toBeNull();
  });

  it('climbs ladders and slides down snakes', () => {
    const s = { level: 'easy' as const, exactFinish: true };
    expect(snakesLaddersStep(s, 0, 3)).toEqual([3, 22]);
    expect(snakesLaddersStep(s, 30, 3)).toEqual([33, 18]);
    expect(snakesLaddersStep(s, 10, 2)).toEqual([12, 12]);
    expect(snakesLaddersJumps('hard').get(99)).toBe(64);
  });

  it('a roll moves you, then each computer, and logs every roll', () => {
    const s = roll(rules.init('one', rules.parseConfig({ opponents: 3, sixAgain: false })));
    expect(s.moves).toBe(1);
    expect(s.turn).toBe(0);
    expect(s.log.map((e) => e.by)).toEqual([0, 1, 2, 3]);
    s.log.forEach((e, p) => expect(s.positions[p]).toBe(e.end));
  });

  it('the first to reach 100 wins', () => {
    const s: SnakesLaddersState = { ...rules.init('end', rules.parseConfig({ level: 'easy' })), positions: [97, 50] };
    const rolled = roll(s);
    // Three takes you home; anything else leaves you short or stuck.
    if (rolled.log[0].roll === 3) {
      expect(rolled.over).toBe(true);
      expect(rolled.outcome).toBe('win');
    } else expect(rolled.positions[0]).toBeLessThan(100);
    const games = LEVELS.map((level) => play(`full-${level}`, { level, opponents: 2 }));
    for (const g of games) {
      expect(g.over).toBe(true);
      expect(g.positions.some((p) => p === 100)).toBe(true);
      expect(g.positions[g.winner!]).toBe(100);
      expect(roll(g)).toBe(g);
    }
  });

  it('scores a win by level, speed and rivals', () => {
    const s: SnakesLaddersState = { ...rules.init('sc', rules.parseConfig({ level: 'hard', opponents: 2 })), positions: [100, 40, 3], over: true, outcome: 'win', winner: 0, moves: 20 };
    expect(rules.score(s)).toBe((500 + 200 + 180 + 200) * 2);
    expect(rules.result(s)).toMatchObject({ outcome: 'win', rolls: 20, square: 100 });
  });
});

describe('snakes and ladders: switches', () => {
  it('exact roll off: a roll past 100 still finishes', () => {
    expect(snakesLaddersStep({ level: 'medium', exactFinish: true }, 97, 5)).toEqual([97, 97]);
    expect(snakesLaddersStep({ level: 'medium', exactFinish: false }, 97, 5)).toEqual([100, 100]);
  });

  it('six again off: a six passes the turn', () => {
    const sixes = (cfg: Record<string, unknown>) => {
      const s = play('sixes', { opponents: 1, ...cfg });
      return s.log.filter((e, i) => e.roll === 6 && s.log[i + 1] && s.log[i + 1].by === e.by).length;
    };
    expect(sixes({ sixAgain: true })).toBeGreaterThan(0);
    expect(sixes({ sixAgain: false })).toBe(0);
  });
});

describe('snakes and ladders: replay and view', () => {
  it('is deterministic and replays identically', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard', opponents: 3 });
    for (let k = 0; k < 200 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(250);
      runtime.dispatch('ROLL', {});
    }
    expectReplayMatches(runtime, 'replay', config);
    expect(play('same', {})).toEqual(play('same', {}));
  });

  it('the view hides the seed and the clock', () => {
    const s = roll(rules.init('v', rules.parseConfig({})));
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
