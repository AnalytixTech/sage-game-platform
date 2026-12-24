/** Games played with tiles: dominoes, numbers and pictures. */
import { mix, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke, words } from '../brush';
import type { PartsDesign } from '../parts';
import { pips } from './shared';

// ---------------------------------------------------------------- Dominoes: slammed on the street-side table
/** Painted planks across a box. */
const planks = (p: Brush, w: number, h: number, s: Shades, deep: number): string => {
  let out = '';
  for (let y = 0, k = 0; y < h; y += deep, k++) {
    const tone: Shades = k % 2 ? s : { light: mix(s.light, s.base, 0.4), base: mix(s.base, s.dark, 0.14), dark: s.dark };
    out += rect(0, y, w, Math.min(deep, h - y), 0, p.across({ ...tone, dark: mix(tone.base, tone.dark, 0.45) })) + rect(0, y, w, 1.2, 0, '#ffffff', { opacity: 0.14 }) + rect(0, y + deep - 2, w, 2, 0, '#000000', { opacity: 0.38 });
  }
  return out;
};

export const dominoes: PartsDesign<'dominoes'> = {
  gameId: 'game_dominoes_001',
  key: 'dominoes',
  colors: {
    ground: { light: '#25607a', base: '#174659', dark: '#0b2632' },
    ink: '#fff7e0',
    table: { light: '#4aa8c6', base: '#2f87a5', dark: '#17566c' },
    tile: { light: '#fffdf5', base: '#f3e9d0', dark: '#a8895a' },
    pip: '#1d2a33',
    pin: '#c79a3c',
    back: { light: '#efdcb4', base: '#d8c49a', dark: '#7a5e33' },
    highlight: '#ffb703',
  },
  accents: ['highlight'],
  boards: ['table'],
  show: { ground: true, pattern: true, grain: true, gloss: true, pin: true },
  pattern: (p) => {
    let out = '';
    for (let y = 0; y < 1000; y += 118) out += rect(0, y, 1000, 3, 0, '#000000', { opacity: 0.28 }) + rect(0, y + 3, 1000, 1.5, 0, p.c.ground.light, { opacity: 0.45 });
    return out;
  },
  parts: {
    table: (p, w, h) => {
      const rx = p.r(14);
      const clip = p.defs.clipRect(0, 0, w, h, rx);
      return p.under(0, 0, w, h, rx, 8, 6) + layer(planks(p, w, h, p.c.table, 46), { 'clip-path': clip }) + p.grain('plank', 0, 0, w, h, rx, p.c.table, 0.9) + rect(1, 1, w - 2, h - 2, rx, 'none', { stroke: p.c.table.dark, 'stroke-width': 2 });
    },
    tile: (p, w, h, o) => {
      const s = p.c.tile;
      const u = Math.min(w, h);
      const up = h > w;
      const rx = p.r(u * 0.17);
      const deep = Math.max(1.5, u * 0.1);
      const spot = (n: unknown, first: boolean) => pips(Number(n), up || first ? u / 2 : w - u / 2, !up || first ? u / 2 : h - u / 2, u * 0.27, u * 0.095, p.c.pip.base);
      return (
        p.shadow(w / 2 + u * 0.08, h * 0.96 + deep, w * 0.5, u * 0.16, 0.6) +
        rect(0, deep, w, h, rx, s.dark) +
        rect(0, 0, w, h, rx, p.face(s)) +
        p.rim(0, 0, w, h, rx, 0.8, 1.2) +
        stroke(up ? `M${at(w * 0.14, h / 2)}H${at(w * 0.86)}` : `M${at(w / 2, h * 0.14)}V${at(h * 0.86)}`, mix(s.dark, s.base, 0.25), Math.max(1, u * 0.05)) +
        (p.on('pin') ? disc(w / 2, h / 2, u * 0.085, p.ball(p.c.pin)) : '') +
        spot(o.a, true) +
        spot(o.b, false) +
        (o.glow ? rect(-1.5, -1.5, w + 3, h + 3, rx + 1.5, 'none', { stroke: p.c.highlight.base, 'stroke-width': 2.5 }) : '')
      );
    },
    back: (p, w, h) => {
      const s = p.c.back;
      const rx = p.r(w * 0.17);
      return rect(0, Math.max(1.5, w * 0.12), w, h, rx, s.dark) + rect(0, 0, w, h, rx, p.across({ ...s, dark: mix(s.base, s.dark, 0.35) })) + rect(w * 0.15, w * 0.15, w * 0.7, h - w * 0.3, rx * 0.7, 'none', { stroke: s.dark, 'stroke-width': Math.max(0.8, w * 0.05), opacity: 0.6 });
    },
  },
};

