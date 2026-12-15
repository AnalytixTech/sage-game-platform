import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { heartsRules } from '@sagegames/game-hearts';

const plugin = allGames.find((p) => p.rules.gameId === heartsRules.gameId)!;

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = heartsRules.init('render', heartsRules.parseConfig(config));
  const view = h(plugin.View, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: lightTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('hearts view', () => {
  it('renders the table with motion on and off', () => {
    for (const reduce of [false, true]) {
      const html = render(reduce, {});
      expect(html).toContain('data-testid="hearts-table"');
      expect(html).toContain('data-testid="hearts-hand"');
      expect(html).toContain('hearts-seat-3');
      expect(html).toContain('hearts-scores');
    }
    // Playing (no passing): the trick area shows, with any cards the computers led.
    expect(render(false, { passing: false })).toContain('data-testid="hearts-trick"');
    expect(plugin.title).toBe('Hearts');
  });
});
