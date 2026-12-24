/** Placing games: Tic Tac Toe, Five in a Row, Drop Four, Reversi, Go, Hex, Dots and Boxes. */
import { mix } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke } from '../brush';
import type { PartsDesign } from '../parts';
import { dice } from '../svg';

/** Lines of a square grid, `n` across, starting half a cell in. */
export const lattice = (n: number, cell: number, rows = n): string => {
  const [a, z, y] = [cell / 2, cell * (n - 0.5), cell * (rows - 0.5)];
  let d = '';
  for (let i = 0; i < rows; i++) d += `M${at(a, a + i * cell)}H${at(z)}`;
  for (let i = 0; i < n; i++) d += `M${at(a + i * cell, a)}V${at(y)}`;
  return d;
};

// ---------------------------------------------------------------- Tic Tac Toe: chalkboard
/** Uneven specks along a line, for chalk dust and wax. */
const specks = (width: number, spread: number): string => [0.2, 5, 0.9, 9, 0.1, 3.4, 1.6, 12, 0.3, 7].map((v, i) => Math.round((i % 2 ? v * spread : v) * width * 1.2) / 10).join(' ');
/** Chalk: the line, with dust breaking through it. */
const chalk = (p: Brush, d: string, color: string, width: number): string =>
  stroke(d, color, width, { opacity: 0.94 }) + (p.on('dust') && p.look.grain > 0 ? stroke(d, p.c.board.base, width * 0.34, { 'stroke-dasharray': specks(width, 0.9), opacity: 0.4 * Math.min(1, p.look.grain) }) + stroke(d, color, width * 1.35, { 'stroke-dasharray': specks(width, 1.3), opacity: 0.3 }) : '');

export const ticTacToe: PartsDesign<'ticTacToe'> = {
  gameId: 'game_tic_tac_toe_001',
  key: 'ticTacToe',
  colors: {
    ground: { light: '#b98347', base: '#7c4f22', dark: '#4a2c10' },
    ink: '#fff6e2',
    frame: { light: '#d09a5c', base: '#9a6431', dark: '#5d3813' },
    board: { light: '#3c5a4d', base: '#294238', dark: '#17271f' },
    chalk: '#f3f6ef',
    yours: '#ffe37a',
    theirs: '#8fd6ff',
    highlight: '#ffe37a',
  },
  accents: ['yours', 'highlight'],
  boards: ['frame'],
  show: { ground: true, grain: true, gloss: true, frame: true, dust: true },
  parts: {
    board: (p, w, h) => {
      const f = p.on('frame') ? 8 : 0;
      const [a, b] = [w / 3, (w / 3) * 2];
      return (
        (f ? p.slab(-f, -f, w + f * 2, h + f * 2, p.r(12), p.c.frame, { depth: 5, texture: 'plank' }) : '') +
        rect(0, 0, w, h, p.r(6), p.lit(p.c.board)) +
        p.grain('paper', 0, 0, w, h, p.r(6), { light: p.c.chalk.light, base: p.c.chalk.base, dark: p.c.chalk.base }, 0.35, 3) +
        chalk(p, `M${at(a - 1, 14)}q${at(5, h * 0.45, -1, h - 28)}M${at(b + 2, 12)}q${at(-5, h * 0.5, 1, h - 26)}M${at(12, a + 2)}Q${at(w * 0.45, a - 6, w - 14, a + 1)}M${at(14, b - 1)}Q${at(w * 0.5, b + 6, w - 12, b - 2)}`, p.c.chalk.base, w * 0.018)
      );
    },
    mark: (p, w, h, o) => put(w / 2, h / 2, chalk(p, o.mine ? 'M-28 -28Q0 -2 29 29M29 -29Q2 0 -28 29' : 'M4 -31a31 31 0 1 0 6 1', o.mine ? p.c.yours.base : p.c.theirs.base, 10), w / 82),
  },
};

// ---------------------------------------------------------------- Five in a Row: ink on rice paper
const DROPS = ['M0 -13q9 -1 12 6 3 10 -5 16 -9 5 -16 -1 -7 -8 -2 -15 5 -6 11 -6z', 'M1 -14q11 2 12 11 0 10 -9 14 -11 3 -16 -6 -4 -10 3 -15 5 -4 10 -4z', 'M-2 -13q10 -3 15 5 3 9 -4 16 -8 7 -17 1 -7 -7 -4 -14 4 -7 10 -8z'];

