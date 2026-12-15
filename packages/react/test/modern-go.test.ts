import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { goRules as rules, GoState } from '@sagegames/game-go';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { GoView } from '../src/games/go';

const render = (state: GoState, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(GoView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('go view', () => {
  it('draws the board with named points and a pass button, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({ level: 'easy' })), { type: 'MOVE', payload: { point: 40 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="go-board"');
      expect(html).toContain('aria-label="E5, black stone"');
      expect(html).toContain('data-testid="go-pass"');
      expect((html.match(/data-testid="go-pt-/g) ?? []).length).toBe(81);
    }
  });

  it('draws bigger boards and the final count', () => {
    const big = rules.init('b', rules.parseConfig({ size: 19 }));
    expect((render(big, true).match(/data-testid="go-pt-/g) ?? []).length).toBe(361);
    const over = rules.reduce(rules.init('o', rules.parseConfig({})), { type: 'PASS', payload: {} }, 0);
    const html = render(over, false);
    expect(html).toContain('Black 0, White 0 + 7.5 komi');
    expect(html).not.toContain('data-testid="go-pass"');
  });
});
