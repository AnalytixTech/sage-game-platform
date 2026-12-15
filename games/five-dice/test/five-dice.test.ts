import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  chooseFiveDice,
  FIVE_DICE_BOXES,
  FIVE_DICE_TARGETS,
  fiveDiceBoxScore,
  FiveDiceCard,
  fiveDiceLegalBoxes,
  FiveDiceLevel,
  fiveDiceOptions,
  fiveDiceRules as rules,
  FiveDiceState,
  fiveDiceTotal,
  fiveDiceUpperBonus,
  flipFiveDice,
} from '@sagegames/game-five-dice';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const box = (name: (typeof FIVE_DICE_BOXES)[number]) => FIVE_DICE_BOXES.indexOf(name);
const blank = (): FiveDiceCard => ({ boxes: Array(13).fill(null), extra: 0 });
const R = (s: FiveDiceState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const H = (s: FiveDiceState, die: number) => rules.reduce(s, { type: 'HOLD', payload: { die } }, 0);
const S = (s: FiveDiceState, b: number) => rules.reduce(s, { type: 'SCORE', payload: { box: b } }, 0);
const fresh = (cfg: Record<string, unknown> = {}, seed = 'fd') => rules.init(seed, rules.parseConfig(cfg));

/** One full turn of yours played by the computer's own method at `level`. */
function yourTurn(s: FiveDiceState, level: FiveDiceLevel): FiveDiceState {
  let t = R(s);
  for (let i = 0; i < 6; i++) {
    const c = chooseFiveDice(t, 0, level);
    if ('box' in c) return S(t, c.box);
    for (let d = 0; d < 5; d++) if (c.held[d] !== t.held[d]) t = H(t, d);
    t = R(t);
  }
  return t;
}
function playOut(seed: string, cfg: Record<string, unknown>, you: FiveDiceLevel) {
  let s = fresh(cfg, seed);
  let slowest = 0;
  for (let n = 0; n < 13 && !s.over; n++) {
    const t = performance.now();
    s = yourTurn(s, you);
    slowest = Math.max(slowest, performance.now() - t);
  }
  return { s, slowest };
}

describe('five dice: scoring', () => {
  const card = blank();
  it('scores the top half by face and the bottom half by pattern', () => {
    expect(fiveDiceBoxScore(box('threes'), [3, 3, 1, 3, 6], card, true)).toBe(9);
    expect(fiveDiceBoxScore(box('sixes'), [3, 3, 1, 3, 2], card, true)).toBe(0);
    expect(fiveDiceBoxScore(box('trio'), [4, 4, 4, 1, 2], card, true)).toBe(15);
    expect(fiveDiceBoxScore(box('trio'), [4, 4, 3, 1, 2], card, true)).toBe(0);
    expect(fiveDiceBoxScore(box('quartet'), [5, 5, 5, 5, 2], card, true)).toBe(22);
    expect(fiveDiceBoxScore(box('pairTrio'), [2, 2, 5, 5, 5], card, true)).toBe(25);
    expect(fiveDiceBoxScore(box('pairTrio'), [5, 5, 5, 5, 5], card, true)).toBe(0);
    expect(fiveDiceBoxScore(box('shortRun'), [1, 2, 3, 4, 4], card, true)).toBe(30);
    expect(fiveDiceBoxScore(box('shortRun'), [3, 4, 5, 6, 1], card, true)).toBe(30);
    expect(fiveDiceBoxScore(box('shortRun'), [1, 2, 3, 5, 6], card, true)).toBe(0);
    expect(fiveDiceBoxScore(box('longRun'), [2, 3, 4, 5, 6], card, true)).toBe(40);
    expect(fiveDiceBoxScore(box('longRun'), [1, 2, 3, 4, 6], card, true)).toBe(0);
    expect(fiveDiceBoxScore(box('fiveAlike'), [6, 6, 6, 6, 6], card, true)).toBe(50);
    expect(fiveDiceBoxScore(box('freePick'), [6, 5, 1, 2, 2], card, true)).toBe(16);
  });

  it('adds the top-half bonus at 63', () => {
    const full: FiveDiceCard = { boxes: [3, 6, 9, 12, 15, 18, null, null, null, null, null, null, null], extra: 0 };
    expect(fiveDiceUpperBonus(full)).toBe(35);
    expect(fiveDiceTotal(full)).toBe(63 + 35);
    expect(fiveDiceUpperBonus({ ...full, boxes: [3, 6, 9, 12, 15, 17, ...Array(7).fill(null)] })).toBe(0);
  });

  it('an extra five alike: bonus, its own top box first, then any bottom box at full value', () => {
    const scored: FiveDiceCard = { boxes: [null, null, null, null, null, null, null, null, null, null, null, 50, null], extra: 0 };
    const dice = [4, 4, 4, 4, 4];
    expect(fiveDiceLegalBoxes(scored, dice, true, false)).toEqual([box('fours')]);
    const foursDone = { ...scored, boxes: scored.boxes.map((v, i) => (i === box('fours') ? 12 : v)) };
    expect(fiveDiceLegalBoxes(foursDone, dice, true, false)).toEqual([6, 7, 8, 9, 10, 12]);
    expect(fiveDiceBoxScore(box('longRun'), dice, foursDone, true)).toBe(40);
    // With the switch off, no joker: any open box, at its plain value.
    expect(fiveDiceLegalBoxes(foursDone, dice, false, false)).toHaveLength(11);
    expect(fiveDiceBoxScore(box('longRun'), dice, foursDone, false)).toBe(0);
  });
});

describe('five dice: turns', () => {
  it('reads the options and rejects bad input', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', opponent: 'computer', fiveBonus: true, inOrder: false });
    expect(() => rules.parseConfig({ opponent: 'cat' })).toThrow();
    expect(rules.parseAction('HOLD', { die: 4 })).toEqual({ type: 'HOLD', payload: { die: 4 } });
    expect(rules.parseAction('HOLD', { die: 5 })).toBeNull();
    expect(rules.parseAction('SCORE', { box: 13 })).toBeNull();
    expect(rules.parseAction('SCORE', { box: -1 })).toBeNull();
    expect(rules.parseAction('PASS', {})).toBeNull();
  });

  it('three rolls a turn, held dice stay, then a box must be chosen', () => {
    const s = fresh({ opponent: 'none' });
    expect(S(s, 0)).toBe(s);
    expect(H(s, 0)).toBe(s);
    const one = R(s);
    expect(one.dice.every((d) => d >= 1 && d <= 6)).toBe(true);
    expect(one.rollsLeft).toBe(2);
    const held = H(H(one, 0), 2);
    expect(held.held).toEqual([true, false, true, false, false]);
    const two = R(held);
    expect(two.dice[0]).toBe(one.dice[0]);
    expect(two.dice[2]).toBe(one.dice[2]);
    const three = R(two);
    expect(three.rollsLeft).toBe(0);
    expect(R(three)).toBe(three);
    expect(H(three, 1)).toBe(three);
    const scored = S(three, box('freePick'));
    expect(scored.cards[0].boxes[box('freePick')]).toBe(three.dice.reduce((a, b) => a + b, 0));
    expect(scored.rollsLeft).toBe(3);
    expect(scored.round).toBe(2);
    // A box is used once.
    const again = R(scored);
    expect(S(again, box('freePick'))).toBe(again);
    expect(fiveDiceOptions(again).map((o) => o.box)).not.toContain(box('freePick'));
  });

  it('the computer takes its turn after yours', () => {
    const s = S(R(fresh({ level: 'hard' })), box('freePick'));
    expect(s.turn).toBe(0);
    expect(s.log).toHaveLength(2);
    expect(s.log[1].by).toBe(1);
    expect(s.cards[1].boxes.filter((b) => b !== null)).toHaveLength(1);
    expect(s.log[1].rolls.length).toBeGreaterThanOrEqual(1);
    expect(s.log[1].rolls.length).toBeLessThanOrEqual(3);
  });

  it('solo: thirteen turns against the level’s target', () => {
    const { s } = playOut('solo', { opponent: 'none', level: 'easy' }, 'hard');
    expect(s.over).toBe(true);
    expect(s.cards).toHaveLength(1);
    expect(s.cards[0].boxes.every((b) => b !== null)).toBe(true);
    expect(s.outcome).toBe(fiveDiceTotal(s.cards[0]) >= FIVE_DICE_TARGETS.easy ? 'win' : 'loss');
    expect(rules.result(s).rival).toBe(FIVE_DICE_TARGETS.easy);
  });

  it('the computer plays full games at every level within time; easy loses to hard', () => {
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const r = playOut(`full-${level}`, { level }, 'medium');
      expect(r.s.over).toBe(true);
      expect(r.s.cards[1].boxes.every((b) => b !== null)).toBe(true);
      slowest = Math.max(slowest, r.slowest);
    }
    expect(slowest).toBeLessThan(250);
    let easy = 0;
    let hard = 0;
    for (let g = 0; g < 5; g++) {
      const { s } = playOut(`ez${g}`, { level: 'hard' }, 'easy');
      easy += fiveDiceTotal(s.cards[0]);
      hard += fiveDiceTotal(s.cards[1]);
    }
    expect(easy).toBeLessThan(hard);
  });
});