export const fiveInARow: PartsDesign<'fiveInARow'> = {
  gameId: 'game_five_in_a_row_001',
  key: 'fiveInARow',
  colors: {
    ground: { light: '#f7f2e4', base: '#e9e0ca', dark: '#cbbf9f' },
    ink: '#1f2733',
    wash: '#4c5a66',
    board: { light: '#fdf9ee', base: '#f1e9d3', dark: '#d8cba6' },
    line: '#3d4450',
    yours: { light: '#4a5568', base: '#1b2230', dark: '#0b0f18' },
    theirs: { light: '#ea6a4c', base: '#c8371f', dark: '#97200e' },
    highlight: '#c8371f',
  },
  accents: ['theirs', 'highlight'],
  boards: ['board'],
  show: { ground: true, pattern: true, grain: true, gloss: true, stars: true },
  pattern: (p) => shape('M-20 820q160 -230 340 -110 100 -230 290 -70 160 -150 420 30v330h-1050z', p.c.wash.base, { opacity: 0.13 }) + shape('M-20 900q240 -180 450 -50 210 -150 600 10v140h-1050z', p.c.wash.dark, { opacity: 0.14 }),
  parts: {
    board: (p, w, h, o) => {
      const n = Number(o.n);
      const cell = w / n;
      const stars = p.on('stars') ? [3, 7, 11].flatMap((r) => [3, 7, 11].map((c) => disc(cell * (c + 0.5), cell * (r + 0.5), Math.max(2, cell * 0.11), p.c.line.base, { opacity: 0.8 }))).join('') : '';
      return p.slab(0, 0, w, h, p.r(6), p.c.board, { depth: 2, texture: 'paper', rim: 0, fill: p.face(p.c.board) }) + stroke(lattice(n, cell), p.c.line.base, 1.1, { opacity: 0.6 }) + stars;
    },
    piece: (p, w, h, o) => {
      const s = o.mine ? p.c.yours : p.c.theirs;
      const d = DROPS[Number(o.seed) % 3];
      return put(w / 2, h / 2, shape(d, s.base, { opacity: 0.35 }) + layer(shape(d, p.defs.radial([[0, s.light], [0.55, s.base], [1, s.dark]])), { transform: 'scale(0.92)' }) + p.glint(-4, -5, 3.8, 2, 0.3), w / 30);
    },
  },
};

// ---------------------------------------------------------------- Drop Four: enamel frame, resin discs
export const dropFour: PartsDesign<'dropFour'> = {
  gameId: 'game_drop_four_001',
  key: 'dropFour',
  colors: {
    ground: { light: '#ffe3c2', base: '#ffb59a', dark: '#e8878a' },
    ink: '#4a1230',
    board: { light: '#3f8bff', base: '#1c55c9', dark: '#12388c' },
    hole: '#0c2a6e',
    yours: { light: '#fff3a6', base: '#ffc928', dark: '#c98300' },
    theirs: { light: '#ff9c8f', base: '#e8332f', dark: '#94100f' },
    highlight: '#a01650',
  },
  accents: ['board'],
  boards: [],
  show: { ground: true, gloss: true, rims: true, feet: true },
  parts: {
    board: (p, w, h) => {
      const feet = p.on('feet') ? rect(-7, h * 0.35, 13, h * 0.65 + 10, p.r(5), p.c.board.base) + rect(w - 6, h * 0.35, 13, h * 0.65 + 10, p.r(5), p.c.board.base) + rect(-13, h + 1, 38, 12, p.r(6), p.c.board.dark) + rect(w - 25, h + 1, 38, 12, p.r(6), p.c.board.dark) : '';
      return feet + p.slab(0, 0, w, h, p.r(18), p.c.board, { depth: 4, rim: 0.8, fill: p.down(p.c.board) });
    },
    hole: (p, w) => {
      const r = w / 2;
      return disc(r, r, r, p.fade([[0, p.c.hole.dark], [1, p.c.hole.base]])) + (p.on('rims') ? ring(r, r, r, p.c.hole.base, 2) + stroke(`M${at(r - r * 0.74, r + r * 0.76)}a${at(r * 1.06, r * 1.06)} 0 0 0 ${at(r * 1.48, 0)}`, mix(p.c.board.light, '#ffffff', 0.55), 2, { opacity: 0.8 }) : '');
    },
    piece: (p, w, h, o) => {
      const s = o.mine ? p.c.yours : p.c.theirs;
      const r = w / 2;
      return disc(r, r, r * 0.97, p.ball(s)) + ring(r, r, r * 0.66, mix(s.light, '#ffffff', 0.5), Math.max(1, w * 0.036), { opacity: 0.5 }) + p.glint(r * 0.66, r * 0.56, r * 0.32, r * 0.18, 0.65);
    },
  },
};

