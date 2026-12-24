/** Word games. The letters stay text in the views; these are what they lie on. */
import { mix, PartOptions, Shades } from '@sagegames/react-headless';
import { at, Brush, disc, layer, oval, put, rect, ring, shape, stroke, words } from '../brush';
import type { DrawPart, PartsDesign } from '../parts';

/** A key with some height, in the colours the game gives its states. */
const key =
  (round: number, tone: (p: Brush, o: PartOptions) => Shades): DrawPart =>
  (p, w, h, o) => {
    const s = tone(p, o);
    const rx = p.r(Math.min(w, h) * round);
    const deep = h * 0.09;
    return p.shadow(w / 2, h, w * 0.46, h * 0.07, 0.35) + rect(0, deep, w, h - deep, rx, mix(s.dark, '#000000', 0.25)) + rect(0, 0, w, h - deep, rx, p.face(s)) + p.rim(0, 0, w, h - deep, rx, 0.45, 1.2);
  };

const cloud = (x: number, y: number, z: number, color: string, opacity: number): string => put(x, y, oval(0, 0, 60, 24, color) + oval(-34, 8, 38, 18, color) + oval(36, 8, 42, 20, color) + oval(6, -16, 34, 24, color), z, 0, { opacity });

// ---------------------------------------------------------------- Word Search: a page from a field guide, and highlighters
export const wordSearch: PartsDesign<'wordSearch'> = {
  gameId: 'game_word_search_001',
  key: 'wordSearch',
  colors: {
    ground: { light: '#7a9a6a', base: '#436340', dark: '#22371f' },
    ink: '#fffbe8',
    fern: '#c9dfb4',
    paper: { light: '#fffaea', base: '#f3e8cb', dark: '#c6b489' },
    print: '#2c3a26',
    marker1: '#ffd84a',
    marker2: '#ff9ec0',
    marker3: '#9fdc7a',
    marker4: '#8fd0f5',
    marker5: '#ffa36b',
    highlight: '#ff8a3d',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, grain: true, sheet: true },
  pattern: (p) => {
    const fern = (x: number, y: number, turn: number, z: number) => {
      let d = 'M0 0Q10-120 60-220';
      for (let k = 1; k < 11; k++) {
        const [a, b, l] = [k * 5 * (k / 11) + 3, -k * 20, 52 - k * 4];
        d += `M${at(a, b)}q${at(l * 0.5, -l * 0.6, l, -l * 0.35)}M${at(a, b)}q${at(-l * 0.6, -l * 0.4, -l, -l * 0.05)}`;
      }
      return put(x, y, stroke(d, p.c.fern.base, 4.5), z, turn);
    };
    return layer(fern(210, 1010, 8, 1.3) + fern(790, 1010, -24, 1.4) + fern(200, 330, -30, 1) + fern(800, 300, 24, 1.1) + fern(500, 1030, -10, 1), { opacity: 0.32 });
  },
  parts: {
    page: (p, w, h) => {
      const rx = p.r(6);
      return p.under(0, 0, w, h, rx, 7, 5) + (p.on('sheet') ? put(w / 2, h / 2, rect(-w / 2, -h / 2, w, h, rx, p.c.paper.dark), 1, 1.3) : '') + rect(0, 0, w, h, rx, p.face(p.c.paper)) + p.grain('paper', 0, 0, w, h, rx, p.c.paper, 0.8);
    },
  },
};

