/** Ayo: a carved wooden board with river-smooth seeds. On a tall screen the board stands upright. */
import type { AyoState } from '@sagegames/game-ayo';
import { mix, parseColor, ResolvedLook, Shades, shiftHue } from '@sagegames/react-headless';
import type { Design } from '../design';
import { Defs, drawing, Drawing, el, Paint, softShadow, woodGrain } from '../svg';

export const ayoDesign = {
  gameId: 'game_ayo_001',
  key: 'ayo',
  colors: {
    ground: { light: '#35466b', base: '#1b2440', dark: '#0c1122' },
    ink: '#fbeedb',
    board: { light: '#c98146', base: '#99592c', dark: '#6b3817' },
    pit: (part) => {
      const b = part('board');
      return { light: mix(b.base, b.dark, 0.35), base: mix(b.dark, '#000000', 0.3), dark: mix(b.dark, '#000000', 0.68) };
    },
    inlay: (part) => mix(part('board').dark, '#000000', 0.4),
    seed: { light: '#a9b398', base: '#6d785f', dark: '#39422f' },
    highlight: '#ffd27a',
    capture: (part) => part('highlight'),
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, inlay: true, numbers: true, storeSeeds: true, hand: true },
} satisfies Design<'ayo'>;

export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AyoLayout {
  upright: boolean;
  /** Size of the board itself, and of the drawing around it (with its edge and shadow). */
  w: number;
  h: number;
  /** Pixels per unit of the design. */
  scale: number;
  /** Centres and sizes: pits 0 to 11, then your store (12) and the computer's (13). */
  spots: Spot[];
  /** Where each pit's number goes (its centre). */
  numbers: { x: number; y: number }[];
}

const LONG = 672;
const SHORT = 326;
/** Room under the board for its edge and shadow. */
export const AYO_FOOT = 22;

/** Pits keep to a finger's size; past that the page scrolls. */
export function ayoLayout(width: number, height: number, tall: boolean): AyoLayout {
  const upright = tall && height > width;
  const [bw, bh] = upright ? [SHORT, LONG] : [LONG, SHORT];
  const fit = Math.min(width / bw, (height - AYO_FOOT) / bh);
  const scale = Math.max(Math.min(0.62, width / bw), Math.min(upright ? 1.15 : 1.2, fit));
  const at = (x: number, y: number, w: number, h: number): Spot => ({ x: x * scale, y: y * scale, w: w * scale, h: h * scale });
  const spots: Spot[] = [];
  const numbers: { x: number; y: number }[] = [];
  for (let p = 0; p < 12; p++) {
    const mine = p < 6;
    const along = 132 + (mine ? p : 11 - p) * 81.6;
    if (upright) {
      // Your pits go up the right side, the computer's come back down the left.
      const y = LONG - along;
      spots.push(at(mine ? 231 : 95, y, 116, 72));
      numbers.push({ x: (mine ? 307 : 19) * scale, y: y * scale });
    } else {
      spots.push(at(along, mine ? 231 : 95, 72, 116));
      numbers.push({ x: along * scale, y: (mine ? 307 : 19) * scale });
    }
  }
  if (upright) spots.push(at(163, 621, 270, 66), at(163, 51, 270, 66));
  else spots.push(at(621, 163, 66, 270), at(51, 163, 66, 270));
  return { upright, w: bw * scale, h: bh * scale, scale, spots, numbers };
}

