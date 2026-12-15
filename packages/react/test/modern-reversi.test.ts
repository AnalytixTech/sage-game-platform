import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { reversiRules as rules } from '@sagegames/game-reversi';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { ReversiView } from '../src/games/reversi';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(ReversiView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('reversi view', () => {
  it('draws the board with named squares and the legal moves, with motion on and off', () => {
    const s = rules.init('v', rules.parseConfig({}));
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="reversi-board"');
      expect((html.match(/data-testid="rev-sq-/g) ?? []).length).toBe(64);
      expect(html).toContain('aria-label="e4, dark disc"');
      expect(html).toContain('aria-label="d3, empty, you can play here"');
    }
  });
});
