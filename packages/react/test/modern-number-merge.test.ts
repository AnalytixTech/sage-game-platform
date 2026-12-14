import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { numberMergeRules } from '@sagegames/game-number-merge';
import { allGames, defaultLabels, lightTheme, NumberMergeView, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(NumberMergeView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels } as never))
  );

describe('Number Merge view', () => {
  it('renders with motion on and off', () => {
    const s = numberMergeRules.init('render', numberMergeRules.parseConfig({ undo: true }));
    const moved = numberMergeRules.reduce(s, { type: 'MOVE', payload: { dir: 'left' } }, 0);
    for (const state of [s, moved]) {
      const html = render(state);
      expect(html).toContain('Slide left');
      expect(html).toContain('Undo');
      expect(render(state, { reduceMotion: true })).toContain('Slide up');
    }
  });

  it('is in the web plugin list with plain instructions', () => {
    const plugin = allGames.find((p) => p.rules.gameId === numberMergeRules.gameId)!;
    expect(plugin.title).toBe('Number Merge');
    expect(plugin.instructions).not.toMatch(/to come/);
  });
});
