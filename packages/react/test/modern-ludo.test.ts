import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ludoRules as rules } from '@sagegames/game-ludo';
import { allGames, arcadeTheme, defaultLabels, lightTheme, LudoView, SageGameProvider } from '@sagegames/react';

const render = (state: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, ...props } as never, h(LudoView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: props.light ? lightTheme : arcadeTheme, labels: defaultLabels } as never))
  );

describe('ludo view', () => {
  it('renders with motion on and with reduced motion', () => {
    const s = rules.init('r', rules.parseConfig({ opponents: 3 }));
    for (const props of [{}, { reduceMotion: true }, { light: true }]) {
      const html = render(s, props);
      expect(html).toContain('data-testid="ludo-roll"');
      expect(html).toContain('ludo-die');
    }
    const mid = { ...s, tokens: [[3, -1, 56, 52], [10, -1, -1, -1], [-1, -1, -1, -1], [20, 20, -1, -1]], die: 4, phase: 'move' as const };
    expect(render(mid)).toContain('Computer 3');
  });
});
