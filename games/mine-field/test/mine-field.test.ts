import { describe, expect, it } from 'vitest';
import { layMines, MINE_FIELD_LEVELS, mineCounts, mineFieldRules, MineFieldState, mineNeighbours, solveByLogic } from '@sagegames/game-mine-field';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const rules = mineFieldRules;
const reveal = (s: MineFieldState, cell: number, t = 0) => rules.reduce(s, { type: 'REVEAL', payload: { cell } }, t);
const flag = (s: MineFieldState, cell: number) => rules.reduce(s, { type: 'FLAG', payload: { cell } }, 0);
const sweep = (s: MineFieldState, cell: number) => rules.reduce(s, { type: 'SWEEP', payload: { cell } }, 0);
const start = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const centre = (s: MineFieldState) => Math.floor(s.rows / 2) * s.cols + Math.floor(s.cols / 2);

/** Clear a board as a careful player would: open every safe cell, never a mine. */
function clearAll(s: MineFieldState): MineFieldState {
  let t = 0;
  for (let cell = 0; cell < s.rows * s.cols && !s.over; cell++) if (!s.mine[cell] && !s.open[cell]) s = reveal(s, cell, (t += 500));
  return s;
}

describe('mine field boards', () => {
  it('lays the mines after the first opening, never on it or next to it', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const seed of ['b1', 'b2', 'b3']) {
        const s0 = start(seed, { level });
        expect(s0.mine.some(Boolean)).toBe(false);
        const first = (seed.charCodeAt(1) * 7) % (s0.rows * s0.cols);
        const s = reveal(s0, first);
        expect(s.started).toBe(true);
        expect(s.mine.filter(Boolean)).toHaveLength(MINE_FIELD_LEVELS[level].mines);
        expect(s.mine[first]).toBe(false);
        for (const n of mineNeighbours(s.rows, s.cols, first)) expect(s.mine[n]).toBe(false);
        expect(s.counts[first]).toBe(0);
        expect(s.lastOpened.length).toBeGreaterThan(1);
        expect(s.over).toBe(false);
      }
    }
  });

  it('with no guessing on, every board is cleared by logic alone from the first cell', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let i = 0; i < 12; i++) {
        const s0 = start(`ng-${level}-${i}`, { level, noGuess: true });
        const first = (i * 37) % (s0.rows * s0.cols);
        const s = reveal(s0, first);
        expect(solveByLogic(s.rows, s.cols, s.mine, first).solved, `${level} ${i}`).toBe(true);
      }
    }
  });

  it('the logic solver finds 50-50 boards stuck', () => {
    // Two mines in the bottom corners of a 2x3 strip, opened at the top middle: a coin toss.
    const mine = [false, false, false, true, false, false];
    const s = solveByLogic(2, 3, mine, 1);
    expect(s.solved).toBe(false);
    // Without the switch some boards need a guess.
    let guesses = 0;
    for (let i = 0; i < 30; i++) {
      const m = layMines(18, 12, 40, 100, `classic-${i}`, false);
      if (!solveByLogic(18, 12, m, 100).solved) guesses++;
    }
    expect(guesses).toBeGreaterThan(0);
  });

  it('counts the mines around each cell', () => {
    const mine = [true, false, false, false, false, false, false, false, true];
    expect(mineCounts(3, 3, mine)).toEqual([0, 1, 0, 1, 2, 1, 0, 1, 0]);
  });
});

