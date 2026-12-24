/** Dice and race games. */
import { mix, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke, words } from '../brush';
import type { PartsDesign } from '../parts';
import { die, pawn } from './shared';

const pairs = (v: unknown): [number, number][] =>
  String(v ?? '')
    .split(';')
    .filter(Boolean)
    .map((s) => s.split(' ').map(Number) as [number, number]);

// ---------------------------------------------------------------- Backgammon: leather case, felt and long points
export const backgammon: PartsDesign<'backgammon'> = {
  gameId: 'game_backgammon_001',
  key: 'backgammon',
  colors: {
    ground: { light: '#b99c73', base: '#7f6542', dark: '#45331d' },
    ink: '#fff6e4',
    board: { light: '#7a4424', base: '#52290f', dark: '#2a1206' },
    stitch: '#e6b566',
    felt: { light: '#23614a', base: '#154234', dark: '#0a251d' },
    lightPoint: { light: '#f0d6a4', base: '#d9b577', dark: '#b0853f' },
    darkPoint: { light: '#c2553a', base: '#9c3b24', dark: '#6e1f10' },
    yours: { light: '#ffffff', base: '#f1e6cf', dark: '#ab987a' },
    theirs: { light: '#7a6860', base: '#33271f', dark: '#0a0605' },
    die: { light: '#fffdf6', base: '#f3ead4', dark: '#b9a982' },
    pip: '#2a1a10',
    highlight: '#ffd166',
  },
  accents: ['highlight'],
  boards: ['board'],
  show: { ground: true, grain: true, gloss: true, stitch: true, rings: true, numbers: true },
  parts: {
    board: (p, w, h) => {
      const u = w / 14.6;
      const edge = 0.2 * u;
      const well = (x: number, y: number, ww: number, hh: number, s: Shades) => rect(x, y, ww, hh, p.r(4), s.dark) + rect(x, y + 1.5, ww, hh - 1.5, p.r(4), p.lit(s));
      const halves = [edge, edge + 7 * u].map((x) => well(x, edge, 6 * u, h - 2 * edge, p.c.felt) + p.grain('leather', x, edge, 6 * u, h - 2 * edge, p.r(4), p.c.felt, 0.8)).join('');
      const [pale, deep] = [p.across(p.c.lightPoint), p.across(p.c.darkPoint)];
      let points = '';
      for (let i = 0; i < 24; i++) {
        const col = i < 12 ? 11 - i : i - 12;
        const x = edge + (col + (col >= 6 ? 1 : 0) + 0.5) * u;
        const top = i >= 12;
        const [base, tip] = top ? [edge, edge + 4.6 * u] : [h - edge, h - edge - 4.6 * u];
        const d = `M${at(x - 0.46 * u, base)}L${at(x, tip)}L${at(x + 0.46 * u, base)}z`;
        points += layer(shape(d, '#000000', { opacity: 0.3 }), { transform: 'translate(1.5 1.5)' }) + shape(d, i % 2 ? deep : pale);
        if (p.on('numbers') && u > 16) points += words(x, top ? edge + 0.3 * u : h - edge - 0.12 * u, String(i + 1), 0.24 * u, i % 2 ? '#ffffff' : '#000000', { opacity: 0.55 });
      }
      const tray = (y: number) => well((14 - 0.5) * u, y, u * 0.96, h / 2 - 0.4 * u, p.c.board);
      const stitch = p.on('stitch') ? rect(-3, -3, w + 6, h + 6, p.r(11), 'none', { stroke: p.c.stitch.base, 'stroke-width': 1.3, 'stroke-dasharray': '5 4' }) + stroke(`M${at(6.7 * u, 6)}V${at(h - 6)}`, p.c.stitch.base, 1.2, { 'stroke-dasharray': '5 4', opacity: 0.6 }) : '';
      return p.slab(-7, -7, w + 14, h + 14, p.r(14), p.c.board, { depth: 5, texture: 'leather' }) + halves + points + tray(edge) + tray(h / 2 + 0.2 * u) + stitch;
    },
    piece: (p, w, h, o) => {
      const s = o.mine ? p.c.yours : p.c.theirs;
      if (o.side) return rect(0, h * 0.12, w, h, h * 0.3, mix(s.dark, '#000000', 0.3)) + rect(0, 0, w, h, h * 0.3, p.fade([[0, s.light], [0.5, s.base], [1, s.dark]])) + stroke(`M${at(w * 0.08, h / 2)}H${at(w * 0.92)}`, s.dark, 1, { opacity: 0.5 });
      return p.puck(w / 2, h / 2 - w * 0.03, w * 0.48, s, { depth: w * 0.07, glint: o.mine ? 0.8 : 0.35 }) + (p.on('rings') ? ring(w / 2, h / 2 - w * 0.03, w * 0.31, o.mine ? '#000000' : '#ffffff', Math.max(1, w * 0.035), { opacity: 0.25 }) : '');
    },
    die,
  },
};

