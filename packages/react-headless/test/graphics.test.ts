import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtPack, contrast, GameDesign, Graphics, GraphicsConfig, lookTheme, LookProvider, presets, resolveLook, SageGameProvider, shadesOf, tooSlow, useGraphics, useSage } from '@sagegames/react-headless';

const Nothing = () => null;
const design: GameDesign = {
  gameId: 'game_ayo_001',
  key: 'ayo',
  colors: { ground: '#1b2440', ink: '#ffffff', board: '#99592c', pit: (part) => part('board').dark, highlight: '#ffd27a' },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true },
  Board: Nothing,
  Ground: Nothing,
};
const pack: ArtPack = { games: { [design.gameId]: design }, materials: { stone: { base: '#969d99', grain: 0.5 } } };
const look = (config: GraphicsConfig = {}) => resolveLook(design, { art: pack, ...config });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => void (warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)));
afterEach(() => warn.mockRestore());
const warnings = () => warn.mock.calls.map(([m]: unknown[]) => String(m)).filter((m: string) => !m.includes('baseUrl'));

describe('shades', () => {
  it('works out the lit and shaded sides, and keeps the ones given', () => {
    const s = shadesOf('#808080')!;
    expect(s.base).toBe('#808080');
    expect(parseInt(s.light.slice(1, 3), 16)).toBeGreaterThan(0x80);
    expect(parseInt(s.dark.slice(1, 3), 16)).toBeLessThan(0x80);
    expect(shadesOf({ base: '#808080', dark: '#101010' })).toEqual({ ...s, dark: '#101010' });
  });

  it('never lets anything but a colour into a drawing', () => {
    expect(shadesOf('"/><script>alert(1)</script>')).toBeNull();
    expect(shadesOf({ base: '#808080', light: '"><b>' })!.light).toBe(shadesOf('#808080')!.light);
    expect(warnings()).toHaveLength(1);
  });
});

describe('what wins', () => {
  it('is the design when nothing is set', () => {
    expect(look().colors.board.base).toBe('#99592c');
    expect(look()).toMatchObject({ shading: 1, grain: 1, shine: 1, shadow: 1, corners: 1, show: { ground: true, grain: true } });
    expect(warnings()).toEqual([]);
  });

  it('is the setting for every game, then the one for this game, then a colour by name', () => {
    const all: GraphicsConfig = { accent: '#ff0000', boards: 'stone', shine: 0.5 };
    expect(look(all).colors.highlight.base).toBe('#ff0000');
    expect(look(all).colors.board.base).toBe('#969d99');
    expect(look(all).shine).toBe(0.5);
    const own: GraphicsConfig = { ...all, games: { ayo: { accent: '#00ff00', board: { base: '#123456' }, shine: 2 } } };
    expect(look(own).colors.highlight.base).toBe('#00ff00');
    expect(look(own).colors.board.base).toBe('#123456');
    expect(look(own).shine).toBe(2);
    const named: GraphicsConfig = { games: { ayo: { ...own.games!.ayo, colors: { highlight: '#0000ff', board: '#654321' } } } };
    expect(look(named).colors.highlight.base).toBe('#0000ff');
    expect(look(named).colors.board.base).toBe('#654321');
  });

  it('keeps matching parts matched: pits follow the board', () => {
    expect(look({ boards: { base: '#969d99', dark: '#111111' } }).colors.pit.base).toBe('#111111');
  });

  it("uses a material's own grain, except on a board coloured by name", () => {
    expect(look({ boards: 'stone' }).grain).toBe(0.5);
    expect(look({ boards: 'stone', grain: 2 }).grain).toBe(1);
    expect(look({ boards: 'stone', games: { ayo: { colors: { board: '#654321' } } } }).grain).toBe(1);
  });

  it('holds strengths between 0 and 2, and flattens or deepens the shades', () => {
    expect(look({ shadow: 9, corners: -1, grain: Number.NaN })).toMatchObject({ shadow: 2, corners: 0, grain: 1 });
    const flat = look({ shading: 0 }).colors.board;
    expect([flat.light, flat.dark]).toEqual([flat.base, flat.base]);
    expect(look({ shading: 2 }).colors.board.dark).not.toBe(look().colors.board.dark);
  });

  it('says so when a name is wrong', () => {
    look({ boards: 'mahogany' as never, games: { ayo: { colors: { seat: '#fff' } as never, show: { lid: true } as never } } });
    expect(warnings().join('\n')).toMatch(/material called "mahogany"[\s\S]*colour called "seat"[\s\S]*part called "lid"/);
  });
});