describe('five dice: switches', () => {
  it('fill in order: only the first open box may be used', () => {
    const s = R(fresh({ inOrder: true, opponent: 'none' }));
    expect(fiveDiceOptions(s).map((o) => o.box)).toEqual([0]);
    expect(S(s, 12)).toBe(s);
    expect(S(s, 0).cards[0].boxes[0]).not.toBeNull();
    const { s: done } = playOut('order', { inOrder: true }, 'hard');
    expect(done.log.filter((t) => t.by === 1).map((t) => t.box).slice(-5)).toEqual([8, 9, 10, 11, 12]);
  });

  it('extra bonus: a second five alike earns 100 only with the switch on', () => {
    const base = R(fresh({ opponent: 'none' }));
    const withAlike = (fiveBonus: boolean): FiveDiceState => ({
      ...base,
      fiveBonus,
      dice: [2, 2, 2, 2, 2],
      cards: [{ boxes: base.cards[0].boxes.map((v, i) => (i === box('fiveAlike') ? 50 : v)), extra: 0 }],
    });
    const on = S(withAlike(true), box('twos'));
    expect(on.cards[0].extra).toBe(100);
    expect(on.log[0].extra).toBe(100);
    const off = S(withAlike(false), box('twos'));
    expect(off.cards[0].extra).toBe(0);
  });
});