// ---------------------------------------------------------------- Ludo: painted festival board
/** The track, home columns and yards in squares from the top left: [column, row]. */
const LUDO_PATH = ((): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i <= 5; i++) out.push([i, 6], [6, i], [8, i], [9 + i, 6], [9 + i, 8], [8, 9 + i], [6, 9 + i], [i, 8]);
  return [...out, [7, 0], [14, 7], [7, 14], [0, 7]];
})();
const LUDO_SIDES = [
  { yard: [0, 9], home: [1, 2, 3, 4, 5].map((k) => [7, 14 - k]), start: [6, 13], star: [2, 8], wedge: [-1, 1, 1, 1] },
  { yard: [0, 0], home: [1, 2, 3, 4, 5].map((k) => [k, 7]), start: [1, 6], star: [6, 2], wedge: [-1, -1, -1, 1] },
  { yard: [9, 0], home: [1, 2, 3, 4, 5].map((k) => [7, k]), start: [8, 1], star: [12, 6], wedge: [-1, -1, 1, -1] },
  { yard: [9, 9], home: [1, 2, 3, 4, 5].map((k) => [14 - k, 7]), start: [13, 8], star: [8, 12], wedge: [1, -1, 1, 1] },
];
const PLAYERS = ['yours', 'player2', 'player3', 'player4'];
const player = (p: Brush, who: unknown): Shades => p.c[PLAYERS[Number(who)] ?? 'yours'];
const STAR = 'M0-8l2.3 5 5.5.6-4.1 3.7 1.2 5.4L0 4l-4.9 2.7 1.2-5.4L-7.8-2.4l5.5-.6z';

