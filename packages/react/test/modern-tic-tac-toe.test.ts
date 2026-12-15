import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ticTacToeRules as rules } from '@sagegames/game-tic-tac-toe';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { TicTacToeView } from '../src/games/ticTacToe';

const render = (state: unknown, reduceMotion: boolean, theme = arcadeTheme) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(TicTacToeView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme, labels: defaultLabels } as never))
  );

describe('tic-tac-toe view', () => {
  it('draws the grid with named squares, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({})), { type: 'MOVE', payload: { cell: 4 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce, reduce ? lightTheme : arcadeTheme);
      expect(html).toContain('data-testid="tic-tac-toe-board"');
      expect(html).toContain('aria-label="B2, cross"');
      expect(html).toContain('aria-label="A1, ');
      expect((html.match(/data-testid="ttt-cell-/g) ?? []).length).toBe(9);
    }
  });
});
