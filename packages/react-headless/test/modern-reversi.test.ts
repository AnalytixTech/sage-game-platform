import { describe, expect, it } from 'vitest';
import { REVERSI_CELLS, ReversiCell, reversiRules as rules, ReversiState } from '@sagegames/game-reversi';
import {
  defaultLabels,
  guideFor,
  reversiCellName,
  reversiDiscs,
  reversiEvents,
  reversiFrames,
  reversiGuide,
  reversiOrderedMoves,
  reversiStatus,
  reversiText,
} from '@sagegames/react-headless';

const move = (s: ReversiState, cell: number) => rules.reduce(s, { type: 'MOVE', payload: { cell } }, 0);
const passPosition = (): ReversiState => {
  const board = Array(REVERSI_CELLS).fill(0) as ReversiCell[];
  board[0] = 1;
  board[1] = -1;
  board[56] = 1;
  board[57] = -1;
  return { ...rules.init('p', rules.parseConfig({})), board };
};

describe('reversi headless', () => {
  it('reports passes and the end of the game', () => {
    const s = rules.init('e', rules.parseConfig({}));
    const next = move(s, 19);
    expect(reversiEvents(s, next)).toEqual([]);
    const p = passPosition();
    const passed = move(p, 2);
    expect(reversiEvents(p, passed)).toEqual([{ kind: 'passed', by: 'cpu' }]);
    const end = move(passed, 58);
    expect(reversiEvents(passed, end)).toEqual([{ kind: 'complete' }]);
  });

  it('names squares and says what happened', () => {
    expect(reversiCellName(0)).toBe('a1');
    expect(reversiCellName(19)).toBe('d3');
    expect(reversiCellName(63)).toBe('h8');
    const s = rules.init('s', rules.parseConfig({}));
    const text = reversiText(defaultLabels);
    expect(reversiStatus(s, defaultLabels)).toBe(text.yourTurn);
    expect(reversiStatus({ ...s, anti: true }, defaultLabels)).toBe(text.yourTurnAnti);
    expect(reversiStatus(move(s, 19), defaultLabels)).toMatch(/^Computer played [a-h][1-8] and turned \d+\. Your turn$/);
    expect(reversiStatus(move(passPosition(), 2), defaultLabels)).toBe('Computer has no move. Your turn again');
    const youPassed = {
      ...s,
      lastMoves: [
        { cell: -1, flipped: [], by: 'you' as const },
        { cell: 20, flipped: [28], by: 'cpu' as const },
      ],
    };
    expect(reversiStatus(youPassed, defaultLabels)).toBe('You had no move, so Computer played again. Your turn');
    expect(reversiStatus({ ...s, over: true }, defaultLabels)).toBeNull();
    expect(reversiDiscs(s)).toEqual([2, 2]);
  });

  it('places each disc, turns the trapped ones, then plays the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({}));
    const next = move(s, 19);
    const frames = reversiFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'you', 'cpu', 'cpu']);
    expect(frames[0].state.board[19]).toBe(1);
    expect(frames[0].state.board[27]).toBe(-1);
    expect(frames[0].doomed).toEqual([27]);
    expect(frames[1].state.board[27]).toBe(1);
    expect(frames[3].state).toBe(next);
    expect(reversiFrames(next, next)).toBeNull();
    const p = passPosition();
    const passed = move(p, 2);
    const passFrames = reversiFrames(p, passed)!;
    expect(passFrames).toHaveLength(3);
    expect(passFrames[2].state).toBe(passed);
  });

  it('offers squares nearest your last disc first', () => {
    const s = rules.init('o', rules.parseConfig({}));
    expect(reversiOrderedMoves(s, [63, 19, 0])[0][0]).toBe(19);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(reversiGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_reversi_001', { anti: true })!.steps.map((s) => s.title)).toContain('Anti');
  });
});