/** The board without its seeds. */
export function ayoBoard(l: AyoLayout, look: ResolvedLook, paint: Paint): Drawing {
  const defs = new Defs();
  const { board, pit, inlay } = look.colors;
  const s = l.scale;
  const box = { x: 0, y: 0, w: l.w, h: l.h };
  const rx = Math.min(l.w, l.h) * 0.18 * Math.min(1.6, look.corners);
  const clip = defs.clipRect(0, 0, l.w, l.h, rx);
  let out = softShadow({ x: 6, y: 0, w: l.w - 12, h: l.h - 4 }, rx, look, 12 * s, 7 * s);
  out += el('rect', { x: 0, y: 8 * s, width: l.w, height: l.h, rx, fill: mix(board.dark, '#000000', 0.45) });
  out += el('rect', { width: l.w, height: l.h, rx, fill: defs.linear([[0, board.light], [0.5, board.base], [1, board.dark]], { x2: 1 }) });
  out += woodGrain(defs, box, board, look, paint, clip);
  if (look.show.inlay) {
    const diamonds = [164, 246, 336, 426, 508].map((d) => (l.upright ? [163, d] : [d, 163])).map(([x, y]) => `M${x * s} ${(y - 14) * s}l${8 * s} ${14 * s}l${-8 * s} ${14 * s}l${-8 * s} ${-14 * s}z`);
    const line = l.upright ? `M${163 * s} ${100 * s}V${572 * s}` : `M${100 * s} ${163 * s}H${572 * s}`;
    out += el('path', { d: line, stroke: inlay.base, 'stroke-width': 2 * s, opacity: 0.75, fill: 'none' });
    out += el('path', { d: diamonds.join(''), fill: inlay.base, opacity: 0.85 });
  }
  // The lit top edge and the shaded lower one.
  const rim = 1.5 * s;
  out += el('rect', { x: rim, y: rim, width: l.w - rim * 2, height: l.h - rim * 2, rx: Math.max(0, rx - rim), fill: 'none', 'stroke-width': rim * 1.6, stroke: defs.linear([[0, mix(board.light, '#ffffff', 0.45), 0.8], [0.3, board.light, 0.15], [0.75, board.dark, 0.1], [1, '#000000', 0.5]]) });
  const bowl = defs.radial([[0, pit.light], [0.55, pit.base], [1, pit.dark]], { cx: 0.5, cy: 0.88, r: 0.85 });
  const shade = defs.linear([[0, '#000000', 0.62 * Math.min(1.4, look.shading)], [0.5, '#000000', 0]]);
  const lip = mix(board.light, '#ffffff', 0.3);
  l.spots.forEach((p, i) => {
    const store = i >= 12;
    const r = store ? Math.min(p.w, p.h) / 2 : undefined;
    const shape = (dy: number, attrs: Record<string, string | number>) =>
      store
        ? el('rect', { x: p.x - p.w / 2, y: p.y - p.h / 2 + dy, width: p.w, height: p.h, rx: r, ...attrs })
        : el('ellipse', { cx: p.x, cy: p.y + dy, rx: p.w / 2, ry: p.h / 2, ...attrs });
    out += shape(1.8 * s, { fill: lip, opacity: 0.45 }) + shape(0, { fill: bowl }) + shape(0, { fill: shade });
  });
  return drawing(l.w, l.h, out, defs, Math.ceil(26 * s));
}

export type AyoRing = 'play' | 'last' | 'focus' | 'capture';

/** The ring round a pit: one you can play, the last one played, the keyboard's, or one being captured. */
export function ayoRing(kind: AyoRing, w: number, h: number, look: ResolvedLook): Drawing {
  const color = kind === 'capture' ? look.colors.capture.base : kind === 'last' ? look.colors.ink.base : look.colors.highlight.base;
  const pad = 8;
  const ring = (grow: number, width: number, opacity: number) => el('ellipse', { cx: w / 2 + pad, cy: h / 2 + pad, rx: w / 2 + grow, ry: h / 2 + grow, fill: 'none', stroke: color, 'stroke-width': width, opacity });
  const strong = kind === 'capture' || kind === 'focus';
  return drawing(w + pad * 2, h + pad * 2, (strong ? ring(4, 6, 0.3) : kind === 'play' ? ring(3, 4, 0.18) : '') + ring(0.5, strong ? 3.5 : 2, kind === 'last' ? 0.7 : 0.95));
}

/** Where `n` seeds lie in a pit or a store, from its centre. `salt` makes each pit's heap its own. */
export function seedSpots(n: number, w: number, h: number, salt: number, store: boolean, scale: number): { x: number; y: number; turn: number; kind: number }[] {
  const out = [];
  const r = 10 * scale;
  const many = Math.min(n, store ? 40 : 20);
  const flat = w >= h;
  for (let i = 0; i < many; i++) {
    const id = i + salt * 5;
    let x: number;
    let y: number;
    if (store) {
      // Rows along the store.
      const long = Math.max(w, h) - r * 3;
      const perRow = 12;
      const u = -long / 2 + ((i % perRow) + 0.5) * (long / perRow) + (((id * 7) % 5) - 2) * scale;
      const v = (Math.floor(i / perRow) - Math.min(3, Math.floor((many - 1) / perRow)) / 2) * 13 * scale + (((id * 5) % 7) - 3) * scale;
      [x, y] = flat ? [u, v] : [v, u];
    } else {
      const angle = i * 2.4 + salt * 0.7;
      // Spread as the heap grows, but never over the rim.
      const reach = Math.min(9.5 * scale, (Math.min(w, h) / 2 - r * 0.95) / (0.74 * Math.sqrt(many + 0.2)));
      const far = Math.sqrt(i + 0.6) * reach;
      const [a, b] = [Math.cos(angle) * far * 1.32, Math.sin(angle) * far * 0.74];
      [x, y] = flat ? [a, b + 3 * scale] : [b, a + 3 * scale];
    }
    out.push({ x, y, turn: ((id * 47) % 60) - 30, kind: id % 4 });
  }
  return out;
}

