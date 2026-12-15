import { describe, expect, it } from 'vitest';
import { DROP_CELLS, DropFourCell, dropFourRules as rules, DropFourState } from '@sagegames/game-drop-four';
import {
  defaultLabels,
  DROP_LAYOUT,
  dropFourCellName,
  dropFourEvents,
  dropFourFrames,
  dropFourFree,
  dropFourGuide,
  dropFourStatus,
  dropFourText,
  dropFourThreats,
  guideFor,
} from '@sagegames/react-headless';

const move = (s: DropFourState, col: number, pop = false) => rules.reduce(s, { type: 'MOVE', payload: pop ? { col, pop } : { col } }, 0);

describe('drop four headless', () => {
  it('reports the end of the game only', () => {
    const s = rules.init('e', rules.parseConfig({}));
    const next = move(s, 3);
    expect(dropFourEvents(s, next)).toEqual([]);
    expect(dropFourEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names cells and columns, and warns about the computer’s three', () => {
    expect(dropFourCellName(0)).toEqual({ col: 1, row: 6 });
    expect(dropFourCellName(41)).toEqual({ col: 7, row: 1 });
    expect(DROP_LAYOUT).toHaveLength(7);
    const s = rules.init('s', rules.parseConfig({}));
    const text = dropFourText(defaultLabels);
    expect(dropFourStatus(s, defaultLabels)).toBe(text.yourTurn);
    expect(dropFourStatus({ ...s, popOut: true }, defaultLabels)).toBe(text.yourTurnPop);
    expect(dropFourStatus({ ...s, popOut: true }, defaultLabels, true)).toBe(text.popPick);
    expect(dropFourStatus(move(s, 3), defaultLabels)).toMatch(/^Computer dropped in column \d\. Your turn$/);
    expect(dropFourFree(s, 0)).toBe(6);
    const board = Array(DROP_CELLS).fill(0) as DropFourCell[];
    [35, 36, 37].forEach((p) => (board[p] = -1));
    [28, 29, 30, 38].forEach((p) => (board[p] = 1));
    const threat = { ...s, board };
    expect(dropFourThreats(threat)).toEqual([]);
    board[38] = 0;
    expect(dropFourThreats(threat)).toEqual([3]);
    expect(dropFourStatus(threat, defaultLabels)).toBe('Computer can make four in column 4: block it!');
    expect(dropFourStatus({ ...s, over: true }, defaultLabels)).toBeNull();
    const popped = { ...s, lastMoves: [{ col: 2, row: -1, pop: true, by: 'cpu' as const }] };
    expect(dropFourStatus(popped, defaultLabels)).toBe('Computer popped a disc out of column 3. Your turn');
  });

  it('plays your disc, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({}));
    const next = move(s, 3);
    const frames = dropFourFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'cpu']);
    expect(frames[0].state.board.filter((c) => c !== 0)).toHaveLength(1);
    expect(frames[0].state.board[38]).toBe(1);
    expect(frames[1].state).toBe(next);
    expect(dropFourFrames(next, next)).toBeNull();
  });

  it('plays a pop back too', () => {
    let s = rules.init('p', rules.parseConfig({ popOut: true }));
    s = move(s, 0);
    const next = move(s, 0, true);
    const frames = dropFourFrames(s, next)!;
    expect(frames).toHaveLength(2);
    expect(frames[0].state.lastMoves.at(-1)).toMatchObject({ col: 0, pop: true, by: 'you' });
    expect(frames[1].state).toBe(next);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(dropFourGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_drop_four_001', { popOut: true })!.steps.map((s) => s.title)).toContain('Pop out');
  });
});
