import { describe, expect, it } from 'vitest';
import { GoCell, goRules as rules, GoState } from '@sagegames/game-go';
import { defaultLabels, goEvents, goFrames, goGuide, goInAtari, goOrderedMoves, goPointName, goResultLine, goStatus, GO_TEXT, guideFor } from '@sagegames/react-headless';

const move = (s: GoState, point: number) => rules.reduce(s, { type: 'MOVE', payload: { point } }, 0);
function position(rows: string[], extra: Partial<GoState> = {}): GoState {
  const board = rows
    .join('')
    .split('')
    .map((ch) => (ch === 'X' ? 1 : ch === 'O' ? -1 : 0)) as GoCell[];
  return { ...rules.init('pos', rules.parseConfig({})), board, ...extra };
}
const EMPTY = '.........';

describe('go (headless)', () => {
  it('names points like a Go board, skipping I', () => {
    expect(goPointName(9, 0)).toBe('A9');
    expect(goPointName(9, 80)).toBe('J1');
    expect(goPointName(19, 360)).toBe('T1');
    expect(goPointName(13, 6 * 13 + 6)).toBe('G7');
  });

  it('reports captures, a pass by the computer and the end', () => {
    const s = rules.init('e', rules.parseConfig({}));
    expect(goEvents(s, s)).toEqual([]);
    const next = {
      ...s,
      plies: 2,
      captured: [2, 1] as [number, number],
      lastMoves: [
        { point: 3, by: 'you' as const, taken: [4, 5] },
        { point: -1, by: 'cpu' as const, taken: [] },
      ],
    };
    expect(goEvents(s, next)).toEqual([
      { kind: 'piecesCaptured', pieces: 2 },
      { kind: 'piecesLost', pieces: 1 },
      { kind: 'passed', by: 'cpu' },
    ]);
    expect(goEvents(next, { ...next, over: true })).toEqual([{ kind: 'complete' }]);
  });

  it('says what to do and warns about atari', () => {
    const s = rules.init('s', rules.parseConfig({}));
    expect(goStatus(s, defaultLabels)).toBe(GO_TEXT.yourTurn);
    expect(goStatus(move(s, 40), defaultLabels)).toMatch(/^Computer played [A-J]\d\. Your turn$/);
    const atari = position([EMPTY, '...O.....', '..OXO....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
    expect(goInAtari(atari)).toEqual([21]);
    expect(goStatus(atari, defaultLabels)).toBe(GO_TEXT.atari);
    const passed = {
      ...s,
      plies: 2,
      passes: 1,
      lastMoves: [
        { point: 40, by: 'you' as const, taken: [] },
        { point: -1, by: 'cpu' as const, taken: [] },
      ],
    };
    expect(goStatus(passed, defaultLabels)).toBe('Computer passed. Pass too to end and count, or play on');
    expect(goStatus({ ...s, over: true }, defaultLabels)).toBeNull();
  });

  it('writes the final count with komi for White', () => {
    const over = rules.reduce(rules.init('end', rules.parseConfig({})), { type: 'PASS', payload: {} }, 0);
    expect(goResultLine(over, defaultLabels)).toBe('Black 0, White 0 + 7.5 komi');
  });

  it('plays your stone, the capture, then the reply, ending on the real state', () => {
    const s = position([EMPTY, '...X.....', '..XOX....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY], { level: 'easy' });
    const next = move(s, 30);
    expect(next.captured[0]).toBe(1);
    const frames = goFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'you', 'cpu']);
    expect(frames[0].doomed).toEqual([21]);
    expect(frames[0].state.board[21]).toBe(-1);
    expect(frames[1].state.board[21]).toBe(0);
    expect(frames[2].state).toBe(next);
    expect(goFrames(next, next)).toBeNull();
  });

  it('starts the cursor next to your last stone', () => {
    const s = { ...rules.init('o', rules.parseConfig({})), lastMoves: [{ point: 40, by: 'you' as const, taken: [] }] };
    expect(goOrderedMoves(s, [0, 80, 41, 39])[0][0]).toBe(39);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(goGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_go_001', { komi: false })!.steps.map((s) => s.title)).toContain('No komi');
    expect(guideFor(defaultLabels, 'game_go_001', { superko: true })!.steps.map((s) => s.title)).toContain('Superko');
  });
});
