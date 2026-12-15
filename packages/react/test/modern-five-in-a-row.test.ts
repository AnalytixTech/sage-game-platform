import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fiveInARowRules as rules } from '@sagegames/game-five-in-a-row';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { FiveInARowView } from '../src/games/fiveInARow';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(FiveInARowView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('five in a row view', () => {
  it('draws the board with named points, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({})), { type: 'MOVE', payload: { point: 112 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="five-in-a-row-board"');
      expect(html).toContain('aria-label="H8, dark stone"');
      expect((html.match(/data-testid="fiar-pt-/g) ?? []).length).toBe(225);
    }
  });
});
