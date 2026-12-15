import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { snakesLaddersRules as rules } from '@sagegames/game-snakes-ladders';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider, SnakesLaddersView } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(SnakesLaddersView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: props.light ? lightTheme : arcadeTheme, labels: defaultLabels } as never))
  );

describe('snakes and ladders view', () => {
  it('renders with motion on and with reduced motion', () => {
    const s = rules.init('r', rules.parseConfig({ opponents: 3 }));
    for (const props of [{}, { reduceMotion: true }, { light: true }]) {
      const html = render(s, props);
      expect(html).toContain('data-testid="snakes-ladders-roll"');
      expect(html).toContain('snakes-ladders-die');
    }
    const mid = { ...s, positions: [27, 27, 56, 0], die: 4 };
    expect(render(mid)).toContain('Computer 3');
  });
});