// ---------------------------------------------------------------- Word Rush: letter cubes in a neon tray
export const wordRush: PartsDesign<'wordRush'> = {
  gameId: 'game_word_001',
  key: 'wordRush',
  colors: {
    ground: { light: '#2f1569', base: '#150836', dark: '#060215' },
    ink: '#ffffff',
    grid: '#6a3df0',
    tray: { light: '#2a1260', base: '#1a0b40', dark: '#0c0424' },
    neon: { light: '#ff9ade', base: '#ff3fb8', dark: '#a0106e' },
    cube: { light: '#ffffff', base: '#dcd7f4', dark: '#8a80bd' },
    print: '#1d0f45',
    picked: { light: '#fff6a8', base: '#ffc93a', dark: '#a86a00' },
    pickedPrint: '#2b1600',
    trail: '#2ff3ff',
    highlight: '#ff5cc4',
  },
  accents: ['neon', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, glow: true },
  pattern: (p) => {
    let d = '';
    for (let v = 0; v <= 1000; v += 40) d += `M${v} 0V1000M0 ${v}H1000`;
    return stroke(d, p.c.grid.base, 1.3, { opacity: 0.2 });
  },
  parts: {
    tray: (p, w, h) => {
      const rx = p.r(26);
      const glow = p.on('glow') ? [12, 8, 4].map((s) => rect(-s, -s, w + s * 2, h + s * 2, rx + s, p.c.neon.base, { opacity: 0.13 })).join('') : '';
      return glow + rect(0, 0, w, h, rx, p.down(p.c.tray)) + rect(1.5, 1.5, w - 3, h - 3, rx, 'none', { stroke: p.c.neon.base, 'stroke-width': 3 });
    },
    cube: (p, w, h, o) => {
      const s = o.on ? p.c.picked : p.c.cube;
      const rx = p.r(w * 0.24);
      const deep = w * 0.08;
      const { shine } = p.look;
      return p.shadow(w / 2, h + deep * 0.6, w * 0.45, w * 0.13, 0.55) + rect(0, deep, w, h - deep * 0.4, rx, s.dark) + rect(0, 0, w, h - deep * 0.4, rx, p.face(s)) + (p.on('gloss') && shine > 0 ? rect(w * 0.07, h * 0.05, w * 0.86, h * 0.32, rx * 0.75, '#ffffff', { opacity: Math.min(0.9, 0.5 * shine) }) : '');
    },
  },
};

// ---------------------------------------------------------------- Crossword: the morning paper
export const crossword: PartsDesign<'crossword'> = {
  gameId: 'game_crossword_001',
  key: 'crossword',
  colors: {
    ground: { light: '#fbf6e8', base: '#f1e9d3', dark: '#cdbf9c' },
    ink: '#22201b',
    column: '#8d8265',
    ring: '#7a4a26',
    square: { light: '#fffdf5', base: '#fffdf5', dark: '#d9cfb2' },
    block: '#1c1a16',
    word: '#fde9a6',
    chosen: '#ffcf4d',
    pen: '#2c3f70',
    number: '#5a5445',
    key: { light: '#fffef8', base: '#eae0c6', dark: '#a69a78' },
    highlight: '#8f2f22',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, grain: true, gloss: true, ring: true },
  pattern: (p) => {
    let d = '';
    for (const x of [172, 336, 500, 664, 828]) d += `M${x} 0V1000`;
    let lines = '';
    for (let c = 0; c < 6; c++) for (let y = 12; y < 1000; y += 13) if ((y + c * 40) % 260 > 26) lines += `M${20 + c * 164} ${y}h${y % 5 === 2 ? 90 : 138}`;
    return stroke(d, p.c.column.base, 1.4, { opacity: 0.45 }) + stroke(lines, p.c.column.base, 3.4, { opacity: 0.1, 'stroke-linecap': 'butt' }) + (p.on('ring') ? ring(745, 905, 82, p.c.ring.base, 9, { opacity: 0.2 }) + ring(742, 903, 76, p.c.ring.base, 2, { opacity: 0.25 }) : '');
  },
  parts: {
    // n: squares in a row; blocks: the black squares' numbers.
    grid: (p, w, h, o) => {
      const n = Number(o.n);
      const step = (w - 3) / n;
      let blocks = '';
      for (const b of String(o.blocks ?? '').split(' ').filter(Boolean)) blocks += `M${at(2 + (Number(b) % n) * step, 2 + Math.floor(Number(b) / n) * step)}h${at(step)}v${at(step)}h${at(-step)}z`;
      let lines = '';
      for (let i = 1; i < n; i++) lines += `M${at(1.5 + i * step, 2)}V${at(h - 2)}M2 ${at(1.5 + i * step)}H${at(w - 2)}`;
      return p.under(0, 0, w, h, p.r(3), 5, 4) + rect(0, 0, w, h, p.r(3), p.c.block.base) + rect(2, 2, w - 4, h - 4, 0, p.c.square.base) + p.grain('paper', 2, 2, w - 4, h - 4, 0, p.c.square, 0.5) + stroke(lines, p.c.block.base, 1, { 'stroke-linecap': 'butt', opacity: 0.75 }) + shape(blocks, p.c.block.base);
    },
    key: key(0.16, (p) => p.c.key),
  },
};

