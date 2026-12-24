/** Chess, Xiangqi, Chinese Checkers, Fleet Hunt, Code Breaker and Peg Solitaire. */
import { mix, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke, words } from '../brush';
import type { PartsDesign } from '../parts';
import { spots } from './points';

// ---------------------------------------------------------------- Chess: marble hall
/** Pawn, knight, bishop, rook, queen, king: 1 to 6, standing on 16 with their centre at 0. */
const MEN = [
  '',
  'M-9 16h18l-2 -5c-4 -2 -5 -7 -4 -12h3v-3h-3a6.5 6.5 0 1 0 -6 0h-3v3h3c1 5 0 10 -4 12z',
  'M-10 16h20c0 -12 -1 -24 -12 -31l-1 -4 -4 5c-5 3 -7 8 -9 13l3 4 4 -1c3 0 4 -1 6 -3 1 7 -6 9 -7 17z',
  'M-10 16h20l-2 -5c-5 -2 -6 -6 -5 -11h3v-3h-2c5 -5 1 -12 -4 -16 -5 4 -9 11 -4 16h-2v3h3c1 5 0 9 -5 11z',
  'M-11 16h22l-2 -6h-3l-1 -14h4v-10h-3.5v4h-3v-4h-5v4h-3v-4h-3.5v10h4l-1 14h-3z',
  'M-11 16h22l-2 -6c-4 -2 -5 -6 -4 -10h3v-3h-2l5 -12 -6 5 -5 -8 -5 8 -6 -5 5 12h-2v3h3c1 4 0 8 -4 10z',
  'M-11 16h22l-2 -6c-4 -2 -5 -6 -4 -10h3v-3h-2l4 -9h-8v-4h3v-3h-3v-3h-4v3h-3v3h3v4h-8l4 9h-2v3h3c1 4 0 8 -4 10z',
];

export const chess: PartsDesign<'chess'> = {
  gameId: 'game_chess_001',
  key: 'chess',
  colors: {
    ground: { light: '#6d665c', base: '#3a352f', dark: '#15130f' },
    ink: '#fbf5e8',
    frame: { light: '#caa45c', base: '#94702f', dark: '#4c340f' },
    lightSquare: '#f1ede4',
    darkSquare: '#5e6e68',
    vein: '#73737f',
    white: { light: '#ffffff', base: '#e5dfd2', dark: '#a69b85' },
    black: { light: '#6f7480', base: '#23262e', dark: '#08090c' },
    highlight: '#ffd54a',
  },
  accents: ['highlight'],
  boards: ['frame'],
  show: { ground: true, grain: true, gloss: true, frame: true, outline: true },
  parts: {
    board: (p, w, h) => {
      const f = p.on('frame') ? 9 : 0;
      const q = w / 8;
      let dark = '';
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) dark += `M${at(c * q, r * q)}h${at(q)}v${at(q)}h${at(-q)}z`;
      const veins: Shades = { light: p.c.vein.light, base: p.c.vein.base, dark: p.c.vein.base };
      return (
        (f ? p.slab(-f, -f, w + f * 2, h + f * 2, p.r(8), p.c.frame, { depth: 6, texture: 'brushed', strength: 0.4 }) + rect(-1.5, -1.5, w + 3, h + 3, 1, mix(p.c.frame.dark, '#000000', 0.5)) : '') +
        rect(0, 0, w, h, 0, p.c.lightSquare.base) +
        shape(dark, p.c.darkSquare.base) +
        p.grain('marble', 0, 0, w, h, 0, veins, 1, 9) +
        (p.on('gloss') && p.look.shine > 0 ? shape(`M0 0h${w}L0 ${h}z`, '#ffffff', { opacity: Math.min(0.3, 0.07 * p.look.shine) }) : '')
      );
    },
    piece: (p, w, h, o) => {
      const s = o.white ? p.c.white : p.c.black;
      const man = p.shadow(3, 15, 13, 5, 0.6) + oval(0, 15.5, 12, 4.4, mix(s.dark, '#000000', o.white ? 0.1 : 0.4)) + shape(MEN[Number(o.kind)] ?? '', p.defs.linear([[0, s.light], [0.45, s.base], [1, s.dark]], { x2: 1, y2: 0 }), p.on('outline') ? { stroke: o.white ? mix(s.dark, '#000000', 0.45) : mix(s.light, '#ffffff', 0.2), 'stroke-width': 0.9, 'stroke-linejoin': 'round' } : {});
      return put(w / 2, h * 0.5 + w * 0.02, man, w / 40);
    },
  },
};

