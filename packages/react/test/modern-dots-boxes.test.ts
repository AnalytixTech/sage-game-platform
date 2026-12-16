import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dotsBoxesRules as rules } from '@sagegames/game-dots-boxes';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { DotsBoxesView } from '../src/games/dotsBoxes';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(DotsBoxesView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('dots and boxes view', () => {
  it('draws every line and box with names, with motion on and off', () => {
    for (const size of [3, 5]) {
      const s = rules.reduce(rules.init('v', rules.parseConfig({ size })), { type: 'MOVE', payload: { line: 0 } }, 0);
      for (const reduce of [false, true]) {
        const html = render(s, reduce);
        expect(html).toContain('data-testid="dots-boxes-board"');
        expect((html.match(/data-testid="dots-line-/g) ?? []).length).toBe(2 * size * (size + 1));
        expect((html.match(/data-testid="dots-box-/g) ?? []).length).toBe(size * size);
        expect(html).toContain('aria-label="Line from a1 to b1, drawn by you"');
      }
    }
  });
});
