import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider, WordLadderView } from '@sagegames/react';
import { wordLadderRules } from '@sagegames/game-word-ladder';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(WordLadderView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('word ladder view', () => {
  it('draws the ladder, the target and the keys, with motion on and off', () => {
    let s = wordLadderRules.init('v', wordLadderRules.parseConfig({ level: 'medium' }));
    s = wordLadderRules.reduce(s, { type: 'HINT', payload: {} }, 0);
    for (const reduceMotion of [false, true]) {
      const html = render(wordLadderRules.view!(s), reduceMotion);
      expect(html).toContain('data-testid="word-ladder"');
      expect(html).toContain('data-testid="word-ladder-rung-1"');
      expect(html).toContain(`Target: ${s.target.toUpperCase()}`);
      expect(html).toContain('data-testid="word-ladder-key-q"');
      expect(html).toContain('data-testid="word-ladder-hint"');
    }
  });

  it('shows the finished ladder without keys', () => {
    let s = wordLadderRules.init('w', wordLadderRules.parseConfig({ level: 'easy' }));
    for (const word of s.solution.slice(1)) s = wordLadderRules.reduce(s, { type: 'STEP', payload: { word } }, 0);
    const html = render(s, true);
    expect(html).toContain('on par!');
    expect(html).not.toContain('data-testid="word-ladder-key-q"');
  });
});