export const ludo: PartsDesign<'ludo'> = {
  gameId: 'game_ludo_001',
  key: 'ludo',
  colors: {
    ground: { light: '#26a7a0', base: '#0e6b73', dark: '#063a45' },
    ink: '#ffffff',
    board: { light: '#ffdf9c', base: '#e2a84e', dark: '#8a5a1c' },
    paper: { light: '#fffdf7', base: '#fff6e2', dark: '#e6d3a8' },
    square: { light: '#f6e9c9', base: '#ecdcb6', dark: '#c4ab74' },
    star: '#a87c34',
    yours: { light: '#ff7a6b', base: '#d92b2b', dark: '#7f0f12' },
    player2: { light: '#7be07f', base: '#1f9d48', dark: '#0a5122' },
    player3: { light: '#ffe680', base: '#f4b400', dark: '#8a5f00' },
    player4: { light: '#7ab8ff', base: '#1f6fe0', dark: '#0b3579' },
    die: { light: '#fffdf6', base: '#f3ead4', dark: '#b9a982' },
    pip: '#2a1a10',
    highlight: '#ffd447',
  },
  accents: ['yours'],
  boards: ['board'],
  show: { ground: true, pattern: true, grain: true, gloss: true, stars: true, numbers: true },
  pattern: (p) => {
    let out = '';
    const names = ['yours', 'player3', 'player4', 'player2'];
    for (let k = 0; k < 18; k++) out += shape(`M${k * 58 - 20} 0l29 44 29-44z`, p.c[names[k % 4]].base, { opacity: 0.5 });
    return out;
  },
  parts: {
    board: (p, w, h, o) => {
      const u = w / 15;
      const playing = String(o.playing ?? '0 1 2 3').split(' ').map(Number);
      const seat = (i: number, inner: string) => (playing.includes(i) ? inner : layer(inner, { opacity: 0.38 }));
      const square = ([c, r]: number[], fill: string) => rect(c * u + 0.7, r * u + 0.7, u - 1.4, u - 1.4, p.r(u * 0.16), fill);
      const plain = p.face(p.c.square);
      const lids = PLAYERS.map((name) => p.across(p.c[name]));
      const yards = LUDO_SIDES.map(({ yard: [c, r] }, i) => {
        const [x, y] = [c * u, r * u];
        const s = p.c[PLAYERS[i]];
        const nests = [0, 1, 2, 3].map((t) => disc(x + (2 + (t % 2) * 2) * u, y + (2 + Math.floor(t / 2) * 2) * u, u * 0.6, s.light, { opacity: 0.55 }) + ring(x + (2 + (t % 2) * 2) * u, y + (2 + Math.floor(t / 2) * 2) * u, u * 0.6, s.base, Math.max(1, u * 0.09))).join('');
        return seat(i, rect(x + 1.5, y + 1.5, 6 * u - 3, 6 * u - 3, p.r(u * 0.55), lids[i]) + p.rim(x + 1.5, y + 1.5, 6 * u - 3, 6 * u - 3, p.r(u * 0.55), 0.6) + rect(x + u * 0.9, y + u * 0.9, 4.2 * u, 4.2 * u, p.r(u * 0.7), s.dark, { opacity: 0.6 }) + rect(x + u * 0.9, y + u * 0.96, 4.2 * u, 4.14 * u, p.r(u * 0.7), p.c.paper.base) + nests);
      }).join('');
      const track = LUDO_PATH.map((q) => square(q, plain)).join('');
      const lanes = LUDO_SIDES.map(({ home, start }, i) => seat(i, [...home, start].map((q) => square(q, p.c[PLAYERS[i]].base)).join(''))).join('');
      const stars = p.on('stars') ? LUDO_SIDES.map(({ star: [c, r] }) => put((c + 0.5) * u, (r + 0.54) * u, shape(STAR, p.c.star.base), u / 22)).join('') : '';
      const m = 7.5 * u;
      const goal = LUDO_SIDES.map(({ wedge: [a, b, c, d] }, i) => seat(i, shape(`M${at(m, m)}L${at(m + a * 1.5 * u, m + b * 1.5 * u)}L${at(m + c * 1.5 * u, m + d * 1.5 * u)}z`, p.c[PLAYERS[i]].base, { stroke: p.c.paper.base, 'stroke-width': 1 }))).join('');
      return p.slab(-8, -8, w + 16, h + 16, p.r(16), p.c.board, { depth: 5, texture: 'plank', strength: 0.6 }) + rect(-1, -1, w + 2, h + 2, p.r(9), p.c.board.dark) + rect(0, 0, w, h, p.r(8), p.lit({ ...p.c.paper, dark: p.c.paper.base })) + track + lanes + stars + yards + goal;
    },
    pawn: (p, w, h, o) => pawn(p, w, h, player(p, o.who), p.on('numbers') && o.n ? String(o.n) : ''),
    die,
  },
};

// ---------------------------------------------------------------- Snakes and Ladders: jungle storybook
const spot = (n: number, u: number): [number, number] => {
  const row = Math.floor((n - 1) / 10);
  const col = row % 2 ? 9 - ((n - 1) % 10) : (n - 1) % 10;
  return [(col + 0.5) * u, (9.5 - row) * u];
};
const LEAF = 'M0 0q-44-40-8-100 40 52 8 100z';

