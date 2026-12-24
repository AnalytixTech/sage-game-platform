import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ayoRules, AyoState } from '@sagegames/game-ayo';
import { richArt } from '@sagegames/art';
import { ayoBoardFrames, GraphicsConfig, resolveLook } from '@sagegames/react-headless';
import { AYO_FOOT, ayoLayout, seedSpots, Sowing, sowingStep, stillBoard } from '../src/designs/ayo';
import { draughtsLayout } from '../src/designs/draughts';
import { whotFan, whotSizes } from '../src/designs/whot';
import { statesDuringPlay } from '../../../test/support/autoplay';
import { PART_SCENES } from '../../../test/support/partScenes';
import { drawRich } from '../../../test/support/richBoards';

/** Finishes a design has nothing for. */
const NO_FINISH: Record<string, string[]> = { hex: ['corners'], chineseCheckers: ['corners'], pegSolitaire: ['corners'], cryptogram: ['corners'] };

const games = Object.values(richArt.games);
const draw = (gameId: string, config?: GraphicsConfig, room?: Record<string, unknown>) => drawRich(richArt, gameId, config, room);

describe.each(games.map((g) => [g.key, g] as const))('%s', (key, game) => {
  const plain = draw(game.gameId);
  const own = (look: object): GraphicsConfig => ({ games: { [key]: look } }) as GraphicsConfig;

  it('draws real numbers and colours', () => {
    expect(plain).not.toMatch(/NaN|undefined|Infinity|\[object/);
    // Every gradient, filter and clip it points at is there.
    for (const [, id] of plain.matchAll(/url\(#(\w+)\)/g)) expect(plain).toContain(`id="${id}"`);
  });

  it.each(Object.keys(game.colors))('can change the colour of: %s', (name) => {
    const out = draw(game.gameId, own({ colors: { [name]: { base: '#12fe34', light: '#12fe35', dark: '#12fe36' } } }));
    expect(out).not.toBe(plain);
  });

  // The hand of seeds only shows while a move plays, which the sowing tests below follow.
  it.each(Object.keys(game.show).filter((name) => name !== 'hand' && name !== 'ground'))('can hide: %s', (name) => {
    expect(draw(game.gameId, own({ show: { [name]: false } }))).not.toBe(plain);
  });

  // Not every design has something for each finish: a round board has no corners, and a glass one no grain.
  const without: Record<string, string[]> = { whot: ['shine'], ...NO_FINISH };
  it.each(['shading', 'grain', 'shine', 'shadow', 'corners'].filter((f) => !without[key]?.includes(f) && !(f === 'grain' && !('grain' in game.show)) && !(f === 'shine' && game.Part && !('gloss' in game.show))))('can turn down: %s', (finish) => {
    expect(draw(game.gameId, own({ [finish]: 0 }))).not.toBe(plain);
  });

  it('takes an accent, and a material when it has a wooden board', () => {
    if (game.accents.length) expect(draw(game.gameId, { accent: '#1d8f6d' })).not.toBe(plain);
    if (game.boards.length) for (const boards of ['ebony', 'stone', 'night'] as const) expect(draw(game.gameId, { boards })).not.toBe(plain);
    expect(resolveLook(game, { boards: 'iroko' }, richArt.materials).grain).toBe(1);
  });

  it('fits a landscape phone and waits quietly to be measured', () => {
    expect(draw(game.gameId, {}, { width: 548, height: 330, wide: true })).not.toMatch(/NaN|Infinity/);
    expect(draw(game.gameId, {}, { width: 0, height: 0 })).not.toMatch(/NaN|Infinity/);
  });
});

it.each(games.filter((g) => g.Part).map((g) => [g.key, g] as const))('%s: every part of the design is in the tests, and none is unknown', (key, game) => {
  expect([...new Set(PART_SCENES[key].map(([part]) => part))].sort()).toEqual([...game.partNames!].sort());
});

it('the design guide lists every colour and part, and no others', () => {
  const read = (name: string) => fs.readFileSync(path.resolve(__dirname, '../../../docs', name), 'utf8');
  const guides = { Board: read('DESIGN_GUIDE.md'), Part: read('GRAPHICS_REFERENCE.md') };
  for (const { key, colors, show, Board } of games) {
    const section = guides[Board ? 'Board' : 'Part'].split(`**\`${key}\`**`)[1].split(/\n## |\n\*\*`|\nWithout `react-native-svg`/)[0];
    const [, colorTable, showTable] = section.split(/\| `(?:colors|show)` \|/);
    const names = (table: string) => [...table.matchAll(/^\| `(\w+)` \|/gm)].map(([, name]) => name);
    expect(names(colorTable)).toEqual(Object.keys(colors));
    expect(names(showTable)).toEqual(Object.keys(show));
  }
});

describe('layouts', () => {
  it('keeps Ayo on the screen, with pits big enough to tap', () => {
    for (const [w, h, tall] of [[288, 420, true], [358, 560, true], [358, 720, true], [560, 330, false], [760, 700, true]] as const) {
      const l = ayoLayout(w, h, tall);
      expect(l.w).toBeLessThanOrEqual(w + 0.5);
      if (h > 480) expect(l.h + AYO_FOOT).toBeLessThanOrEqual(h + 0.5);
      for (const s of l.spots.slice(0, 12)) expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(40);
      for (const s of l.spots) expect(s.x - s.w / 2 >= 0 && s.x + s.w / 2 <= l.w && s.y - s.h / 2 >= 0 && s.y + s.h / 2 <= l.h).toBe(true);
    }
  });

  it('keeps seeds inside their pit', () => {
    for (let n = 1; n <= 40; n++)
      for (const [w, h] of [[116, 72], [72, 116]])
        for (const s of seedSpots(n, w, h, 3, false, 1)) expect((s.x / (w / 2)) ** 2 + (s.y / (h / 2)) ** 2).toBeLessThan(1);
  });

  it('keeps Draughts inside the width, on both board sizes', () => {
    for (const n of [8, 10])
      for (const w of [288, 358, 390, 640]) {
        const l = draughtsLayout(n, w, 640, true);
        expect(l.side).toBeLessThanOrEqual(w);
        expect(l.cell).toBeGreaterThanOrEqual(24);
      }
    expect(draughtsLayout(10, 358, 380, true).tray).toBe(0);
  });

  it('leaves every Whot card enough to tap, on the screen', () => {
    for (const width of [288, 358, 640])
      for (let n = 1; n <= 24; n++) {
        const { card } = whotSizes(width, 500, false);
        const { cards } = whotFan(n, width, card, true);
        expect(cards).toHaveLength(n);
        cards.forEach((c, i) => {
          expect(c.x).toBeGreaterThanOrEqual(0);
          expect(c.x + card).toBeLessThanOrEqual(width);
          const next = cards[i + 1];
          if (next && next.x > c.x) expect(next.x - c.x).toBeGreaterThanOrEqual(39);
        });
      }
  });
});

describe('seeds in the hand', () => {
  it('are always the ones missing from the board, and the hand is over a real pit', () => {
    const states = statesDuringPlay(ayoRules, 'hand', {}, 30) as AyoState[];
    let held = 0;
    let flights = 0;
    for (let i = 1; i < states.length; i++) {
      let shown = states[i - 1];
      let sowing: Sowing = stillBoard(shown);
      const total = sowing.total;
      for (const { state } of ayoBoardFrames(states[i - 1], states[i]) ?? []) {
        sowing = sowingStep(shown, state, sowing);
        shown = state;
        const onBoard = [...state.pits, ...state.stores].reduce((a, b) => a + b, 0);
        expect(sowing.total).toBe(total);
        expect(sowing.hand?.seeds ?? 0).toBe(total - onBoard);
        if (sowing.hand) expect(sowing.hand.at >= 0 && sowing.hand.at < 14 && ++held > 0).toBe(true);
        if (sowing.flight) flights++;
      }
      expect(sowing.hand).toBeNull();
    }
    expect(held).toBeGreaterThan(20);
    expect(flights).toBeGreaterThan(0);
  });
});
