import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mahjongSolitaireRules as rules } from '@sagegames/game-mahjong-solitaire';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { MahjongSolitaireView } from '../src/games/mahjongSolitaire';
import { mahjongSolitaire } from '../src/plugins/mahjongSolitaire';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = rules.init('render', rules.parseConfig(config));
  const view = h(MahjongSolitaireView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('mahjong solitaire web view', () => {
  it('renders with motion on and with reduced motion', () => {
    for (const reduce of [false, true]) {
      const html = render(reduce);
      expect(html).toContain('data-testid="mahjong-solitaire"');
      expect(html).toContain('Shuffle');
      expect(html).toContain('Undo');
    }
  });

  it('hides the shuffle button when shuffles are off', () => {
    expect(render(true, { shuffles: false })).not.toContain('>Shuffle<');
  });

  it('has a plugin with a title and instructions', () => {
    expect(mahjongSolitaire.title).toBe('Mahjong Solitaire');
    expect(mahjongSolitaire.instructions.length).toBeGreaterThan(20);
  });
});
