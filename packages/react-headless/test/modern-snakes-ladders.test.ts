import { describe, expect, it } from 'vitest';
import { snakesLaddersRules as rules, SnakesLaddersState } from '@sagegames/game-snakes-ladders';
import {
  defaultLabels,
  snakesLaddersCellName,
  snakesLaddersEvents,
  snakesLaddersFrames,
  snakesLaddersGuide,
  snakesLaddersPlayerName,
  snakesLaddersStatus,
  snakesLaddersText,
  snakesLaddersTokenName,
} from '@sagegames/react-headless';

const roll = (s: SnakesLaddersState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const text = snakesLaddersText(defaultLabels);

describe('snakes and ladders headless', () => {
  it('reports dice, your ladders and snakes, and the end', () => {
    const s = rules.init('ev', rules.parseConfig({}));
    expect(snakesLaddersEvents(s, s)).toEqual([]);
    const rolled = roll(s);
    expect(snakesLaddersEvents(s, rolled)[0]).toEqual({ kind: 'diceRolled', dice: [rolled.die] });
    const climb = { ...s, rolls: 1, die: 3, climbs: 1, log: [{ by: 0, roll: 3, from: 0, to: 3, end: 22 }] };
    expect(snakesLaddersEvents(s, climb)).toEqual([{ kind: 'diceRolled', dice: [3] }, { kind: 'scored', points: 19 }]);
    const slide = { ...s, slides: 1, log: [{ by: 0, roll: 3, from: 30, to: 33, end: 18 }] };
    expect(snakesLaddersEvents(s, slide)).toEqual([{ kind: 'pointsLost', points: 15 }]);
    expect(snakesLaddersEvents(s, { ...s, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('says what to do and what happened', () => {
    const s = rules.init('st', rules.parseConfig({}));
    expect(snakesLaddersStatus(s, defaultLabels)).toBe(text.rollPrompt);
    expect(snakesLaddersStatus({ ...s, positions: [96, 3] }, defaultLabels)).toBe('You need exactly 4 to finish');
    expect(snakesLaddersStatus({ ...s, exactFinish: false, positions: [96, 3] }, defaultLabels)).toBe(text.rollPrompt);
    const six = { ...s, log: [{ by: 0, roll: 6, from: 4, to: 10, end: 10 }] };
    expect(snakesLaddersStatus(six, defaultLabels)).toBe(text.rollAgain);
    const stuck = { ...s, positions: [97, 3], log: [{ by: 0, roll: 5, from: 97, to: 97, end: 97 }] };
    expect(snakesLaddersStatus(stuck, defaultLabels)).toBe('5 is too many: you stay put. You need exactly 3 to finish');
    const climbing = { ...s, turn: 1, positions: [5, 22], log: [{ by: 1, roll: 3, from: 0, to: 3, end: 22 }] };
    expect(snakesLaddersStatus(climbing, defaultLabels, true)).toBe('Computer climbed a ladder to 22');
    expect(snakesLaddersStatus({ ...climbing, positions: [5, 3] }, defaultLabels, true)).toBe('Computer rolled 3');
    expect(snakesLaddersStatus({ ...s, over: true }, defaultLabels)).toBeNull();
  });

  it('names players, tokens and squares', () => {
    const s = rules.init('n', rules.parseConfig({ opponents: 3 }));
    expect(snakesLaddersPlayerName(s, 0, defaultLabels)).toBe('You');
    expect(snakesLaddersPlayerName(s, 2, defaultLabels)).toBe('Computer 2');
    expect(snakesLaddersTokenName({ ...s, positions: [14, 0, 0, 0] }, 0, defaultLabels)).toBe('You, on square 14');
    expect(snakesLaddersTokenName(s, 1, defaultLabels)).toBe('Computer 1, on the start');
    expect(snakesLaddersCellName(27, 56, defaultLabels)).toBe('Square 27, ladder up to 56');
    expect(snakesLaddersCellName(33, 18, defaultLabels)).toBe('Square 33, snake down to 18');
    expect(snakesLaddersCellName(5, undefined, defaultLabels)).toBe('Square 5');
  });

  it('plays every roll back square by square, then the climb or slide, ending on the real state', () => {
    let s = rules.init('fr', rules.parseConfig({ opponents: 3, level: 'hard' }));
    let jumps = 0;
    for (let k = 0; k < 60 && !s.over; k++) {
      const before = s;
      s = roll(s);
      const frames = snakesLaddersFrames(before, s);
      expect(frames).not.toBeNull();
      expect(frames!.at(-1)!.state).toBe(s);
      expect(frames!.slice(0, -1).every((f) => !f.state.over)).toBe(true);
      for (const f of frames!) if (f.slide) jumps++;
      // Each step moves one token at most one square, except a climb or slide.
      for (let i = 1; i < frames!.length - 1; i++) {
        const a = frames![i - 1].state.positions;
        const b = frames![i].state.positions;
        const moved = b.map((p, q) => p - a[q]).filter((d) => d !== 0);
        expect(moved.length).toBeLessThanOrEqual(1);
        if (!frames![i].slide && moved.length) expect(moved[0]).toBe(1);
      }
    }
    expect(jumps).toBeGreaterThan(0);
    const a = rules.init('x', rules.parseConfig({}));
    expect(snakesLaddersFrames(a, a)).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(snakesLaddersGuide.switches!).sort()).toEqual(keys.sort());
    expect(snakesLaddersGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