// ---------------------------------------------------------------- Cryptogram: a spy's desk at night
export const cryptogram: PartsDesign<'cryptogram'> = {
  gameId: 'game_cryptogram_001',
  key: 'cryptogram',
  colors: {
    ground: { light: '#4b5a4c', base: '#263128', dark: '#0d120e' },
    ink: '#f3ecd4',
    lamp: '#ffe9a8',
    paper: { light: '#f4e8c6', base: '#e6d5a8', dark: '#a88f58' },
    print: '#1f1a10',
    code: '#76591f',
    solved: '#a3241c',
    stamp: '#b3261e',
    chosen: '#ffc93a',
    key: { light: '#f9f3e2', base: '#ddd2b2', dark: '#7d7355' },
    keyRim: { light: '#d6d6cd', base: '#9b9b92', dark: '#45453f' },
    keyPrint: '#23211a',
    highlight: '#ffc93a',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, stamp: true, lamp: true, grain: true },
  pattern: (p) => p.grain('cloth', 0, 0, 1000, 1000, 0, p.c.ground, 0.5) + (p.on('lamp') ? oval(500, 330, 420, 330, p.defs.radial([[0, p.c.lamp.base, 0.4], [0.6, p.c.lamp.base, 0.12], [1, p.c.lamp.base, 0]])) : ''),
  parts: {
    // A stamp in the corner of the page.
    stamp: (p, w, h) => (p.on('stamp') ? put(w / 2, h / 2, ring(0, 0, w * 0.46, p.c.stamp.base, w * 0.05) + ring(0, 0, w * 0.36, p.c.stamp.base, w * 0.02) + shape(`M0 ${at(-w * 0.24)}L${at(w * 0.07, -w * 0.08)}L${at(w * 0.24, -w * 0.07)}L${at(w * 0.11, w * 0.05)}L${at(w * 0.15, w * 0.22)}L0 ${at(w * 0.13)}L${at(-w * 0.15, w * 0.22)}L${at(-w * 0.11, w * 0.05)}L${at(-w * 0.24, -w * 0.07)}L${at(-w * 0.07, -w * 0.08)}z`, p.c.stamp.base), 1, -14, { opacity: 0.55 }) : ''),
    // A round typewriter key; a wide one for the last key.
    key: (p, w, h) => {
      const r = Math.min(w, h) / 2;
      const deep = r * 0.16;
      const y = (h - r * 2) / 2;
      const box = (g: number, dy: number, fill: string) => rect(g, y + g + dy, w - g * 2, (r - g) * 2, r - g, fill);
      return p.shadow(w / 2, h, w * 0.44, h * 0.08, 0.4) + box(0, deep, '#0a0d0b') + box(0, 0, p.down(p.c.keyRim)) + box(r * 0.16, 0, p.face(p.c.key)) + p.glint(w * 0.38, y + r * 0.5, r * 0.34, r * 0.15, 0.6, -20);
    },
  },
};