// ---------------------------------------------------------------- Reversi: emerald leather, two-faced discs
export const reversi: PartsDesign<'reversi'> = {
  gameId: 'game_reversi_001',
  key: 'reversi',
  colors: {
    ground: { light: '#3b4454', base: '#1d2430', dark: '#0b0e14' },
    ink: '#ffffff',
    frame: { light: '#4c5665', base: '#2a313c', dark: '#171b22' },
    board: { light: '#1f8a5b', base: '#0f5f3e', dark: '#073321' },
    yours: { light: '#5b6470', base: '#1b1f26', dark: '#040507' },
    theirs: { light: '#ffffff', base: '#eceff3', dark: '#a9b1bd' },
    highlight: '#5fd6a0',
  },
  accents: ['highlight'],
  boards: ['frame'],
  show: { ground: true, grain: true, gloss: true, lines: true },
  parts: {
    board: (p, w, h, o) => {
      const pad = Number(o.pad) - 2;
      const [iw, ih] = [w - pad * 2, h - pad * 2];
      let d = '';
      for (let i = 1; i < 8; i++) d += `M${at(pad + (iw * i) / 8, pad)}v${at(ih)}M${at(pad, pad + (ih * i) / 8)}h${at(iw)}`;
      return p.slab(0, 0, w, h, p.r(16), p.c.frame, { depth: 7, rim: 0.4 }) + rect(pad, pad, iw, ih, p.r(7), p.lit(p.c.board)) + p.grain('leather', pad, pad, iw, ih, p.r(7), p.c.board) + (p.on('lines') ? stroke(d, p.c.board.dark, 2) + layer(stroke(d, mix(p.c.board.light, '#ffffff', 0.35), 0.8, { opacity: 0.55 }), { transform: 'translate(1.4 1.4)' }) : '');
    },
    piece: (p, w, h, o) => {
      const [s, other] = o.mine ? [p.c.yours, p.c.theirs] : [p.c.theirs, p.c.yours];
      const r = w * 0.48;
      return p.shadow(w / 2 + 2, h / 2 + 5, r, r * 0.92, 0.55) + disc(w / 2, h / 2 + w * 0.07, r, other.base) + disc(w / 2, h / 2, r, p.ball(s)) + p.glint(w * 0.33, h * 0.27, r * 0.34, r * 0.2, o.mine ? 0.45 : 0.9);
    },
  },
};

