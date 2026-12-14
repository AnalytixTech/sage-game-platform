import { describe, expect, it } from 'vitest';
import { MoraCell, morabarabaRules } from '@sagegames/game-morabaraba';
import {
  arcadeTheme,
  defaultLabels,
  gameAccent,
  gameGlyph,
  lightTheme,
  morabarabaEvents,
  morabarabaPointName,
  morabarabaPreview,
  morabarabaStatus,
  PointPickModel,
} from '@sagegames/react-headless';

const pick = (path: number[] = []): PointPickModel => ({
  path,
  sources: new Set(),
  targets: new Set(),
  cursor: 0,
  tap: () => undefined,
  cancel: () => undefined,
  onKey: () => false,
  locked: false,
});

describe('morabaraba', () => {
  it('reports pieces shot by each side and the end of the game', () => {
    const s = morabarabaRules.init('events', morabarabaRules.parseConfig({}));
    expect(morabarabaEvents(s, s)).toEqual([]);
    const next = { ...s, plies: 2, captured: [1, 0] as [number, number] };
    expect(morabarabaEvents(s, next)).toEqual([{ kind: 'piecesCaptured', pieces: 1 }]);
    expect(morabarabaEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names points by square and spot, and shows a piece placed or moved into a mill', () => {
    expect(morabarabaPointName(0)).toBe('outer top left');
    expect(morabarabaPointName(19)).toBe('inner right middle');
    const board = Array(24).fill(0) as MoraCell[];
    board[3] = 1;
    expect(morabarabaPreview(board, [], true)).toBe(board);
    expect(morabarabaPreview(board, [5], true)[5]).toBe(1);
    expect(morabarabaPreview(board, [3], false)).toBe(board);
    const moved = morabarabaPreview(board, [3, 2], false);
    expect([moved[3], moved[2]]).toEqual([0, 1]);
  });

  it('says what to tap: place, pick, land or fly, then shoot', () => {
    const s = morabarabaRules.init('status', morabarabaRules.parseConfig({}));
    expect(morabarabaStatus(s, pick(), defaultLabels)).toBe(defaultLabels.placePiece.replace('{n}', '12'));
    expect(morabarabaStatus(s, pick([4]), defaultLabels)).toBe(defaultLabels.pickCapture);
    const board = Array(24).fill(0) as MoraCell[];
    [0, 1, 3, 5].forEach((p) => (board[p] = 1));
    [8, 9, 10].forEach((p) => (board[p] = -1));
    const moving = { ...s, board, placed: [12, 12] as [number, number], moves: 12 };
    expect(morabarabaStatus(moving, pick(), defaultLabels)).toBe(defaultLabels.pickPiece);
    expect(morabarabaStatus(moving, pick([3]), defaultLabels)).toBe(defaultLabels.pickLanding);
    expect(morabarabaStatus(moving, pick([3, 2]), defaultLabels)).toBe(defaultLabels.pickCapture);
    board[5] = 0;
    expect(morabarabaStatus({ ...moving, board }, pick([3]), defaultLabels)).toBe(defaultLabels.flyAnywhere);
  });

  it('has its own glyph and accent in both themes', () => {
    expect(gameGlyph('game_morabaraba_001')).toBe('🐄');
    expect(gameAccent(arcadeTheme, 'game_morabaraba_001')).toBe('#84cc16');
    expect(gameAccent(lightTheme, 'game_morabaraba_001')).toBe('#4d7c0f');
  });
});