export const snakesLadders: PartsDesign<'snakesLadders'> = {
  gameId: 'game_snakes_ladders_001',
  key: 'snakesLadders',
  colors: {
    ground: { light: '#f3e7a4', base: '#a8dc7c', dark: '#4fa65f' },
    ink: '#12331a',
    leaf: { light: '#2b8f55', base: '#1f7a47', dark: '#176339' },
    board: { light: '#a56a32', base: '#7a4a1c', dark: '#4a290b' },
    square1: '#ffe1a6',
    square2: '#ffc9a3',
    square3: '#cfeab0',
    square4: '#b9e3e6',
    square5: '#f7c6d9',
    number: '#5a3818',
    ladder: { light: '#ffd98a', base: '#dd9a3c', dark: '#5b3208' },
    snake1: { light: '#ff8f6b', base: '#d8452f', dark: '#7d1616' },
    snake2: { light: '#c58bff', base: '#7f46d6', dark: '#3a1580' },
    snake3: { light: '#7fe0a0', base: '#23985a', dark: '#0b4a28' },
    yours: { light: '#ff9ad1', base: '#e0368f', dark: '#7c0d4b' },
    player2: { light: '#8ad4ff', base: '#1c7fd6', dark: '#0a3f78' },
    player3: { light: '#ffd27a', base: '#ee8a12', dark: '#7f4200' },
    player4: { light: '#9ff0c0', base: '#0f8f63', dark: '#04402b' },
    die: { light: '#ffffff', base: '#f4ecdb', dark: '#c9b48e' },
    pip: '#c4312e',
    highlight: '#ffb347',
  },
  accents: ['yours'],
  boards: ['board'],
  show: { ground: true, pattern: true, grain: true, gloss: true, numbers: true, scales: true },
  pattern: (p) =>
    ([[-20, 380, 62, 2.1], [1015, 330, -66, 2.2], [-15, 760, 45, 2.4], [1010, 780, -48, 2.5], [90, 1010, 12, 1.8], [900, 1015, -14, 1.9]] as const)
      .map(([x, y, turn, z], i) => put(x, y, shape(LEAF, i % 2 ? p.c.leaf.dark : p.c.leaf.base) + stroke('M0 0V-88', p.c.leaf.light, 2.5), z, turn, { opacity: 0.75 }))
      .join(''),
  parts: {
    board: (p, w, h, o) => {
      const u = w / 10;
      let squares = '';
      for (let n = 1; n <= 100; n++) {
        const [x, y] = spot(n, u);
        const c = n === 100 ? p.c.highlight.base : p.c[`square${((n * 3 + Math.floor((n - 1) / 10)) % 5) + 1}`].base;
        squares += rect(x - u / 2 + 0.7, y - u / 2 + 0.7, u - 1.4, u - 1.4, p.r(u * 0.13), c);
        if (p.on('numbers')) squares += words(x - u * 0.41, y - u * 0.2, String(n), Math.max(7, u * 0.25), p.c.number.base, { 'text-anchor': 'start' });
      }
      const ladders = pairs(o.ladders).map(([a, b]) => {
        const [[x1, y1], [x2, y2]] = [spot(a, u), spot(b, u)];
        const long = Math.hypot(x2 - x1, y2 - y1);
        const rungs = Math.max(2, Math.floor(long / (u * 0.4)));
        const k = u * 0.19;
        let d = `M0 ${at(-k)}H${at(long)}M0 ${at(k)}H${at(long)}`;
        for (let i = 0; i < rungs; i++) d += `M${at(((i + 0.5) / rungs) * long, -k)}V${at(k)}`;
        const turn = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
        const { shadow } = p.look;
        return (shadow > 0 ? put(x1 + u * 0.05, y1 + u * 0.11, stroke(d, '#000000', u * 0.12, { opacity: 0.28 * Math.min(1.6, shadow) }), 1, turn) : '') + put(x1, y1, stroke(d, p.c.ladder.dark, u * 0.15) + stroke(d, p.c.ladder.base, u * 0.1) + stroke(d, p.c.ladder.light, u * 0.035), 1, turn);
      });
      const snakes = pairs(o.snakes).map(([a, b], i) => {
        const s = p.c[`snake${(i % 3) + 1}`];
        const [[x1, y1], [x2, y2]] = [spot(a, u), spot(b, u)];
        const [dx, dy] = [x2 - x1, y2 - y1];
        const long = Math.hypot(dx, dy);
        const bend = i % 2 ? 0.75 * u : -0.75 * u;
        const [px, py] = [(-dy / long) * bend, (dx / long) * bend];
        const d = `M${at(x1, y1)}C${at(x1 + dx / 3 + px, y1 + dy / 3 + py, x1 + (2 * dx) / 3 - px, y1 + (2 * dy) / 3 - py, x2, y2)}`;
        const turn = (Math.atan2(dy / 3 + py, dx / 3 + px) * 180) / Math.PI;
        const { shadow } = p.look;
        const head =
          stroke(`M${at(-u * 0.32, 0)}h${at(-u * 0.13)}l${at(-u * 0.08, -u * 0.06)}m${at(u * 0.08, u * 0.06)}l${at(-u * 0.08, u * 0.06)}`, '#e0245e', u * 0.045) +
          oval(-u * 0.08, 0, u * 0.28, u * 0.22, s.dark) + oval(-u * 0.08, -u * 0.015, u * 0.24, u * 0.18, p.ball(s)) +
          [-1, 1].map((e) => disc(-u * 0.15, e * u * 0.1, u * 0.07, '#ffffff') + disc(-u * 0.17, e * u * 0.1, u * 0.034, '#111111')).join('');
        return (
          (shadow > 0 ? layer(stroke(d, '#000000', u * 0.36, { opacity: 0.25 * Math.min(1.6, shadow) }), { transform: `translate(${at(u * 0.06, u * 0.12)})` }) : '') +
          stroke(d, s.dark, u * 0.34) + stroke(d, s.base, u * 0.26) + stroke(d, s.light, u * 0.1, { opacity: 0.6 }) +
          (p.on('scales') ? stroke(d, '#ffffff', u * 0.085, { 'stroke-dasharray': `${at(u * 0.05, u * 0.22)}`, opacity: 0.75 }) : '') +
          put(x1, y1, head, 1, turn)
        );
      });
      return p.slab(-8, -8, w + 16, h + 16, p.r(14), p.c.board, { depth: 5, texture: 'wood' }) + rect(0, 0, w, h, p.r(5), '#fff3d2') + squares + ladders.join('') + snakes.join('');
    },
    pawn: (p, w, h, o) => pawn(p, w, h, player(p, o.who)),
    die,
  },
};

