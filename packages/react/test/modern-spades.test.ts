import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { spadesRules } from '@sagegames/game-spades';

const plugin = allGames.find((p) => p.rules.gameId === spadesRules.gameId)!;

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = spadesRules.init('render', spadesRules.parseConfig(config));
  const view = h(plugin.View, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('spades view', () => {
  it('renders the table with motion on and off', () => {
    for (const reduce of [false, true]) {
      const html = render(reduce, {});
      expect(html).toContain('data-testid="spades-table"');
      expect(html).toContain('data-testid="spades-hand"');
      expect(html).toContain('spades-seat-3');
      expect(html).toContain('spades-scores');
    }
    // Bidding: the bid picker shows.
    expect(render(false, {})).toContain('data-testid="spades-bids"');
    expect(plugin.title).toBe('Spades');
  });
});
