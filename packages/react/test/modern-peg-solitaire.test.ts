import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { pegSolitaireRules as rules } from '@sagegames/game-peg-solitaire';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { PegSolitaireView } from '../src/games/pegSolitaire';
import { pegSolitaire } from '../src/plugins/pegSolitaire';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = rules.init('render', rules.parseConfig(config));
  const view = h(PegSolitaireView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('peg solitaire web view', () => {
  it('renders with motion on and with reduced motion, on both boards', () => {
    for (const reduce of [false, true])
      for (const board of ['english', 'european']) {
        const html = render(reduce, { board, level: 'hard' });
        expect(html).toContain('data-testid="peg-solitaire-board"');
        expect(html).toContain('Undo');
        expect(html).toContain('Hint');
      }
  });

  it('has a plugin with a title and instructions', () => {
    expect(pegSolitaire.title).toBe('Peg Solitaire');
    expect(pegSolitaire.instructions.length).toBeGreaterThan(20);
  });
});
