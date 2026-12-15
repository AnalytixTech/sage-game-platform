import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mathCageRules } from '@sagegames/game-math-cage';
import { allGames, defaultLabels, lightTheme, MathCageView, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(MathCageView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels } as never))
  );

describe('Math Cage view', () => {
  it('renders with motion on and off, with notes, mistakes and hidden signs', () => {
    const s = mathCageRules.init('render', mathCageRules.parseConfig({ level: 'medium' }));
    const noted = mathCageRules.reduce(s, { type: 'NOTE', payload: { cell: 1, value: 2 } }, 0);
    const bad = mathCageRules.reduce(noted, { type: 'ENTER', payload: { cell: 0, value: (s.solution[0] % 5) + 1 } }, 0);
    const hidden = mathCageRules.init('render', mathCageRules.parseConfig({ level: 'hard', showOps: false }));
    for (const state of [s, bad, mathCageRules.view!(hidden)]) {
      const html = render(state);
      expect(html).toContain('Notes');
      expect(render(state, { reduceMotion: true })).toContain('Hint');
    }
    expect(render(bad)).toContain('doesn’t belong');
    expect(render(s)).toContain('25 cells to fill');
  });

  it('is in the web plugin list with plain instructions', () => {
    const plugin = allGames.find((p) => p.rules.gameId === mathCageRules.gameId)!;
    expect(plugin.title).toBe('Math Cage');
    expect(plugin.instructions).not.toMatch(/to come/);
  });
});
