import { describe, expect, it } from 'vitest';
import { TANGRAM_BOARD, TANGRAM_TARGETS, tangramCentre, tangramPiecePolygon, tangramRules as rules, TangramState } from '@sagegames/game-tangram';
import {
  defaultGuides,
  defaultLabels,
  TANGRAM_FIELD,
  TANGRAM_PIECE_COLORS,
  TANGRAM_TRAY,
  tangramDrop,
  tangramEvents,
  tangramFlipped,
  tangramGuide,
  tangramHintPolygons,
  tangramNudged,
  tangramPath,
  tangramPieceAt,
  tangramPieceCentre,
  tangramPieceName,
  tangramPiecePolygons,
  tangramSnap,
  tangramStatus,
  tangramText,
  tangramTrayPolygon,
  tangramTurned,
  tangramWords,
} from '@sagegames/react-headless';

const init = (config: Record<string, unknown> = {}, seed = 'headless') => rules.init(seed, rules.parseConfig({ level: 'easy', ...config }));
const act = (s: TangramState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);
const findTarget = (id: string, level: 'easy' | 'medium' | 'hard') => {
  for (let i = 0; i < 400; i++) {
    const s = init({ level }, `t-${id}-${i}`);
    if (s.targetId === id) return s;
  }
  throw new Error(id);
};
const inside = (poly: readonly (readonly [number, number])[], x0: number, y0: number, x1: number, y1: number) => poly.every(([x, y]) => x >= x0 - 1e-9 && y >= y0 - 1e-9 && x <= x1 + 1e-9 && y <= y1 + 1e-9);

