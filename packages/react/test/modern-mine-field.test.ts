import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mineFieldRules } from '@sagegames/game-mine-field';
import { allGames, defaultLabels, lightTheme, MineFieldView, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(MineFieldView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels } as never))
  );

describe('Mine Field view', () => {
  it('renders with motion on and off, before and after the first opening', () => {
    const s = mineFieldRules.init('render', mineFieldRules.parseConfig({}));
    const opened = mineFieldRules.reduce(s, { type: 'REVEAL', payload: { cell: 0 } }, 0);
    for (const state of [s, opened]) {
      expect(render(state)).toContain('Flag mode');
      expect(render(state, { reduceMotion: true })).toContain('Mines');
    }
    expect(render(opened)).toContain('mines left to find');
  });

  it('is in the web plugin list with plain instructions', () => {
    const plugin = allGames.find((p) => p.rules.gameId === mineFieldRules.gameId)!;
    expect(plugin.title).toBe('Mine Field');
    expect(plugin.instructions).not.toMatch(/to come/);
  });
});