// ---------------------------------------------------------------- Guess Five: a station's departure board
const guessTone = (p: Brush, o: PartOptions): Shades => (o.mark === 'place' ? p.c.right : o.mark === 'elsewhere' ? p.c.near : o.mark === 'absent' ? p.c.wrong : p.c.flap);
export const guessFive: PartsDesign<'guessFive'> = {
  gameId: 'game_guess_five_001',
  key: 'guessFive',
  colors: {
    ground: { light: '#54606e', base: '#2b333d', dark: '#12161b' },
    ink: '#f4f6f8',
    frame: { light: '#a9b2bc', base: '#5f6973', dark: '#2d343b' },
    board: '#0c0e11',
    flap: { light: '#474d56', base: '#31363e', dark: '#15181c' },
    print: '#ffffff',
    right: { light: '#2a9d5f', base: '#17733f', dark: '#0a4424' },
    near: { light: '#ffd95a', base: '#f0b41e', dark: '#8a6200' },
    nearPrint: '#241a00',
    wrong: { light: '#20242a', base: '#171a1f', dark: '#08090b' },
    wrongPrint: '#a7b0ba',
    highlight: '#ffd23f',
  },
  accents: ['highlight'],
  boards: ['frame'],
  show: { ground: true, pattern: true, grain: true, gloss: true, frame: true, split: true },
  pattern: (p) => stroke('M300 0V420M700 0V420', p.c.ground.dark, 16, { opacity: 0.8 }) + stroke('M296 0V420M696 0V420', p.c.ground.light, 2.5, { opacity: 0.4 }),
  parts: {
    board: (p, w, h) => {
      const f = 8;
      const rx = p.r(12);
      const bolts = [f / 2 + 1, w - f / 2 - 1].flatMap((x) => [f / 2 + 1, h - f / 2 - 1].map((y) => disc(x, y, 2, p.c.frame.dark))).join('');
      return p.on('frame') ? p.slab(0, 0, w, h, rx, p.c.frame, { depth: 5, texture: 'brushed', strength: 0.6 }) + rect(f, f, w - f * 2, h - f * 2, rx * 0.6, p.c.board.base) + bolts : rect(0, 0, w, h, rx, p.c.board.base);
    },
    flap: (p, w, h, o) => {
      const s = guessTone(p, o);
      const rx = p.r(w * 0.1);
      const split = p.on('split') ? rect(0, h / 2 - 0.9, w, 1.8, 0, '#000000', { opacity: 0.55 }) + rect(-1.5, h * 0.42, 3, h * 0.16, 1, p.c.frame.base) + rect(w - 1.5, h * 0.42, 3, h * 0.16, 1, p.c.frame.base) : '';
      return rect(0, 2, w, h, rx, s.dark) + rect(0, 0, w, h, rx, p.face(s)) + p.rim(0, 0, w, h, rx, 0.3, 1) + (o.now ? rect(1, 1, w - 2, h - 2, rx, 'none', { stroke: p.c.highlight.base, 'stroke-width': 1.6, opacity: 0.75 }) : '') + split;
    },
    key: key(0.16, guessTone),
  },
};

// ---------------------------------------------------------------- Hangman: lanterns by the river
export const hangman: PartsDesign<'hangman'> = {
  gameId: 'game_hangman_001',
  key: 'hangman',
  colors: {
    ground: { light: '#26396f', base: '#16224d', dark: '#0a1130' },
    ink: '#fff6df',
    star: '#ffffff',
    dusk: '#d9705a',
    hills: '#101634',
    river: { light: '#33457f', base: '#1f2d5c', dark: '#0c1436' },
    lantern: { light: '#fff6c4', base: '#ffc24d', dark: '#f07a1c' },
    out: { light: '#5b6380', base: '#414964', dark: '#262c44' },
    wood: '#2c1710',
    tassel: '#d1502f',
    line: '#ffe3b0',
    key: { light: '#3b4b8a', base: '#2a386e', dark: '#141d42' },
    keyHit: { light: '#ffc06a', base: '#ff9d3a', dark: '#9a4c06' },
    keyMiss: { light: '#141c40', base: '#111838', dark: '#070b1f' },
    print: '#ffffff',
    hitPrint: '#2b1300',
    highlight: '#ffb84a',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, glow: true, stars: true },
  pattern: (p) => {
    let stars = '';
    for (let k = 0; k < 46; k++) stars += `M${(k * 211) % 1000} ${(k * 137) % 420}h0`;
    let ripples = '';
    for (let k = 0; k < 16; k++) ripples += `M${220 + ((k * 173) % 480)} ${705 + k * 18}h${40 + ((k * 37) % 70)}`;
    return (
      rect(0, 380, 1000, 300, 0, p.fade([[0, p.c.dusk.base, 0], [1, p.c.dusk.base, 0.6]])) +
      (p.on('stars') ? stroke(stars, p.c.star.base, 3, { opacity: 0.7 }) : '') +
      shape('M0 650q120-90 260-40 110-90 260-10 130-80 260-10 100-60 220 0V700H0z', p.c.hills.base) +
      rect(0, 680, 1000, 320, 0, p.down(p.c.river)) +
      stroke(ripples, p.c.lantern.base, 4, { opacity: 0.18 })
    );
  },
  parts: {
    // One lantern on its hook, lit or not. Twice as tall as it is wide.
    lantern: (p, w, h, o) => {
      const s = o.lit ? p.c.lantern : p.c.out;
      const glow = o.lit && p.on('glow') ? disc(0, 36, 42, p.defs.radial([[0, p.c.lantern.base, 0.6], [1, p.c.lantern.base, 0]])) : '';
      const fill = o.lit ? p.defs.radial([[0, s.light], [0.45, s.base], [1, s.dark]], { cx: 0.5, cy: 0.58, r: 0.62 }) : p.lit(s);
      return put(w / 2, h * 0.05, glow + stroke('M0-6V8', p.c.wood.base, 2.5) + shape('M-20 13H20Q30 36 20 60H-20Q-30 36-20 13z', fill) + stroke('M-10 13Q-15 36-10 60M10 13Q15 36 10 60M-25 36H25', s.dark, 1.4, { opacity: 0.8 }) + rect(-13, 6, 26, 8, 3, p.c.wood.base) + rect(-14, 59, 28, 7, 3, p.c.wood.base) + stroke('M0 66v14M-4 73v12M4 73v12', o.lit ? p.c.tassel.base : s.dark, 2.2) + p.glint(-8, 26, 4, 9, 0.35, 8), Math.min(w / 56, h / 96));
    },
    key: key(0.28, (p, o) => (o.state === 'hit' ? p.c.keyHit : o.state === 'miss' ? p.c.keyMiss : p.c.key)),
  },
};

