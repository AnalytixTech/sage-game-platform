import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { allGames, SageGameProvider } from '@sagegames/react';
import { autoplayGames } from '../../../test/support/autoplay';
import { awkwardThemes, firstCrash } from '../../../test/support/viewCases';

// Boards here size themselves in the browser, so `pnpm run test:ui` also plays every game in one.

// One warning per unreadable colour is expected; theme.test.ts checks it.
const warn = vi.spyOn(console, 'warn');
beforeAll(() => void warn.mockImplementation(() => undefined));
afterAll(() => warn.mockRestore());

describe('every game with colours that are not #rrggbb (web)', () => {
  it('has moves for every game', () => {
    expect(allGames.map((g) => g.rules.gameId).sort()).toEqual([...autoplayGames].sort());
  });

  for (const plugin of allGames) {
    it(`${plugin.rules.gameId} draws at the start, during play and when over`, () => {
      for (const [name, theme] of Object.entries(awkwardThemes)) {
        const { drawn, crash } = firstCrash(SageGameProvider, allGames, plugin, theme);
        expect(crash, name).toBeNull();
        expect(drawn, name).toBeGreaterThanOrEqual(4);
      }
    });
  }
});
