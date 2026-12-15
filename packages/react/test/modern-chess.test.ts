import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { chessRules as rules } from '@sagegames/game-chess';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { ChessView } from '../src/games/chess';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(ChessView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('chess view', () => {
  it('draws the board with named squares and pieces, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({})), { type: 'MOVE', payload: { from: 52, to: 36 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="chess-board"');
      expect(html).toContain('aria-label="e4, White pawn"');
      expect(html).toContain('aria-label="e1, White king"');
      expect((html.match(/data-testid="chess-sq-/g) ?? []).length).toBe(64);
      expect(html).toContain('You play');
    }
  });

  it('turns the board round when you play Black', () => {
    const s = rules.init('b', rules.parseConfig({ colour: 'black' }));
    const html = render(s, true);
    // h1 sits at the top left when you play Black.
    expect(html).toMatch(/data-testid="chess-sq-63"[^>]*left:0(px)?;top:0(px)?/);
  });
});