// ---------------------------------------------------------------- Xiangqi: silk scroll
const CLOUDS = (() => {
  let d = '';
  for (let y = 20, r = 0; y < 1000; y += 56, r++) for (let x = r % 2 ? 26 : -26; x < 1010; x += 104) d += `M${x} ${y}q26 -30 52 0 -26 30 -52 0`;
  return d;
})();

export const xiangqi: PartsDesign<'xiangqi'> = {
  gameId: 'game_xiangqi_001',
  key: 'xiangqi',
  colors: {
    ground: { light: '#9e2b22', base: '#7c1c16', dark: '#4a0c08' },
    ink: '#fff0cf',
    cloud: '#e7a54f',
    board: { light: '#f7ebcd', base: '#e8cf9f', dark: '#b89a63' },
    rod: { light: '#8a4a22', base: '#5b2c12', dark: '#351606' },
    line: '#6b3b18',
    river: '#4e7f8d',
    piece: { light: '#f7dba6', base: '#d9a761', dark: '#9a6a30' },
    red: '#b3201a',
    black: '#1d2522',
    highlight: '#ffc46b',
  },
  accents: ['highlight'],
  boards: ['rod'],
  show: { ground: true, pattern: true, grain: true, gloss: true, rods: true, river: true },
  pattern: (p) => stroke(CLOUDS, p.c.cloud.base, 2.6, { opacity: 0.26 }),
  parts: {
    board: (p, w, h) => {
      const cell = w / 9;
      const a = (i: number) => cell * (i + 0.5);
      let d = '';
      for (let r = 0; r < 10; r++) d += `M${at(a(0), a(r))}H${at(a(8))}`;
      for (let c = 0; c < 9; c++) d += c === 0 || c === 8 ? `M${at(a(c), a(0))}V${at(a(9))}` : `M${at(a(c), a(0))}V${at(a(4))}M${at(a(c), a(5))}V${at(a(9))}`;
      for (const t of [0, 7]) d += `M${at(a(3), a(t))}L${at(a(5), a(t + 2))}M${at(a(5), a(t))}L${at(a(3), a(t + 2))}`;
      let waves = '';
      for (let i = 0; i < 4; i++) for (const y of [-0.13, 0.13]) waves += `M${at(a(0.2 + i * 2), a(4.5 + y))}q${at(cell * 0.25, -cell * 0.18, cell * 0.5, 0)}t${at(cell * 0.5, 0)} ${at(cell * 0.5, 0)}`;
      const rod = (y: number) => rect(-6, y, w + 12, 11, p.r(5.5), p.down(p.c.rod)) + rect(-11, y - 2.5, 8, 16, p.r(3), p.c.highlight.base) + rect(w + 3, y - 2.5, 8, 16, p.r(3), p.c.highlight.base);
      return p.slab(0, 0, w, h, 2, p.c.board, { depth: 0, texture: 'paper', rim: 0, fill: p.face(p.c.board) }) + stroke(d, p.c.line.base, 1.5) + (p.on('river') ? stroke(waves, p.c.river.base, 2, { opacity: 0.65 }) : '') + (p.on('rods') ? rod(-9) + rod(h - 2) : '');
    },
    piece: (p, w, h, o) => {
      const s = p.c.piece;
      const ink = o.red ? p.c.red.base : p.c.black.base;
      const r = w * 0.47;
      return p.puck(w / 2, h / 2 - w * 0.02, r, s, { depth: w * 0.08, glint: 0.35 }) + ring(w / 2, h / 2 - w * 0.02, r * 0.78, ink, Math.max(1, w * 0.045)) + words(w / 2, h / 2 + w * 0.17, String(o.face ?? ''), w * 0.52, ink, { 'font-family': "'Noto Serif SC','Songti SC','SimSun',serif" });
    },
  },
};

