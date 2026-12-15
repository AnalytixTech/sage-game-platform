import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { kakuroRules } from '@sagegames/game-kakuro';
import { allGames, defaultLabels, KakuroView, lightTheme, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(KakuroView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels } as never))
  );

describe('Kakuro view', () => {
  it('renders with motion on and off, with and without the combination lists', () => {
    const s = kakuroRules.init('render', kakuroRules.parseConfig({ level: 'easy' }));
    const plain = kakuroRules.init('render', kakuroRules.parseConfig({ level: 'easy', showCombos: false }));
    for (const state of [s, kakuroRules.view!(s), plain]) {
      expect(render(state)).toContain('Notes');
      expect(render(state, { reduceMotion: true })).toContain('Hint');
    }
    expect(render(s)).toContain('kakuro-combos');
    expect(render(plain)).not.toContain('kakuro-combos');
    expect(render(s)).toContain('cells to fill');
  });

  it('is in the web plugin list with plain instructions', () => {
    const plugin = allGames.find((p) => p.rules.gameId === kakuroRules.gameId)!;
    expect(plugin.title).toBe('Kakuro');
    expect(plugin.instructions).not.toMatch(/to come/);
  });
});