describe('five dice: two people, replay and view', () => {
  it('two people take turns on their own score cards', () => {
    let match = versusInit(rules, 'pvp', {});
    for (let n = 0; n < 400 && match.winner === null; n++) {
      const seat = match.turn;
      const mine = seat === 0 ? (match.s as FiveDiceState) : flipFiveDice(match.s as FiveDiceState);
      let action: [string, unknown] = ['ROLL', {}];
      if (mine.rollsLeft < 3) {
        const c = chooseFiveDice(mine, 0, 'medium');
        action = 'box' in c ? ['SCORE', { box: c.box }] : ['ROLL', {}];
      }
      const next = versusMove(rules, match, { seat, action });
      expect(next).not.toBeNull();
      expect(versusMove(rules, match, { seat: seat === 0 ? 1 : 0, action: ['ROLL', {}] })).toBeNull();
      match = next!;
    }
    expect(match.winner).not.toBeNull();
    const s = match.s as FiveDiceState;
    expect(s.cards.every((c) => c.boxes.every((b) => b !== null))).toBe(true);
    expect(flipFiveDice(flipFiveDice(s))).toEqual(s);
  });

  it('is deterministic and replays identically', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 80 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(300);
      const s = runtime.getSnapshot().state;
      if (s.rollsLeft > 0 && k % 3 !== 2) runtime.dispatch('ROLL', {});
      else runtime.dispatch('SCORE', { box: fiveDiceOptions(s)[0].box });
    }
    expectReplayMatches(runtime, 'replay', config);
    expect(playOut('same', {}, 'medium').s).toEqual(playOut('same', {}, 'medium').s);
  });

  it('the view hides the seed and the clock', () => {
    const s = R(fresh());
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
