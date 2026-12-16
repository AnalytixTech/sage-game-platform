import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { solitaireRules as rules } from '@sagegames/game-solitaire';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { SolitaireView } from '../src/games/solitaire';
import { solitaire } from '../src/plugins/solitaire';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = rules.init('render', rules.parseConfig({ level: 'easy', ...config }));
  const view = h(SolitaireView, { state, dispatch: () => undefined, elapsedMs: 65_000, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('solitaire web view', () => {
  it('renders the table with motion on and with reduced motion', () => {
    for (const reduce of [false, true]) {
      const html = render(reduce);
      expect(html).toContain('data-testid="solitaire"');
      expect(html).toContain('Stock, 24 cards. Tap to turn');
      expect(html).toContain('Undo');
      expect(html).toContain('1:05');
      expect(html).toContain('Easy · Draw one');
    }
  });

  it('shows the rules in play', () => {
    expect(render(true, { drawThree: true, unlimitedPasses: false })).toContain('Easy · Draw three · Limited passes');
  });

  it('has a drag plugin with a title and instructions', () => {
    expect(solitaire.title).toBe('Solitaire');
    expect(solitaire.input).toBe('drag');
    expect(solitaire.instructions.length).toBeGreaterThan(20);
  });
});
