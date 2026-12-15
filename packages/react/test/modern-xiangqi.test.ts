import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { xiangqiRules as rules } from '@sagegames/game-xiangqi';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { XiangqiView } from '../src/games/xiangqi';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(XiangqiView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('xiangqi view', () => {
  it('draws the board with named points and pieces, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({})), { type: 'MOVE', payload: { from: 82, to: 65 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="xiangqi-board"');
      expect(html).toContain('aria-label="c3, Red horse"');
      expect(html).toContain('aria-label="e1, Red general"');
      expect(html).toContain('帥');
      expect((html.match(/data-testid="xq-pt-/g) ?? []).length).toBe(90);
    }
  });

  it('draws Black at the bottom when you play Black', () => {
    const html = render(rules.init('b', rules.parseConfig({ colour: 'black' })), true);
    expect(html).toContain('You play');
    expect(html).toContain('Black');
  });
});
