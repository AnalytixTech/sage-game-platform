/** Games played on the points of a board, and Tsoro's holes in the ground. */
import { mix, PartOptions, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke, Texture } from '../brush';
import type { DrawPart, PartsDesign } from '../parts';
import { dice } from '../svg';

/** The points of a board, from the "x y;x y" its view sends. */
export const spots = (o: PartOptions): [number, number][] =>
  String(o.spots ?? '')
    .split(';')
    .filter(Boolean)
    .map((s) => s.split(' ').map(Number) as [number, number]);
const lines = (o: PartOptions) => String(o.lines ?? '');

/** A line cut into the board: a dark cut with a lit lower edge. */
const cut = (d: string, dark: string, light: string, width: number): string =>
  layer(stroke(d, light, width, { opacity: 0.55 }), { transform: `translate(0 ${width * 0.35})` }) + stroke(d, dark, width);

const block =
  (texture: Texture, o: { rx?: number; depth?: number; strength?: number; draw: (p: Brush, w: number, h: number, o: PartOptions) => string }): DrawPart =>
  (p, w, h, opts) =>
    p.slab(0, 0, w, h, p.r(o.rx ?? 16), p.c.board, { depth: o.depth ?? 7, texture, strength: o.strength }) + o.draw(p, w, h, opts);

const side = (p: Brush, o: PartOptions): Shades => (o.mine ? p.c.yours : p.c.theirs);

// ---------------------------------------------------------------- Tsoro Yematatu: scratched sandstone
export const tsoroYematatu: PartsDesign<'tsoroYematatu'> = {
  gameId: 'game_tsoro_yematatu_001',
  key: 'tsoroYematatu',
  colors: {
    ground: { light: '#7a9da3', base: '#4a6c73', dark: '#243a40' },
    ink: '#ffffff',
    board: { light: '#f3dfb5', base: '#ddbd86', dark: '#b98f56' },
    line: { light: '#fff4d6', base: '#80562a', dark: '#5c3a18' },
    yours: { light: '#ffffff', base: '#e9e4d8', dark: '#9d9686' },
    theirs: { light: '#7d8b93', base: '#36434b', dark: '#141b20' },
    highlight: '#ffcf5a',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, holes: true },
  parts: {
    board: (p, w, h, o) => {
      // A slab broken from the rock, a little uneven at the edges.
      const k = p.r(26);
      const edge = `M${at(k * 0.8, 3)}Q${at(w * 0.5, -5, w - k, 2)}Q${at(w - 1, 4, w - 2, k)}L${at(w, h * 0.55, w - 3, h - k)}Q${at(w - 6, h - 2, w - k, h)}L${at(w * 0.5, h - 4, k, h - 1)}Q${at(3, h - 3, 2, h - k)}L${at(-2, h * 0.5, 3, k)}Q${at(4, 5, k * 0.8, 3)}z`;
      return (
        p.under(4, 4, w - 8, h - 8, k, 14, 8) +
        layer(shape(edge, mix(p.c.board.dark, '#000000', 0.35)), { transform: 'translate(0 9)' }) +
        shape(edge, p.lit(p.c.board)) +
        p.grain('sand', 4, 4, w - 8, h - 8, k * 0.8, p.c.board) +
        cut(lines(o), p.c.line.base, p.c.line.light, Math.max(4, w * 0.016)) +
        (p.on('holes') ? spots(o).map(([x, y]) => disc(x, y, w * 0.036, p.c.line.base) + disc(x, y + 1.5, w * 0.03, p.c.line.dark)).join('') : '')
      );
    },
    piece: (p, w, h, o) => {
      const s = side(p, o);
      const r = w * 0.47;
      return p.shadow(w / 2 + 3, h * 0.66, r, r * 0.72, 0.6) + oval(w / 2, h / 2 + r * 0.14, r, r * 0.86, mix(s.dark, '#000000', 0.25)) + oval(w / 2, h / 2, r, r * 0.86, p.ball(s)) + p.glint(w * 0.36, h * 0.33, r * 0.3, r * 0.15, o.mine ? 0.8 : 0.5);
    },
  },
};

