import { describe, expect, it } from 'vitest';
import { fiveDiceOptions, fiveDiceRules as rules, FiveDiceState } from '@sagegames/game-five-dice';
import { defaultLabels, fiveDiceBoxName, fiveDiceEvents, fiveDiceFrames, fiveDiceGuide, fiveDiceStatus, fiveDiceText } from '@sagegames/react-headless';

const R = (s: FiveDiceState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const S = (s: FiveDiceState, box: number) => rules.reduce(s, { type: 'SCORE', payload: { box } }, 0);
const text = fiveDiceText(defaultLabels);
const fresh = (cfg: Record<string, unknown> = {}) => rules.init('h', rules.parseConfig(cfg));

describe('five dice headless', () => {
  it('reports dice, your points and the end', () => {
    const s = fresh();
    expect(fiveDiceEvents(s, s)).toEqual([]);
    const rolled = R(s);
    expect(fiveDiceEvents(s, rolled)).toEqual([{ kind: 'diceRolled', dice: rolled.dice }]);
    const best = fiveDiceOptions(rolled).reduce((a, b) => (b.points > a.points ? b : a));
    const scored = S(rolled, best.box);
    if (best.points > 0) expect(fiveDiceEvents(rolled, scored)).toContainEqual({ kind: 'scored', points: best.points });
    expect(fiveDiceEvents(scored, { ...scored, over: true, outcome: 'win' })).toContainEqual({ kind: 'complete' });
  });

  it('says what to do: roll, hold or score, and what the computer scored', () => {
    const s = fresh({ opponent: 'none' });
    expect(fiveDiceStatus(s, defaultLabels)).toBe(text.rollPrompt);
    const one = R(s);
    expect(fiveDiceStatus(one, defaultLabels)).toBe('Tap dice to hold them, then roll again (2 left), or pick a box');
    expect(fiveDiceStatus(R(R(one)), defaultLabels)).toBe(text.scorePrompt);
    const vs = S(R(fresh()), 12);
    const last = vs.log[vs.log.length - 1];
    expect(fiveDiceStatus(vs, defaultLabels)).toBe(`Computer scored ${last.points + last.extra} in ${fiveDiceBoxName(last.box, defaultLabels)}: your roll`);
    expect(fiveDiceStatus({ ...vs, over: true }, defaultLabels)).toBeNull();
  });

  it('names every box with its own words', () => {
    expect(Array.from({ length: 13 }, (_, i) => fiveDiceBoxName(i, defaultLabels))).toEqual([
      'Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Trio', 'Quartet', 'Pair and trio', 'Short run', 'Long run', 'Five alike', 'Free pick',
    ]);
  });

  it('plays the computer’s turn back roll by roll, then its box, ending on the real state', () => {
    let s = fresh({ level: 'hard' });
    for (let t = 0; t < 13 && !s.over; t++) {
      const rolled = R(s);
      const next = S(rolled, fiveDiceOptions(rolled)[0].box);
      const frames = fiveDiceFrames(rolled, next);
      expect(frames).not.toBeNull();
      expect(frames!.at(-1)!.state).toBe(next);
      const cpu = next.log[next.log.length - 1];
      // Each roll shows, with a hold frame before every re-roll, then the box.
      expect(frames!.length).toBe(cpu.rolls.length * 2 - 1 + 2);
      expect(frames!.slice(0, -1).every((f) => !f.state.over && f.state.turn === 1)).toBe(true);
      expect(frames!.at(-2)!.state.cards[1].boxes[cpu.box]).toBe(cpu.points);
      expect(frames![0].state.cards[1].boxes[cpu.box]).toBeNull();
      s = next;
    }
    // Nothing to play back alone or after a roll.
    const solo = fresh({ opponent: 'none' });
    const r = R(solo);
    expect(fiveDiceFrames(solo, r)).toBeNull();
    expect(fiveDiceFrames(r, S(r, 0))).toBeNull();
  });

  it('has a note for every switch and the solo rule set', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(fiveDiceGuide.switches!).sort()).toEqual(keys.sort());
    expect(Object.keys(fiveDiceGuide.ruleSets!)).toEqual(['none']);
    expect(fiveDiceGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
