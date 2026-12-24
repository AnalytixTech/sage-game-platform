import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, GamePreview, SageGameProvider } from '@sagegames/react-native';

/**
 * On a phone a board's z-indexes compete with whatever is around the board, a popup over it
 * included, unless the board has a layer of its own. games.mjs taps through those popups with the
 * playground layering views as a phone does (phoneLayers.ts); this keeps the layer itself in place.
 */
describe('a board keeps its pieces to itself', () => {
  it.each(allGames.map((g) => [g.rules.gameId, g] as const))('%s', (_id, plugin) => {
    const html = renderToStaticMarkup(h(SageGameProvider, { games: allGames } as never, h(GamePreview, { plugin })));
    expect(/z-index:\s*(-?\d+)/.exec(html)?.[1]).toBe('0');
  });
});
