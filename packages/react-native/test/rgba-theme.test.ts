import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Dimensions } from 'react-native';
import { allGames, SageGameProvider } from '@sagegames/react-native';
import { autoplayGames } from '../../../test/support/autoplay';
import { awkwardThemes, firstCrash } from '../../../test/support/viewCases';

// A phone, so boards sized from the window draw their cells.
const phone = { width: 390, height: 844, scale: 2, fontScale: 1 };
(Dimensions as unknown as { set: (d: unknown) => void }).set({ window: phone, screen: phone });

// One warning per unreadable colour is expected; theme.test.ts checks it.
const warn = vi.spyOn(console, 'warn');
beforeAll(() => void warn.mockImplementation(() => undefined));
afterAll(() => warn.mockRestore());

describe('every game with colours that are not #rrggbb (React Native)', () => {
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