// ---------------------------------------------------------------- Go: kaya board, slate and shell
export const go: PartsDesign<'go'> = {
  gameId: 'game_go_001',
  key: 'go',
  colors: {
    ground: { light: '#e8e4da', base: '#c9c3b4', dark: '#a39c8a' },
    ink: '#241e10',
    mat: '#8d8570',
    board: { light: '#f0cd84', base: '#dcae5c', dark: '#a87630' },
    line: '#4a2f0c',
    black: { light: '#5b6067', base: '#22252a', dark: '#050607' },
    white: { light: '#ffffff', base: '#f0ece2', dark: '#b9b2a2' },
    highlight: '#7a4a12',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, pattern: true, grain: true, gloss: true, stars: true, shell: true },
  pattern: (p) => stroke('M0 0h1000M0 250h1000M0 500h1000M0 750h1000M330 0v250M700 250v250M240 500v250M640 750v250', p.c.mat.base, 5, { opacity: 0.35 }),
  parts: {
    board: (p, w, h, o) => {
      const n = Number(o.n);
      const cell = w / n;
      const star = p.on('stars') ? String(o.stars ?? '').split(' ').filter(Boolean).map((s) => disc(cell * ((Number(s) % n) + 0.5), cell * (Math.floor(Number(s) / n) + 0.5), Math.max(2, cell * 0.1), p.c.line.base)).join('') : '';
      return p.slab(0, 0, w, h, p.r(5), p.c.board, { depth: 11, texture: 'plank', rim: 0.5 }) + stroke(lattice(n, cell), p.c.line.base, 1.2, { opacity: 0.85 }) + star;
    },
    piece: (p, w, h, o) => {
      const s = o.black ? p.c.black : p.c.white;
      const r = w * 0.49;
      const shell = !o.black && p.on('shell') ? put(w / 2, h / 2, stroke('M-13 -4q13 -7 26 0M-15 3q15 -7 30 0M-12 9q12 -6 24 0', p.c.white.dark, 0.9, { opacity: 0.7 }), w / 40) : '';
      return p.shadow(w * 0.6, h * 0.64, r * 0.97, r * 0.9, 0.6) + oval(w / 2, h / 2, r, r * 0.98, p.ball(s)) + shell + p.glint(w * 0.35, h * 0.29, r * 0.32, r * 0.19, o.black ? 0.38 : 0.95);
    },
  },
};

// ---------------------------------------------------------------- Hex: glazed ceramic
const hexagon = (r: number) => `M${[0, 1, 2, 3, 4, 5].map((k) => at(r * Math.cos((Math.PI / 180) * (60 * k - 90)), r * Math.sin((Math.PI / 180) * (60 * k - 90)))).join('L')}z`;

export const hex: PartsDesign<'hex'> = {
  gameId: 'game_hex_001',
  key: 'hex',
  colors: {
    ground: { light: '#5a4a78', base: '#33284d', dark: '#171026' },
    ink: '#ffffff',
    tile: { light: '#fbf6ec', base: '#e9dfcd', dark: '#b7a88d' },
    yours: { light: '#ffc56e', base: '#ee8527', dark: '#a84a08' },
    theirs: { light: '#7cc4f2', base: '#2b77c4', dark: '#123f7d' },
    highlight: '#fff0b8',
  },
  accents: ['yours'],
  boards: [],
  show: { ground: true, sides: true, glaze: true },
  parts: {
    // Your two sides run across the top and bottom, the computer's down the left and right.
    board: (p, w, h, o) => {
      if (!p.on('sides')) return '';
      const [n, cell, pad] = [Number(o.n), Number(o.cell), Number(o.pad)];
      const tall = (cell * 2) / Math.sqrt(3);
      const [x0, y0] = [pad + cell / 2, pad + tall / 2];
      const step = tall * 0.75;
      const c = (col: number, row: number): [number, number] => [x0 + (col + row / 2) * cell, y0 + row * step];
      const [tl, tr, bl, br] = [c(0, 0), c(n - 1, 0), c(0, n - 1), c(n - 1, n - 1)];
      const mid = c((n - 1) / 2, (n - 1) / 2);
      const [gx, gy] = [cell * 0.72, tall * 0.62];
      const [A, B, C, D] = [[tl[0] - gx, tl[1] - gy], [tr[0] + gx * 0.75, tr[1] - gy], [br[0] + gx, br[1] + gy], [bl[0] - gx * 0.75, bl[1] + gy]];
      const wedge = (a: number[], b: number[], s: string) => shape(`M${at(...a)}L${at(...b)}L${at(...mid)}z`, s, { stroke: s, 'stroke-width': cell * 0.12, 'stroke-linejoin': 'round' });
      return layer(shape(`M${at(...A)}L${at(...B)}L${at(...C)}L${at(...D)}z`, '#000000', { opacity: 0.4 * Math.min(1.6, p.look.shadow), stroke: '#000000', 'stroke-width': cell * 0.2, 'stroke-linejoin': 'round' }), { transform: `translate(0 ${cell * 0.28})` }) + wedge(A, B, p.c.yours.base) + wedge(C, D, p.c.yours.base) + wedge(B, C, p.c.theirs.base) + wedge(D, A, p.c.theirs.base);
    },
    tile: (p, w, h, o) => {
      const s = o.who === 'you' ? p.c.yours : o.who === 'cpu' ? p.c.theirs : p.c.tile;
      const r = h / 2;
      const glaze = p.on('glaze') && p.look.shine > 0 ? stroke(`M${at(-w * 0.33, -h * 0.2)}L${at(0, -h * 0.36)}L${at(w * 0.33, -h * 0.2)}`, '#ffffff', Math.max(1.2, w * 0.05), { opacity: Math.min(1, 0.65 * p.look.shine) }) : '';
      return put(w / 2, h / 2, layer(shape(hexagon(r * 0.95), mix(s.dark, '#000000', 0.25)), { transform: `translate(0 ${h * 0.08})` }) + shape(hexagon(r * 0.95), p.ball(s)) + glaze + (o.glow ? shape(hexagon(r * 0.8), 'none', { stroke: '#ffffff', 'stroke-width': w * 0.09, 'stroke-linejoin': 'round' }) : ''));
    },
  },
};

