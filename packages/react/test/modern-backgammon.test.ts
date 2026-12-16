import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { backgammonRules as rules } from '@sagegames/game-backgammon';
import { allGames, arcadeTheme, BackgammonView, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(BackgammonView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: props.light ? lightTheme : arcadeTheme, labels: defaultLabels } as never))
  );

describe('backgammon view', () => {
  it('renders with motion on and with reduced motion', () => {
    const s = rules.init('r', rules.parseConfig({}));
    for (const props of [{}, { reduceMotion: true }, { light: true }]) {
      const html = render(s, props);
      expect(html).toContain('data-testid="backgammon-roll"');
      expect(html).toContain('backgammon-undo');
    }
    const mid = rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
    expect(render({ ...mid, bar: [1, 1], off: [3, 2] })).toContain('backgammon-die-0');
  });
});