// ---------------------------------------------------------------- Number Tiles: four suits on linen, and a wooden rack
const SUITS = ['sun', 'sea', 'leaf', 'plum', 'star'];
/** A suit's mark, about 16 across, centred. */
const suit = (p: Brush, k: number): string => {
  const c = p.c[SUITS[k]].base;
  if (k === 0) return disc(0, 0, 3.8, c) + stroke('M0-8v2.6M0 8v-2.6M-8 0h2.6M8 0h-2.6M-5.7-5.7l1.8 1.8M5.7 5.7l-1.8-1.8M-5.7 5.7l1.8-1.8M5.7-5.7l-1.8 1.8', c, 1.8);
  if (k === 1) return stroke('M-8-3q4-4.5 8 0t8 0M-8 3.5q4-4.5 8 0t8 0', c, 2.4);
  if (k === 2) return shape('M-7 6.5Q-8.5-7.5 7.5-7.5 7.5 7.5-7 6.5z', c) + stroke('M-6 5.5L3.5-3.5', '#ffffff', 1.2);
  if (k === 3) return disc(0, 1.6, 6.2, c) + shape('M0-4.4q2-4.6 6.4-4.2-1 4.2-6.4 4.2z', p.c.leaf.base);
  return '';
};

export const numberTiles: PartsDesign<'numberTiles'> = {
  gameId: 'game_number_tiles_001',
  key: 'numberTiles',
  colors: {
    ground: { light: '#f6efe2', base: '#e4d7c0', dark: '#c2ae8c' },
    ink: '#33240f',
    weave: '#a8946d',
    tile: { light: '#ffffff', base: '#f6f0e1', dark: '#b8a780' },
    sun: '#c96f00',
    sea: '#0f6db8',
    leaf: '#1f7d37',
    plum: '#8f2585',
    star: '#1f2937',
    rack: { light: '#c57f45', base: '#a1622f', dark: '#5b2f12' },
    highlight: '#8a2580',
  },
  accents: ['highlight'],
  boards: ['rack'],
  show: { ground: true, pattern: true, grain: true, gloss: true },
  pattern: (p) => {
    let d = '';
    for (let i = 0; i <= 1000; i += 11) d += `M0 ${i}H1000M${i} 0V1000`;
    return stroke(d, p.c.weave.base, 0.9, { opacity: 0.2 });
  },
  parts: {
    tile: (p, w, h, o) => {
      const s = p.c.tile;
      const rx = p.r(w * 0.17);
      const k = Number(o.suit);
      const c = p.c[SUITS[k]]?.base ?? p.c.star.base;
      const deep = Math.max(2, w * 0.1);
      const n = String(o.n ?? '');
      const body = p.shadow(w / 2 + 1.5, h + deep * 0.6, w * 0.48, w * 0.13, 0.55) + rect(0, deep, w, h, rx, s.dark) + rect(0, 0, w, h, rx, p.face(s)) + p.rim(0, 0, w, h, rx, 0.9) + rect(0.5, 0.5, w - 1, h - 1, rx, 'none', { stroke: s.dark, 'stroke-width': 1, opacity: 0.45 });
      if (o.star) return body + put(w / 2, h * (n ? 0.4 : 0.52), shape('M0-9l2.6 5.7 6.2.7-4.6 4.2 1.3 6.1L0 4.6l-5.5 3.1 1.3-6.1-4.6-4.2 6.2-.7z', c), w / 23) + (n ? words(w / 2, h * 0.92, n, w * 0.36, c, { 'font-weight': 800 }) : '');
      return body + words(w / 2, h * 0.55, n, w * 0.62, c, { 'font-weight': 800 }) + put(w / 2, h * 0.79, suit(p, k), w / 42);
    },
    rack: (p, w, h, o) => {
      const s = p.c.rack;
      const rows = Number(o.rows ?? 1);
      const step = Number(o.step ?? h);
      const rx = p.r(12);
      let ledges = '';
      for (let i = 1; i <= rows; i++) {
        const y = Math.min(h - 12, Number(o.top ?? 0) + i * step - 6);
        ledges += rect(4, y, w - 8, 9, p.r(4), s.dark) + rect(4, y, w - 8, 2, 1, s.light, { opacity: 0.7 });
      }
      return p.slab(0, 0, w, h, rx, s, { depth: 6, texture: 'plank' }) + ledges;
    },
  },
};