// ---------------------------------------------------------------- Letter Hive: honeycomb
/** A hexagon standing on its point, filling a box. */
const hexagon = (w: number, h: number, inset = 0): string => {
  const [a, b, l, r, t] = [h * 0.25 + inset * 0.58, h * 0.75 - inset * 0.58, inset, w - inset, inset * 1.15];
  return `M${at(w / 2, t)}L${at(r, a)}L${at(r, b)}L${at(w / 2, h - t)}L${at(l, b)}L${at(l, a)}z`;
};
export const letterHive: PartsDesign<'letterHive'> = {
  gameId: 'game_letter_hive_001',
  key: 'letterHive',
  colors: {
    ground: { light: '#ffe9a6', base: '#ffce5c', dark: '#dd9017' },
    ink: '#3d1f00',
    comb: '#c97a10',
    drip: { light: '#ffb52e', base: '#ee9410', dark: '#c96a00' },
    wax: { light: '#ffe596', base: '#f8bf47', dark: '#a86208' },
    print: '#4a2600',
    honey: { light: '#e0780c', base: '#b25500', dark: '#6b2f00' },
    honeyPrint: '#fff8dc',
    highlight: '#7a3f08',
  },
  accents: ['honey', 'highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, drips: true },
  pattern: (p) => {
    let d = '';
    for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) d += `M${at(c * 88 + (r % 2) * 44, r * 76 - 48)}l38 22v44l-38 22-38-22v-44z`;
    let drips = 'M0 0';
    for (let k = 0; k < 13; k++) drips += `V${k ? 18 : 22}q${k % 3 === 1 ? '4 62 22 62 18 0 22-62 6-14 32 0' : k % 3 === 2 ? '6 34 20 34 14 0 20-34 10-10 36 0' : '4 88 20 88 16 0 20-88 8-16 36 0'}`;
    return stroke(d, p.c.comb.base, 4, { opacity: 0.24 }) + (p.on('drips') ? shape(`${drips}V0z`, p.down(p.c.drip)) : '');
  },
  parts: {
    cell: (p, w, h, o) => {
      const s = o.middle ? p.c.honey : p.c.wax;
      const deep = w * 0.07;
      const { shine } = p.look;
      const corner = { 'stroke-linejoin': 'round', 'stroke-width': p.r(w * 0.1) };
      const hex = hexagon(w, h, p.r(w * 0.05));
      return (
        p.shadow(w * 0.52, h * 0.94, w * 0.4, h * 0.1, 0.4) +
        put(0, deep, shape(hex, s.dark, { stroke: s.dark, ...corner })) +
        shape(hex, s.base, { stroke: s.base, ...corner }) +
        shape(hex, p.defs.radial([[0, s.light], [0.75, s.base], [1, s.base]], { cx: 0.4, cy: 0.3, r: 0.75 })) +
        (p.on('gloss') && shine > 0 ? shape(hexagon(w, h, w * 0.1), 'none', { stroke: '#ffffff', 'stroke-width': w * 0.02, opacity: Math.min(1, 0.4 * shine) }) : '') +
        p.glint(w * 0.34, h * 0.24, w * 0.14, w * 0.045, 0.6, -28)
      );
    },
  },
};

