/**
 * Graphics: how the games are drawn. `classic` is the flat look that follows the theme. `rich`
 * draws real materials (carved wood, turned pieces, card stock) from an art pack the app adds:
 *
 *   import { richArt } from '@sagegames/art';
 *   <SageGameProvider graphics={{ level: 'rich', art: richArt, accent: '#e11d48' }} />
 *
 * Every colour, shade, finish and part of a rich design can be changed, for all games at once or
 * one game at a time (`games`). An app that sets nothing keeps the classic look.
 */
import { ComponentType, createElement, ReactElement, ReactNode, useContext, useEffect, useMemo } from 'react';
import { alpha, contrast, ensureContrast, isColor, mix, readableOn } from './color';
import { devWarn } from './devWarn';
import { SageContext, useSageOptional } from './provider';
import type { GameLookNames } from './graphicsNames';
import { mergeTheme, SageTheme } from './theme';

/** `auto` is rich, changing to classic for the rest of the visit on a device that can't keep it smooth. */
export type GraphicsLevel = 'classic' | 'rich' | 'auto';
/** `calm`: the same moves, shorter and with no bounce. `off`: pieces go straight to their place. */
export type GraphicsAnimation = 'full' | 'calm' | 'off';

/** One colour, or its shades. `light` (the lit edge) and `dark` (the shaded edge) are worked out from `base` when left out. */
export type Shade = string | { base: string; light?: string; dark?: string };

/** A colour with all its shades, ready to draw with. */
export interface Shades {
  light: string;
  base: string;
  dark: string;
}

/** How strong each effect is: 0 none, 1 as designed, up to 2. */
export interface Finish {
  /** Difference between the lit and shaded sides. 0 is flat colour. */
  shading: number;
  /** Wood grain, felt and paper texture. */
  grain: number;
  /** Highlights on seeds, pieces and lacquer. */
  shine: number;
  /** Drop shadows. */
  shadow: number;
  /** Roundness of boards and cards. 0 is square. */
  corners: number;
}

/** A board's material: its shades, and how much its grain shows. */
export type Material = Exclude<Shade, string> & { grain?: number };
export type MaterialName = 'iroko' | 'ebony' | 'stone' | 'night';
export type BoardMaterial = MaterialName | Material;

/** Changes to one game's design. `C` and `S` are the names of its colours and parts. */
export interface GameLook<C extends string = string, S extends string = string> extends Partial<Finish> {
  level?: GraphicsLevel;
  animation?: GraphicsAnimation;
  /** Highlights and the parts that carry the game's own colour. */
  accent?: Shade;
  /** What the board is made of (games with a wooden board). */
  board?: BoardMaterial;
  /** Any colour in the design, by name. */
  colors?: Partial<Record<C, Shade>>;
  /** Parts to show or hide, by name. */
  show?: Partial<Record<S, boolean>>;
}

export interface GraphicsConfig extends Partial<Finish> {
  /** Default `classic`. `rich` and `auto` need `art`. */
  level?: GraphicsLevel;
  /** The drawings: `richArt` from `@sagegames/art`. */
  art?: ArtPack;
  /** Default `full`. The player's Animations switch and the device's reduce motion setting still win. */
  animation?: GraphicsAnimation;
  /** One accent for every game. */
  accent?: Shade;
  /** One material for every wooden board. */
  boards?: BoardMaterial;
  /** Changes to single games, which win over the settings above. */
  games?: { [G in keyof GameLookNames]?: GameLook<GameLookNames[G]['colors'], GameLookNames[G]['show']> };
}

/** A game's look with every choice settled. */
export interface ResolvedLook extends Finish {
  colors: Record<string, Shades>;
  show: Record<string, boolean>;
}

/** A designed colour: fixed, or worked out from the design's other colours so that they stay matched. */
export type DesignColor = Shade | ((part: (name: string) => Shades) => Shade);

/** One game's rich design, as an art pack provides it. */
export interface GameDesign {
  gameId: string;
  /** Its name in `graphics.games`. */
  key: string;
  colors: Record<string, DesignColor>;
  /** Colours that take `accent` when it is set. */
  accents: readonly string[];
  /** Colours that take the board material when it is set. */
  boards: readonly string[];
  show: Record<string, boolean>;
  /** Draws the whole board, for the games that have one. Its props are the game's own (see AyoBoardProps and the others). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Board?: ComponentType<any>;
  /** Draws one part (a square, a piece, a card) of a game that lays itself out (see useSkin). */
  Part?: ComponentType<GamePart & { look: ResolvedLook }>;
  partNames?: readonly string[];
  /** Draws what the board stands on, filling its parent. */
  Ground: ComponentType<{ look: ResolvedLook }>;
}

