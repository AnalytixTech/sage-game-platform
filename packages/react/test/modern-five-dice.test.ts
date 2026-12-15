import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fiveDiceRules as rules } from '@sagegames/game-five-dice';
import { allGames, arcadeTheme, defaultLabels, FiveDiceView, lightTheme, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(FiveDiceView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: props.light ? lightTheme : arcadeTheme, labels: defaultLabels } as never))
  );

describe('five dice view', () => {
  it('renders with motion on and with reduced motion', () => {
    const s = rules.init('r', rules.parseConfig({}));
    for (const props of [{}, { reduceMotion: true }, { light: true }]) {
      const html = render(s, props);
      expect(html).toContain('data-testid="five-dice-roll"');
      expect(html).toContain('Pair and trio');
    }
    const rolled = rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
    expect(render(rolled)).toContain('five-dice-box-12');
    expect(render(rules.init('solo', rules.parseConfig({ opponent: 'none' })))).toContain('Target');
  });
});
