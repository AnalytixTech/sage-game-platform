import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, CryptogramView, defaultLabels, SageGameProvider } from '@sagegames/react';
import { cryptogramCodeLetters, cryptogramRules, CryptogramState } from '@sagegames/game-cryptogram';

const render = (state: unknown, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(SageGameProvider, { games: allGames, reduceMotion } as never, h(CryptogramView, { state, dispatch: () => {}, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels } as never))
  );

describe('cryptogram view', () => {
  it('draws the code, the counts and the keys, with motion on and off', () => {
    let s = cryptogramRules.init('v', cryptogramRules.parseConfig({ level: 'easy', showCounts: true }));
    s = cryptogramRules.reduce(s, { type: 'HINT', payload: {} }, 0);
    const first = cryptogramCodeLetters(s.code)[0];
    for (const reduceMotion of [false, true]) {
      const html = render(cryptogramRules.view!(s), reduceMotion);
      expect(html).toContain('data-testid="cryptogram"');
      expect(html).toContain(`data-testid="cryptogram-cell-${first}"`);
      expect(html).toContain('data-testid="cryptogram-key-q"');
      expect(html).toContain('data-testid="cryptogram-hint"');
      expect(html).toContain('appears');
      expect(html).not.toContain(s.quote);
    }
    expect(render(cryptogramRules.view!({ ...s, showCounts: false }), true)).not.toContain('appears');
  });

  it('shows the solved proverb without keys', () => {
    let s: CryptogramState = cryptogramRules.init('w', cryptogramRules.parseConfig({ level: 'medium', hideSpaces: true }));
    for (const c of cryptogramCodeLetters(s.code)) if (!s.locked[c]) s = cryptogramRules.reduce(s, { type: 'SET', payload: { code: c, letter: s.key[c] } }, 0);
    const html = render(cryptogramRules.view!(s), true);
    expect(html).toContain('Solved!');
    expect(html).not.toContain('data-testid="cryptogram-key-q"');
  });
});