/** Seeds differ a little, as real ones do. Strong colours differ less, so gold seeds all look gold. */
function seedTones(seed: Shades): Shades[] {
  const { r, g, b } = parseColor(seed.base) ?? { r: 0, g: 0, b: 0 };
  const strong = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, r, g, b);
  const vary = Math.min(1, Math.max(0.15, 1.6 - strong * 2.6));
  return [0, -38, 34, -62].map((turn) => ({ light: shiftHue(seed.light, turn * vary), base: shiftHue(seed.base, turn * vary), dark: shiftHue(seed.dark, turn * vary) }));
}

/** Seeds, drawn from the middle of a w by h box. */
export function ayoSeeds(n: number, w: number, h: number, salt: number, store: boolean, scale: number, look: ResolvedLook, lifted = false): Drawing {
  const defs = new Defs();
  const tones = seedTones(look.colors.seed).map((s) => defs.radial([[0, s.light], [0.5, s.base], [1, s.dark]], { cx: 0.36, cy: 0.3, r: 0.75 }));
  const r = 10 * scale;
  const [cx, cy] = [w / 2, h / 2];
  let shadows = '';
  let seeds = '';
  for (const s of seedSpots(n, w, h, salt, store, scale)) {
    const [x, y] = [cx + s.x, cy + s.y];
    if (look.shadow > 0) {
      const [dx, dy] = lifted ? [6 * scale, 20 * scale] : [1.2 * scale, 2.6 * scale];
      shadows += el('ellipse', { cx: x + dx, cy: y + dy, rx: r * 1.04, ry: r * 0.98, fill: '#000000', opacity: (lifted ? 0.28 : 0.42) * Math.min(1.5, look.shadow) });
    }
    seeds += el('ellipse', { cx: x, cy: y, rx: r, ry: r * 0.92, fill: tones[s.kind], transform: `rotate(${s.turn} ${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100})` });
    if (look.shine > 0) seeds += el('ellipse', { cx: x - r * 0.32, cy: y - r * 0.42, rx: r * 0.27, ry: r * 0.17, fill: '#ffffff', opacity: Math.min(1, 0.72 * look.shine) });
  }
  return drawing(w, h, shadows + seeds, defs, lifted ? Math.ceil(12 * scale) : 0);
}

// ---------------------------------------------------------------- sowing

/** What is moving on an Ayo board while a move plays back. */
export interface Sowing {
  /** Every seed in the game. */
  total: number;
  /** Seeds in the sower's hand and where the hand is: a pit, your store (12) or the computer's (13). */
  hand: { at: number; seeds: number } | null;
  /** Captured seeds on their way to a store. `key` changes with every capture. */
  flight: { from: number[]; to: number; seeds: number; key: number } | null;
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const count = (s: AyoState) => sum(s.pits) + sum(s.stores);

export const stillBoard = (s: AyoState): Sowing => ({ total: count(s), hand: null, flight: null });

/** Read what moved from one shown board to the next. Seeds missing from the board are in the hand. */
export function sowingStep(before: AyoState, after: AyoState, was: Sowing): Sowing {
  const total = Math.max(was.total, count(after));
  const held = total - count(after);
  const grew = after.pits.findIndex((n, p) => n > before.pits[p]);
  const emptied = after.pits.map((n, p) => (n === 0 && before.pits[p] > 0 ? p : -1)).filter((p) => p >= 0);
  const gains = [after.stores[0] - before.stores[0], after.stores[1] - before.stores[1]];
  if (held > 0) {
    const banked = gains.findIndex((g) => g > 0);
    const at = grew >= 0 ? grew : banked >= 0 ? 12 + banked : (emptied[0] ?? was.hand?.at ?? 0);
    return { total, hand: { at, seeds: held }, flight: null };
  }
  const side = gains.findIndex((g) => g > 1);
  const both = gains[0] > 0 && gains[1] > 0;
  // At the end each row is swept into its own store: nothing to follow there.
  if (side < 0 || both || !emptied.length || grew >= 0) return { total, hand: null, flight: was.flight && emptied.length === 0 ? was.flight : null };
  return { total, hand: null, flight: { from: emptied, to: 12 + side, seeds: gains[side], key: (was.flight?.key ?? 0) + after.plies * 100 + 1 } };
}