// ---------------------------------------------------------------- Chinese Checkers: lacquer star, glass marbles
export const chineseCheckers: PartsDesign<'chineseCheckers'> = {
  gameId: 'game_chinese_checkers_001',
  key: 'chineseCheckers',
  colors: {
    ground: { light: '#0f3b4c', base: '#07222e', dark: '#020b10' },
    ink: '#fff3df',
    board: { light: '#a3182a', base: '#6d0a1a', dark: '#33030b' },
    inlay: { light: '#ffe9a8', base: '#d9a640', dark: '#8a5f18' },
    hole: { light: '#a3283a', base: '#5c0a17', dark: '#2b0208' },
    yours: { light: '#ffb876', base: '#e0621a', dark: '#7a2a00' },
    theirs: { light: '#8af0ac', base: '#159a50', dark: '#034a22' },
    highlight: '#ffd27a',
  },
  accents: ['yours', 'highlight'],
  boards: ['board'],
  show: { ground: true, gloss: true, inlay: true, goal: true },
  parts: {
    board: (p, w, h, o) => {
      const unit = w / 14;
      const v = (q: number, r: number, grow: number): string => {
        const [x, y] = [(q + r / 2 + 7) * unit, ((r + 8) * (Math.sqrt(3) / 2) + 1) * unit];
        return at(w / 2 + (x - w / 2) * grow, h / 2 + (y - h / 2) * grow);
      };
      const tri = (g: number) => `M${v(8, -4, g)}L${v(-4, 8, g)}L${v(-4, -4, g)}zM${v(-8, 4, g)}L${v(4, -8, g)}L${v(4, 4, g)}z`;
      const star = (fill: string, width: number, more = {}) => shape(tri(1), fill, { stroke: fill, 'stroke-width': width, 'stroke-linejoin': 'round', ...more });
      const goal = p.on('goal') ? shape(`M${v(1, -5, 1.03)}L${v(4, -5, 1.03)}L${v(4, -8, 1.03)}z`, p.c.yours.base, { opacity: 0.28, stroke: p.c.yours.base, 'stroke-width': unit * 0.8, 'stroke-linejoin': 'round' }) : '';
      const fill = p.defs.radial([[0, p.c.board.light], [1, p.c.board.base]], { cx: 0.45, cy: 0.35, r: 0.8 });
      return (
        layer(star('#000000', unit * 1.25, { opacity: 0.35 * Math.min(1.6, p.look.shadow) }), { transform: 'translate(0 12)' }) +
        layer(star(p.c.board.dark, unit * 1.25), { transform: 'translate(0 6)' }) +
        (p.on('inlay') ? star(p.c.inlay.base, unit * 1.25) + star(p.c.board.base, unit * 1.25 - 4) : '') +
        star(p.c.board.base, unit * 1.25 - 4) +
        shape(tri(1), fill) +
        goal +
        spots(o).map(([x, y]) => disc(x, y + 1.3, unit * 0.34, mix(p.c.board.light, '#ffffff', 0.3), { opacity: 0.6 }) + disc(x, y, unit * 0.33, p.hollow(p.c.hole))).join('')
      );
    },
    piece: (p, w, h, o) => {
      const s = o.mine ? p.c.yours : p.c.theirs;
      const r = w * 0.48;
      return p.shadow(w * 0.56, h * 0.72, r * 0.9, r * 0.6, 0.55) + disc(w / 2, h * 0.47, r, p.defs.radial([[0, mix(s.light, '#ffffff', 0.7)], [0.35, s.light], [0.72, s.base], [1, s.dark]], { cx: 0.36, cy: 0.28, r: 0.85 })) + (p.on('gloss') && p.look.shine > 0 ? stroke(`M${at(w * 0.3, h * 0.64)}q${at(w * 0.24, -h * 0.05, w * 0.46, -h * 0.2)}`, '#ffffff', w * 0.08, { opacity: 0.3 * Math.min(1.5, p.look.shine) }) : '') + p.glint(w * 0.34, h * 0.27, r * 0.33, r * 0.22, 0.95);
    },
  },
};