describe('the theme on a ground', () => {
  it('is readable on any colour', () => {
    for (const ground of ['#ffffff', '#1b2440', '#808080', '#ffd400', '#0a0a0a']) {
      const { colors: c } = lookTheme(presets.light, look({ games: { ayo: { colors: { ground } } } }));
      expect(contrast(c.text, c.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.textMuted, c.background)).toBeGreaterThanOrEqual(4.4);
      expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
      for (const message of [c.success, c.danger, c.warning]) expect(contrast(message, c.background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the app theme when the ground is hidden', () => {
    expect(lookTheme(presets.light, look({ games: { ayo: { show: { ground: false } } } }))).toBe(presets.light);
  });

  it('shortens motion for calm and stops it for off', () => {
    expect(lookTheme(presets.light, look(), 'calm').motion.scale).toBeLessThan(presets.light.motion.scale);
    expect(lookTheme(presets.light, look(), 'off').motion.scale).toBe(0);
  });
});

describe('choosing a level', () => {
  const seen = (graphics?: GraphicsConfig, gameId = design.gameId) => {
    let got: Graphics | null = null;
    const Probe = () => ((got = useGraphics(gameId)), null);
    renderToStaticMarkup(h(SageGameProvider, { games: [], baseUrl: 'https://mock.test', graphics } as never, h(Probe)));
    return got as Graphics | null;
  };

  it('is classic unless the app asks for more', () => {
    expect(seen()).toBeNull();
    expect(seen({ art: pack })).toBeNull();
    expect(seen({ level: 'classic', art: pack })).toBeNull();
    expect(warnings()).toEqual([]);
  });

  it('is rich for the games the art covers', () => {
    expect(seen({ level: 'rich', art: pack })?.art).toBe(design);
    expect(seen({ level: 'rich', art: pack }, 'game_go_001')).toBeNull();
    expect(seen({ level: 'auto', art: pack })?.auto).toBe(true);
  });

  it('can differ for one game', () => {
    expect(seen({ level: 'rich', art: pack, games: { ayo: { level: 'classic' } } })).toBeNull();
    expect(seen({ art: pack, games: { ayo: { level: 'rich', animation: 'calm' } } })?.animation).toBe('calm');
  });

  it('stays classic, and says why, without art or a library it needs', () => {
    expect(seen({ level: 'rich' })).toBeNull();
    expect(seen({ level: 'rich', art: { ...pack, problem: 'no svg here' } })).toBeNull();
    expect(warnings().join('\n')).toMatch(/without any art[\s\S]*no svg here/);
  });

  it('gives everything on the table its theme, and stops motion when animation is off', () => {
    let inside: ReturnType<typeof useSage> | null = null;
    const Probe = () => ((inside = useSage()), null);
    const graphics: Graphics = { art: design, look: look(), animation: 'off', auto: false };
    renderToStaticMarkup(h(SageGameProvider, { games: [], baseUrl: 'https://mock.test' } as never, h(LookProvider, { graphics } as never, h(Probe))));
    expect(inside!.theme.colors.background).toBe('#1b2440');
    expect(inside!.reduceMotion).toBe(true);
  });
});

it('auto: calls a device slow when over a third of its frames are', () => {
  expect(tooSlow([16, 16, 50, 16, 16, 16])).toBe(false);
  expect(tooSlow([16, 50, 50, 16, 40, 16])).toBe(true);
});
