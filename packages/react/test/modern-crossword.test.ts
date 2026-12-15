import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, CrosswordView, defaultLabels, SageGameProvider } from '@sagegames/react';
import { crosswordRules } from '@sagegames/game-crossword';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(CrosswordView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('crossword view', () => {
  it('draws the grid, the clue, the letters and the help buttons, with motion on and off', () => {
    let s = crosswordRules.init('v', crosswordRules.parseConfig({ level: 'medium' }));
    const cell = s.clues[0].cells[0];
    s = crosswordRules.reduce(s, { type: 'ENTER', payload: { cell, letter: 'q' } }, 0);
    s = crosswordRules.reduce(s, { type: 'CHECK', payload: { scope: 'grid', cell, dir: 'across' } }, 0);
    for (const reduceMotion of [false, true]) {
      const html = render(crosswordRules.view!(s), reduceMotion);
      expect(html).toContain('data-testid="crossword"');
      expect(html).toContain(`data-testid="crossword-cell-${cell}"`);
      expect(html).toContain(s.clues[0].clue);
      expect(html).toContain('data-testid="crossword-key-q"');
      expect(html).toContain('data-testid="crossword-reveal-word"');
      expect(html).toMatch(/marked wrong|Q, /);
    }
  });
});