// ---------------------------------------------------------------- Fleet Hunt: sea chart at night
export const fleetHunt: PartsDesign<'fleetHunt'> = {
  gameId: 'game_fleet_hunt_001',
  key: 'fleetHunt',
  colors: {
    ground: { light: '#0f3550', base: '#071e30', dark: '#020b13' },
    ink: '#eafaff',
    frame: { light: '#f3d489', base: '#a87424', dark: '#5f3d0d' },
    board: { light: '#1d6f8f', base: '#0c3d58', dark: '#041a2a' },
    chart: '#9fdcec',
    ship: { light: '#dfe6ea', base: '#8b98a1', dark: '#4b5760' },
    fire: { light: '#fff3a0', base: '#ff8a1f', dark: '#c02a08' },
    miss: '#d6f4fb',
    highlight: '#ffd24a',
  },
  accents: ['highlight'],
  boards: ['frame'],
  show: { ground: true, grain: true, gloss: true, frame: true, compass: true, grid: true },
  parts: {
    board: (p, w, h) => {
      const f = p.on('frame') ? Math.min(7, w * 0.022) : 0;
      const [cx, cy, k] = [w / 2, h / 2, w / 350];
      let grid = '';
      for (let i = 1; i < 10; i++) grid += `M${at(2 + ((w - 4) / 10) * i, 0)}V${h}M0 ${at(2 + ((h - 4) / 10) * i)}H${w}`;
      return (
        (f ? p.slab(-f, -f, w + f * 2, h + f * 2, p.r(14), p.c.frame, { depth: 5, rim: 0.7 }) : '') +
        rect(0, 0, w, h, p.r(8), p.lit(p.c.board)) +
        p.grain('plank', 0, 0, w, h, p.r(8), { light: p.c.chart.light, base: p.c.chart.base, dark: p.c.chart.base }, 0.45, 9) +
        (p.on('compass') ? layer(ring(cx, cy, 120 * k, p.c.chart.base, 1) + ring(cx, cy, 70 * k, p.c.chart.base, 1), { opacity: 0.4 }) + put(cx, cy, shape('M0 -130L8 0 0 130 -8 0zM-130 0L0 -8 130 0 0 8z', p.c.chart.base, { opacity: 0.18 }), k) : '') +
        (p.on('grid') ? stroke(grid, p.c.chart.base, 1, { opacity: 0.32 }) : '')
      );
    },
    ship: (p, w, h, o) => {
      const s = o.sunk ? { light: mix(p.c.ship.light, '#141a20', 0.6), base: mix(p.c.ship.base, '#141a20', 0.6), dark: mix(p.c.ship.dark, '#141a20', 0.6) } : p.c.ship;
      const [l, t] = o.down ? [h, w] : [w, h];
      const [x0, x1, y0, y1] = [-l / 2 + 2, l / 2 - 2, -t * 0.3, t * 0.3];
      const hull = `M${at(x0 + t * 0.12, y0)}H${at(x1 - t * 0.5)}Q${at(x1 - t * 0.1, y0 + t * 0.05, x1, 0)}Q${at(x1 - t * 0.1, y1 - t * 0.05, x1 - t * 0.5, y1)}H${at(x0 + t * 0.12)}Q${at(x0 - t * 0.04, 0, x0 + t * 0.12, y0)}z`;
      const n = Math.max(1, Math.round(l / t) - 1);
      let deck = rect(-t * 0.35, -t * 0.17, t * 0.7, t * 0.34, t * 0.08, mix(s.light, '#ffffff', 0.25)) + rect(-t * 0.12, -t * 0.09, t * 0.3, t * 0.18, t * 0.05, s.dark);
      for (let i = 0; i < n; i++) {
        const x = x0 + t * 0.42 + (i * (l - t)) / Math.max(1, n);
        if (Math.abs(x) > t * 0.45) deck += disc(x, 0, t * 0.12, s.dark) + stroke(`M${at(x, 0)}h${at(t * 0.26)}`, s.dark, t * 0.07);
      }
      return put(w / 2, h / 2, layer(shape(hull, '#000000', { opacity: 0.4 * Math.min(1, p.look.shadow) }), { transform: 'translate(1.5 3)' }) + shape(hull, p.down(s)) + stroke(`M${at(x0 + t * 0.2, y0 + t * 0.06)}H${at(x1 - t * 0.55)}`, '#ffffff', 1, { opacity: 0.5 * Math.min(1, p.look.shine) }) + deck, 1, o.down ? 90 : 0);
    },
    miss: (p, w) => ring(w / 2, w / 2, w * 0.3, p.c.miss.base, w * 0.055, { opacity: 0.85 }) + ring(w / 2, w / 2, w * 0.15, p.c.miss.base, w * 0.045, { opacity: 0.7 }),
    hit: (p, w, h, o) => {
      const s = p.c.fire;
      return disc(w / 2, w / 2, w * 0.46, s.base, { opacity: 0.32 }) + put(w / 2, w * 0.52, shape('M0 -20q12 10 12 20a12 12 0 0 1 -24 0q0 -6 5 -10 1 5 4 5 1 -8 3 -15z', p.defs.radial([[0, s.light], [0.5, s.base], [1, s.dark]], { cx: 0.5, cy: 0.65, r: 0.6 })) + (o.sunk ? stroke('M-9 -7L9 11M9 -7L-9 11', '#ffffff', 3.2, { opacity: 0.9 }) : ''), w / 42);
    },
    aim: (p, w) => ring(w / 2, w / 2, w * 0.3, p.c.highlight.base, w * 0.07) + stroke(`M${at(w / 2, w * 0.06)}v${at(w * 0.24)}M${at(w / 2, w * 0.7)}v${at(w * 0.24)}M${at(w * 0.06, w / 2)}h${at(w * 0.24)}M${at(w * 0.7, w / 2)}h${at(w * 0.24)}`, p.c.highlight.base, w * 0.07),
  },
};

