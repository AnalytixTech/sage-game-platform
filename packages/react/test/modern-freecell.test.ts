import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { freecellRules as rules } from '@sagegames/game-freecell';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { FreecellView } from '../src/games/freecell';
import { freecell } from '../src/plugins/freecell';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = rules.init('render', rules.parseConfig({ level: 'easy', ...config }));
  const view = h(FreecellView, { state, dispatch: () => undefined, elapsedMs: 5_000, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('freecell web view', () => {
  it('renders the table with motion on and with reduced motion', () => {
    for (const reduce of [false, true]) {
      const html = render(reduce);
      expect(html).toContain('data-testid="freecell"');
      expect(html).toContain('Free cell 1, empty');
      expect(html).toContain('Undo');
      expect(html).toContain('0:05');
      expect(html).toContain('Easy · 4 free cells · Alternate colours');
    }
  });

  it('shows three free cells on hard and building by suit', () => {
    const html = render(true, { level: 'hard', sameSuit: true });
    expect(html).toContain('Hard · 3 free cells · By suit');
    expect(html).not.toContain('Free cell 4');
  });

  it('has a drag plugin with a title and instructions', () => {
    expect(freecell.title).toBe('FreeCell');
    expect(freecell.input).toBe('drag');
    expect(freecell.instructions.length).toBeGreaterThan(20);
  });
});
