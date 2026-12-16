import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ccPlayerMoves, ChineseCheckersState, chineseCheckersRules as rules } from '@sagegames/game-chinese-checkers';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { ChineseCheckersView } from '../src/games/chineseCheckers';

const render = (state: ChineseCheckersState, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(ChineseCheckersView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('chinese checkers view', () => {
  it('draws the star with all 121 points, with motion on and off', () => {
    const s0 = rules.init('v', rules.parseConfig({ level: 'easy' }));
    const m = ccPlayerMoves(s0)[0];
    const s = rules.reduce(s0, { type: 'MOVE', payload: { from: m.from, to: m.to } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="cc-board"');
      expect((html.match(/data-testid="cc-pt-/g) ?? []).length).toBe(121);
      expect(html).toContain('aria-label="Row 1, point 1, your piece"');
      expect(html).toContain('aria-label="Row 17, point 1, your goal, computer piece"');
      expect(html).toContain('0/10');
    }
  });

  it('shows how the game ended', () => {
    const s = { ...rules.init('o', rules.parseConfig({})), over: true, outcome: 'win' as const, endReason: 'home' as const };
    expect(render(s, true)).toContain('All home: you filled the far point first');
  });
});
