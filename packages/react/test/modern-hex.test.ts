import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hexRules as rules, HexState } from '@sagegames/game-hex';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { HexView } from '../src/games/hex';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(HexView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('hex view', () => {
  it('draws the board with named cells, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({ size: 9 })), { type: 'MOVE', payload: { cell: 40 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="hex-board"');
      expect((html.match(/data-testid="hex-cell-/g) ?? []).length).toBe(81);
      expect(html).toContain('aria-label="e5, your stone"');
      expect(html).toContain('aria-label="a1, empty"');
      expect(html).not.toContain('data-testid="hex-swap"');
    }
  });

  it('offers the swap to the second player in a two-person game', () => {
    const s = rules.init('v', rules.parseConfig({ size: 7, swapRule: true }));
    const offer = { ...s, plies: 1, board: s.board.map((_, p) => (p === 24 ? -1 : 0)) } as HexState;
    expect(render(offer, true)).toContain('data-testid="hex-swap"');
  });
});
