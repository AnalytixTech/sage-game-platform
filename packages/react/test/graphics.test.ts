import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { richArt } from '@sagegames/art';
import { allGames, GamePreview, SageGameProvider } from '@sagegames/react';

const preview = (gameId: string, graphics?: object) =>
  renderToStaticMarkup(h(SageGameProvider, { games: allGames, baseUrl: 'https://mock.test', graphics } as never, h(GamePreview, { plugin: allGames.find((g) => g.rules.gameId === gameId)! } as never)));

describe('rich graphics on the web', () => {
  it('puts a game on its ground only when the app asks', () => {
    for (const gameId of Object.keys(richArt.games)) {
      expect(preview(gameId)).not.toContain('game-table');
      expect(preview(gameId, { level: 'classic', art: richArt })).toBe(preview(gameId));
      expect(preview(gameId, { level: 'rich', art: richArt })).toContain('game-table');
      expect(preview(gameId, { level: 'rich', art: richArt, games: { ayo: { show: { ground: false } }, draughts: { show: { ground: false } }, whot: { show: { ground: false } } } })).not.toContain('game-table');
    }
  });

  it('leaves games without a rich design as they are', () => {
    for (const g of allGames.filter((x) => !richArt.games[x.rules.gameId])) expect(preview(g.rules.gameId, { level: 'rich', art: richArt })).toBe(preview(g.rules.gameId));
  });
});