// ---------------------------------------------------------------- Mahjong Solitaire: jade, ivory and bamboo
const MARKS: Record<number, [number, number][]> = {
  1: [[20, 26]],
  2: [[20, 15], [20, 37]],
  3: [[11, 12], [20, 26], [29, 40]],
  4: [[12, 15], [28, 15], [12, 37], [28, 37]],
  5: [[11, 12], [29, 12], [20, 26], [11, 40], [29, 40]],
  6: [[12, 11], [28, 11], [12, 26], [28, 26], [12, 41], [28, 41]],
  7: [[10, 10], [20, 10], [30, 10], [12, 27], [28, 27], [12, 42], [28, 42]],
  8: [[12, 9], [28, 9], [12, 20], [28, 20], [12, 32], [28, 32], [12, 43], [28, 43]],
  9: [[10, 11], [20, 11], [30, 11], [10, 26], [20, 26], [30, 26], [10, 41], [20, 41], [30, 41]],
};
const MOONS = ['M20 15A12 12 0 0 1 20 39A8 12 0 0 0 20 15Z', 'M20 15A12 12 0 0 1 20 39Z', 'M20 15A12 12 0 0 1 20 39A6 12 0 0 1 20 15Z', 'M20 15A12 12 0 0 1 20 39A12 12 0 0 1 20 15Z'];

/** A tile's picture in a 40 by 52 box. */
function picture(p: Brush, kind: string, rank: number): string {
  const c = p.c;
  const spots = MARKS[rank] ?? [];
  if (kind === 'pebbles') {
    const r = rank <= 2 ? 7 : rank <= 6 ? 5.4 : 4.5;
    return spots.map(([x, y], i) => { const s = i % 2 ? c.pebbles2 : c.pebbles; return disc(x, y, r, p.ball(s)) + disc(x, y, r * 0.5, '#ffffff') + disc(x, y, r * 0.26, s.dark); }).join('');
  }
  if (kind === 'reeds') {
    const h = rank <= 3 ? 13 : 10;
    return spots.map(([x, y], i) => { const s = i === 2 && rank > 2 ? c.stars : c.reeds; return rect(x - 2.8, y - h / 2, 5.6, h, 2.8, p.defs.linear([[0, s.light], [0.45, s.base], [1, s.dark]], { x2: 1, y2: 0 })) + stroke(`M${at(x - 2.8, y)}h5.6`, '#ffffff', 1.1); }).join('');
  }
  if (kind === 'stars') return words(20, 42, String(rank), 26, c.stars.base, { 'font-weight': 800 }) + shape('M20 4l2.4 5 5.500.700-4 3.800 1.100 5.500L20 16.300 15 19l1.100-5.500-4-3.800 5.500-.700z', p.ball(c.gold));
  if (kind === 'arrows') return disc(20, 27, 14.5, p.ball(c.arrows)) + ring(20, 27, 11.5, '#ffffff', 0.9, { opacity: 0.45 }) + stroke('M20 35V19M13.5 25l6.500-6.500 6.500 6.500', '#ffffff', 3.2, { transform: `rotate(${(rank - 1) * 90} 20 27)` });
  if (kind === 'gems') {
    const s = c[`gem${rank}`];
    return shape('M20 8L33 23 20 46 7 23z', p.across(s)) + shape('M20 8l-6 15h12z', s.light, { opacity: 0.8 }) + shape('M7 23h7l6 23z', s.dark, { opacity: 0.35 }) + stroke('M7 23h26M20 8l-6 15 6 23 6-23z', '#ffffff', 0.9, { opacity: 0.75 });
  }
  if (kind === 'blossoms') {
    const s = c[`blossom${rank}`];
    return [0, 72, 144, 216, 288].map((a) => oval(20, 18, 5.6, 8.6, p.ball(s), { transform: `rotate(${a} 20 28)` })).join('') + disc(20, 28, 4.2, p.ball(c.gold)) + words(34, 11, String(rank), 9, s.dark);
  }
  return disc(20, 28, 12.6, c.moon.dark) + shape(MOONS[rank - 1] ?? MOONS[3], p.defs.linear([[0, c.gold.light], [1, c.gold.base]]), { transform: 'translate(0 1)' }) + words(34, 11, String(rank), 9, c.moon.base);
}

