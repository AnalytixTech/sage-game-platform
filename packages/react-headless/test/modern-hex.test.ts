import { describe, expect, it } from 'vitest';
import { hexRules as rules, HexState } from '@sagegames/game-hex';
import { defaultLabels, guideFor, hexCellName, hexEvents, hexFrames, hexGuide, hexLayout, hexOrderedMoves, hexStatus, hexText } from '@sagegames/react-headless';

const move = (s: HexState, cell: number) => rules.reduce(s, { type: 'MOVE', payload: { cell } }, 0);

describe('hex headless', () => {
  it('reports the end of the game', () => {
    const s = rules.init('e', rules.parseConfig({ size: 7 }));
    const next = move(s, 24);
    expect(hexEvents(s, next)).toEqual([]);
    expect(hexEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names cells and says what happened', () => {
    expect(hexCellName(11, 0)).toBe('a1');
    expect(hexCellName(11, 60)).toBe('f6');
    expect(hexCellName(11, 120)).toBe('k11');
    const text = hexText(defaultLabels);
    const s = rules.init('s', rules.parseConfig({ size: 9 }));
    expect(hexStatus(s, defaultLabels)).toBe(text.yourTurn);
    expect(hexStatus(move(s, 40), defaultLabels)).toMatch(/^Computer played [a-i][1-9]\. Your turn$/);
    const swapped = move(rules.init('s', rules.parseConfig({ level: 'hard', swapRule: true })), 60);
    expect(hexStatus(swapped, defaultLabels)).toBe('Computer took over your first stone, now at f6. Your turn');
    // In a two-person game the second player sees the offer to swap.
    const offer = { ...s, swapRule: true, plies: 1, board: s.board.map((_, p) => (p === 40 ? -1 : 0)) } as HexState;
    expect(hexStatus(offer, defaultLabels)).toBe(text.canSwap);
    expect(hexStatus({ ...s, over: true }, defaultLabels)).toBeNull();
  });

  it('shows your stone, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({ size: 7 }));
    const next = move(s, 24);
    const frames = hexFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'cpu']);
    expect(frames[0].state.board[24]).toBe(1);
    expect(frames[0].state.board.filter((v) => v === -1)).toHaveLength(0);
    expect(frames[1].state).toBe(next);
    expect(hexFrames(next, next)).toBeNull();
  });

  it('lays cells out on the slant and offers those nearest your last stone first', () => {
    const layout = hexLayout(7);
    expect(layout[0]).toEqual([0, 0]);
    expect(layout[48]).toEqual([1, 1]);
    expect(layout[42][0]).toBeCloseTo(1 / 3);
    const s = move(rules.init('o', rules.parseConfig({ size: 7 })), 24);
    expect(hexOrderedMoves(s, [0, 48, 25])[0][0]).toBe(25);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(hexGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_hex_001', { swapRule: true })!.steps.map((s) => s.title)).toContain('Swap rule');
  });
});
