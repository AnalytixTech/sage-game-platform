import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  applyBackgammonStep,
  backgammonLegalSteps,
  backgammonPips,
  backgammonPlays,
  backgammonRules as rules,
  backgammonSuggest,
  BackgammonLevel,
  BackgammonState,
  flipBackgammon,
} from '@sagegames/game-backgammon';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const rollA = (s: BackgammonState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const moveA = (s: BackgammonState, from: number, to: number, die?: number) => rules.reduce(s, { type: 'MOVE', payload: die ? { from, to, die } : { from, to } }, 0);
const fresh = (cfg: Record<string, unknown> = {}, seed = 'bg') => rules.init(seed, rules.parseConfig(cfg));
const count = (s: Pick<BackgammonState, 'board' | 'bar' | 'off'>, side: 0 | 1) => s.bar[side] + s.off[side] + s.board.reduce((n, v) => n + (side === 0 ? Math.max(0, v) : Math.max(0, -v)), 0);

/** A position of your choosing, with you to move `dice`. */
function setup(board: Record<number, number>, dice: number[], extra: Partial<BackgammonState> = {}): BackgammonState {
  const b = Array(24).fill(0);
  for (const [i, v] of Object.entries(board)) b[Number(i)] = v;
  const base = fresh();
  const mine = b.reduce((n, v) => n + Math.max(0, v), 0) + (extra.bar?.[0] ?? 0);
  const theirs = b.reduce((n, v) => n + Math.max(0, -v), 0) + (extra.bar?.[1] ?? 0);
  return {
    ...base,
    board: b,
    bar: [0, 0],
    off: [15 - mine, 15 - theirs],
    phase: 'move',
    dice,
    rolled: dice.slice(),
    opening: [6, 1],
    turnStart: { board: b, bar: extra.bar ?? [0, 0], off: [15 - mine, 15 - theirs], hits: [0, 0] },
    ...extra,
  };
}
const steps = (s: BackgammonState) => backgammonLegalSteps(s).map((x) => `${x.from}>${x.to}:${x.die}`).sort();

/** Play a whole game: you play at `you`'s level, the computer at the state's. */
function playOut(seed: string, level: BackgammonLevel, you: BackgammonLevel, cfg: Record<string, unknown> = {}) {
  let s = fresh({ level, ...cfg }, seed);
  let slowest = 0;
  for (let n = 0; n < 4000 && !s.over; n++) {
    const before = s;
    const t = performance.now();
    if (s.phase !== 'move') s = rollA(s);
    else {
      const st = backgammonSuggest(s, you)[0];
      s = moveA(s, st.from, st.to, st.die);
    }
    slowest = Math.max(slowest, performance.now() - t);
    expect(s).not.toBe(before);
    expect(count(s, 0)).toBe(15);
    expect(count(s, 1)).toBe(15);
  }
  return { s, slowest };
}

describe('backgammon: setup and options', () => {
  it('starts with fifteen checkers a side, 167 pips each, before the opening roll', () => {
    const s = fresh();
    expect(count(s, 0)).toBe(15);
    expect(count(s, 1)).toBe(15);
    expect(backgammonPips(s)).toEqual([167, 167]);
    expect(s.phase).toBe('opening');
    const nack = fresh({ nackgammon: true });
    expect(count(nack, 0)).toBe(15);
    expect(nack.board[22]).toBe(2);
    expect(nack.board[1]).toBe(-2);
    expect(backgammonPips(nack)).toEqual([194, 194]);
  });

  it('reads the options and rejects bad input', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', gammons: true, backgammons: true, nackgammon: false });
    expect(() => rules.parseConfig({ gammons: 'yes' })).toThrow();
    expect(rules.parseAction('MOVE', { from: 24, to: -1 })).toEqual({ type: 'MOVE', payload: { from: 24, to: -1 } });
    expect(rules.parseAction('MOVE', { from: 3, to: 1, die: 2 })).toEqual({ type: 'MOVE', payload: { from: 3, to: 1, die: 2 } });
    expect(rules.parseAction('MOVE', { from: 25, to: 1 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 3, to: -2 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 3, to: 1, die: 7 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 1.5, to: 1 })).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
  });

  it('the opening roll is never a double; the higher die starts with both numbers', () => {
    for (let g = 0; g < 30; g++) {
      const s = rollA(fresh({}, `open${g}`));
      const [a, b] = s.opening!;
      expect(a).not.toBe(b);
      expect(s.turn).toBe(0);
      if (a > b) {
        expect(s.phase).toBe('move');
        expect(s.dice).toEqual([a, b]);
        expect(s.log).toEqual([]);
      } else {
        // The computer played the opening numbers; now you roll.
        expect(s.phase).toBe('roll');
        expect(s.log).toHaveLength(1);
        expect(s.log[0].by).toBe(1);
        expect(s.log[0].dice).toEqual([b, a]);
        expect(s.log[0].steps).toHaveLength(2);
      }
    }
  });
});

