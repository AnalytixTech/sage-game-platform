import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { nonogramRules } from '@sagegames/game-nonogram';
import { allGames, defaultLabels, lightTheme, NonogramView, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(NonogramView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels } as never))
  );

describe('Nonogram view', () => {
  it('renders with motion on and off, with mistakes shown or hidden', () => {
    const s = nonogramRules.init('render', nonogramRules.parseConfig({ level: 'hard' }));
    const marked = nonogramRules.reduce(s, { type: 'MARK', payload: { cells: [0, 1, 2], mark: 1 } }, 0);
    const hidden = nonogramRules.init('render', nonogramRules.parseConfig({ level: 'easy', showMistakes: false }));
    for (const state of [s, nonogramRules.view!(marked), hidden]) {
      expect(render(state)).toContain('Mark empty');
      expect(render(state, { reduceMotion: true })).toContain('Hint');
    }
    expect(render(s)).toContain('Mistakes');
    expect(render(hidden)).not.toContain('Mistakes');
  });

  it('is in the web plugin list with plain instructions', () => {
    const plugin = allGames.find((p) => p.rules.gameId === nonogramRules.gameId)!;
    expect(plugin.title).toBe('Nonogram');
    expect(plugin.instructions).not.toMatch(/to come/);
  });
});