// ---------------------------------------------------------------- Dots and Boxes: exercise book and crayons
/** Wax crayon: a line with the paper showing through. */
const crayon = (p: Brush, d: string, color: string, width: number, more = {}): string => stroke(d, color, width, more) + (p.on('grain') && p.look.grain > 0 ? stroke(d, p.c.paper.base, width * 0.22, { 'stroke-dasharray': specks(width * 2, 0.9), opacity: 0.55 * Math.min(1, p.look.grain) }) : '');

export const dotsBoxes: PartsDesign<'dotsBoxes'> = {
  gameId: 'game_dots_boxes_001',
  key: 'dotsBoxes',
  colors: {
    ground: { light: '#d9a56e', base: '#c0854d', dark: '#8a5328' },
    ink: '#21180d',
    paper: { light: '#ffffff', base: '#fdfbf2', dark: '#d9d3bd' },
    ruling: '#a9cbe8',
    margin: '#ef8b8b',
    dots: '#232836',
    yours: '#e23d28',
    theirs: '#2f78d0',
    highlight: '#8f1d10',
  },
  accents: ['yours'],
  boards: [],
  show: { ground: true, grain: true, ruling: true, margin: true },
  parts: {
    board: (p, w, h) => {
      let grid = '';
      for (let v = 15; v < h - 4; v += 18) grid += `M2 ${v}H${w - 2}`;
      for (let v = 15; v < w - 4; v += 18) grid += `M${v} 2V${h - 2}`;
      return p.slab(0, 0, w, h, p.r(6), p.c.paper, { depth: 3, texture: 'cloth', strength: 0.4, rim: 0, fill: p.c.paper.base }) + (p.on('ruling') ? stroke(grid, p.c.ruling.base, 0.9, { opacity: 0.75 }) : '') + (p.on('margin') ? stroke('M9 2V' + (h - 2), p.c.margin.base, 1.5) : '');
    },
    line: (p, w, h, o) => {
      const along = w > h;
      const bend = ((Number(o.seed) * 7) % 5) - 2;
      const t = Math.min(w, h);
      const d = along ? `M${at(t / 2, t / 2)}q${at(w / 2, bend * 1.4, w - t, 0)}` : `M${at(t / 2, t / 2)}q${at(bend * 1.4, h / 2, 0, h - t)}`;
      return crayon(p, d, o.mine ? p.c.yours.base : p.c.theirs.base, t);
    },
    box: (p, w, h, o) => {
      const roll = dice(Number(o.seed) + 2);
      const rows = 7;
      let d = `M${at(w * 0.08, h * 0.1)}`;
      for (let i = 0; i < rows; i++) d += `L${at(i % 2 ? w * (0.06 + roll() * 0.05) : w * (0.9 + roll() * 0.05), h * (0.12 + (i * 0.8) / rows + 0.02))}`;
      return crayon(p, d, o.mine ? p.c.yours.base : p.c.theirs.base, h * 0.13, { opacity: 0.72 });
    },
    dot: (p, w) => disc(w / 2, w / 2, w / 2, p.c.dots.base) + disc(w * 0.36, w * 0.36, w * 0.14, mix(p.c.dots.light, '#ffffff', 0.3)),
  },
};