// ---------------------------------------------------------------- Dara: indigo cloth, sand tray, sticks and stones
const ADIRE = (() => {
  let rings = '';
  let marks = '';
  for (let y = 0; y < 1000; y += 100)
    for (let x = 0; x < 1000; x += 100) {
      for (const r of [38, 25, 11]) rings += `M${x + 50 - r} ${y + 50}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
      marks += `M${x} ${y}l13 13M${x + 100} ${y}l-13 13M${x} ${y + 100}l13 -13M${x + 100} ${y + 100}l-13 -13`;
    }
  return rings + marks;
})();

export const dara: PartsDesign<'dara'> = {
  gameId: 'game_dara_001',
  key: 'dara',
  colors: {
    ground: { light: '#2a3f94', base: '#1a2c70', dark: '#0d1845' },
    ink: '#ffffff',
    cloth: '#9fb4f0',
    frame: { light: '#a56c38', base: '#8a5628', dark: '#5b3617' },
    board: { light: '#f2d9a4', base: '#dcb876', dark: '#b98c49' },
    hole: { light: '#e3bf80', base: '#c89d5a', dark: '#a87b3c' },
    yours: { light: '#c98a4e', base: '#9a5f2e', dark: '#5c3213' },
    theirs: { light: '#e6eced', base: '#8a979c', dark: '#3f4a50' },
    highlight: '#ffd27a',
  },
  accents: ['highlight'],
  boards: ['frame'],
  show: { ground: true, pattern: true, grain: true, gloss: true, frame: true },
  pattern: (p) => stroke(ADIRE, p.c.cloth.base, 2.6, { opacity: 0.32 }),
  parts: {
    board: (p, w, h, o) => {
      const f = p.on('frame') ? Math.max(5, w * 0.018) : 0;
      return (
        p.slab(0, 0, w, h, p.r(22), p.c.frame, { depth: 7, texture: 'wood', seed: 4 }) +
        rect(f, f, w - f * 2, h - f * 2, p.r(14), p.lit(p.c.board)) +
        p.grain('sand', f, f, w - f * 2, h - f * 2, p.r(14), p.c.board) +
        rect(f, f, w - f * 2, h - f * 2, p.r(14), p.fade([[0, '#000000', 0.32], [0.05, '#000000', 0], [1, '#000000', 0]])) +
        spots(o).map(([x, y]) => disc(x, y + 2, Number(o.cell) * 0.36, p.c.hole.light, { opacity: 0.8 }) + disc(x, y, Number(o.cell) * 0.34, p.hollow(p.c.hole))).join('')
      );
    },
    piece: (p, w, h, o) => {
      if (!o.mine) return p.puck(w / 2, h * 0.47, w * 0.44, p.c.theirs, { depth: w * 0.07, glint: 0.7 });
      const s = p.c.yours;
      const [l, t] = [w * 1.06, w * 0.27];
      const stick = rect(-l / 2, -t / 2, l, t, t / 2, p.down(s)) + rect(-l / 2, -t / 2, l * 0.16, t, t * 0.4, mix(s.light, '#ffffff', 0.55)) + stroke(`M${at(-l * 0.22, -t * 0.12)}h${l * 0.5}M${at(-l * 0.14, t * 0.16)}h${l * 0.42}`, s.dark, 1.2, { opacity: 0.55 }) + p.glint(0, -t * 0.3, l * 0.34, t * 0.09, 0.45, 0);
      return put(w / 2 + 2, h * 0.6, p.shadow(0, 0, l * 0.47, t * 0.6, 0.6), 1, -38) + put(w / 2, h / 2, stick, 1, -38);
    },
  },
};

// ---------------------------------------------------------------- Morabaraba: cowhide and cattle
const PATCHES: [number, number, number][] = [[0.16, 0.13, 0.13], [0.85, 0.2, 0.12], [0.12, 0.8, 0.12], [0.86, 0.84, 0.13], [0.5, 0.03, 0.08], [0.02, 0.5, 0.08], [0.99, 0.55, 0.07], [0.48, 0.98, 0.09]];
const GRASS = (() => {
  const roll = dice(8);
  let d = '';
  for (let i = 0; i < 420; i++) d += `M${at(roll() * 1000, roll() * 1000)}q${at(-3 + roll() * 6, -10, -6 + roll() * 12, -14 - roll() * 14)}`;
  return d;
})();

export const morabaraba: PartsDesign<'morabaraba'> = {
  gameId: 'game_morabaraba_001',
  key: 'morabaraba',
  colors: {
    ground: { light: '#7f9548', base: '#4d6327', dark: '#2c3e14' },
    ink: '#fffbe9',
    grass: '#c0d17c',
    board: { light: '#fbf4e8', base: '#efe2cb', dark: '#cdb894' },
    patch: '#5d3a22',
    line: { light: '#ffffff', base: '#2b1609', dark: '#1a0c04' },
    yours: { light: '#d98a50', base: '#a2531f', dark: '#4d1f07' },
    theirs: { light: '#5b5550', base: '#25211e', dark: '#0a0807' },
    horn: '#f6ecd6',
    highlight: '#ffd54a',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, pattern: true, grain: true, gloss: true, patches: true },
  pattern: (p) => stroke(GRASS, p.c.grass.base, 2.4, { opacity: 0.28 }),
  parts: {
    board: (p, w, h, o) => {
      const k = p.r(w * 0.11);
      const hide = `M${at(k, 6)}Q${at(w * 0.28, -7, w * 0.42, 7)}T${at(w * 0.7, 3)}Q${at(w * 0.92, -9, w - 6, k * 0.7)}Q${at(w + 7, h * 0.2, w - 5, h * 0.38)}T${at(w - 5, h * 0.72)}Q${at(w + 9, h * 0.93, w - k * 0.8, h - 5)}Q${at(w * 0.7, h + 7, w * 0.55, h - 6)}T${at(w * 0.27, h - 5)}Q${at(w * 0.06, h + 9, 5, h - k * 0.8)}Q${at(-8, h * 0.75, 6, h * 0.6)}T${at(5, h * 0.3)}Q${at(-9, h * 0.06, k, 6)}z`;
      const roll = dice(6);
      const patch = PATCHES.map(([x, y, r]) => {
        let d = '';
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const reach = r * w * (0.7 + roll() * 0.5);
          d += `${i ? 'L' : 'M'}${at(x * w + Math.cos(a) * reach, y * h + Math.sin(a) * reach * 0.9)}`;
        }
        return stroke(`${d}z`, p.c.patch.base, w * 0.035, { fill: p.c.patch.base, opacity: 0.86 });
      }).join('');
      const clip = p.defs.clipRect(3, 3, w - 6, h - 6, k * 0.6);
      return (
        p.under(2, 2, w - 4, h - 4, k, 10, 6) +
        shape(hide, p.lit(p.c.board)) +
        (p.on('patches') ? layer(patch, { 'clip-path': clip }) : '') +
        p.grain('paper', 3, 3, w - 6, h - 6, k, p.c.patch, 0.8) +
        stroke(lines(o), p.c.line.light, Math.max(6, w * 0.024), { opacity: 0.85 }) +
        stroke(lines(o), p.c.line.base, Math.max(3, w * 0.011)) +
        spots(o).map(([x, y]) => disc(x, y, w * 0.026, p.c.line.light, { opacity: 0.85 }) + disc(x, y, w * 0.018, p.c.line.dark)).join('')
      );
    },
    piece: (p, w, h, o) => {
      const s = side(p, o);
      const horn = p.c.horn.base;
      const cow =
        p.shadow(2, 10, 19, 13, 0.6) +
        shape('M-14 -9q-12 -4 -9 -17 5 9 15 9zM14 -9q12 -4 9 -17 -5 9 -15 9z', horn) +
        shape('M-15 -10q15 -9 30 0 3 12 -6 20 -1 9 -9 9t-9 -9q-9 -8 -6 -20z', p.ball(s)) +
        oval(0, 13, 7, 4.5, mix(horn, '#e08a72', 0.45)) +
        disc(-3, 13, 1.3, s.dark) + disc(3, 13, 1.3, s.dark) + disc(-6, -1, 2, '#ffffff') + disc(6, -1, 2, '#ffffff') +
        p.glint(-3, -9, 6, 2.2, 0.4, -8);
      return put(w / 2, h * 0.53, cow, w / 42);
    },
  },
};

// ---------------------------------------------------------------- Fanorona: rosewood, brass inlay, marble and onyx
export const fanorona: PartsDesign<'fanorona'> = {
  gameId: 'game_fanorona_001',
  key: 'fanorona',
  colors: {
    ground: { light: '#2f6f69', base: '#17433f', dark: '#08211f' },
    ink: '#fff6df',
    board: { light: '#7d2b22', base: '#54150f', dark: '#380b08' },
    inlay: { light: '#ffe9a8', base: '#e2b04e', dark: '#8a5a12' },
    yours: { light: '#ffffff', base: '#e4e6ea', dark: '#8f96a3' },
    theirs: { light: '#6a6f7c', base: '#1c1e26', dark: '#030306' },
    highlight: '#ffd77a',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, border: true, veins: true },
  parts: {
    board: block('wood', {
      rx: 20,
      draw: (p, w, h, o) =>
        (p.on('border') ? rect(6, 6, w - 12, h - 12, p.r(15), 'none', { stroke: p.across(p.c.inlay), 'stroke-width': 2.4 }) : '') + layer(stroke(lines(o), '#000000', 3.6, { opacity: 0.55 }), { transform: 'translate(0 1.4)' }) + stroke(lines(o), p.c.inlay.base, 2.2),
    }),
    piece: (p, w, h, o) => {
      const s = side(p, o);
      const r = w * 0.46;
      const veins = p.on('veins') ? put(w / 2, h * 0.47, stroke('M-12 6q10 -8 22 -4M-6 -12q8 4 16 0', o.mine ? s.dark : mix(s.light, '#ffffff', 0.15), 1.2, { opacity: 0.6 }), r / 20) : '';
      return p.puck(w / 2, h * 0.47, r, s, { depth: w * 0.05, glint: 0 }) + veins + p.glint(w * 0.35, h * 0.27, r * 0.3, r * 0.18, o.mine ? 0.9 : 0.45);
    },
  },
};

// ---------------------------------------------------------------- Nine Men's Morris: engraved slate, pewter and copper
export const nineMensMorris: PartsDesign<'nineMensMorris'> = {
  gameId: 'game_nine_mens_morris_001',
  key: 'nineMensMorris',
  colors: {
    ground: { light: '#5a4636', base: '#33251a', dark: '#120c08' },
    ink: '#fbeccd',
    board: { light: '#66727e', base: '#3f4954', dark: '#252c34' },
    inlay: { light: '#ffe6a0', base: '#d9a640', dark: '#8a5f18' },
    yours: { light: '#ffd3ac', base: '#c8713a', dark: '#5e2a0e' },
    theirs: { light: '#ffffff', base: '#aab4bf', dark: '#4b5560' },
    highlight: '#ffb066',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, border: true, rings: true },
  parts: {
    board: block('stone', {
      rx: 10,
      depth: 10,
      draw: (p, w, h, o) => {
        const border = p.on('border') ? rect(5, 5, w - 10, h - 10, p.r(6), 'none', { stroke: p.c.inlay.base, 'stroke-width': 1.2, opacity: 0.6 }) : '';
        return layer(stroke(lines(o), '#000000', 5.5, { opacity: 0.7 }), { transform: 'translate(0 -1.4)' }) + stroke(lines(o), p.c.inlay.base, 3.2) + layer(stroke(lines(o), p.c.inlay.light, 0.9, { opacity: 0.7 }), { transform: 'translate(0 -0.6)' }) + spots(o).map(([x, y]) => disc(x, y, w * 0.02, p.c.inlay.base) + disc(x, y, w * 0.011, p.c.board.dark)).join('') + border;
      },
    }),
    piece: (p, w, h, o) => {
      const r = w * 0.45;
      const [x, y] = [w / 2, h * 0.47];
      return p.puck(x, y, r, side(p, o), { depth: w * 0.09, glint: 0.75 }) + (p.on('rings') ? ring(x, y, r * 0.66, '#ffffff', 1.3, { opacity: 0.5 }) + disc(x, y, r * 0.25, '#000000', { opacity: 0.25 }) : '');
    },
  },
};

// ---------------------------------------------------------------- Tsoro: holes scooped in red earth, river pebbles
const SPOTS: [number, number][] = [[0, 0], [-0.2, 0.1], [0.2, -0.06], [0.02, -0.22], [-0.04, 0.24], [0.24, 0.17], [-0.26, -0.12], [0.16, 0.3], [-0.2, 0.3], [0.2, -0.27], [-0.17, -0.3], [0.34, 0.02]];

export const tsoro: PartsDesign<'tsoro'> = {
  gameId: 'game_tsoro_001',
  key: 'tsoro',
  colors: {
    ground: { light: '#a04a2a', base: '#702d17', dark: '#3a150a' },
    ink: '#fff1e6',
    board: { light: '#c4633a', base: '#a04524', dark: '#6b2812' },
    hole: { light: '#8a3c1f', base: '#5e2210', dark: '#3d1408' },
    yours: { light: '#f8f3ea', base: '#cfc4b2', dark: '#6b6156' },
    theirs: { light: '#d8dde0', base: '#8d979c', dark: '#465056' },
    highlight: '#ffc98a',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, line: true },
  parts: {
    board: (p, w, h) =>
      p.slab(0, 0, w, h, p.r(26), p.c.board, { depth: 6, texture: 'sand', strength: 1.2, fill: p.lit(p.c.board), rim: 0 }) + (p.on('line') ? stroke(`M${at(14, h / 2)}Q${at(w / 2, h / 2 - 5, w - 14, h / 2)}`, mix(p.c.board.light, '#ffffff', 0.35), 2.4, { opacity: 0.6 }) : ''),
    hole: (p, w, h) => oval(w / 2, h / 2 + 3, w * 0.49, h * 0.48, mix(p.c.board.light, '#ffffff', 0.2), { opacity: 0.65 }) + oval(w / 2, h / 2, w * 0.49, h * 0.47, p.hollow(p.c.hole)),
    pebbles: (p, w, h, o) => {
      const s = side(p, o);
      const n = Math.min(SPOTS.length, Number(o.n));
      const size = w * (n > 7 ? 0.115 : n > 4 ? 0.135 : 0.155);
      const turn = dice(Number(o.seed) + 3);
      return SPOTS.slice(0, n)
        .map(([x, y]) => {
          const [cx, cy] = [w / 2 + x * w * 0.86, h * 0.42 + y * h * 0.78];
          return oval(cx + 1, cy + size * 0.5, size, size * 0.62, '#000000', { opacity: 0.4 * Math.min(1, p.look.shadow) }) + put(cx, cy, oval(0, 0, size, size * 0.82, p.ball(s)) + p.glint(-size * 0.3, -size * 0.35, size * 0.32, size * 0.18, 0.7), 1, turn() * 60 - 30);
        })
        .join('');
    },
  },
};