// ---------------------------------------------------------------- Unscramble: magnets on the fridge
export const unscramble: PartsDesign<'unscramble'> = {
  gameId: 'game_unscramble_001',
  key: 'unscramble',
  colors: {
    ground: { light: '#f3f8f7', base: '#dbe8e6', dark: '#a9bfbc' },
    ink: '#1f3a38',
    steel: '#8fa5a3',
    magnet1: { light: '#ff7b6b', base: '#d92f2a', dark: '#8f1512' },
    magnet2: { light: '#ffcf47', base: '#e08a00', dark: '#8a5200' },
    magnet3: { light: '#4fc47d', base: '#178246', dark: '#0a4a26' },
    magnet4: { light: '#5db4ff', base: '#1869c9', dark: '#0b3d7d' },
    magnet5: { light: '#c08bff', base: '#7434cf', dark: '#421683' },
    magnet6: { light: '#ff8fc7', base: '#d9318c', dark: '#8a1553' },
    given: '#1869c9',
    solved: '#1d9450',
    missed: '#d97a00',
    highlight: '#1869c9',
  },
  accents: ['highlight'],
  boards: [],
  show: { ground: true, pattern: true, gloss: true, handle: true },
  pattern: (p) => {
    const handle = (y: number, h: number) => rect(806, y + 6, 26, h, 12, '#000000', { opacity: 0.12 }) + rect(800, y, 24, h, 12, p.c.steel.base) + rect(800, y, 9, h, 5, '#ffffff', { opacity: 0.6 });
    return shape('M300 0H520L330 1000H110z', '#ffffff', { opacity: 0.45 }) + rect(0, 640, 1000, 5, 0, p.c.steel.base, { opacity: 0.8 }) + rect(0, 645, 1000, 4, 0, '#ffffff') + (p.on('handle') ? layer(handle(470, 150) + handle(668, 130), { opacity: 0.45 }) : '');
  },
  parts: {
    // A letter that is a magnet; faded once it has been used.
    magnet: (p, w, h, o) => {
      const s = p.c[`magnet${(Number(o.i) % 6) + 1}`];
      const letter = String(o.letter ?? '');
      if (!letter) return '';
      const wide = 'MW'.includes(letter);
      const text = (dx: number, dy: number, fill: string, more = {}) => words(w / 2 + dx, h * 0.84 + dy, letter, h * (wide ? 0.86 : 1), fill, { 'font-weight': 800, ...more });
      const k = p.look.shadow;
      return layer((k > 0 ? text(w * 0.05, h * 0.1, '#000000', { opacity: Math.min(0.5, 0.22 * k) }) : '') + text(0, h * 0.055, s.dark) + text(0, h * 0.028, s.dark) + (p.on('gloss') && p.look.shine > 0 ? text(-w * 0.015, -h * 0.02, '#ffffff', { opacity: Math.min(1, 0.8 * p.look.shine) }) : '') + text(0, 0, p.down(s)), { transform: `rotate(${((Number(o.i) * 37) % 17) - 8} ${at(w / 2)} ${at(h / 2)})`, opacity: o.used ? 0.16 : undefined });
    },
    slot: (p, w, h, o) => {
      const c = o.look === 'solved' ? p.c.solved.base : o.look === 'missed' ? p.c.missed.base : o.look === 'given' ? p.c.given.base : p.c.steel.base;
      const rx = p.r(w * 0.16);
      return rect(0, 0, w, h, rx, o.look === 'empty' || o.look === 'typed' ? '#ffffff' : c, { opacity: o.look === 'empty' || o.look === 'typed' ? 0.5 : 0.18 }) + rect(1, 1, w - 2, h - 2, rx, 'none', { stroke: c, 'stroke-width': 1.6, 'stroke-dasharray': o.look === 'empty' ? '4 4' : undefined, opacity: 0.85 }) + rect(w * 0.12, h * 0.9, w * 0.76, 2.5, 1.2, c);
    },
  },
};

