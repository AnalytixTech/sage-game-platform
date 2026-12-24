/**
 * What a design draws its parts with. A brush knows the look's colours and finishes, so every
 * part follows the app's shading, grain, shine, shadow and corners without asking about them.
 */
import { mix, ResolvedLook, Shades } from '@sagegames/react-headless';
import { Defs, dice, el, Paint, Stop } from './svg';

type Extra = Record<string, string | number | undefined>;
const n2 = (v: number) => Math.round(v * 100) / 100;

export const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, more: Extra = {}): string => el('rect', { x, y, width: Math.max(0, width), height: Math.max(0, height), rx: rx || undefined, fill, ...more });
export const disc = (cx: number, cy: number, r: number, fill: string, more: Extra = {}): string => el('circle', { cx, cy, r: Math.max(0, r), fill, ...more });
export const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, more: Extra = {}): string => el('ellipse', { cx, cy, rx: Math.max(0, rx), ry: Math.max(0, ry), fill, ...more });
export const shape = (d: string, fill: string, more: Extra = {}): string => el('path', { d, fill, ...more });
/** A line or outline: round ends unless told otherwise. */
export const stroke = (d: string, color: string, width: number, more: Extra = {}): string => el('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...more });
export const ring = (cx: number, cy: number, r: number, color: string, width: number, more: Extra = {}): string => el('circle', { cx, cy, r: Math.max(0, r), fill: 'none', stroke: color, 'stroke-width': width, ...more });
/** Move, then scale, then turn (degrees) what is inside. */
export const put = (x: number, y: number, inner: string, scale = 1, turn = 0, more: Extra = {}): string =>
  el('g', { transform: `translate(${n2(x)} ${n2(y)})${scale !== 1 ? ` scale(${Math.round(scale * 1000) / 1000})` : ''}${turn ? ` rotate(${n2(turn)})` : ''}`, ...more }, inner);
export const layer = (inner: string, more: Extra = {}): string => el('g', more, inner);
export const words = (x: number, y: number, text: string, size: number, fill: string, more: Extra = {}): string => el('text', { x, y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill, ...more }, text.replace(/[<>&]/g, ''));
/** A path's numbers, short. */
export const at = (...v: number[]): string => v.map(n2).join(' ');

export type Texture = 'wood' | 'plank' | 'leather' | 'cloth' | 'paper' | 'stone' | 'sand' | 'brushed' | 'marble';
/** [frequency upright, gain, cut, octaves] for the browser's noise filter. */
const NOISE: Record<Texture, [string, number, number, number]> = {
  wood: ['0.055 0.004', 2.4, 0.95, 4],
  plank: ['0.004 0.12', 1.5, 0.68, 4],
  leather: ['0.5', 1.8, 0.75, 4],
  cloth: ['0.8', 1.1, 0.5, 3],
  paper: ['0.7 0.03', 0.9, 0.42, 4],
  stone: ['0.03 0.3', 2, 0.8, 4],
  sand: ['0.9', 1.2, 0.52, 3],
  brushed: ['0.004 0.6', 1.4, 0.62, 2],
  marble: ['0.012 0.03', 1.8, 0.95, 5],
};
const LINED: Partial<Record<Texture, 'up' | 'across'>> = { wood: 'up', plank: 'across', paper: 'across', brushed: 'across', stone: 'across' };

export class Brush {
  readonly defs = new Defs();
  readonly c: Record<string, Shades>;
  constructor(
    readonly look: ResolvedLook,
    readonly paint: Paint
  ) {
    this.c = look.colors;
  }

  on(part: string): boolean {
    return this.look.show[part] !== false;
  }
  /** A corner radius, rounder or squarer as the app asks. */
  r(radius: number): number {
    return radius * this.look.corners;
  }

  // ---- fills
  /** Lit from the top left, like a ball or a turned piece. */
  ball(s: Shades, reach = 0.8): string {
    return this.defs.radial([[0, s.light], [0.5, s.base], [1, s.dark]], { cx: 0.36, cy: 0.28, r: reach });
  }
  /** A hollow: dark at the top, light at the lower edge. */
  hollow(s: Shades): string {
    return this.defs.radial([[0, s.dark], [0.55, s.base], [1, s.light]], { cx: 0.5, cy: 0.25, r: 0.78 });
  }
  /** Light in the middle, darker to the edges. */
  lit(s: Shades): string {
    return this.defs.radial([[0, s.light], [0.55, s.base], [1, s.dark]], { cx: 0.45, cy: 0.35, r: 0.8 });
  }
  down(s: Shades): string {
    return this.defs.linear([[0, s.light], [0.5, s.base], [1, s.dark]]);
  }
  /** From the lit shade only as far as the base: for faces that carry words. */
  face(s: Shades): string {
    return this.defs.linear([[0, s.light], [1, s.base]]);
  }
  across(s: Shades): string {
    return this.defs.linear([[0, s.light], [0.5, s.base], [1, s.dark]], { x2: 1, y2: 1 });
  }
  fade(stops: Stop[], to?: { x2?: number; y2?: number }): string {
    return this.defs.linear(stops, to);
  }

  // ---- finishes
  /** A soft shadow on what the thing stands on. */
  shadow(cx: number, cy: number, rx: number, ry: number, strength = 0.5): string {
    const k = this.look.shadow;
    if (k <= 0) return '';
    const o = Math.min(1, strength * Math.min(1.6, k));
    return oval(cx, cy, rx * 1.12, ry * 1.12, '#000000', { opacity: o * 0.35 }) + oval(cx, cy, rx, ry, '#000000', { opacity: o * 0.7 });
  }
  /** The same under a box. */
  under(x: number, y: number, w: number, h: number, rx: number, drop = 8, spread = 6): string {
    const k = this.look.shadow;
    if (k <= 0) return '';
    let out = '';
    for (let i = 3; i >= 1; i--) {
      const s = (spread * i) / 3;
      out += rect(x - s, y - s + drop, w + s * 2, h + s * 2, rx + s, '#000000', { opacity: 0.15 * Math.min(1.6, k) });
    }
    return out;
  }
  /** A highlight where the light catches. */
  glint(cx: number, cy: number, rx: number, ry: number, strength = 0.7, turn = -25): string {
    const k = this.look.shine;
    if (k <= 0 || !this.on('gloss')) return '';
    return oval(cx, cy, rx, ry, '#ffffff', { opacity: Math.min(1, strength * k), transform: turn ? `rotate(${turn} ${n2(cx)} ${n2(cy)})` : undefined });
  }
  /** A lit line along the top edge of a box, fading down its sides. */
  rim(x: number, y: number, w: number, h: number, rx: number, strength = 0.6, width = 1.4): string {
    const k = this.look.shine;
    if (k <= 0 || !this.on('gloss')) return '';
    return rect(x + width / 2, y + width / 2, w - width, h - width, Math.max(0, rx - width / 2), 'none', { 'stroke-width': width, stroke: this.defs.linear([[0, '#ffffff', Math.min(1, strength * k)], [0.5, '#ffffff', 0]]) });
  }
  /** The texture of what a box is made of. */
  grain(kind: Texture, x: number, y: number, w: number, h: number, rx: number, s: Shades, strength = 1, seed = 5): string {
    const amount = this.look.grain * strength;
    if (amount <= 0 || !this.on('grain')) return '';
    const ink = mix(s.dark, '#000000', 0.3);
    const clip = this.defs.clipRect(x, y, w, h, rx);
    if (this.paint.filters) {
      const [frequency, gain, cut, octaves] = NOISE[kind];
      const filter = this.defs.noise(ink, frequency, gain * Math.max(1, amount), cut, octaves, seed);
      return layer(rect(x, y, w, h, 0, '#000000', { filter, opacity: Math.min(1, amount) * 0.6 }), { 'clip-path': clip });
    }
    const roll = dice(seed);
    const o = Math.min(1, amount);
    let out = '';
    const lined = LINED[kind];
    if (lined || kind === 'marble') {
      const up = lined === 'up';
      const [long, wide] = up ? [h, w] : [w, h];
      const gap = kind === 'marble' ? wide / 5 : kind === 'brushed' ? 5 : 8;
      for (let t = gap / 2; t < wide; t += gap * (0.6 + roll())) {
        const sway = kind === 'brushed' ? 0 : kind === 'marble' ? 40 : 5;
        const p = (a: number, b: number) => (up ? at(x + a, y + b) : at(x + b, y + a));
        out += stroke(`M${p(t, 0)}C${p(t + (roll() - 0.5) * sway, long * 0.3)} ${p(t + (roll() - 0.5) * sway * 2, long * 0.65)} ${p(t + (roll() - 0.5) * sway, long)}`, ink, 0.5 + roll() * 1.3, { opacity: (0.05 + roll() * 0.13) * o });
      }
    } else {
      let d = '';
      const count = Math.min(170, Math.round((w * h) / 620));
      for (let i = 0; i < count; i++) d += `M${at(x + roll() * w, y + roll() * h)}h${n2(0.6 + roll() * 1.4)}`;
      out = stroke(d, ink, 1.3, { opacity: 0.26 * o });
    }
    return layer(out, { 'clip-path': clip });
  }

  // ---- things most games have
  /** A solid block: its shadow, its side, its face, the texture on it and a lit edge. */
  slab(x: number, y: number, w: number, h: number, rx: number, s: Shades, o: { depth?: number; texture?: Texture; strength?: number; fill?: string; seed?: number; shadow?: boolean; rim?: number } = {}): string {
    const { depth = 6, texture, strength = 1, fill, seed, shadow = true, rim = 0.5 } = o;
    return (
      (shadow ? this.under(x, y, w, h, rx, depth + 4) : '') +
      (depth ? rect(x, y + depth, w, h, rx, mix(s.dark, '#000000', 0.35)) : '') +
      rect(x, y, w, h, rx, fill ?? this.across(s)) +
      (texture ? this.grain(texture, x, y, w, h, rx, s, strength, seed) : '') +
      (rim ? this.rim(x, y, w, h, rx, rim) : '')
    );
  }
  /** A round piece with some height, lit from the top left. */
  puck(cx: number, cy: number, r: number, s: Shades, o: { depth?: number; shadow?: number; glint?: number } = {}): string {
    const { depth = r * 0.16, shadow = 0.5, glint = 0.6 } = o;
    return (
      this.shadow(cx + r * 0.1, cy + depth + r * 0.18, r * 0.98, r * 0.92, shadow) +
      (depth ? disc(cx, cy + depth, r, mix(s.dark, '#000000', 0.3)) : '') +
      disc(cx, cy, r, this.ball(s)) +
      this.glint(cx - r * 0.36, cy - r * 0.46, r * 0.3, r * 0.17, glint)
    );
  }
}