/** What a part looks like just now, such as whose piece it is. Each design knows its own. */
export type PartOptions = Record<string, string | number | boolean | undefined>;

/** One part of a game to draw. */
export interface GamePart {
  name: string;
  w: number;
  h: number;
  o: PartOptions;
  /** Under everything else its parent holds, from the parent's top left corner. */
  behind: boolean;
}

export interface ArtPack {
  /** By game id. */
  games: Record<string, GameDesign>;
  materials: Record<string, Material>;
  /** Why the pack can't draw here, such as a missing library. Games then stay classic. */
  problem?: string;
}

// ---------------------------------------------------------------- working a look out

const FINISH: Finish = { shading: 1, grain: 1, shine: 1, shadow: 1, corners: 1 };
const strength = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.min(2, Math.max(0, v)) : undefined);

/** Colours are written into drawings, so only ones that were read and written out again get through. */
const clean = (color: string) => mix(color, color, 0);

/** A shade's three colours, or null when its base can't be read. */
export function shadesOf(shade: Shade | undefined): Shades | null {
  if (!shade) return null;
  const s = typeof shade === 'string' ? { base: shade } : shade;
  if (!isColor(s.base)) {
    devWarn(`graphics:color:${String(s.base)}`, `Can't read the colour "${String(s.base)}" in the graphics setting. Use hex, rgb() or rgba(). The designed colour is used instead.`);
    return null;
  }
  const base = clean(s.base);
  return {
    base,
    light: s.light && isColor(s.light) ? clean(s.light) : mix(base, '#ffffff', 0.3),
    dark: s.dark && isColor(s.dark) ? clean(s.dark) : mix(base, '#000000', 0.5),
  };
}

/** Bring the lit and shaded sides closer to the base (below 1) or further apart (above 1). */
function shaded(s: Shades, amount: number): Shades {
  if (amount === 1) return s;
  if (amount < 1) return { base: s.base, light: mix(s.base, s.light, amount), dark: mix(s.base, s.dark, amount) };
  return { base: s.base, light: mix(s.light, '#ffffff', (amount - 1) * 0.35), dark: mix(s.dark, '#000000', (amount - 1) * 0.45) };
}

function gameLook(art: GameDesign, config: GraphicsConfig): GameLook {
  const games = (config.games ?? {}) as Record<string, GameLook | undefined>;
  return games[art.key] ?? games[art.gameId] ?? {};
}

/** Settle every colour, finish and part of a game: its own settings, then the ones for all games, then the design. */
export function resolveLook(art: GameDesign, config: GraphicsConfig, materials: Record<string, Material> = config.art?.materials ?? {}): ResolvedLook {
  const own = gameLook(art, config);
  const chosen = own.board ?? config.boards;
  const material = typeof chosen === 'string' ? materials[chosen] : chosen;
  if (chosen && !material) devWarn(`graphics:board:${String(chosen)}`, `There is no board material called "${String(chosen)}". Use ${Object.keys(materials).join(', ')}, or your own shades.`);
  const accent = shadesOf(own.accent) ?? shadesOf(config.accent);
  const board = shadesOf(material);
  for (const [kind, given, known] of [['colour', own.colors, art.colors], ['part', own.show, art.show]] as const) {
    for (const name of Object.keys(given ?? {})) {
      if (!(name in known)) devWarn(`graphics:${art.key}:${kind}:${name}`, `${art.key} has no ${kind} called "${name}". It has ${Object.keys(known).join(', ')}.`);
    }
  }

  const done: Record<string, Shades> = {};
  const settle = (name: string): Shades => {
    if (done[name]) return done[name];
    const design = art.colors[name];
    const value =
      shadesOf(own.colors?.[name]) ??
      (art.accents.includes(name) ? accent : null) ??
      (art.boards.includes(name) ? board : null) ??
      shadesOf(typeof design === 'function' ? design(settle) : design) ?? { light: '#ffffff', base: '#808080', dark: '#000000' };
    return (done[name] = value);
  };
  Object.keys(art.colors).forEach(settle);

  const finish = (key: keyof Finish) => strength(own[key]) ?? strength(config[key]) ?? FINISH[key];
  const shading = finish('shading');
  const colors: Record<string, Shades> = {};
  for (const [name, s] of Object.entries(done)) colors[name] = shaded(s, shading);
  const show = { ...art.show };
  for (const [name, on] of Object.entries(own.show ?? {})) if (name in show && typeof on === 'boolean') show[name] = on;
  const usesMaterial = !!material && art.boards.some((name) => !own.colors?.[name]);
  return {
    colors,
    show,
    shading,
    grain: Math.min(2, finish('grain') * (usesMaterial ? (strength(material.grain) ?? 1) : 1)),
    shine: finish('shine'),
    shadow: finish('shadow'),
    corners: finish('corners'),
  };
}

