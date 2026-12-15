import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { numberTilesRules as rules, NumberTilesState } from '@sagegames/game-number-tiles';
import { allGames, defaultLabels, lightTheme, NumberTilesView, SageGameProvider } from '@sagegames/react';

const render = (state: NumberTilesState, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(NumberTilesView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels }))
  );
const T = (c: number, n: number, copy = 0) => (c * 13 + n - 1) * 2 + copy;

describe('number tiles view', () => {
  const start = rules.view!(rules.init('view', rules.parseConfig({ opponents: 3 })));

  for (const reduceMotion of [false, true]) {
    it(`draws your rack, the table, the players and the actions (reduce motion ${reduceMotion})`, () => {
      const html = render(start, reduceMotion);
      expect(html).toContain('data-testid="number-tiles"');
      expect(html).toContain('data-testid="nt-table"');
      expect(html).toContain('data-testid="nt-rack"');
      for (const t of start.racks[0]) expect(html).toContain(`data-testid="nt-rack-${t}"`);
      for (let p = 1; p < 4; p++) expect(html).toContain(`nt-player-${p}`);
      expect(html).toContain('nt-draw');
      expect(html).toContain('nt-play');
      expect(html).toContain('No sets on the table yet');
      expect(html).toContain('Your turn: lay sets from your rack worth at least 30, or draw a tile.');
      expect(html).not.toContain('nt-rack--1');
    });
  }

  it('names the sets on the table, stars and all', () => {
    const s: NumberTilesState = { ...start, table: [[T(1, 4), 104, T(1, 6)], [T(0, 9), T(2, 9), T(3, 9)]], opened: [true, true, true, true] };
    const html = render(s, true);
    expect(html).toContain('nt-set-0');
    expect(html).toContain('aria-label="Run: Sea 4, Star tile, standing for Sea 5, Sea 6"');
    expect(html).toContain('aria-label="Group: Sun 9, Leaf 9, Plum 9"');
    expect(html).toContain('data-testid="nt-table-104"');
  });

  it('shows no actions once the game is over', () => {
    const html = render({ ...start, over: true, outcome: 'loss' }, false);
    expect(html).not.toContain('nt-draw');
  });
});
