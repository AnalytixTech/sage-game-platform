import { describe, expect, it } from 'vitest';
import { CC_HOME, CcCell, ccPlayerMoves, ccPointAt, ChineseCheckersState, chineseCheckersRules as rules } from '@sagegames/game-chinese-checkers';
import {
  CC_BOARD_ASPECT,
  CHINESE_CHECKERS_TEXT,
  ccJumps,
  ccLastPath,
  ccLayout,
  ccPointName,
  ccRowAndPlace,
  ccRuns,
  ccTapMoves,
  chineseCheckersEvents,
  chineseCheckersFrames,
  chineseCheckersGuide,
  chineseCheckersHome,
  chineseCheckersStatus,
  defaultLabels,
  guideFor,
} from '@sagegames/react-headless';

const P = ccPointAt;
const move = (s: ChineseCheckersState, from: number, to: number) => rules.reduce(s, { type: 'MOVE', payload: { from, to } }, 0);

describe('chinese checkers (headless)', () => {
  it('lays the star out inside its box, with its lines and point names', () => {
    expect(ccLayout.length).toBe(121);
    for (const [x, y] of ccLayout) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(1);
    }
    expect(CC_BOARD_ASPECT).toBeCloseTo(1.133, 2);
    // 15 lines each way: the tips are single points.
    expect(ccRuns.length).toBe(45);
    expect(ccRowAndPlace(P(-4, 8))).toEqual({ row: 1, n: 1 });
    expect(ccRowAndPlace(P(4, -8))).toEqual({ row: 17, n: 1 });
    expect(ccPointName(defaultLabels, P(0, 0))).toBe('Row 9, point 5');
  });

  it('lists your moves as taps, the front pieces first', () => {
    const s = rules.init('t', rules.parseConfig({}));
    const taps = ccTapMoves(ccPlayerMoves(s));
    expect(taps.length).toBe(14);
    expect(taps.every((t) => t.length === 2)).toBe(true);
    expect(taps[0][0]).toBe(Math.min(...taps.map((t) => t[0])));
  });

  it('says what to do and how it ended', () => {
    const s = rules.init('s', rules.parseConfig({ level: 'easy' }));
    expect(chineseCheckersStatus(s, defaultLabels)).toBe(CHINESE_CHECKERS_TEXT.yourTurn);
    expect(chineseCheckersStatus(s, defaultLabels, true)).toBe(CHINESE_CHECKERS_TEXT.pickTarget);
    const m = ccPlayerMoves(s)[0];
    const next = move(s, m.from, m.to);
    expect(chineseCheckersStatus(next, defaultLabels)).toMatch(/^Computer (moved|jumped)/);
    expect(chineseCheckersStatus({ ...next, over: true, outcome: 'win', endReason: 'home' }, defaultLabels)).toBe(CHINESE_CHECKERS_TEXT.won);
    expect(chineseCheckersStatus({ ...next, over: true, outcome: 'loss', endReason: 'home' }, defaultLabels)).toBe('Computer filled its far point first');
    expect(chineseCheckersStatus({ ...next, over: true, outcome: 'draw', endReason: 'move_limit' }, defaultLabels)).toBe(CHINESE_CHECKERS_TEXT.draw);
    const chained = {
      ...next,
      lastMoves: [
        { path: [P(0, 4), P(0, 2), P(0, 0), P(0, -2)], by: 'you' as const },
        { path: [P(0, -4), P(0, -3)], by: 'cpu' as const },
      ],
    };
    expect(chineseCheckersStatus(chained, defaultLabels)).toBe('A chain of 3 jumps! Your turn');
    expect(ccJumps(chained.lastMoves[0])).toBe(3);
    expect(ccJumps(chained.lastMoves[1])).toBe(0);
    expect(ccLastPath(chained, 'cpu')).toEqual([P(0, -4), P(0, -3)]);
  });

  it('reports pieces reaching home, and the end', () => {
    const cells = Array(121).fill(0) as CcCell[];
    cells[P(1, -4)] = 1;
    cells[P(0, 0)] = -1;
    const prev = { ...rules.init('e', rules.parseConfig({})), cells };
    const next = { ...prev, plies: 2, cells: cells.map((v, p) => (p === P(1, -4) ? 0 : p === P(1, -5) ? 1 : v)) as CcCell[] };
    expect(chineseCheckersEvents(prev, next)).toEqual([{ kind: 'scored', points: 1 }]);
    expect(chineseCheckersEvents(next, { ...next, over: true })).toEqual([{ kind: 'complete' }]);
    expect(chineseCheckersEvents(prev, prev)).toEqual([]);
    expect(chineseCheckersHome(next)).toEqual({ you: 1, cpu: 0 });
  });

  it('plays each hop of your move, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({ level: 'medium' }));
    const jump = ccPlayerMoves(s).find((m) => m.jump)!;
    const next = move(s, jump.from, jump.to);
    const frames = chineseCheckersFrames(s, next)!;
    const cpuHops = next.lastMoves[1].path.length - 1;
    expect(frames.length).toBe(jump.path.length - 1 + cpuHops);
    expect(frames[0].by).toBe('you');
    expect(frames[0].slide).toEqual({ from: jump.path[0], to: jump.path[1] });
    expect(frames[0].state.cells[jump.path[1]]).toBe(1);
    expect(frames[frames.length - 1].by).toBe('cpu');
    expect(frames[frames.length - 1].state).toBe(next);
    expect(chineseCheckersFrames(next, next)).toBeNull();
    expect(CC_HOME[1].includes(jump.from)).toBe(true);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(chineseCheckersGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_chinese_checkers_001', { longJumps: true })!.steps.map((s) => s.title)).toContain('Long jumps');
  });
});