// ---------------------------------------------------------------- Word Grid: maple tiles on a woven board
export const wordGrid: PartsDesign<'wordGrid'> = {
  gameId: 'game_word_grid_001',
  key: 'wordGrid',
  colors: {
    ground: { light: '#7b4a63', base: '#4a2539', dark: '#200d18' },
    ink: '#fff0e2',
    frame: { light: '#a86a88', base: '#7d4662', dark: '#2f1623' },
    square: { light: '#f0e9d9', base: '#e6ddc8', dark: '#cabc9a' },
    tripleWord: '#e2574c',
    doubleWord: '#f29ab0',
    tripleLetter: '#3f9ec9',
    doubleLetter: '#9ad0e8',
    squarePrint: '#3a2430',
    tile: { light: '#fae2b4', base: '#e8bd7c', dark: '#8a5a22' },
    print: '#3b1f0a',
    yours: '#ffd95a',
    theirs: '#ff8a5c',
    rack: { light: '#a8683c', base: '#6d3a1c', dark: '#34180a' },
    highlight: '#ffd95a',
  },
  accents: ['highlight'],
  boards: ['tile'],
  show: { ground: true, pattern: true, grain: true, gloss: true, frame: true, weave: true },
  pattern: (p) => {
    let d = '';
    for (let y = 0; y < 1000; y += 50) for (let x = (y / 50) % 2 ? 0 : 50; x < 1000; x += 100) d += `M${x} ${y}l25 25-25 25-25-25z`;
    return stroke(d, p.c.ground.light, 1.6, { opacity: 0.35 });
  },
  parts: {
    // n: squares in a row; w3, w2, l3, l2: the premium squares' numbers.
    board: (p, w, h, o) => {
      const n = Number(o.n);
      const step = w / n;
      const box = (list: unknown) => String(list ?? '').split(' ').filter(Boolean).map((b) => `M${at((Number(b) % n) * step + 0.8, Math.floor(Number(b) / n) * step + 0.8)}h${at(step - 1.6)}v${at(step - 1.6)}h${at(1.6 - step)}z`).join('');
      let weave = '';
      if (p.on('weave')) for (let y = 0; y < h; y += 6) weave += `M0 ${at(y + 1.5)}H${at(w)}`;
      let across = '';
      if (p.on('weave')) for (let x = 0; x < w; x += 6) across += `M${at(x + 1.5)} 0V${at(h)}`;
      let lines = '';
      for (let i = 1; i < n; i++) lines += `M${at(i * step)} 0V${at(h)}M0 ${at(i * step)}H${at(w)}`;
      const f = 7;
      return (
        (p.on('frame') ? p.slab(-f, -f, w + f * 2, h + f * 2, p.r(9), p.c.frame, { depth: 5 }) : '') +
        rect(0, 0, w, h, 0, p.c.square.base) +
        stroke(weave, p.c.square.dark, 1.3, { 'stroke-dasharray': '3 3', 'stroke-linecap': 'butt', opacity: 0.6 }) +
        stroke(across, p.c.square.light, 1.3, { 'stroke-dasharray': '3 3', 'stroke-linecap': 'butt', opacity: 0.8 }) +
        shape(box(o.w3), p.c.tripleWord.base) + shape(box(o.w2), p.c.doubleWord.base) + shape(box(o.l3), p.c.tripleLetter.base) + shape(box(o.l2), p.c.doubleLetter.base) +
        stroke(lines, p.c.frame.base, 1, { 'stroke-linecap': 'butt', opacity: 0.55 })
      );
    },
    // edge: a coloured edge for a tile just laid by you or the other player, or one that is chosen.
    tile: (p, w, h, o) => {
      const s = p.c.tile;
      const rx = p.r(w * 0.14);
      const deep = w * 0.09;
      const edge = o.edge === 'you' || o.edge === 'chosen' ? p.c.yours.base : o.edge === 'cpu' ? p.c.theirs.base : o.edge === 'swap' ? p.c.tripleWord.base : '';
      return p.shadow(w * 0.53, h * 0.97, w * 0.45, w * 0.12, 0.45) + rect(0, deep, w, h - deep, rx, s.dark) + rect(0, 0, w, h - deep, rx, p.across({ ...s, dark: mix(s.base, s.dark, 0.25) })) + (w > 30 ? p.grain('plank', 0, 0, w, h - deep, rx, s, 0.5) : '') + p.rim(0, 0, w, h - deep, rx, 0.7, 1) + (edge ? rect(0.8, 0.8, w - 1.6, h - 1.6, rx, 'none', { stroke: edge, 'stroke-width': Math.max(1.6, w * 0.07) }) : '');
    },
    rack: (p, w, h) => p.under(0, 0, w, h, p.r(6), 5, 4) + rect(0, 0, w, h, p.r(6), p.down(p.c.rack)) + p.grain('plank', 0, 0, w, h, p.r(6), p.c.rack, 0.8) + p.rim(0, 0, w, h, p.r(6), 0.35),
  },
};

