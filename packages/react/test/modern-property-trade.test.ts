import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { groupSpaces, ptDice, propertyTradeRules as rules, PropertyTradeState } from '@sagegames/game-property-trade';
import { allGames, defaultLabels, lightTheme, PropertyTradeView, SageGameProvider } from '@sagegames/react';

const render = (state: PropertyTradeState, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(PropertyTradeView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels }))
  );
const rollFor = (seed: string, sum: number) => {
  for (let r = 0; r < 5000; r++) {
    const d = ptDice(seed, r);
    if (d[0] + d[1] === sum && d[0] !== d[1]) return r;
  }
  throw new Error('no roll');
};

describe('property trade view', () => {
  const start = rules.init('view', rules.parseConfig({ opponents: 3 }));
  const buy = rules.reduce({ ...start, rolls: rollFor('view', 6) }, { type: 'ROLL', payload: {} }, 0);

  for (const reduceMotion of [false, true]) {
    it(`draws the board, the players and the actions (reduce motion ${reduceMotion})`, () => {
      const html = render(start, reduceMotion);
      expect(html).toContain('data-testid="property-trade"');
      for (let i = 0; i < 36; i++) expect(html).toContain(`pt-space-${i}"`);
      for (let p = 0; p < 4; p++) expect(html).toContain(`pt-player-${p}`);
      expect(html).toContain('pt-roll');
      expect(html).toContain('aria-label="Motor Park');
      expect(html).toContain('Your turn: roll the dice.');
    });
  }

  it('offers to buy or auction the space you stopped on, and shows buildings', () => {
    const html = render(buy, true);
    expect(html).toContain('pt-buy');
    expect(html).toContain('pt-decline');
    const owner = buy.owner.slice();
    const houses = buy.houses.slice();
    for (const i of groupSpaces(6)) {
      owner[i] = 1;
      houses[i] = 5;
    }
    const built = render({ ...start, owner, houses }, false);
    expect(built).toContain('A tower');
  });
});
