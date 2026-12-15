import { describe, expect, it } from 'vitest';
import { FIAR_POINTS, FiveInARowCell, fiveInARowRules as rules, FiveInARowState } from '@sagegames/game-five-in-a-row';
import {
  defaultLabels,
  fiveInARowEvents,
  fiveInARowFrames,
  fiveInARowGuide,
  fiveInARowOrderedMoves,
  fiveInARowPointName,
  fiveInARowStatus,
  fiveInARowText,
  fiveInARowThreats,
  guideFor,
} from '@sagegames/react-headless';

const move = (s: FiveInARowState, point: number) => rules.reduce(s, { type: 'MOVE', payload: { point } }, 0);

describe('five in a row headless', () => {
  it('reports the end of the game only', () => {
    const s = rules.init('e', rules.parseConfig({}));
    const next = move(s, 112);
    expect(fiveInARowEvents(s, next)).toEqual([]);
    expect(fiveInARowEvents(next, { ...next, over: true, outcome: 'loss' })).toEqual([{ kind: 'complete' }]);
  });

  it('names points and warns about the computer’s four', () => {
    expect(fiveInARowPointName(0)).toBe('A1');
    expect(fiveInARowPointName(112)).toBe('H8');
    expect(fiveInARowPointName(224)).toBe('O15');
    const s = rules.init('s', rules.parseConfig({}));
    expect(fiveInARowStatus(s, defaultLabels)).toBe(fiveInARowText(defaultLabels).yourTurn);
    expect(fiveInARowStatus(move(s, 112), defaultLabels)).toContain('Computer played');
    const board = Array(FIAR_POINTS).fill(0) as FiveInARowCell[];
    [30, 31, 32, 33].forEach((p) => (board[p] = -1));
    board[29] = 1;
    const threat = { ...s, board };
    expect(fiveInARowThreats(threat)).toEqual([34]);
    expect(fiveInARowStatus(threat, defaultLabels)).toBe('Computer has four in a row: block it!');
    expect(fiveInARowStatus({ ...s, over: true }, defaultLabels)).toBeNull();
  });

  it('plays your stone, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({}));
    const next = move(s, 112);
    const frames = fiveInARowFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'cpu']);
    expect(frames[0].state.board.filter((c) => c !== 0)).toHaveLength(1);
    expect(frames[1].state).toBe(next);
    expect(fiveInARowFrames(next, next)).toBeNull();
  });

  it('offers points nearest your last stone first', () => {
    const s = move(rules.init('o', rules.parseConfig({})), 112);
    const ordered = fiveInARowOrderedMoves(s, [0, 224, 113, 111]);
    expect(ordered[0][0]).toBe(111);
    expect(ordered.at(-1)![0]).toBe(224);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(fiveInARowGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_five_in_a_row_001', { exactFive: true })!.steps.map((s) => s.title)).toContain('Exactly five');
  });
});