// ---------------------------------------------------------------- Code Breaker: the gem vault
const OCT = (r: number) => `M${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => at(r * Math.cos((Math.PI / 180) * (45 * i + 22.5)), r * Math.sin((Math.PI / 180) * (45 * i + 22.5)))).join('L')}z`;
const FACETS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const [c, s] = [Math.cos((Math.PI / 180) * (45 * i + 22.5)), Math.sin((Math.PI / 180) * (45 * i + 22.5))]; return `M${at(9.5 * c, 9.5 * s)}L${at(16 * c, 16 * s)}`; }).join('');

export const codeBreaker: PartsDesign<'codeBreaker'> = {
  gameId: 'game_code_breaker_001',
  key: 'codeBreaker',
  colors: {
    ground: { light: '#3d4652', base: '#20262e', dark: '#0b0e12' },
    ink: '#f0f4f8',
    board: { light: '#8b96a5', base: '#5b6573', dark: '#39414d' },
    slot: { light: '#2b323c', base: '#1c2129', dark: '#0c0f13' },
    gem1: { light: '#ffc1c1', base: '#ee2f45', dark: '#7d0718' },
    gem2: { light: '#fff6c1', base: '#f6bd17', dark: '#8a5a00' },
    gem3: { light: '#c4ffd6', base: '#18b45c', dark: '#05522a' },
    gem4: { light: '#c1dcff', base: '#2a72ee', dark: '#0a2c78' },
    gem5: { light: '#ecc9ff', base: '#a03fe0', dark: '#470d72' },
    gem6: { light: '#ffdcc1', base: '#f57a22', dark: '#833405' },
    gem7: { light: '#fbf3dc', base: '#d8c08a', dark: '#7d6530' },
    gem8: { light: '#8fa0cf', base: '#3b4878', dark: '#141b38' },
    exact: '#ffffff',
    near: '#ffb02e',
    highlight: '#ffcf6b',
  },
  accents: ['near', 'highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, bolts: true, facets: true },
  parts: {
    board: (p, w, h) => {
      const bolt = (x: number, y: number) => disc(x, y, 4, p.c.board.dark) + stroke(`M${x - 2.4} ${y}h4.8`, mix(p.c.board.light, '#ffffff', 0.4), 1.1);
      return p.slab(0, 0, w, h, p.r(16), p.c.board, { depth: 6, texture: 'brushed' }) + (p.on('bolts') ? bolt(7, 7) + bolt(w - 7, 7) + bolt(7, h - 7) + bolt(w - 7, h - 7) : '');
    },
    row: (p, w, h) => rect(0, 1.2, w, h - 1.2, p.r(10), mix(p.c.board.light, '#ffffff', 0.2), { opacity: 0.5 }) + rect(0, 0, w, h - 1.2, p.r(10), p.fade([[0, p.c.slot.dark], [1, p.c.slot.light]])),
    hole: (p, w) => disc(w / 2, w / 2, w * 0.4, p.c.slot.dark) + ring(w / 2, w / 2, w * 0.4, p.c.slot.light, 1),
    gem: (p, w, h, o) => {
      const s = p.c[`gem${Number(o.i) + 1}`] ?? p.c.gem1;
      const facets = p.on('facets') ? stroke(FACETS, '#ffffff', 0.9, { opacity: 0.5 }) + shape(OCT(9.5), s.base, { stroke: '#ffffff', 'stroke-width': 1, 'stroke-opacity': 0.6 }) : '';
      return put(w / 2, h / 2, p.shadow(2, 13, 14, 6, 0.6) + shape(OCT(17), s.dark) + shape(OCT(16.2), p.ball(s)) + facets + (p.on('gloss') && p.look.shine > 0 ? shape('M-8 -4L-3 -9 6 -9 -2 0z', '#ffffff', { opacity: Math.min(1, 0.7 * p.look.shine) }) : ''), w / 36);
    },
    mark: (p, w, h, o) => (o.kind === 'none' ? disc(w / 2, h / 2, w * 0.42, p.c.slot.dark, { stroke: p.c.slot.light, 'stroke-width': 1 }) : disc(w / 2, h / 2, w * 0.46, p.ball(o.kind === 'exact' ? p.c.exact : p.c.near)) + p.glint(w * 0.36, h * 0.32, w * 0.13, w * 0.08, 0.8)),
  },
};

// ---------------------------------------------------------------- Peg Solitaire: walnut and brass
export const pegSolitaire: PartsDesign<'pegSolitaire'> = {
  gameId: 'game_peg_solitaire_001',
  key: 'pegSolitaire',
  colors: {
    ground: { light: '#7d9f95', base: '#3c5d53', dark: '#1e352e' },
    ink: '#f3fbf6',
    board: { light: '#a86a3c', base: '#7a4421', dark: '#472209' },
    hole: { light: '#7a4421', base: '#3d1d09', dark: '#1c0c03' },
    peg: { light: '#ffe49a', base: '#d79d2c', dark: '#6e4405' },
    highlight: '#ffe49a',
  },
  accents: ['peg', 'highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, groove: true },
  parts: {
    board: (p: Brush, w, h, o) => {
      const r = w / 2;
      const groove = p.on('groove') ? ring(r, r, r * 0.95, mix(p.c.board.dark, '#000000', 0.4), r * 0.038, { opacity: 0.6 }) + ring(r, r + 1.5, r * 0.95, p.c.board.light, 1.2, { opacity: 0.6 }) : '';
      const c = p.c.board;
      return p.under(0, 0, w, h, r, 14, 8) + disc(r, r + 9, r, mix(c.dark, '#000000', 0.4)) + disc(r, r, r, p.lit(c)) + p.grain('plank', 0, 0, w, h, r, c, 1.2) + groove + spots(o).map(([x, y]) => disc(x, y + 1.4, Number(o.cell) * 0.32, mix(c.light, '#ffffff', 0.15), { opacity: 0.7 }) + disc(x, y, Number(o.cell) * 0.31, p.hollow(p.c.hole))).join('');
    },
    piece: (p, w) => {
      const s = p.c.peg;
      const r = w * 0.42;
      return p.shadow(w * 0.6, w * 0.74, r * 0.9, r * 0.6, 0.6) + rect(w / 2 - r * 0.3, w / 2, r * 0.6, r * 0.95, 3, s.dark) + disc(w / 2, w * 0.45, r, p.defs.radial([[0, mix(s.light, '#ffffff', 0.7)], [0.3, s.light], [0.7, s.base], [1, s.dark]], { cx: 0.36, cy: 0.28, r: 0.85 })) + p.glint(w * 0.37, w * 0.27, r * 0.33, r * 0.2, 0.9);
    },
  },
};
