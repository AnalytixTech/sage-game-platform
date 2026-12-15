import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { crazyEightsRules } from '@sagegames/game-crazy-eights';

const plugin = allGames.find((p) => p.rules.gameId === crazyEightsRules.gameId)!;

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = crazyEightsRules.init('render', crazyEightsRules.parseConfig(config));
  const view = h(plugin.View, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('crazy eights view', () => {
  it('renders the table with motion on and off', () => {
    for (const reduce of [false, true]) {
      const html = render(reduce, { opponents: 3 });
      expect(html).toContain('data-testid="crazy-eights-table"');
      expect(html).toContain('data-testid="crazy-eights-hand"');
      expect(html).toContain('crazy-eights-opponent-3');
      expect(html).toContain('aria-label="Draw');
    }
    expect(plugin.title).toBe('Crazy Eights');
  });
});
