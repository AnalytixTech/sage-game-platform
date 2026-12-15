import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { allGames, arcadeTheme, defaultLabels, GuessFiveView, SageGameProvider } from '@sagegames/react';
import { guessFiveRules as rules } from '@sagegames/game-guess-five';

beforeAll(() => preloadDictionary());

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(GuessFiveView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('guess five view', () => {
  it('draws the rows, the marks and the keyboard, with motion on and off', () => {
    let s = { ...rules.init('v', rules.parseConfig({})), answer: 'crane' };
    s = rules.reduce(s, { type: 'GUESS', payload: { word: 'stone' } }, 0);
    for (const reduceMotion of [false, true]) {
      const html = render(rules.view!(s), reduceMotion);
      expect(html).toContain('data-testid="guess-five"');
      expect(html).toContain('data-testid="guess-five-row-5"');
      expect(html).toContain('Guess 1: S not in word, T not in word, O not in word, N in place, E in place');
      expect(html).toContain('Letter N, in place');
      expect(html).toContain('data-testid="guess-five-key-enter"');
      expect(html).toContain('Guess 2 of 6');
    }
  });

  it('shows the word at the end', () => {
    let s = { ...rules.init('v', rules.parseConfig({})), answer: 'crane' };
    for (const w of ['stone', 'plant', 'brick', 'mouse', 'light', 'fudge']) s = rules.reduce(s, { type: 'GUESS', payload: { word: w } }, 0);
    expect(render(rules.view!(s), false)).toContain('The word was CRANE');
  });
});