// ---------------------------------------------------------------- Five Dice: red leather tray and a paper card
export const fiveDice: PartsDesign<'fiveDice'> = {
  gameId: 'game_five_dice_001',
  key: 'fiveDice',
  colors: {
    ground: { light: '#3a4a42', base: '#1f2a25', dark: '#0d1310' },
    ink: '#fdf3dc',
    tray: { light: '#a8322c', base: '#7a1b1a', dark: '#3f0a0b' },
    stitch: '#d8a35f',
    paper: { light: '#fffdf4', base: '#fbf4e0', dark: '#d8c8a2' },
    print: { light: '#7a6648', base: '#3f3020', dark: '#241a0f' },
    die: { light: '#fffaf0', base: '#f6ebd2', dark: '#bfa77c' },
    pip: '#3a0d0c',
    highlight: '#ff8a72',
    held: '#ffd98a',
  },
  accents: ['tray', 'highlight'],
  boards: [],
  show: { ground: true, grain: true, gloss: true, stitch: true },
  parts: {
    tray: (p, w, h) => {
      const s = p.c.tray;
      const rx = p.r(26);
      return (
        p.slab(0, 0, w, h, rx, s, { depth: 6, texture: 'leather' }) +
        rect(9, 8, w - 18, h - 16, p.r(19), mix(s.dark, '#000000', 0.35)) +
        rect(9, 12, w - 18, h - 20, p.r(18), p.lit(s)) +
        p.grain('leather', 9, 12, w - 18, h - 20, p.r(18), s) +
        (p.on('stitch') ? rect(4.5, 4, w - 9, h - 8, p.r(23), 'none', { stroke: p.c.stitch.base, 'stroke-width': 1.3, 'stroke-dasharray': '6 4' }) : '')
      );
    },
    die,
  },
};

// ---------------------------------------------------------------- Property Trade: night market street
const GROUPS = ['clay', 'teal', 'lilac', 'lime', 'rose', 'sky', 'gold'];