describe('tangram headless', () => {
  it('has a guide with both switch settings, and its own words', () => {
    expect(defaultGuides[rules.gameId]).toBe(tangramGuide);
    expect(Object.keys(tangramGuide.switches!)).toEqual(['pieceHints=true', 'pieceHints=false']);
    expect(tangramWords(defaultLabels)).toEqual(tangramText);
    expect(TANGRAM_PIECE_COLORS).toHaveLength(7);
    expect(new Set(TANGRAM_PIECE_COLORS).size).toBe(7);
  });

  it('lays out a tray slot for each piece below the board, none overlapping', () => {
    const s = init();
    expect(TANGRAM_TRAY).toHaveLength(7);
    const polys = tangramPiecePolygons(s);
    polys.forEach((poly, i) => {
      expect(inside(poly, 0, TANGRAM_FIELD.trayTop, TANGRAM_FIELD.width, TANGRAM_FIELD.height)).toBe(true);
      const [cx, cy] = tangramCentre(poly);
      expect(tangramPieceAt(s, cx, cy)).toBe(i);
    });
    for (let i = 1; i < 7; i++) expect(TANGRAM_TRAY[i].cx - TANGRAM_TRAY[i].w / 2).toBeGreaterThan(TANGRAM_TRAY[i - 1].cx + TANGRAM_TRAY[i - 1].w / 2);
    // A turned or flipped tray piece still fits its slot.
    for (let rot = 0; rot < 8; rot++) {
      const poly = tangramTrayPolygon(0, 'large', { rot, flip: rot % 3 === 0 });
      const slot = TANGRAM_TRAY[0];
      expect(inside(poly, slot.cx - slot.w / 2, slot.cy - slot.h / 2, slot.cx + slot.w / 2, slot.cy + slot.h / 2)).toBe(true);
    }
    expect(tangramPieceAt(s, 5, 4)).toBe(-1);
  });

  it('snaps square pieces to whole units and diagonal pieces to the shape’s 45° grid', () => {
    const s = findTarget('square', 'hard');
    const at = tangramSnap('small', { rot: 0, flip: false }, 3.2, 2.9, s.origin)!;
    expect(at.x[1]).toBe(0);
    expect(at.y[1]).toBe(0);
    expect(at.x[0] % 2).toBe(0);
    const diag = tangramSnap('small', { rot: 1, flip: false }, 3.2, 2.9, s.origin)!;
    expect(diag.x[0]).toBe(2 * s.origin[0]);
    expect(diag.y[0]).toBe(2 * s.origin[1]);
    expect(Math.abs(diag.x[1] - diag.y[1]) % 4).toBe(0);
    // Never off the board: a piece pushed past an edge comes back inside.
    const edge = tangramSnap('large', { rot: 3, flip: true }, -2, 50, s.origin)!;
    expect(inside(tangramPiecePolygon({ kind: 'large', ...edge }), 0, 0, TANGRAM_BOARD.width, TANGRAM_BOARD.height)).toBe(true);
  });

  it('a piece dropped near its spot lands exactly on it, on every shape', () => {
    for (const target of TANGRAM_TARGETS) {
      const s = findTarget(target.id, target.level);
      for (const slot of s.solution) {
        const [cx, cy] = tangramCentre(tangramPiecePolygon(slot));
        const at = tangramSnap(slot.kind, { rot: slot.rot, flip: slot.flip }, cx + 0.2, cy - 0.15, s.origin);
        expect(at).toEqual({ x: slot.x, y: slot.y, rot: slot.rot, flip: slot.flip });
      }
    }
  });

  it('solves a shape by dragging every piece from the tray', () => {
    let s = findTarget('tent', 'hard');
    const used = new Set<number>();
    for (const slot of s.solution) {
      const piece = s.pieces.findIndex((p, i) => p.kind === slot.kind && !used.has(i));
      used.add(piece);
      const [tx, ty] = tangramCentre(tangramPiecePolygons(s)[piece]);
      const [cx, cy] = tangramCentre(tangramPiecePolygon(slot));
      const drop = tangramDrop(s, { piece, pose: { rot: slot.rot, flip: slot.flip }, gx: 0, gy: 0, sx: tx, sy: ty, x: cx + 0.1, y: cy + 0.1, moved: true });
      expect(drop).not.toBe('bad');
      expect(drop && drop !== 'bad' && drop.type).toBe('PLACE');
      if (drop && drop !== 'bad') s = act(s, drop.type, drop.payload);
    }
    expect(s.completed).toBe(true);
  });

  it('drops: a tap does nothing, the tray takes a piece back', () => {
    let s = init();
    const d = { piece: 3, pose: { rot: 0, flip: false }, gx: 0, gy: 0, sx: 5, sy: 9, x: 5, y: 4, moved: false };
    expect(tangramDrop(s, d)).toBeNull();
    const drop = tangramDrop(s, { ...d, moved: true });
    expect(drop).toEqual({ type: 'PLACE', payload: { piece: 3, x: [8, 0], y: [6, 0], rot: 0, flip: false } });
    expect(tangramDrop(s, { ...d, moved: true, y: 9 })).toBeNull();
    s = act(s, 'PLACE', { piece: 3, x: [8, 0], y: [6, 0], rot: 0, flip: false });
    expect(tangramPieceAt(s, 4.5, 3.5)).toBe(3);
    expect(tangramDrop(s, { ...d, moved: true, y: 9.2 })).toEqual({ type: 'LIFT', payload: { piece: 3 } });
  });

  it('turns, flips and nudges a placed piece about its centre, staying on the grid', () => {
    const s = act(init(), 'PLACE', { piece: 4, x: [8, 0], y: [6, 0], rot: 0, flip: false });
    const p = s.pieces[4];
    const [cx, cy] = tangramPieceCentre(p);
    for (const by of [1, -1] as const) {
      const t = tangramTurned(p, by, s.origin)!;
      expect(t.rot).toBe((8 + by) % 8);
      const [tx, ty] = tangramPieceCentre({ kind: p.kind, ...t });
      expect(Math.hypot(tx - cx, ty - cy)).toBeLessThan(0.8);
    }
    const f = tangramFlipped(p, s.origin)!;
    expect(f.flip).toBe(true);
    expect(tangramPieceCentre({ kind: p.kind, ...f })).toEqual(tangramPieceCentre(p));
    expect(tangramNudged(p, 1, 0, s.origin)).toEqual({ x: [10, 0], y: [6, 0], rot: 0, flip: false });
    expect(tangramNudged(p, 0, -1, s.origin)).toEqual({ x: [8, 0], y: [4, 0], rot: 0, flip: false });
    const corner = act(s, 'PLACE', { piece: 4, x: [0, 0], y: [0, 0], rot: 0, flip: false }).pieces[4];
    expect(tangramNudged(corner, -1, 0, s.origin)).toBeNull();
    // A diagonal piece moves along the 45° grid.
    const d = tangramTurned(p, 1, s.origin)!;
    const dp = { ...p, ...d };
    const moved = tangramNudged(dp, 1, 0, s.origin)!;
    expect(tangramPieceCentre({ kind: p.kind, ...moved })[0]).toBeGreaterThan(tangramPieceCentre(dp)[0]);
  });

  it('shows piece hints only when the switch is on or the game is over', () => {
    const plain = init();
    expect(tangramHintPolygons(plain)).toEqual([]);
    expect(tangramHintPolygons(init({ pieceHints: true }))).toHaveLength(7);
    expect(tangramHintPolygons(act(plain, 'GIVE_UP'))).toHaveLength(7);
    expect(tangramPath(plain.outline)).toMatch(/^M[\d. L]+Z/);
  });

  it('reports placing, hints and the finish, and names pieces', () => {
    const s = init();
    expect(tangramEvents(s, s)).toEqual([]);
    const one = act(s, 'PLACE', { piece: 2, x: [8, 0], y: [6, 0], rot: 0, flip: false });
    expect(tangramEvents(s, one)).toEqual([{ kind: 'placed', cell: 2 }]);
    const hinted = act(one, 'HINT');
    const ev = tangramEvents(one, hinted);
    expect(ev[0].kind).toBe('hint');
    let all = hinted;
    for (let i = 0; i < 8 && !all.completed; i++) all = act(all, 'HINT');
    const last = rules.reduce(all, rules.parseAction('HINT', {})!, 1000);
    expect(last).toBe(all);
    let prev = hinted;
    let done = prev;
    while (!done.completed) {
      prev = done;
      done = act(done, 'HINT');
    }
    expect(tangramEvents(prev, done).map((e) => e.kind)).toEqual(['hint', 'solved', 'scored', 'complete']);
    expect(tangramEvents(s, act(s, 'GIVE_UP'))).toEqual([{ kind: 'complete' }]);
    const words = tangramWords(defaultLabels);
    expect(tangramPieceName(s, 0, [], words)).toBe('Large triangle, in the tray');
    expect(tangramPieceName(one, 2, [false, false, false], words)).toBe('Medium triangle, on the board');
    expect(tangramPieceName(one, 2, [false, false, true], words)).toBe('Medium triangle, in place');
  });

  it('writes the status line', () => {
    const s = init();
    expect(tangramStatus(s, false, defaultLabels)).toContain(s.targetName);
    expect(tangramStatus(s, true, defaultLabels)).toBe(tangramText.picked);
    const one = act(s, 'PLACE', { piece: 2, x: [8, 0], y: [6, 0], rot: 0, flip: false });
    expect(tangramStatus(one, false, defaultLabels)).toBe('1 of 7 pieces placed.');
    let done = s;
    for (let i = 0; i < 7; i++) done = act(done, 'HINT');
    expect(tangramStatus(done, false, defaultLabels)).toBe(`${s.targetName}: built!`);
    expect(tangramStatus(act(s, 'GIVE_UP'), false, defaultLabels)).toContain('one way');
  });
});
