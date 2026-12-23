/**
 * Small colour helpers for themes and views: hex ↔ HSL, mixing, and WCAG contrast.
 *
 * They read #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba() and `transparent`, and return lowercase
 * #rrggbb, or rgba() when the result is see-through. They run while a game is drawing, so a colour
 * they can't read never throws: a neutral grey stands in, with one warning in development. Only
 * `parseHex` throws (createTheme uses it to refuse a brand colour that isn't hex).
 */
import { devWarn } from './devWarn';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** A colour with its opacity (0 see-through to 1 solid). */
export interface Rgba extends Rgb {
  a: number;
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Read a hex colour's red, green and blue (opacity digits are left out). Throws on anything else. */
export function parseHex(hex: string): Rgb {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) throw new Error(`Not a hex colour: ${hex}`);
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function isHex(value: string): boolean {
  return /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim());
}

const HEX = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const NUMBER = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)';
// rgb(1, 2, 3), rgba(1, 2, 3, 0.4), rgb(1 2 3 / 40%); channels may be percentages.
const RGB = new RegExp(`^rgba?\\(\\s*(${NUMBER}%?)[\\s,]+(${NUMBER}%?)[\\s,]+(${NUMBER}%?)(?:\\s*[,/]\\s*(${NUMBER}%?))?\\s*\\)$`, 'i');

/** Read a hex, rgb() or rgba() colour with its opacity, or null when it's none of those. */
export function parseColor(value: string): Rgba | null {
  if (typeof value !== 'string') return null; // e.g. React Native's PlatformColor()
  const text = value.trim();
  if (text.toLowerCase() === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const hex = HEX.exec(text);
  if (hex) {
    const long = hex[1].length <= 4 ? hex[1].replace(/./g, '$&$&') : hex[1];
    return { ...parseHex(long), a: long.length === 8 ? parseInt(long.slice(6), 16) / 255 : 1 };
  }
  const rgb = RGB.exec(text);
  if (!rgb) return null;
  const part = (v: string, full: number) => clamp(v.endsWith('%') ? (parseFloat(v) / 100) * full : parseFloat(v), 0, full);
  return { r: part(rgb[1], 255), g: part(rgb[2], 255), b: part(rgb[3], 255), a: rgb[4] === undefined ? 1 : part(rgb[4], 1) };
}

/** Can the colour helpers read this value (hex, rgb() or rgba())? */
export const isColor = (value: string): boolean => parseColor(value) !== null;

/** Stands in for a colour that can't be read: visible on dark and light surfaces alike. */
const UNREADABLE: Rgba = { r: 128, g: 128, b: 128, a: 1 };

function read(value: string): Rgba {
  const color = parseColor(value);
  if (color) return color;
  devWarn(`color:${String(value)}`, `Can't read the colour "${String(value)}". Theme colours need to be hex, rgb() or rgba(), so grey is used where it has to be blended.`);
  return UNREADABLE;
}

const round3 = (v: number) => Math.round(clamp(v) * 1000) / 1000;
const rgbaText = ({ r, g, b }: Rgb, a: number) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${round3(a)})`;
/** #rrggbb when solid, rgba() when see-through. */
const toText = (c: Rgba): string => (c.a >= 1 ? toHex(c) : rgbaText(c, c.a));
/** What `fg` looks like drawn on `bg`. */
const over = (fg: Rgba, bg: Rgb): Rgb => ({ r: bg.r + (fg.r - bg.r) * fg.a, g: bg.g + (fg.g - bg.g) * fg.a, b: bg.b + (fg.b - bg.b) * fg.a });

export function toHex({ r, g, b }: Rgb): string {
  const p = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${p(r)}${p(g)}${p(b)}`;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0);
  else if (max === gg) h = (bb - rr) / d + 2;
  else h = (rr - gg) / d + 4;
  return { h: h * 60, s, l };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hh = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return { r: l * 255, g: l * 255, b: l * 255 };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return { r: f(hh + 1 / 3) * 255, g: f(hh) * 255, b: f(hh - 1 / 3) * 255 };
}

export const toHsl = (color: string): Hsl => rgbToHsl(read(color));
export const fromHsl = (hsl: Hsl): string => toHex(hslToRgb({ h: hsl.h, s: clamp(hsl.s), l: clamp(hsl.l) }));

/** A new shade of `color` that keeps its opacity. */
const recolor = (color: string, change: (hsl: Hsl) => Hsl): string => {
  const from = read(color);
  const hsl = change(rgbToHsl(from));
  return toText({ ...hslToRgb({ h: hsl.h, s: clamp(hsl.s), l: clamp(hsl.l) }), a: from.a });
};

/** Same hue, saturation and opacity, new lightness (0..1). */
export const withLightness = (color: string, l: number): string => recolor(color, (hsl) => ({ ...hsl, l }));

/** Blend `a` towards `b` (amount 0 = a, 1 = b), opacity included. */
export function mix(a: string, b: string, amount: number): string {
  const x = read(a);
  const y = read(b);
  const t = clamp(amount);
  const alphaOut = x.a + (y.a - x.a) * t;
  if (alphaOut <= 0) return rgbaText({ r: 0, g: 0, b: 0 }, 0);
  // Weighted by opacity, so a see-through colour tints the result only as much as it shows.
  const blend = (p: number, q: number) => (x.a === y.a ? p + (q - p) * t : (p * x.a * (1 - t) + q * y.a * t) / alphaOut);
  return toText({ r: blend(x.r, y.r), g: blend(x.g, y.g), b: blend(x.b, y.b), a: alphaOut });
}

/** Rotate the hue by `degrees`. */
export const shiftHue = (color: string, degrees: number): string => recolor(color, (hsl) => ({ ...hsl, h: hsl.h + degrees }));

/** Fade a colour: `a` multiplies the opacity it already has. */
export function alpha(color: string, a: number): string {
  const c = read(color);
  return rgbaText(c, c.a * clamp(a));
}

function luminanceOf({ r, g, b }: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG relative luminance (of the solid colour: what a see-through one sits on isn't known here). */
export const luminance = (color: string): number => luminanceOf(read(color));

/** WCAG contrast ratio (1..21) of `fg` drawn on `bg`; a see-through `fg` counts as it looks on `bg`. */
export function contrast(fg: string, bg: string): number {
  const back = read(bg);
  const [x, y] = [luminanceOf(over(read(fg), back)), luminanceOf(back)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export const isDark = (color: string): boolean => luminance(color) < 0.18;

/** Black or white, whichever reads better on `bg`. */
export const readableOn = (bg: string): string => (contrast('#ffffff', bg) >= contrast('#111111', bg) ? '#ffffff' : '#111111');

/**
 * Move `fg`'s lightness away from `bg` until the contrast reaches `ratio` (keeping its hue),
 * falling back to black or white if no shade of the hue gets there.
 */
export function ensureContrast(fg: string, bg: string, ratio = 4.5): string {
  if (contrast(fg, bg) >= ratio) return fg;
  const hsl = toHsl(fg);
  // Go the way that has more room: lighter on backgrounds where white reads better.
  const lighter = readableOn(bg) === '#ffffff';
  for (let i = 1; i <= 40; i++) {
    const l = clamp(hsl.l + (lighter ? 1 : -1) * i * 0.025);
    const candidate = fromHsl({ ...hsl, l });
    if (contrast(candidate, bg) >= ratio) return candidate;
  }
  return readableOn(bg);
}
