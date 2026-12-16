import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider, WordGridView } from '@sagegames/react';
import { wordGridRules as rules } from '@sagegames/game-word-grid';

beforeAll(() => preloadDictionary());

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(WordGridView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('word grid view', () => {
  it('draws the score, your rack and the buttons, with motion on and off', () => {
    const s = rules.view!(rules.init('v', rules.parseConfig({})));
    for (const reduceMotion of [false, true]) {
      const html = render(s, reduceMotion);
      expect(html).toContain('data-testid="word-grid-rack"');
      expect(html).toContain('data-testid="word-grid-tile-0"');
      expect(html).toContain('Swap tiles');
      expect(html).toContain('Computer’s tiles');
      expect(html).toContain('7 tiles');
    }
  });

  it('shows the computer’s tiles when the racks are open', () => {
    const s = rules.view!(rules.init('v', rules.parseConfig({ openRacks: true })));
    expect(render(s, false)).not.toContain('7 tiles');
  });
});