export const mahjongSolitaire: PartsDesign<'mahjongSolitaire'> = {
  gameId: 'game_mahjong_solitaire_001',
  key: 'mahjongSolitaire',
  colors: {
    ground: { light: '#d9ead6', base: '#8fb89a', dark: '#3f6f58' },
    ink: '#0d2c21',
    bamboo: { light: '#6f9c80', base: '#4c7a62', dark: '#2f5e48' },
    tile: { light: '#fffef8', base: '#f4eedb', dark: '#cdbf96' },
    back: { light: '#52c49a', base: '#1c8262', dark: '#0c4a37' },
    pebbles: { light: '#4fd0c0', base: '#0f8a7c', dark: '#07493f' },
    pebbles2: { light: '#6fb0f5', base: '#1c6fb0', dark: '#0b3a63' },
    reeds: { light: '#57c878', base: '#1f8a4d', dark: '#0d5029' },
    stars: { light: '#f07060', base: '#c0392b', dark: '#7a1a10' },
    arrows: { light: '#5a7ad8', base: '#28469e', dark: '#13235c' },
    gem1: '#d3303f',
    gem2: '#1c9a55',
    gem3: '#2a6fe0',
    blossom1: '#e0508c',
    blossom2: '#ec7a2c',
    blossom3: '#8a55e0',
    blossom4: '#1296b4',
    moon: { light: '#4a5fae', base: '#2f3f86', dark: '#1b2558' },
    gold: { light: '#ffe08a', base: '#e8a918', dark: '#9a6a06' },
    highlight: '#ff9d00',
  },
  accents: ['back'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true },
  pattern: (p) =>
    ([[36, 26], [104, 15], [905, 28], [975, 16]] as const)
      .map(([x, w]) => {
        let d = '';
        for (let y = 40 + (x % 70); y < 1000; y += 150) d += `M${x - w / 2 - 2} ${y}h${w + 4}`;
        return rect(x - w / 2, 0, w, 1000, 0, p.defs.linear([[0, p.c.bamboo.light], [0.4, p.c.bamboo.base], [1, p.c.bamboo.dark]], { x2: 1, y2: 0 }), { opacity: 0.4 }) + stroke(d, p.c.bamboo.dark, 4, { opacity: 0.5 });
      })
      .join(''),
  parts: {
    tile: (p, w, h, o) => {
      const s = p.c.tile;
      const rx = p.r(w * 0.14);
      const deep = Number(o.depth ?? w * 0.12);
      const { shadow } = p.look;
      return (
        (shadow > 0 ? rect(deep * 1.9, deep * 1.9, w, h, rx, '#000000', { opacity: 0.2 * Math.min(1.6, shadow) }) : '') +
        rect(deep, deep, w, h, rx, p.across(p.c.back)) +
        rect(deep * 0.5, deep * 0.5, w, h, rx, s.dark) +
        rect(0, 0, w, h, rx, p.face(s)) +
        p.rim(0, 0, w, h, rx, 0.9, 1.2) +
        rect(0.5, 0.5, w - 1, h - 1, rx, 'none', { stroke: s.dark, 'stroke-width': 1 }) +
        put(w * 0.07, h * 0.07, picture(p, String(o.kind), Number(o.rank)), (w * 0.86) / 40) +
        (o.blocked ? rect(0, 0, w, h, rx, p.c.ground.dark, { opacity: 0.42 }) : '') +
        (o.ring ? rect(0.5, 0.5, w - 1, h - 1, rx, p.c.highlight.base, { 'fill-opacity': 0.14, stroke: p.c.highlight.base, 'stroke-width': Math.max(2.5, w * 0.08) }) : '')
      );
    },
  },
};
