import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { allGames, ayo, GamePreview, SageGameProvider } from '@sagegames/react-native';
import { drawRich } from '../../../test/support/richBoards';

/** What react-native-svg can draw, of the tags the art uses. It ignores the rest without a word. */
const DRAWN = new Set(['svg', 'defs', 'g', 'path', 'rect', 'circle', 'ellipse', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'text']);

const load = async (withSvg: boolean) => {
  vi.resetModules();
  const SvgXml = ({ xml }: { xml: string }) => h('span', { dangerouslySetInnerHTML: { __html: xml } });
  vi.doMock('../../art/src/native/svgXml', () => ({ SvgXml: withSvg ? SvgXml : null }));
  const { richArt } = await import('@sagegames/art/native');
  return richArt;
};

const preview = (graphics?: object) => renderToStaticMarkup(h(SageGameProvider, { games: allGames, baseUrl: 'https://mock.test', graphics } as never, h(GamePreview, { plugin: ayo } as never)));

describe('rich graphics in React Native', () => {
  it('draws every game with nothing react-native-svg would leave out', async () => {
    const art = await load(true);
    expect(art.problem).toBeUndefined();
    for (const { gameId } of Object.values(art.games)) {
      const html = drawRich(art, gameId);
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      for (const [svg] of html.matchAll(/<svg [\s\S]*?<\/svg>/g)) for (const [, tag] of svg.matchAll(/<([a-zA-Z]+)/g)) expect(DRAWN).toContain(tag);
    }
  });

  it('puts the game on its ground only when the app asks', async () => {
    const art = await load(true);
    expect(preview()).not.toContain('game-table');
    expect(preview({ level: 'rich', art })).toContain('game-table');
  });

  it('stays classic and says what is missing without react-native-svg', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const art = await load(false);
    expect(preview({ level: 'rich', art })).toBe(preview());
    expect(warn.mock.calls.flat().join('\n')).toContain('react-native-svg is not installed');
    warn.mockRestore();
  });
});
