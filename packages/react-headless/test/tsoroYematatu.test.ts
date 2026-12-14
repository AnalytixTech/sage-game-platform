import { describe, expect, it } from 'vitest';
import { TSORO_LAYOUT, tsoroYematatuRules } from '@sagegames/game-tsoro-yematatu';
import { arcadeTheme, defaultLabels, gameAccent, gameGlyph, lightTheme, nearestPoint, PointPickModel, tsoroYematatuEvents, tsoroYematatuStatus } from '@sagegames/react-headless';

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

describe('point boards', () => {
  it('moves the cursor to the nearest point in the direction of an arrow key', () => {
    // apex 0; middle row 1, 2, 3; base 4, 5, 6
    expect(nearestPoint(TSORO_LAYOUT, 0, 0, 1)).toBe(2);
    expect(nearestPoint(TSORO_LAYOUT, 2, -1, 0)).toBe(1);
    expect(nearestPoint(TSORO_LAYOUT, 2, 1, 0)).toBe(3);
    expect(nearestPoint(TSORO_LAYOUT, 2, 0, 1)).toBe(5);
    expect(nearestPoint(TSORO_LAYOUT, 0, 0, -1)).toBe(0);
  });
});

describe('tsoro yematatu', () => {
  it('says how many pieces are left to place, then what to tap', () => {
    const s = tsoroYematatuRules.init('status', tsoroYematatuRules.parseConfig({}));
    expect(tsoroYematatuStatus(s, pick(), defaultLabels)).toBe(defaultLabels.placePiece.replace('{n}', '3'));
    const placed = { ...s, placed: [3, 3] as [number, number], moves: 3 };
    expect(tsoroYematatuStatus(placed, pick(), defaultLabels)).toBe(defaultLabels.pickPiece);
    expect(tsoroYematatuStatus(placed, pick([4]), defaultLabels)).toBe(defaultLabels.pickLanding);
    expect(tsoroYematatuStatus({ ...placed, over: true, outcome: 'win' }, pick(), defaultLabels)).toBeNull();
  });

  it('reports the end of the game once', () => {
    const s = tsoroYematatuRules.init('events', tsoroYematatuRules.parseConfig({}));
    const over = { ...s, over: true, outcome: 'loss' as const };
    expect(tsoroYematatuEvents(s, over)).toEqual([{ kind: 'complete' }]);
    expect(tsoroYematatuEvents(over, over)).toEqual([]);
  });

  it('has its own glyph and accent in both themes', () => {
    expect(gameGlyph('game_tsoro_yematatu_001')).toBe('🔺');
    expect(gameAccent(arcadeTheme, 'game_tsoro_yematatu_001')).toBe('#06b6d4');
    expect(gameAccent(lightTheme, 'game_tsoro_yematatu_001')).toBe('#0e7490');
  });
});