describe('backgammon: moving', () => {
  it('a checker on the bar must enter first, and a closed point keeps it out', () => {
    const s = setup({ 12: 5, 5: 5, 23: 4, 19: -2, 20: -2, 0: -3 }, [5, 4], { bar: [1, 0] });
    // Both entry points are closed.
    expect(backgammonLegalSteps(s)).toEqual([]);
    const open = setup({ 12: 5, 5: 5, 23: 4, 18: -2, 0: -3 }, [5, 4], { bar: [1, 0] });
    expect(steps(open)).toEqual(['24>19:5', '24>20:4']);
    // Anything else is refused while the checker waits.
    expect(moveA(open, 12, 7)).toBe(open);
  });

  it('hitting a blot sends it to the bar', () => {
    const s = setup({ 23: 2, 12: 5, 5: 8, 20: -1, 0: -14 }, [3, 1]);
    const next = moveA(s, 23, 20);
    expect(next.board[20]).toBe(1);
    expect(next.bar[1]).toBe(1);
    expect(next.hits[0]).toBe(1);
    expect(next.steps[0]).toMatchObject({ from: 23, to: 20, die: 3, hit: true });
  });

  it('must use both dice when possible', () => {
    // Moving the back checker 4 first would leave no 3 to play, so that step is not allowed.
    const s = setup({ 8: 1, 12: 1, 5: -2, 1: -2, 0: -2 }, [4, 3]);
    expect(steps(s)).toEqual(['12>9:3', '8>4:4']);
    expect(moveA(s, 12, 8)).toBe(s);
    expect(backgammonPlays(s).every((p) => p.length === 2)).toBe(true);
  });

  it('plays the larger die when only one die can be used', () => {
    const s = setup({ 8: 1, 1: -2, 0: -2 }, [6, 1]);
    expect(steps(s)).toEqual(['8>2:6']);
    const done = moveA(s, 8, 2);
    // Nothing more to play: the turn passed and the computer answered.
    expect(done.phase).toBe('roll');
    expect(done.log.at(-2)).toMatchObject({ by: 0, steps: [{ from: 8, to: 2, die: 6 }] });
  });

  it('bears off only with every checker home, a higher die taking the highest checker', () => {
    const home = setup({ 3: 2, 23: -1 }, [6, 1]);
    expect(steps(home)).toEqual(['3>-1:6', '3>2:1']);
    const out = setup({ 3: 2, 8: 1, 23: -1 }, [6, 1]);
    expect(steps(out)).not.toContain('3>-1:6');
    const higher = setup({ 3: 1, 4: 1, 23: -1 }, [6, 2]);
    expect(steps(higher)).toContain('4>-1:6');
    expect(steps(higher)).not.toContain('3>-1:6');
    // A die that fits both off-moves uses the smaller one.
    const both = setup({ 0: 3, 23: -1 }, [6, 1]);
    const off = moveA(both, 0, -1);
    expect(off.steps[0].die).toBe(1);
    expect(off.dice).toEqual([6]);
  });

  it('doubles play four times', () => {
    let s = setup({ 23: 2, 12: 5, 7: 3, 5: 5, 0: -15 }, [3, 3, 3, 3]);
    expect(backgammonPlays(s)[0]).toHaveLength(4);
    for (let i = 0; i < 3; i++) {
      s = moveA(s, 12 - 3 * i, 9 - 3 * i);
      expect(s.dice).toHaveLength(3 - i);
    }
  });

  it('take back the turn so far, and refuse illegal input', () => {
    const s = setup({ 23: 2, 12: 5, 7: 3, 5: 5, 0: -15 }, [6, 5]);
    const one = moveA(s, 23, 17);
    expect(one.dice).toEqual([5]);
    const back = rules.reduce(one, { type: 'UNDO', payload: {} }, 0);
    expect(back.board).toEqual(s.board);
    expect(back.dice).toEqual([6, 5]);
    expect(rules.reduce(s, { type: 'UNDO', payload: {} }, 0)).toBe(s);
    expect(rollA(s)).toBe(s);
    expect(moveA(s, 23, 20)).toBe(s);
    expect(moveA(s, 23, 17, 5)).toBe(s);
    const start = fresh();
    expect(moveA(start, 23, 17)).toBe(start);
  });

  it('replays a logged step on the board from either side', () => {
    const s = fresh();
    expect(applyBackgammonStep(s, 0, { from: 23, to: 17, die: 6, hit: false }).board[17]).toBe(1);
    // The opponent's steps are logged from your side: its back checkers sit on your 1-point.
    const theirs = applyBackgammonStep(s, 1, { from: 0, to: 6, die: 6, hit: false });
    expect(theirs.board[0]).toBe(-1);
    expect(theirs.board[6]).toBe(-1);
  });
});

