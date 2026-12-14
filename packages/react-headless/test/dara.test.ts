import { describe, expect, it } from 'vitest';
import { DARA_LAYOUT, DaraCell, daraRules } from '@sagegames/game-dara';
import { TSORO_LAYOUT } from '@sagegames/game-tsoro-yematatu';
import { arcadeTheme, daraEvents, daraPointName, daraPreview, daraStatus, defaultLabels, gameAccent, gameGlyph, lightTheme, PointPickModel, pointSize } from '@sagegames/react-headless';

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

describe('dara', () => {
  it('reports pieces taken by each side and the end of the game', () => {
    const s = daraRules.init('events', daraRules.parseConfig({}));
    expect(daraEvents(s, s)).toEqual([]);
    const next = { ...s, plies: 2, captured: [1, 1] as [number, number] };
    expect(daraEvents(s, next)).toEqual([{ kind: 'piecesCaptured', pieces: 1 }, { kind: 'piecesLost', pieces: 1 }]);
    expect(daraEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names points by column and row, and shows a stepped piece in its new place', () => {
    expect(daraPointName(0)).toBe('A1');
    expect(daraPointName(29)).toBe('F5');
    const board = Array(30).fill(0) as DaraCell[];
    board[3] = 1;
    expect(daraPreview(board, [3])).toBe(board);
    const shown = daraPreview(board, [3, 2]);
    expect(shown[3]).toBe(0);
    expect(shown[2]).toBe(1);
  });

  it('says what to tap: place, pick, land, then take', () => {
    const s = daraRules.init('status', daraRules.parseConfig({}));
    expect(daraStatus(s, pick(), defaultLabels)).toBe(defaultLabels.placePiece.replace('{n}', '12'));
    const placed = { ...s, placed: [12, 12] as [number, number], moves: 12 };
    expect(daraStatus(placed, pick(), defaultLabels)).toBe(defaultLabels.pickPiece);
    expect(daraStatus(placed, pick([3]), defaultLabels)).toBe(defaultLabels.pickLanding);
    expect(daraStatus(placed, pick([3, 2]), defaultLabels)).toBe(defaultLabels.pickCapture);
    const taken = { ...placed, lastMoves: [{ path: [1, 2, 9], by: 'cpu' as const }] };
    expect(daraStatus(taken, pick(), defaultLabels)).toBe(defaultLabels.computerCaptured.replace('{n}', '1'));
    expect(daraStatus({ ...placed, over: true }, pick(), defaultLabels)).toBeNull();
  });

  it('keeps point targets between 36 and 64 px', () => {
    expect(pointSize(DARA_LAYOUT, 358, 286)).toBeGreaterThanOrEqual(36);
    expect(pointSize(DARA_LAYOUT, 1000, 800)).toBe(64);
    expect(pointSize(TSORO_LAYOUT, 200, 172)).toBe(36);
  });

  it('has its own glyph and accent in both themes', () => {
    expect(gameGlyph('game_dara_001')).toBe('⚫');
    expect(gameAccent(arcadeTheme, 'game_dara_001')).toBe('#eab308');
    expect(gameAccent(lightTheme, 'game_dara_001')).toBe('#a16207');
  });
});
