import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider, UnscrambleView } from '@sagegames/react';
import { unscrambleRules as rules, UnscrambleState } from '@sagegames/game-unscramble';

beforeAll(() => preloadDictionary());

const render = (state: unknown, reduceMotion: boolean, elapsedMs = 0) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(UnscrambleView, { state, dispatch: () => {}, elapsedMs, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('unscramble view', () => {
  it('draws the jumble, the answer row, the clock and the buttons, with motion on and off', () => {
    let s: UnscrambleState = rules.init('v', rules.parseConfig({}));
    s = rules.reduce(s, { type: 'SKIP', payload: {} }, 1000);
    for (const reduceMotion of [false, true]) {
      const html = render(rules.view!(s), reduceMotion, 6000);
      expect(html).toContain('data-testid="unscramble-jumble"');
      expect(html).toContain('data-testid="unscramble-tile-0"');
      expect(html).toContain('Your word: empty');
      expect(html).toContain('35s');
      expect(html).toContain('Hint −');
      expect(html).toContain(`${s.words[0].toUpperCase()}, missed`);
    }
  });

  it('has no hint button with hints switched off, and a summary at the end', () => {
    const s = rules.init('v', rules.parseConfig({ hints: false }));
    expect(render(s, false)).not.toContain('Hint −');
    let done = s;
    for (let i = 0; i < 8; i++) done = rules.reduce(done, { type: 'SKIP', payload: {} }, i);
    expect(render(rules.view!(done), false)).toContain('You solved 0 of 8 words');
  });
});
