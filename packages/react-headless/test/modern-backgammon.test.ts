import { describe, expect, it } from 'vitest';
import { backgammonLegalSteps, backgammonRules as rules, backgammonSuggest, BackgammonState } from '@sagegames/game-backgammon';
import {
  backgammonDiceShown,
  backgammonEvents,
  backgammonFrames,
  backgammonGuide,
  backgammonPointName,
  backgammonSpot,
  backgammonStatus,
  backgammonTargets,
  backgammonText,
  defaultLabels,
} from '@sagegames/react-headless';

const roll = (s: BackgammonState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const move = (s: BackgammonState, from: number, to: number, die?: number) => rules.reduce(s, { type: 'MOVE', payload: { from, to, die } }, 0);
const text = backgammonText(defaultLabels);
const fresh = (seed = 'h') => rules.init(seed, rules.parseConfig({ level: 'hard' }));

describe('backgammon headless', () => {
  it('reports dice, hits each way, checkers borne off and the end', () => {
    const s = fresh();
    expect(backgammonEvents(s, s)).toEqual([]);
    const rolled = roll(s);
    expect(backgammonEvents(s, rolled)[0].kind).toBe('diceRolled');
    const next = { ...s, hits: [1, 1] as [number, number], off: [2, 0] as [number, number] };
    expect(backgammonEvents(s, next)).toEqual([
      { kind: 'piecesCaptured', pieces: 1 },
      { kind: 'piecesLost', pieces: 1 },
      { kind: 'scored', points: 2 },
    ]);
    expect(backgammonEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('says what to do: the opening roll, then rolling and moving', () => {
    const s = fresh();
    expect(backgammonStatus(s, defaultLabels)).toBe(text.openingPrompt);
    for (let g = 0; g < 10; g++) {
      const r = roll(fresh(`st${g}`));
      const line = backgammonStatus(r, defaultLabels)!;
      if (r.phase === 'move') {
        expect(line).toContain('you start');
        expect(line).toContain('pick a checker');
        expect(backgammonStatus(r, defaultLabels, false, true)).toBe(text.pickTarget);
      } else expect(line).toBe(text.rollPrompt);
    }
    const bar = { ...roll(fresh()), phase: 'move' as const, bar: [1, 0] as [number, number], dice: [5, 3] };
    expect(backgammonStatus(bar, defaultLabels)).toContain('bar');
    expect(backgammonStatus({ ...s, over: true }, defaultLabels)).toBeNull();
  });

  it('names points, groups targets and marks used dice', () => {
    const s = fresh();
    expect(backgammonPointName(s.board, 5, defaultLabels)).toBe('Point 6, 5 of yours');
    expect(backgammonPointName(s.board, 0, defaultLabels)).toBe('Point 1, 2 of Computer’s');
    expect(backgammonPointName(s.board, 2, defaultLabels)).toBe('Point 3, empty');
    expect(backgammonDiceShown({ rolled: [6, 4], dice: [4] })).toEqual([
      { value: 6, used: true },
      { value: 4, used: false },
    ]);
    expect(backgammonDiceShown({ rolled: [3, 3, 3, 3], dice: [3, 3] }).map((d) => d.used)).toEqual([true, true, false, false]);
    let r = roll(fresh('tg'));
    for (let g = 1; r.phase !== 'move'; g++) r = roll(fresh(`tg${g}`));
    const targets = backgammonTargets(r);
    expect([...targets.values()].flat()).toHaveLength(backgammonLegalSteps(r).length);
  });

  it('lays the board out: your 1-point bottom right, 24-point top right, stacks from the edge', () => {
    const [x1, y1] = backgammonSpot(0, 0, 0, 1);
    const [x24, y24] = backgammonSpot(23, 0, 0, 1);
    const [x12] = backgammonSpot(11, 0, 0, 1);
    expect(x1).toBeCloseTo(x24);
    expect(x12).toBeLessThan(x1);
    expect(y1).toBeGreaterThan(y24);
    expect(backgammonSpot(5, 0, 1, 2)[1]).toBeLessThan(backgammonSpot(5, 0, 0, 2)[1]);
  });

  it('plays your moves and the computer’s turn back step by step, ending on the real state', () => {
    let s = fresh('frames');
    let checked = 0;
    let replies = 0;
    for (let k = 0; k < 120 && !s.over; k++) {
      const before = s;
      if (s.phase !== 'move') s = roll(s);
      else {
        const st = backgammonSuggest(s, 'medium')[0];
        s = move(s, st.from, st.to, st.die);
      }
      const frames = backgammonFrames(before, s);
      if (s.plies === before.plies && !(before.phase === 'move')) {
        expect(frames).toBeNull();
        continue;
      }
      expect(frames).not.toBeNull();
      expect(frames!.at(-1)!.state).toBe(s);
      expect(frames!.slice(0, -1).every((f) => !f.state.over)).toBe(true);
      if (frames!.some((f) => f.by === 'cpu')) replies++;
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
    expect(replies).toBeGreaterThan(5);
    // An undo just shows the new position.
    let m = roll(fresh('undo'));
    for (let g = 1; m.phase !== 'move'; g++) m = roll(fresh(`undo${g}`));
    const st = backgammonLegalSteps(m)[0];
    const one = move(m, st.from, st.to, st.die);
    if (one.turn === 0 && one.phase === 'move') expect(backgammonFrames(one, rules.reduce(one, { type: 'UNDO', payload: {} }, 0))).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(backgammonGuide.switches!).sort()).toEqual(keys.sort());
    expect(backgammonGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
