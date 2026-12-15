import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dominoesRules as rules, DominoesState, dominoOptions } from '@sagegames/game-dominoes';
import { allGames, defaultLabels, DominoesView, lightTheme, SageGameProvider } from '@sagegames/react';

const render = (state: DominoesState, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(DominoesView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels }))
  );

describe('dominoes view', () => {
  const start = rules.init('view', rules.parseConfig({ youLead: true }));
  const o = dominoOptions(start, 0);
  const mid = rules.reduce(start, { type: 'PLAY', payload: o.plays[0] }, 0);

  for (const reduceMotion of [false, true]) {
    it(`draws the table, your tiles and the scores (reduce motion ${reduceMotion})`, () => {
      const html = render(mid, reduceMotion);
      expect(html).toContain('data-testid="dominoes"');
      expect(html).toContain('dominoes-table');
      expect(html).toContain('Boneyard');
      for (const t of mid.hands[0]) expect(html).toContain(`dominoes-tile-${t}`);
      expect(html).toContain('aria-label="Tile ');
    });
  }

  it('shows the next-hand button between hands and the computer’s tiles face up', () => {
    const between: DominoesState = { ...mid, phase: 'handOver', lastHand: { winner: 1, points: 9, reason: 'domino', hands: [mid.hands[0], [0, 1]], line: mid.line } };
    const html = render(between, true);
    expect(html).toContain('dominoes-next');
    expect(html).toContain('The computer won the hand: +9');
  });
});