describe('mine field play', () => {
  it('wins when every safe cell is open, flags the mines, and replays', () => {
    const { runtime, clock, config } = startGame(rules, 'win', { level: 'easy' });
    clock.wait(500);
    runtime.dispatch('REVEAL', { cell: 0 });
    const s = runtime.getSnapshot().state;
    for (let cell = 0; cell < s.rows * s.cols; cell++) {
      const now = runtime.getSnapshot().state;
      if (now.over) break;
      if (!now.mine[cell] && !now.open[cell]) {
        clock.wait(400);
        runtime.dispatch('REVEAL', { cell });
      }
    }
    const end = runtime.getSnapshot();
    expect(end.over).toBe(true);
    expect(end.state.outcome).toBe('won');
    expect(end.state.flag).toEqual(end.state.mine);
    expect(end.score).toBe((72 - 10) * 10 + 500);
    expect(rules.result(end.state).won).toBe(true);
    expectReplayMatches(runtime, 'win', config);
  });

  it('loses on opening a mine and shows which one', () => {
    let s = reveal(start('lose'), 0);
    const bomb = s.mine.findIndex(Boolean);
    s = reveal(s, bomb, 1000);
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('lost');
    expect(s.exploded).toBe(bomb);
    expect(rules.score(s)).toBe(s.open.filter((o, i) => o && !s.mine[i]).length * 10);
    expect(reveal(s, 1)).toBe(s);
  });

  it('flags toggle, block opening, and let a number sweep its neighbours', () => {
    let s = reveal(start('sweep', { level: 'easy' }), centre(start('sweep', { level: 'easy' })));
    // A number touching exactly its mines.
    const n = s.open.findIndex((o, i) => o && s.counts[i] > 0);
    const around = mineNeighbours(s.rows, s.cols, n);
    const mines = around.filter((x) => s.mine[x]);
    expect(sweep(s, n)).toBe(s); // not enough flags yet
    for (const m of mines) s = flag(s, m);
    expect(s.flagsPlaced).toBe(mines.length);
    expect(reveal(s, mines[0])).toBe(s); // flagged cells don't open
    const swept = sweep(s, n);
    for (const x of around) expect(swept.open[x] || swept.flag[x]).toBe(true);
    expect(swept.over && swept.outcome === 'lost').toBe(false);
    // Tapping the number does the same.
    expect(reveal(s, n).open).toEqual(swept.open);
    // A flag goes off again, and open cells can't be flagged.
    expect(flag(flag(s, mines[0]), mines[0]).flag[mines[0]]).toBe(true);
    expect(flag(s, n)).toBe(s);
  });

  it('a wrong flag makes a sweep set off a mine', () => {
    let s = reveal(start('wrongflag', { level: 'easy' }), 0);
    const n = s.open.findIndex((o, i) => o && s.counts[i] > 0 && mineNeighbours(s.rows, s.cols, i).filter((x) => !s.open[x] && !s.mine[x]).length >= s.counts[i]);
    const wrong = mineNeighbours(s.rows, s.cols, n).filter((x) => !s.open[x] && !s.mine[x]).slice(0, s.counts[n]);
    for (const w of wrong) s = flag(s, w);
    const after = sweep(s, n);
    expect(after.outcome).toBe('lost');
  });

  it('rejects malformed and out-of-range actions', () => {
    const s = start('bad');
    expect(rules.parseAction('REVEAL', { cell: -1 })).toBeNull();
    expect(rules.parseAction('REVEAL', { cell: 1.5 })).toBeNull();
    expect(rules.parseAction('DIG', { cell: 1 })).toBeNull();
    expect(rules.parseAction('FLAG', { cell: 3 })).toEqual({ type: 'FLAG', payload: { cell: 3 } });
    expect(reveal(s, 9999)).toBe(s);
    expect(flag(s, 0)).toBe(s); // nothing to flag before the field is laid
    expect(() => rules.parseConfig({ noGuess: 'yes' })).toThrow();
  });

  it('is deterministic for a seed and first cell', () => {
    expect(reveal(start('same'), 5)).toEqual(reveal(start('same'), 5));
    expect(reveal(start('same'), 5).mine).not.toEqual(reveal(start('other'), 5).mine);
    expect(reveal(start('same', { noGuess: true }), 5)).toEqual(reveal(start('same', { noGuess: true }), 5));
  });

  it('clears boards at every level, with and without the switch', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const noGuess of [false, true]) {
        const s = clearAll(reveal(start(`all-${level}`, { level, noGuess }), 3));
        expect(s.outcome).toBe('won');
        expect(rules.progress(s)).toBe(1);
      }
    }
  });
});

describe('mine field view', () => {
  it('hides the mines and the numbers under closed cells until the game ends', () => {
    const s = rules.advance(reveal(start('view'), 0), 3000);
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.elapsedMs).toBe(0);
    expect(v.mine.some(Boolean)).toBe(false);
    v.counts.forEach((n, i) => expect(n).toBe(s.open[i] ? s.counts[i] : 0));
    expect(v.open).toEqual(s.open);
    const lost = reveal(s, s.mine.findIndex(Boolean));
    expect(rules.view!(lost).mine).toEqual(lost.mine);
    expect(rules.soloRanked).toBe(false);
    for (const c of rules.dailyConfigs!) expect(() => rules.parseConfig(c)).not.toThrow();
  });

  it('awards its achievements', () => {
    const won = clearAll(reveal(start('ach', { level: 'hard' }), 0));
    const r = rules.result(won);
    const earned = rules.achievements!.filter((a) => a.earned(r, rules.score(won))).map((a) => a.id);
    expect(earned).toEqual(expect.arrayContaining(['mine_field_clear', 'mine_field_no_flags', 'mine_field_hard']));
  });
});