/** The theme for text, buttons and dialogs that sit on a design's ground, so they stay readable on any colour. */
export function lookTheme(theme: SageTheme, look: ResolvedLook, animation: GraphicsAnimation = 'full'): SageTheme {
  const motion: SageTheme['motion'] =
    animation === 'off'
      ? { ...theme.motion, scale: 0 }
      : animation === 'calm'
        ? { ...theme.motion, scale: theme.motion.scale * 0.55, spring: { ...theme.motion.spring, friction: Math.max(theme.motion.spring.friction, 26) } }
        : theme.motion;
  const ground = look.colors.ground;
  if (!ground || look.show.ground === false) return motion === theme.motion ? theme : { ...theme, motion };
  // On a mid-tone ground not even white or black reaches 7, so ask for most of what they do reach.
  const text = ensureContrast(look.colors.ink?.base ?? theme.colors.text, ground.base, Math.min(7, Math.max(4.5, contrast(readableOn(ground.base), ground.base) * 0.85)));
  const surface = mix(ground.base, ground.dark, 0.55);
  return mergeTheme(theme, {
    motion,
    colors: {
      background: ground.base,
      surface,
      surfaceAlt: mix(surface, text, 0.08),
      border: alpha(text, 0.2),
      text,
      textMuted: ensureContrast(mix(text, ground.base, 0.22), ground.base, 4.5),
      primary: look.colors.highlight?.base ?? theme.colors.primary,
      primaryAlt: look.colors.highlight ? mix(look.colors.highlight.base, look.colors.highlight.dark, 0.18) : theme.colors.primaryAlt,
      onPrimary: ensureContrast('#1c1206', look.colors.highlight?.base ?? theme.colors.primary, 4.5),
      success: ensureContrast(theme.colors.success, ground.base, 4.5),
      danger: ensureContrast(theme.colors.danger, ground.base, 4.5),
      warning: ensureContrast(theme.colors.warning, ground.base, 4.5),
    },
  });
}

// ---------------------------------------------------------------- using it

/** A game's rich graphics, ready for its view. */
export interface Graphics {
  art: GameDesign;
  look: ResolvedLook;
  animation: GraphicsAnimation;
  /** Watching for a slow device (level `auto`). */
  auto: boolean;
}

/** The rich graphics chosen for a game, or null when it is drawn the classic way. */
export function useGraphics(gameId: string): Graphics | null {
  const ctx = useSageOptional();
  const config = ctx?.graphics;
  const slow = ctx?.graphicsSlow ?? false;
  return useMemo(() => (config ? settled(config, gameId, slow) : null), [config, slow, gameId]);
}

/** Settled once for each game and setting, so the many pieces on a board share one look. */
const looks = new WeakMap<GraphicsConfig, Map<string, Graphics | null>>();

function settled(config: GraphicsConfig, gameId: string, slow: boolean): Graphics | null {
  let known = looks.get(config);
  if (!known) looks.set(config, (known = new Map()));
  const key = `${gameId}:${slow}`;
  let graphics = known.get(key);
  if (graphics === undefined) known.set(key, (graphics = settle(config, gameId, slow)));
  return graphics;
}

function settle(config: GraphicsConfig, gameId: string, slow: boolean): Graphics | null {
  const { art: pack } = config;
  const art = pack?.games[gameId];
  const own = art ? gameLook(art, config) : undefined;
  const level = own?.level ?? config.level ?? 'classic';
  if (level === 'classic') return null;
  if (!pack) {
    devWarn('graphics:art', `Graphics are set to "${level}" without any art, so games stay classic. Install @sagegames/art and pass graphics={{ level: '${level}', art: richArt }}.`);
    return null;
  }
  if (pack.problem) {
    devWarn('graphics:problem', `Rich graphics can't be drawn here, so games stay classic: ${pack.problem}`);
    return null;
  }
  if (!art || (level === 'auto' && slow)) return null;
  return { art, look: resolveLook(art, config), animation: own?.animation ?? config.animation ?? 'full', auto: level === 'auto' };
}

/** The drawn parts of a game, for a view that does its own layout. */
export interface Skin {
  look: ResolvedLook;
  /** Whether a part of the design is shown. */
  on: (part: string) => boolean;
  /** One of the design's colours. */
  color: (name: string, shade?: keyof Shades) => string;
  /** A part, `w` by `h` (square when only `w` is given). */
  draw: (name: string, w: number, h?: number, o?: PartOptions) => ReactElement;
  /** A part lying under everything else its parent holds. */
  behind: (name: string, w: number, h?: number, o?: PartOptions) => ReactElement;
}