describe('backgammon: winning and switches', () => {
  const lastChecker = (extra: Record<number, number>, cfg: Partial<BackgammonState> = {}) => {
    const s = { ...setup({ 0: 1, ...extra }, [2, 1]), ...cfg };
    return moveA(s, 0, -1);
  };

  it('a single game, a gammon and a backgammon', () => {
    const single = lastChecker({ 20: -1 }, { off: [14, 14] });
    expect(single).toMatchObject({ over: true, outcome: 'win', stake: 1 });
    const gammon = lastChecker({ 20: -15 }, { off: [14, 0] });
    expect(gammon.stake).toBe(2);
    const backgammon = lastChecker({ 20: -14, 3: -1 }, { off: [14, 0] });
    expect(backgammon.stake).toBe(3);
    expect(rules.score(backgammon)).toBeGreaterThan(rules.score(gammon));
    expect(rules.result(backgammon)).toMatchObject({ outcome: 'win', stake: 3 });
  });

  it('switches: gammons off makes every win single; backgammons off stops at two', () => {
    expect(lastChecker({ 20: -14, 3: -1 }, { off: [14, 0], gammons: false }).stake).toBe(1);
    expect(lastChecker({ 20: -14, 3: -1 }, { off: [14, 0], backgammons: false }).stake).toBe(2);
  });

  it('the computer plays full games at every level, within time; easy loses to hard', () => {
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const { s, slowest: t } = playOut(`full-${level}`, level, 'medium');
      expect(s.over).toBe(true);
      expect(s.off[0] === 15 || s.off[1] === 15).toBe(true);
      if (level === 'hard') slowest = t;
    }
    expect(slowest).toBeLessThan(250);
    let easyWins = 0;
    for (let g = 0; g < 4; g++) if (playOut(`ez${g}`, 'hard', 'easy').s.outcome === 'win') easyWins++;
    expect(easyWins).toBeLessThanOrEqual(1);
  });

  it('nackgammon games play out too', () => {
    const { s } = playOut('nack', 'medium', 'medium', { nackgammon: true });
    expect(s.over).toBe(true);
  });
});

describe('backgammon: two people, replay and view', () => {
  it('flip turns the board round and back', () => {
    const s = rollA(fresh({}, 'flip'));
    const f = flipBackgammon(s);
    expect(backgammonPips(f)).toEqual(backgammonPips(s).slice().reverse());
    expect(flipBackgammon(f)).toEqual(s);
  });

  it('two people take turns, each from their own side', () => {
    let match = versusInit(rules, 'pvp', {});
    let plies = 0;
    for (let n = 0; n < 3000 && match.winner === null; n++) {
      const seat = match.turn;
      const mine = seat === 0 ? (match.s as BackgammonState) : flipBackgammon(match.s as BackgammonState);
      const st = mine.phase === 'move' ? backgammonSuggest(mine, 'medium')[0] : null;
      const next = versusMove(rules, match, { seat, action: st ? ['MOVE', { from: st.from, to: st.to, die: st.die }] : ['ROLL', {}] });
      expect(next).not.toBeNull();
      expect(versusMove(rules, match, { seat: seat === 0 ? 1 : 0, action: ['ROLL', {}] })).toBeNull();
      match = next!;
      plies++;
    }
    expect(match.winner === 0 || match.winner === 1).toBe(true);
    expect(plies).toBeGreaterThan(40);
  });

  it('is deterministic and replays identically', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 120 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(300);
      const s = runtime.getSnapshot().state;
      if (s.phase !== 'move') runtime.dispatch('ROLL', {});
      else {
        const st = backgammonLegalSteps(s)[0];
        runtime.dispatch('MOVE', { from: st.from, to: st.to, die: st.die });
      }
    }
    expectReplayMatches(runtime, 'replay', config);
    expect(playOut('same', 'medium', 'easy').s).toEqual(playOut('same', 'medium', 'easy').s);
  });

  it('the view hides the seed and the clock', () => {
    const s = rollA(fresh());
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });
});
