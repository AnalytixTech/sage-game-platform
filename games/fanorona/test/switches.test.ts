import { describe, expect, it } from 'vitest';
import { FanoronaCell, fanoronaPlayerMoves, fanoronaRules as rules, fanoronaSwitches, FanoronaState } from '@sagegames/game-fanorona';

const move = (s: FanoronaState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);
const at = (board: string): FanoronaCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as FanoronaCell[];
const board = `
  ........o
  .o.......
  .o.......
  .........
  x.o......`;
const game = (config: Record<string, unknown>, extra: Partial<FanoronaState> = {}): FanoronaState => ({
  ...rules.init('mid', rules.parseConfig(config)),
  board: at(board),
  moves: 5,
  plies: 10,
  lastCapture: 5,
  ...extra,
});

describe('fanorona: rule switches', () => {
  it('with capture runs off, the turn ends after one capture', () => {
    expect(move(game({}), [36, 37]).chain).not.toBeNull();
    const once = move(game({ captureRuns: false }), [36, 37]);
    expect(once.chain).toBeNull();
    expect(once.lastMoves[once.lastMoves.length - 1].by).toBe('cpu');
  });

  it('the first turn takes one capture only unless that switch is off', () => {
    const first = { moves: 0, plies: 0, lastCapture: 0 };
    expect(move(game({}, first), [36, 37]).chain).toBeNull();
    expect(move(game({ firstTurnSingle: false }, first), [36, 37]).chain).not.toBeNull();
  });

  it('with must-capture off, plain moves are open beside captures', () => {
    const s = game({ mustCapture: false });
    expect(fanoronaPlayerMoves(s).length).toBeGreaterThan(fanoronaPlayerMoves(game({})).length);
  });

  it('keeps the switches for the game and reads missing ones as on', () => {
    expect(fanoronaSwitches(game({ captureRuns: false }))).toEqual({ mustCapture: true, captureRuns: false });
    expect(fanoronaSwitches({ mustCapture: undefined as unknown as boolean })).toEqual({ mustCapture: true, captureRuns: true });
  });
});
