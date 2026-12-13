import { describe, expect, it } from 'vitest';
import { ayoRules, AyoState } from '@sagegames/game-ayo';
import { arcadeTheme, AYO_ROWS, ayoEvents, gameAccent, gameGlyph, lightTheme } from '@sagegames/react-headless';

const base = (): AyoState => ayoRules.init('events', ayoRules.parseConfig({}));

describe('ayo events', () => {
  it('reports nothing when no move was made', () => {
    const s = base();
    expect(ayoEvents(s, ayoRules.advance(s, 1000))).toEqual([]);
  });

  it('reports seeds captured by each side and the end of the game', () => {
    const prev = base();
    const next: AyoState = { ...prev, plies: 2, stores: [3, 2], over: true, outcome: 'win' };
    expect(ayoEvents(prev, next)).toEqual([{ kind: 'seedsCaptured', seeds: 3 }, { kind: 'seedsLost', seeds: 2 }, { kind: 'complete' }]);
  });

  it('draws every pit once, the computer\'s row on top', () => {
    expect([...AYO_ROWS[0], ...AYO_ROWS[1]].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(AYO_ROWS[1][0]).toBe(0);
    expect(AYO_ROWS[0][5]).toBe(6);
  });

  it('has its own accent and glyph without changing the shared accent palette', () => {
    expect(gameGlyph('game_ayo_001')).toBe('🌰');
    expect(gameAccent(arcadeTheme, 'game_ayo_001')).toBe('#c08a2e');
    expect(gameAccent(lightTheme, 'game_ayo_001')).toBe('#a16207');
    expect(Object.keys(arcadeTheme.colors.gameAccents)).toHaveLength(5);
  });
});
