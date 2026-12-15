import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, defaultLabels, HangmanView, SageGameProvider } from '@sagegames/react';
import { hangmanRules } from '@sagegames/game-hangman';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(HangmanView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('hangman view', () => {
  it('draws the lantern, the blanks and the letters, with motion on and off', () => {
    let s = hangmanRules.init('v', hangmanRules.parseConfig({}));
    s = hangmanRules.reduce(s, { type: 'GUESS', payload: { letter: 'e' } }, 0);
    for (const reduceMotion of [false, true]) {
      const html = render(hangmanRules.view!(s), reduceMotion);
      expect(html).toContain('data-testid="hangman"');
      expect(html).toContain('Lantern:');
      expect(html).toContain('data-testid="hangman-key-q"');
      expect(html).toContain('Letter E, already tried');
    }
  });

  it('asks for a secret word in two-person play', () => {
    const s = hangmanRules.init('v', hangmanRules.parseConfig({ twoPlayer: true }));
    expect(render(s, false)).toContain('Secret word');
  });
});
