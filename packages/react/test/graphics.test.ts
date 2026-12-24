import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { richArt } from '@sagegames/art';
import { allGames, GamePreview, SageGameProvider } from '@sagegames/react';

const preview = (gameId: string, graphics?: object) =>
  renderToStaticMarkup(h(SageGameProvider, { games: allGames, baseUrl: 'https://mock.test', graphics } as never, h(GamePreview, { plugin: allGames.find((g) => g.rules.gameId === gameId)! } as never)));

describe('rich graphics on the web', () => {
  it.each(Object.keys(richArt.games))('puts %s on its ground only when the app asks', (gameId) => {
    expect(preview(gameId)).not.toContain('game-table');
    expect(preview(gameId, { level: 'classic', art: richArt })).toBe(preview(gameId));
    expect(preview(gameId, { level: 'rich', art: richArt })).toContain('game-table');
    expect(preview(gameId, { level: 'rich', art: richArt, games: { [richArt.games[gameId].key]: { show: { ground: false } } } })).not.toContain('game-table');
  });

  it('has a design for every game', () => {
    expect(Object.keys(richArt.games).sort()).toEqual(allGames.map((g) => g.rules.gameId).sort());
  });

  it('leaves a game without a design as it is', () => {
    const { game_sudoku_001: _, ...games } = richArt.games;
    expect(preview('game_sudoku_001', { level: 'rich', art: { ...richArt, games } })).toBe(preview('game_sudoku_001'));
  });
});
