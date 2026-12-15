import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { allGames, arcadeTheme, defaultLabels, LetterHiveView, SageGameProvider } from '@sagegames/react';
import { letterHiveRules as rules, LetterHiveState } from '@sagegames/game-letter-hive';

beforeAll(() => preloadDictionary());

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(LetterHiveView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('letter hive view', () => {
  it('draws the hive, the rank and the found words, with motion on and off', () => {
    let s: LetterHiveState = rules.init('v', rules.parseConfig({}));
    s = rules.reduce(s, { type: 'WORD', payload: { word: s.answers[0] } }, 0);
    for (const reduceMotion of [false, true]) {
      const html = render(rules.view!(s), reduceMotion);
      expect(html).toContain('data-testid="letter-hive"');
      expect(html).toContain(`Centre letter ${s.centre.toUpperCase()}`);
      expect(html).toContain('data-testid="letter-hive-cell-6"');
      expect(html).toContain('Goal: Hive star');
      expect(html).toContain(s.answers[0]);
    }
  });

  it('lists the missed words at the end', () => {
    const s = rules.reduce(rules.init('v', rules.parseConfig({})), { type: 'FINISH', payload: {} }, 0);
    expect(render(rules.view!(s), false)).toContain('Words you missed');
  });
});
