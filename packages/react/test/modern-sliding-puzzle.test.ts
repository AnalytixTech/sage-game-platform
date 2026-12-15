import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { slidingPuzzleRules as rules } from '@sagegames/game-sliding-puzzle';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { SlidingPuzzleView } from '../src/games/slidingPuzzle';
import { slidingPuzzle } from '../src/plugins/slidingPuzzle';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}) {
  const state = rules.init('render', rules.parseConfig(config));
  const view = h(SlidingPuzzleView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('sliding puzzle web view', () => {
  it('renders with motion on and with reduced motion, numbers and pictures', () => {
    for (const reduce of [false, true])
      for (const pictureTiles of [false, true]) {
        const html = render(reduce, { pictureTiles });
        expect(html).toContain('data-testid="sliding-puzzle"');
        expect(html).toContain('Moves');
      }
  });

  it('has a plugin with a title and instructions', () => {
    expect(slidingPuzzle.title).toBe('Sliding Puzzle');
    expect(slidingPuzzle.instructions.length).toBeGreaterThan(20);
  });
});