/** A game's drawn parts, or null when it is drawn the classic way. */
export function useSkin(gameId: string): Skin | null {
  const graphics = useGraphics(gameId);
  return graphics ? skinOf(graphics) : null;
}

const skins = new WeakMap<Graphics, Skin | null>();

function skinOf(graphics: Graphics): Skin | null {
  let skin = skins.get(graphics);
  if (skin === undefined) skins.set(graphics, (skin = makeSkin(graphics)));
  return skin;
}

function makeSkin({ art, look }: Graphics): Skin | null {
  const Part = art.Part;
  if (!Part) return null;
  const make = (name: string, w: number, h: number, o: PartOptions, behind: boolean) => {
    if (art.partNames && !art.partNames.includes(name)) devWarn(`graphics:part:${art.key}:${name}`, `${art.key} has no drawing called "${name}".`);
    return createElement(Part, { look, name, w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), o, behind });
  };
  return {
    look,
    on: (part) => look.show[part] !== false,
    color: (name, shade = 'base') => look.colors[name]?.[shade] ?? '#808080',
    draw: (name, w, h = w, o = {}) => make(name, w, h, o, false),
    behind: (name, w, h = w, o = {}) => make(name, w, h, o, true),
  };
}

/** The colour at the edge of a game's rich ground, for the screen around it. Undefined when it is drawn the classic way. */
export function useGroundColor(gameId: string | undefined): string | undefined {
  const graphics = useGraphics(gameId ?? '');
  return graphics && graphics.look.show.ground !== false ? graphics.look.colors.ground?.dark : undefined;
}

/** Gives everything inside it the colours and motion of a game's look (the header, stats, dialogs and board). */
export function LookProvider({ graphics, children }: { graphics: Graphics; children: ReactNode }) {
  const ctx = useContext(SageContext);
  const { look, animation, auto } = graphics;
  const value = useMemo(
    () => (ctx ? { ...ctx, theme: lookTheme(ctx.theme, look, animation), reduceMotion: animation === 'off' ? true : ctx.reduceMotion, lively: animation === 'full' } : ctx),
    [ctx, look, animation]
  );
  useSmoothWatch(auto, ctx?.reportSlowGraphics);
  return createElement(SageContext.Provider, { value }, children);
}

/** A frame longer than this (under about 30 a second) counts as slow. */
const SLOW_FRAME_MS = 34;
const WATCH_FRAMES = 150;

/** Too many slow frames to call it smooth: more than a third of them. */
export const tooSlow = (gaps: readonly number[]): boolean => gaps.filter((g) => g > SLOW_FRAME_MS).length > gaps.length / 3;

/** Level `auto`: time the first few seconds of drawing, and report a device that can't keep up. */
function useSmoothWatch(active: boolean, report?: () => void) {
  useEffect(() => {
    if (!active || !report || typeof requestAnimationFrame === 'undefined') return;
    let id = 0;
    let last = 0;
    let skip = 20; // the first frames load the game, which says nothing about playing it
    const gaps: number[] = [];
    const tick = (now: number) => {
      const gap = now - last;
      last = now;
      // A very long gap is a hidden tab or an app in the background.
      if (skip > 0) skip--;
      else if (gap < 1000) gaps.push(gap);
      if (gaps.length < WATCH_FRAMES) id = requestAnimationFrame(tick);
      else if (tooSlow(gaps)) report();
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, report]);
}

/** The lines and points of a board, as its drawing takes them. */
export function pointArt(lines: ReadonlyArray<readonly [number, number]>, points: number, x: (p: number) => number, y: (p: number) => number): { lines: string; spots: string } {
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    lines: lines.map(([a, b]) => `M${r(x(a))} ${r(y(a))}L${r(x(b))} ${r(y(b))}`).join(''),
    spots: Array.from({ length: points }, (_, p) => `${r(x(p))} ${r(y(p))}`).join(';'),
  };
}

// ---------------------------------------------------------------- what the Sudoku views share

/** The size of a box, read from where the heavy lines are. */
export function sudokuBox(board: { size: number; cell: (i: number) => { borders: { right: boolean; bottom: boolean } } }): { w: number; h: number } {
  const n = board.size;
  let [w, h] = [1, 1];
  while (w < n && !board.cell(w - 1).borders.right) w++;
  while (h < n && !board.cell((h - 1) * n).borders.bottom) h++;
  return { w, h };
}

/** The colour washed over a square of a drawn Sudoku board. */
export function sudokuWash(skin: Skin, theme: SageTheme, at: { selected: boolean; wrong: boolean; sameValue: boolean; peer: boolean }): string {
  const c = theme.colors;
  return at.wrong ? alpha(skin.color('mistake'), 0.22) : alpha(c.primary, at.selected ? 0.3 : at.sameValue ? 0.24 : at.peer ? 0.1 : 0);
}
