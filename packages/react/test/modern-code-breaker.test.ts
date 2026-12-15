import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { codeBreakerRules as rules, CodeBreakerState } from '@sagegames/game-code-breaker';
import { CodeBreakerView } from '../src/games/codeBreaker';

const props = (state: CodeBreakerState) => ({ state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });

describe('Code Breaker view', () => {
  it('renders the rows, palette and the hidden code, with motion on and off', () => {
    let s = rules.init('view', rules.parseConfig({ level: 'easy' }));
    s = rules.reduce(s, { type: 'GUESS', payload: { pegs: [0, 1, 2, 3] } }, 0);
    for (const reduceMotion of [false, true]) {
      const html = renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, h(CodeBreakerView, props(rules.view!(s)))));
      expect(html).toContain('code-breaker-colour-5');
      expect(html).not.toContain('code-breaker-colour-6');
      expect(html).toContain('Guess 1: Ruby, Sun, Leaf, Sea');
      expect(html).toContain('aria-label="The code"');
    }
  });

  it('shows the code once the game is over', () => {
    let s = rules.init('end', rules.parseConfig({ level: 'easy' }));
    s = rules.reduce(s, { type: 'GUESS', payload: { pegs: s.code } }, 0);
    const html = renderToStaticMarkup(h(SageGameProvider, { games: allGames } as never, h(CodeBreakerView, { ...props(rules.view!(s)), ended: true })));
    expect(html).toContain('The code: ');
  });
});
