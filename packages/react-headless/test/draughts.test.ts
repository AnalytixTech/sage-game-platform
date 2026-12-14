import { describe, expect, it } from 'vitest';
import { draughtsRules, DraughtsState } from '@sagegames/game-draughts';
import { arcadeTheme, draughtsEvents, draughtsSquareName, gameAccent, gameGlyph, lightTheme } from '@sagegames/react-headless';

const base = (): DraughtsState => draughtsRules.init('events', draughtsRules.parseConfig({}));

describe('draughts events', () => {
  it('reports nothing when no move was made', () => {
    const s = base();
    expect(draughtsEvents(s, draughtsRules.advance(s, 1000))).toEqual([]);
  });

  it('reports pieces taken by each side, a crowning and the end of the game', () => {
    const prev = base();
    const next: DraughtsState = {
      ...prev,
      plies: 2,
      captured: [2, 1],
      lastMoves: [
        { from: 21, path: [12, 3], captured: [16, 7], crowned: true, by: 'you' },
        { from: 30, path: [41], captured: [35], crowned: false, by: 'cpu' },
      ],
      over: true,
      outcome: 'win',
    };
    expect(draughtsEvents(prev, next)).toEqual([{ kind: 'piecesCaptured', pieces: 2 }, { kind: 'piecesLost', pieces: 1 }, { kind: 'crowned' }, { kind: 'complete' }]);
  });

  it('names squares from the player\'s side', () => {
    expect(draughtsSquareName(10, 90)).toBe('a1');
    expect(draughtsSquareName(10, 9)).toBe('j10');
    expect(draughtsSquareName(8, 63)).toBe('h1');
  });

  it('has its own accent and glyph without changing the shared accent palette', () => {
    expect(gameGlyph('game_draughts_001')).toBe('🏁');
    expect(gameAccent(arcadeTheme, 'game_draughts_001')).toBe('#94a3b8');
    expect(gameAccent(lightTheme, 'game_draughts_001')).toBe('#475569');
    expect(Object.keys(arcadeTheme.colors.gameAccents)).toHaveLength(5);
  });
});
