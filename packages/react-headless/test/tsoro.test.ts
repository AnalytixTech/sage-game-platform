import { describe, expect, it } from 'vitest';
import { tsoroRules } from '@sagegames/game-tsoro';
import { arcadeTheme, defaultLabels, gameAccent, gameGlyph, lightTheme, TSORO_KEY_LAYOUT, TSORO_ROWS, tsoroEvents, tsoroHoleName, tsoroStatus } from '@sagegames/react-headless';

describe('tsoro (four rows)', () => {
  it('reports seeds taken by each side and the end of the game', () => {
    const s = tsoroRules.init('events', tsoroRules.parseConfig({}));
    expect(tsoroEvents(s, s)).toEqual([]);
    const next = { ...s, plies: 2, captured: [4, 3] as [number, number] };
    expect(tsoroEvents(s, next)).toEqual([{ kind: 'seedsCaptured', seeds: 4 }, { kind: 'seedsLost', seeds: 3 }]);
    expect(tsoroEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('draws four rows of eight, the computer on top and your outer row at the bottom', () => {
    expect(TSORO_ROWS).toHaveLength(4);
    for (const row of TSORO_ROWS) expect(row).toHaveLength(8);
    expect(TSORO_ROWS[0].every((h) => h.side === 1)).toBe(true);
    expect(TSORO_ROWS[1].every((h) => h.side === 1)).toBe(true);
    expect(TSORO_ROWS[2].every((h) => h.side === 0 && h.hole >= 8)).toBe(true);
    expect(TSORO_ROWS[3].every((h) => h.side === 0 && h.hole < 8)).toBe(true);
    const all = TSORO_ROWS.flat().map((h) => `${h.side}-${h.hole}`);
    expect(new Set(all).size).toBe(32);
    expect(TSORO_KEY_LAYOUT).toHaveLength(16);
  });

  it('names holes for screen readers and says whose turn it is', () => {
    expect(tsoroHoleName(0, 0, 2)).toMatch(/^Your outer row, pit \d, 2 seeds$/);
    expect(tsoroHoleName(1, 12, 5)).toMatch(/^Computer inner row, pit \d, 5 seeds$/);
    const s = tsoroRules.init('status', tsoroRules.parseConfig({}));
    expect(tsoroStatus(s, defaultLabels)).toBe(defaultLabels.yourTurn);
    const played = { ...s, lastMoves: [{ hole: 3, by: 'cpu' as const, captured: 0, from: [] }] };
    expect(tsoroStatus(played, defaultLabels)).toBe(defaultLabels.computerPlayed);
    const took = { ...s, lastMoves: [{ hole: 3, by: 'cpu' as const, captured: 4, from: [9, 1] }] };
    expect(tsoroStatus(took, defaultLabels)).toBe(defaultLabels.computerCaptured.replace('{n}', '4'));
    expect(tsoroStatus({ ...s, over: true }, defaultLabels)).toBeNull();
  });

  it('has its own glyph and accent in both themes', () => {
    expect(gameGlyph('game_tsoro_001')).toBe('🫘');
    expect(gameAccent(arcadeTheme, 'game_tsoro_001')).toBe('#d9603b');
    expect(gameAccent(lightTheme, 'game_tsoro_001')).toBe('#b4441f');
  });
});
