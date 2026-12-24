/**
 * Small helpers that write SVG markup. Drawings are strings, so the web and React Native draw the
 * same ones. They are built from numbers and from colours that resolveLook has read and rewritten,
 * never from a player's text.
 */
import { mix, parseColor, ResolvedLook, Shades, toHex } from '@sagegames/react-headless';

/** What the platform can draw. */
export interface Paint {
  /** SVG filters, for wood and felt texture. Browsers have them; elsewhere the grain is drawn as lines. */
  filters: boolean;
}

const round = (v: number) => String(Math.round(v * 100) / 100);
type Attrs = Record<string, string | number | undefined>;

export function el(tag: string, attrs: Attrs, children = ''): string {
  let out = `<${tag}`;
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) out += ` ${k}="${typeof v === 'number' ? round(v) : v}"`;
  return `${out}>${children}</${tag}>`;
}

/** A name for a definition, from what it says: two drawings on one page can share a name only when they mean the same. */
function nameOf(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `sga${h.toString(36)}${text.length.toString(36)}`;
}

export type Stop = [offset: number, color: string, opacity?: number];

/** Gradients and filters for one drawing. Each method returns what goes in `fill` or `filter`. */
export class Defs {
  private readonly items = new Map<string, string>();

  private add(tag: string, attrs: Attrs, body: string): string {
    const id = nameOf(el(tag, attrs, body));
    this.items.set(id, el(tag, { id, ...attrs }, body));
    return `url(#${id})`;
  }

  // React Native ignores the opacity in a stop's colour, so it goes in stop-opacity.
  private stops(stops: Stop[]): string {
    return stops
      .map(([offset, color, opacity = 1]) => {
        const c = parseColor(color) ?? { r: 128, g: 128, b: 128, a: 1 };
        return el('stop', { offset, 'stop-color': toHex(c), 'stop-opacity': c.a * opacity });
      })
      .join('');
  }

  radial(stops: Stop[], at: { cx?: number; cy?: number; r?: number } = {}): string {
    const { cx = 0.5, cy = 0.5, r = 0.5 } = at;
    return this.add('radialGradient', { cx, cy, r, fx: cx, fy: cy }, this.stops(stops));
  }

  linear(stops: Stop[], to: { x2?: number; y2?: number } = {}): string {
    return this.add('linearGradient', { x1: 0, y1: 0, x2: to.x2 ?? 0, y2: to.y2 ?? 1 }, this.stops(stops));
  }

  clipRect(x: number, y: number, width: number, height: number, rx: number): string {
    return this.add('clipPath', {}, el('rect', { x, y, width, height, rx }));
  }

  /** Noise in one colour. `frequency` is "across along"; more `gain` and less `cut` show more of it. */
  noise(color: string, frequency: string, gain: number, cut: number, octaves: number, seed: number): string {
    const c = parseColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
    const row = (v: number) => `0 0 0 0 ${round(v / 255)}`;
    return this.add(
      'filter',
      { x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
      el('feTurbulence', { type: 'fractalNoise', baseFrequency: frequency, numOctaves: octaves, seed }) +
        el('feColorMatrix', { type: 'matrix', values: `${row(c.r)} ${row(c.g)} ${row(c.b)} ${round(gain)} 0 0 0 ${round(-cut)}` })
    );
  }

  toString(): string {
    return this.items.size ? `<defs>${[...this.items.values()].join('')}</defs>` : '';
  }
}

/** The same "random" numbers every time, so a board's grain never changes between redraws. */
export function dice(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Wood grain running along the longer side of a box (`clip` keeps it inside rounded corners). */
export function woodGrain(defs: Defs, box: Box, wood: Shades, look: ResolvedLook, paint: Paint, clip?: string, seed = 11): string {
  if (look.show.grain === false || look.grain <= 0) return '';
  const { x, y, w, h } = box;
  const upright = h >= w;
  const ink = mix(wood.dark, '#000000', 0.45);
  const opacity = Math.min(1, look.grain);
  if (paint.filters) {
    const filter = defs.noise(ink, upright ? '0.055 0.004' : '0.004 0.055', 2.4 * Math.max(1, look.grain), 0.95, 4, seed);
    return el('g', { 'clip-path': clip }, el('rect', { x, y, width: w, height: h, filter, opacity: opacity * 0.6 }));
  }
  const roll = dice(seed);
  const across = upright ? w : h;
  const along = upright ? h : w;
  let lines = '';
  for (let at = 3; at < across; at += 5 + roll() * 9) {
    const sway = 2 + roll() * 6;
    const [a, b, c] = [at + (roll() - 0.5) * sway, at + (roll() - 0.5) * sway * 2, at + (roll() - 0.5) * sway];
    const p = (s: number, t: number) => (upright ? `${round(x + s)} ${round(y + t)}` : `${round(x + t)} ${round(y + s)}`);
    lines += el('path', {
      d: `M${p(at, 0)}C${p(a, along * 0.3)} ${p(b, along * 0.65)} ${p(c, along)}`,
      stroke: ink,
      'stroke-width': 0.6 + roll() * 1.8,
      opacity: (0.06 + roll() * 0.18) * opacity,
      fill: 'none',
    });
  }
  return el('g', { 'clip-path': clip }, lines);
}

/** A soft shadow under a rounded box, as a few see-through layers (React Native has no blur). */
export function softShadow(box: Box, rx: number, look: ResolvedLook, drop = 12, spread = 9): string {
  if (look.shadow <= 0) return '';
  let out = '';
  for (let i = 4; i >= 1; i--) {
    const s = (spread * i) / 4;
    out += el('rect', { x: box.x - s, y: box.y - s + drop, width: box.w + s * 2, height: box.h + s * 2, rx: rx + s, fill: '#000000', opacity: 0.13 * Math.min(1.6, look.shadow) });
  }
  return out;
}

/** A whole drawing. */
export interface Drawing {
  /** Its own size, which it stretches from. */
  w: number;
  h: number;
  /** Room drawn outside that size, for edges and shadows. */
  pad: number;
  /** The markup inside the <svg>. */
  body: string;
}

export const drawing = (w: number, h: number, body: string, defs?: Defs, pad = 0): Drawing => ({ w, h, pad, body: `${defs ?? ''}${body}` });

/** The ground behind a board: light in the middle, darker to the edges. It stretches to any size. */
export function litGround(ground: Shades): Drawing {
  const defs = new Defs();
  const fill = defs.radial([[0, ground.light], [0.55, ground.base], [1, ground.dark]], { cx: 0.5, cy: 0.42, r: 0.8 });
  return drawing(100, 100, el('rect', { width: 100, height: 100, fill }), defs);
}
