import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { rummyRules, RummyState } from '@sagegames/game-rummy';

const plugin = allGames.find((p) => p.rules.gameId === rummyRules.gameId)!;

function render(reduceMotion: boolean, state: RummyState) {
  const view = h(plugin.View, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('rummy view', () => {
  it('renders the table with motion on and off', () => {
    const start = rummyRules.init('render', rummyRules.parseConfig({}));
    for (const reduce of [false, true]) {
      const html = render(reduce, start);
      expect(html).toContain('data-testid="rummy-table"');
      expect(html).toContain('data-testid="rummy-hand"');
      expect(html).toContain('data-testid="rummy-stock"');
      expect(html).toContain('data-testid="rummy-pile"');
      expect(html).toContain('rummy-seat');
    }
    // After a draw the meld and discard buttons show.
    const drawn = rummyRules.reduce(start, { type: 'DRAW', payload: { from: 'stock' } }, 0);
    const html = render(true, { ...drawn, melds: [{ cards: [0, 1, 2], kind: 'run', owner: 1 }] });
    expect(html).toContain('data-testid="rummy-meld"');
    expect(html).toContain('data-testid="rummy-discard"');
    expect(html).toContain('data-testid="rummy-meld-0"');
    expect(plugin.title).toBe('Rummy');
  });
});
