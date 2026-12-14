import { describe, expect, it } from 'vitest';
import { FANO_LAYOUT, FanoronaCell, fanoronaRules } from '@sagegames/game-fanorona';
import {
  arcadeTheme,
  defaultLabels,
  fanoronaComputerTook,
  fanoronaEvents,
  fanoronaPointName,
  fanoronaPreview,
  fanoronaStatus,
  gameAccent,
  gameGlyph,
  lightTheme,
  PointPickModel,
  pointSize,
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

describe('fanorona', () => {
  it('reports pieces taken by each side and the end of the game', () => {
    const s = fanoronaRules.init('events', fanoronaRules.parseConfig({}));
    expect(fanoronaEvents(s, s)).toEqual([]);
    const next = { ...s, plies: 3, captured: [2, 3] as [number, number] };
    expect(fanoronaEvents(s, next)).toEqual([{ kind: 'piecesCaptured', pieces: 2 }, { kind: 'piecesLost', pieces: 3 }]);
    expect(fanoronaEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names points by column and row, and shows a moving piece where it lands', () => {
    expect(fanoronaPointName(0)).toBe('A1');
    expect(fanoronaPointName(22)).toBe('E3');
    expect(fanoronaPointName(44)).toBe('I5');
    const board = Array(45).fill(0) as FanoronaCell[];
    board[31] = 1;
    expect(fanoronaPreview(board, [31])).toBe(board);
    const shown = fanoronaPreview(board, [31, 22]);
    expect(shown[31]).toBe(0);
    expect(shown[22]).toBe(1);
  });

  it('says what to tap: a piece, its landing, which line, or carry on a run', () => {
    const s = fanoronaRules.init('status', fanoronaRules.parseConfig({}));
    expect(fanoronaStatus(s, pick(), defaultLabels)).toBe(defaultLabels.pickPiece);
    expect(fanoronaStatus(s, pick([31]), defaultLabels)).toBe(defaultLabels.pickLanding);
    expect(fanoronaStatus(s, pick([31, 22]), defaultLabels)).toBe(defaultLabels.fanoChoose);
    const running = { ...s, chain: { at: 22, dir: 3, visited: [31, 22] } };
    expect(fanoronaStatus(running, pick([22]), defaultLabels)).toBe(defaultLabels.fanoContinue);
    const took = {
      ...s,
      lastMoves: [
        { by: 'you' as const, from: 31, to: 22, taken: [13, 4], turn: 1 },
        { by: 'cpu' as const, from: 12, to: 13, taken: [14, 15], turn: 1 },
        { by: 'cpu' as const, from: 13, to: 4, taken: [22], turn: 1 },
      ],
    };
    expect(fanoronaComputerTook(took)).toBe(3);
    expect(fanoronaStatus(took, pick(), defaultLabels)).toBe(defaultLabels.computerCaptured.replace('{n}', '3'));
    expect(fanoronaStatus({ ...s, over: true }, pick(), defaultLabels)).toBeNull();
  });

  it('keeps point targets at least 36 px on a phone', () => {
    expect(pointSize(FANO_LAYOUT, 358, 179)).toBeGreaterThanOrEqual(36);
    expect(pointSize(FANO_LAYOUT, 720, 360)).toBeLessThanOrEqual(64);
  });

  it('has its own glyph and accent in both themes', () => {
    expect(gameGlyph('game_fanorona_001')).toBe('⚪');
    expect(gameAccent(arcadeTheme, 'game_fanorona_001')).toBe('#6366f1');
    expect(gameAccent(lightTheme, 'game_fanorona_001')).toBe('#4338ca');
  });
});
