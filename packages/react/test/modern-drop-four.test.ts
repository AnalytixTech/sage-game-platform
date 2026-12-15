import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dropFourRules as rules } from '@sagegames/game-drop-four';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { DropFourView } from '../src/games/dropFour';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(DropFourView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('drop four view', () => {
  it('draws seven named columns, with motion on and off', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({})), { type: 'MOVE', payload: { col: 3 } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="drop-four-board"');
      expect((html.match(/data-testid="drop-col-/g) ?? []).length).toBe(7);
      expect(html).toContain('Column 4, row 1, your disc');
      expect(html).not.toContain('data-testid="drop-four-pop"');
    }
  });

  it('shows the pop out button in pop out games', () => {
    const s = rules.reduce(rules.init('p', rules.parseConfig({ popOut: true })), { type: 'MOVE', payload: { col: 0 } }, 0);
    expect(render(s, false)).toContain('data-testid="drop-four-pop"');
  });
});