export const propertyTrade: PartsDesign<'propertyTrade'> = {
  gameId: 'game_property_trade_001',
  key: 'propertyTrade',
  colors: {
    ground: { light: '#6b3a7a', base: '#33205a', dark: '#1a1446' },
    ink: '#fff3d6',
    board: { light: '#9a7044', base: '#6a4a2a', dark: '#3a2410' },
    street: { light: '#4a3f63', base: '#352c50', dark: '#211a36' },
    stall: { light: '#fff6e0', base: '#f6e6c6', dark: '#cdb68a' },
    corner: { light: '#40358a', base: '#2c235a', dark: '#17123a' },
    print: '#3a2412',
    lamp: { light: '#fff3b8', base: '#ffcf5a', dark: '#ff9a2a' },
    clay: '#c85a1e',
    teal: '#0f9d90',
    lilac: '#8b5cf6',
    lime: '#6fa816',
    rose: '#db2777',
    sky: '#1487cf',
    gold: '#d99a10',
    house: { light: '#7fe0a0', base: '#1f7a45', dark: '#0d3d20' },
    tower: { light: '#ff9a8a', base: '#a3241f', dark: '#560c0b' },
    yours: { light: '#7ff0d5', base: '#17a589', dark: '#064f40' },
    player2: { light: '#ffb08a', base: '#ef5b2b', dark: '#7a2203' },
    player3: { light: '#ffe680', base: '#e0a800', dark: '#6f5000' },
    player4: { light: '#ff9ad1', base: '#d63a94', dark: '#6f0f47' },
    die: { light: '#ffffff', base: '#f1ebfb', dark: '#b8a6d6' },
    pip: '#40246b',
    highlight: '#ffc94d',
  },
  accents: ['yours'],
  boards: ['board'],
  show: { ground: true, pattern: true, gloss: true, grain: true, lamps: true, awnings: true },
  pattern: (p) => {
    let out = '';
    for (let k = 0; k < 60; k++) out += disc((k * 167) % 1000, (k * 71) % 460, 1.6 + (k % 3) * 0.7, p.c.lamp.light, { opacity: 0.25 + (k % 4) * 0.15 });
    return out;
  },
  parts: {
    board: (p, w, h) => {
      const u = w / 10;
      const lamp = p.defs.radial([[0, p.c.lamp.light], [0.4, p.c.lamp.base], [1, p.c.lamp.dark]], { cx: 0.5, cy: 0.4, r: 0.65 });
      let lamps = '';
      if (p.on('lamps')) {
        for (const y of [u * 1.25, h - u * 2.35]) {
          lamps += stroke(`M${at(u * 1.02, y)}q${at(4 * u, u * 1.3, 7.96 * u, 0)}`, mix(p.c.lamp.light, '#000000', 0.25), 1.2);
          for (let k = 0; k < 8; k++) {
            const t = (k + 0.5) / 8;
            const [x, yy] = [u * 1.02 + t * 7.96 * u, y + 2.6 * u * t * (1 - t) + u * 0.16];
            lamps += disc(x, yy, u * 0.34, p.c.lamp.base, { opacity: 0.14 }) + disc(x, yy, u * 0.23, p.c.lamp.base, { opacity: 0.2 }) + oval(x, yy, u * 0.13, u * 0.15, lamp);
          }
        }
      }
      return p.slab(-7, -7, w + 14, h + 14, p.r(13), p.c.board, { depth: 5, texture: 'wood' }) + rect(u, u, w - 2 * u, h - 2 * u, 0, p.lit(p.c.street)) + p.grain('stone', u, u, w - 2 * u, h - 2 * u, 0, p.c.street, 0.6) + lamps;
    },
    space: (p, w, h, o) => {
      if (o.corner) return rect(0.8, 0.8, w - 1.6, h - 1.6, p.r(w * 0.12), p.lit(p.c.corner)) + p.rim(0.8, 0.8, w - 1.6, h - 1.6, p.r(w * 0.12), 0.4) + disc(w / 2, h / 2, w * 0.42, p.c.lamp.base, { opacity: 0.16 }) + disc(w / 2, h / 2, w * 0.32, p.fade([[0, p.c.lamp.light], [1, p.c.lamp.base]]));
      const face = rect(0.8, 0.8, w - 1.6, h - 1.6, p.r(w * 0.1), o.closed ? p.c.stall.dark : p.face(p.c.stall));
      const group = p.c[GROUPS[Number(o.group)]];
      if (!group) return face;
      // An awning along the edge that faces the street: drawn at the bottom, then turned.
      const [n, deep] = [6, h * 0.2];
      const [x0, x1] = [1.4, w - 1.4];
      const step = (x1 - x0) / n;
      let awning = '';
      if (p.on('awnings')) {
        const top = h - deep * 1.05;
        for (let k = 0; k < n; k++) {
          const c = k % 2 ? mix(group.base, '#ffffff', 0.82) : group.base;
          awning += rect(x0 + k * step, top, step + 0.3, deep, 0, c) + disc(x0 + (k + 0.5) * step, top, step / 2, c);
        }
        awning += rect(x0, h - deep * 0.55, x1 - x0, deep * 0.52, 0, p.fade([[0, group.base], [1, mix(group.base, group.dark, 0.5)]]));
      } else awning = rect(x0, h - deep, x1 - x0, deep - 0.8, 0, group.base);
      const turn = { top: 0, right: 90, bottom: 180, left: -90 }[String(o.side)] ?? 0;
      return face + put(w / 2, h / 2, layer(awning, { transform: `translate(${at(-w / 2, -h / 2)})` }), 1, turn);
    },
    house: (p, w, h, o) => {
      const s = o.tower ? p.c.tower : p.c.house;
      return shape(`M${at(0, h * 0.45)}L${at(w / 2, 0)}L${at(w, h * 0.45)}V${at(h)}H0z`, '#ffffff', { stroke: '#ffffff', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }) + shape(`M${at(0, h * 0.45)}L${at(w / 2, 0)}L${at(w, h * 0.45)}V${at(h)}H0z`, p.down(s));
    },
    pawn: (p, w, h, o) => pawn(p, w, h, player(p, o.who)),
    die,
  },
};
