import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { nineMensMorrisRules as rules, NmmState } from '@sagegames/game-nine-mens-morris';
import { NineMensMorrisView } from '../src/games/nineMensMorris';

const props = (state: NmmState) => ({ state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });

describe('Nine Men’s Morris view', () => {
  it('renders with motion on and with reduced motion', () => {
    let s = rules.init('view', rules.parseConfig({}));
    s = rules.reduce(s, { type: 'MOVE', payload: { path: [0] } }, 0);
    for (const reduceMotion of [false, true]) {
      const html = renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, h(NineMensMorrisView, props(s))));
      expect(html).toContain('Removed');
      expect(html).toContain('In hand');
    }
  });
});
