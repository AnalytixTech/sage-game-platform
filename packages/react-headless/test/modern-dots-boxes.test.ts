import { describe, expect, it } from 'vitest';
import { DotsBoxesCell, dotsBoxesRules as rules, DotsBoxesState } from '@sagegames/game-dots-boxes';
import {
  defaultLabels,
  dotsBoxesEvents,
  dotsBoxesFrames,
  dotsBoxesGuide,
  dotsBoxesScore,
  dotsBoxesStatus,
  dotsBoxesText,
  dotsLayout,
  dotsLineEnds,
  guideFor,
} from '@sagegames/react-headless';

const move = (s: DotsBoxesState, line: number) => rules.reduce(s, { type: 'MOVE', payload: { line } }, 0);
function withLines(drawn: number[]): DotsBoxesState {
  const s = rules.init('pos', rules.parseConfig({ size: 3 }));
  const lines = s.lines.slice() as DotsBoxesCell[];
  drawn.forEach((l, i) => (lines[l] = i % 2 ? -1 : 1));
  const lastMoves = drawn.map((line, i) => ({ line, by: i % 2 ? ('cpu' as const) : ('you' as const), boxes: [] }));
  return { ...s, lines, plies: drawn.length, moves: Math.ceil(drawn.length / 2), lastMoves };
}

describe('dots and boxes headless', () => {
  it('reports boxes won and lost, and the end of the game', () => {
    const s = withLines([0, 3, 12, 7]);
    const mine = move(s, 13);
    expect(dotsBoxesEvents(s, mine)).toEqual([{ kind: 'scored', points: 1 }]);
    const given = withLines([0, 3, 5, 7]);
    const lost = move(given, 12);
    expect(dotsBoxesEvents(given, lost)).toContainEqual({ kind: 'pointsLost', points: 1 });
    expect(dotsBoxesEvents(lost, { ...lost, over: true, outcome: 'loss' })).toContainEqual({ kind: 'complete' });
  });

  it('names lines by their dots and says what happened', () => {
    expect(dotsLineEnds(3, 0)).toEqual({ from: 'a1', to: 'b1' });
    expect(dotsLineEnds(3, 13)).toEqual({ from: 'b1', to: 'b2' });
    expect(dotsLayout(3)[0]).toEqual([1 / 6, 0]);
    const text = dotsBoxesText(defaultLabels);
    const s = rules.init('s', rules.parseConfig({ size: 3 }));
    expect(dotsBoxesStatus(s, defaultLabels)).toBe(text.yourTurn);
    expect(dotsBoxesStatus(move(withLines([0, 3, 12, 7]), 13), defaultLabels)).toBe('You closed a box: draw again');
    expect(dotsBoxesStatus(move(withLines([0, 3, 5, 7]), 12), defaultLabels)).toMatch(/^Computer took (a box|\d+ boxes)\. Your turn$/);
    expect(dotsBoxesStatus(move(s, 0), defaultLabels)).toBe('Computer drew a line. Your turn');
    expect(dotsBoxesStatus({ ...s, over: true }, defaultLabels)).toBeNull();
    expect(dotsBoxesScore(s)).toEqual([0, 0]);
  });

  it('plays each line back, ending on the real state', () => {
    const s = withLines([0, 3, 5, 7]);
    const next = move(s, 12);
    const frames = dotsBoxesFrames(s, next)!;
    expect(frames[0].by).toBe('you');
    expect(frames[0].state.lines[12]).toBe(1);
    expect(frames.slice(1).every((f) => f.by === 'cpu')).toBe(true);
    expect(frames).toHaveLength(next.plies - s.plies);
    expect(frames.at(-1)!.state).toBe(next);
    expect(dotsBoxesFrames(next, next)).toBeNull();
  });

  it('has no switches and a guide', () => {
    expect((rules.options ?? []).filter((o) => o.kind === 'switch')).toEqual([]);
    expect(dotsBoxesGuide.steps.length).toBeGreaterThanOrEqual(3);
    expect(guideFor(defaultLabels, 'game_dots_boxes_001', {})!.goal).toContain('boxes');
  });
});