// ---------------------------------------------------------------- Word Ladder: a rope ladder into the clouds
export const wordLadder: PartsDesign<'wordLadder'> = {
  gameId: 'game_word_ladder_001',
  key: 'wordLadder',
  colors: {
    ground: { light: '#a9daf6', base: '#7cc0ee', dark: '#3f8fd4' },
    ink: '#0d2c4a',
    cloud: '#ffffff',
    dawn: '#ffe2c0',
    rope: { light: '#f0d6a2', base: '#d8b06c', dark: '#7a5526' },
    rung: { light: '#dca064', base: '#b0763c', dark: '#5e3812' },
    tile: { light: '#fffdf6', base: '#fff3da', dark: '#c9ab78' },
    changed: { light: '#ffe48a', base: '#ffd24a', dark: '#b07f08' },
    target: { light: '#ffc9a8', base: '#ffb185', dark: '#b5562c' },
    print: '#4a2a0c',
    placed: '#1d8f4e',
    key: { light: '#ffffff', base: '#eaf5fd', dark: '#7ba4c4' },
    highlight: '#c2333a',
  },
  accents: ['highlight'],
  boards: ['rung'],
  show: { ground: true, pattern: true, grain: true, gloss: true, rope: true },
  pattern: (p) => {
    const c = p.c.cloud.base;
    return rect(0, 500, 1000, 500, 0, p.fade([[0, p.c.dawn.base, 0], [1, p.c.dawn.base, 0.85]])) + cloud(230, 210, 1.8, c, 0.6) + cloud(800, 380, 2.1, c, 0.5) + cloud(180, 640, 2.2, c, 0.55) + cloud(810, 820, 1.9, c, 0.7) + cloud(500, 60, 2.4, c, 0.65);
  },
  parts: {
    // Long enough for any ladder; the view cuts it to size.
    rope: (p, w, h) => {
      if (!p.on('rope')) return '';
      let d = `M${at(w / 2)} 0`;
      for (let y = 0, k = 0; y < h; y += 22, k++) d += `q${k % 2 ? -2.5 : 2.5} 11 0 22`;
      return stroke(d, p.c.rope.dark, w * 0.62) + stroke(d, p.c.rope.base, w * 0.42) + stroke(d, p.c.rope.light, w * 0.36, { 'stroke-dasharray': '4 5', 'stroke-linecap': 'butt' });
    },
    rung: (p, w, h, o) => layer(p.shadow(w / 2, h * 0.92, w * 0.48, h * 0.16, 0.25) + p.slab(0, h * 0.12, w, h * 0.68, p.r(h * 0.2), p.c.rung, { depth: h * 0.09, texture: 'plank', strength: 0.9, shadow: false, rim: 0.4 }), { opacity: o.ghost ? 0.35 : undefined }),
    tile: (p, w, h, o) => {
      const rx = p.r(w * 0.18);
      if (o.tone === 'empty') return rect(0, 0, w, h, rx, p.c.tile.base, { opacity: 0.4 }) + rect(1, 1, w - 2, h - 2, rx, 'none', { stroke: p.c.tile.dark, 'stroke-width': 1.4, 'stroke-dasharray': '4 4' });
      const s = o.tone === 'changed' ? p.c.changed : o.tone === 'target' ? p.c.target : p.c.tile;
      return rect(0, 2, w, h - 1, rx, s.dark) + rect(0, 0, w, h - 1, rx, p.face(s)) + p.rim(0, 0, w, h - 1, rx, 0.6, 1.2) + (o.tone === 'placed' ? rect(w * 0.2, h * 0.86, w * 0.6, 3, 1.5, p.c.placed.base) : '') + (o.tone === 'draft' ? rect(1, 1, w - 2, h - 2, rx, 'none', { stroke: p.c.highlight.base, 'stroke-width': 2.4 }) : '');
    },
    key: key(0.2, (p, o) => (o.go ? { light: p.c.highlight.light, base: p.c.highlight.base, dark: p.c.highlight.dark } : p.c.key)),
  },
};
