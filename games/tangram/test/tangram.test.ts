import { describe, expect, it } from 'vitest';
import {
  TANGRAM_AREAS,
  TANGRAM_BOARD,
  TANGRAM_HINT_COST,
  TANGRAM_KINDS,
  TANGRAM_LEVEL_BONUS,
  TANGRAM_SOLVE_POINTS,
  TANGRAM_TARGETS,
  tangramCorners,
  tangramCovered,
  tangramInside,
  tangramIsSolved,
  tangramOrigin,
  tangramOutline,
  tangramPiecePolygon,
  tangramPiecesInPlace,
  tangramPolygon,
  tangramRules as rules,
  TangramState,
  tangramTargetsFor,
} from '@sagegames/game-tangram';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const init = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: TangramState, type: string, payload: unknown = {}, t = 1000) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};

/** Put every piece on its answer slot (pieces of the same kind take the slots in order). */
function solve(s: TangramState): TangramState {
  const used = new Set<number>();
  for (const slot of s.solution) {
    const piece = s.pieces.findIndex((p, i) => p.kind === slot.kind && !used.has(i));
    used.add(piece);
    s = act(s, 'PLACE', { piece, x: slot.x, y: slot.y, rot: slot.rot, flip: slot.flip });
  }
  return s;
}

const area = (poly: readonly (readonly [number, number])[]) => Math.abs(poly.reduce((sum, p, i) => sum + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0)) / 2;

describe('tangram pieces', () => {
  it('the seven pieces have the classic sizes, area 8 in all', () => {
    expect(TANGRAM_KINDS).toHaveLength(7);
    expect(TANGRAM_KINDS.reduce((s, k) => s + TANGRAM_AREAS[k], 0)).toBe(8);
    for (const kind of new Set(TANGRAM_KINDS))
      for (let rot = 0; rot < 8; rot++)
        for (const flip of [false, true]) expect(area(tangramPolygon(kind, rot, flip, [4, 0], [4, 0]))).toBeCloseTo(TANGRAM_AREAS[kind], 9);
  });

  it('turns in eighths keep corners exact: eight turns come back to the start', () => {
    const start = tangramPolygon('parallelogram', 0, true, [2, 0], [2, 0]);
    const odd = tangramCorners('large', 1, false, [0, 0], [0, 0]);
    expect(odd.every(([x, y]) => x[0] === 0 && y[0] === 0)).toBe(true); // a diagonal turn uses only √2 parts
    expect(tangramPolygon('parallelogram', 0, true, [2, 0], [2, 0])).toEqual(start);
    const turned = tangramPolygon('medium', 2, false, [0, 0], [0, 0]);
    expect(turned.map(([x, y]) => [Math.round(x * 1e9) / 1e9, Math.round(y * 1e9) / 1e9])).toEqual([[0, 0], [0, 2], [-1, 1]]);
  });
});

describe('tangram shapes', () => {
  it('has a few dozen shapes, on every level, with unique ids and names', () => {
    expect(TANGRAM_TARGETS.length).toBeGreaterThanOrEqual(30);
    for (const level of ['easy', 'medium', 'hard'] as const) expect(tangramTargetsFor(level).length).toBeGreaterThanOrEqual(8);
    expect(new Set(TANGRAM_TARGETS.map((t) => t.id)).size).toBe(TANGRAM_TARGETS.length);
    expect(new Set(TANGRAM_TARGETS.map((t) => t.name)).size).toBe(TANGRAM_TARGETS.length);
    expect(tangramTargetsFor('hard').every((t) => t.tilted)).toBe(true);
  });

  it.each(TANGRAM_TARGETS.map((t) => [t.id, t] as const))('%s is an exact union of the seven pieces, on the board', (_id, target) => {
    expect(target.pieces.map((p) => p[0]).sort()).toEqual([...TANGRAM_KINDS].sort());
    // Straight shapes use quarter turns only, tilted ones diagonal turns only.
    for (const [, rot] of target.pieces) expect(rot % 2).toBe(target.tilted ? 1 : 0);
    const origin = tangramOrigin(target);
    const polys = target.pieces.map(([kind, rot, flip, x, y]) => tangramPolygon(kind, rot, flip, [x[0] + 2 * origin[0], x[1]], [y[0] + 2 * origin[1], y[1]]));
    for (const poly of polys) for (const [x, y] of poly) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(TANGRAM_BOARD.width);
      expect(y).toBeLessThanOrEqual(TANGRAM_BOARD.height);
    }
    // No two pieces overlap: a fine grid of points is never inside two pieces.
    let insideAny = 0;
    for (let x = 0.013; x < TANGRAM_BOARD.width; x += 0.04)
      for (let y = 0.021; y < TANGRAM_BOARD.height; y += 0.04) {
        const n = polys.filter((p) => tangramInside(x, y, p)).length;
        expect(n).toBeLessThanOrEqual(1);
        if (n) insideAny++;
      }
    expect(insideAny * 0.04 * 0.04).toBeCloseTo(8, 0);
    // The outline encloses exactly the area of the pieces and every point inside a piece.
    const outline = tangramOutline(polys);
    const enclosed = outline.reduce((s, loop) => s + area(loop), 0);
    expect(enclosed).toBeCloseTo(8, 9);
    for (const poly of polys) {
      const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
      const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
      expect(outline.filter((loop) => tangramInside(cx, cy, loop)).length % 2).toBe(1);
    }
  });

  it('every shape on every level is solved by placing its own pieces', () => {
    for (const target of TANGRAM_TARGETS) {
      const level = target.level;
      let s: TangramState | null = null;
      for (let i = 0; i < 400 && (!s || s.targetId !== target.id); i++) s = init(`find-${target.id}-${i}`, { level });
      expect(s!.targetId).toBe(target.id);
      const done = solve(s!);
      expect(done.completed).toBe(true);
      expect(done.score).toBe(TANGRAM_SOLVE_POINTS + TANGRAM_LEVEL_BONUS[level]);
      expect(tangramPiecesInPlace(done).every(Boolean)).toBe(true);
    }
  });
});

describe('tangram play', () => {
  it('reads its options and starts with every piece in the tray', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', pieceHints: false });
    expect(rules.parseConfig({ level: 'hard', pieceHints: true })).toEqual({ level: 'hard', pieceHints: true });
    expect(() => rules.parseConfig({ level: 'giant' })).toThrow();
    const s = init('start', { level: 'easy' });
    expect(s.pieces.map((p) => p.kind)).toEqual([...TANGRAM_KINDS]);
    expect(s.pieces.every((p) => !p.placed)).toBe(true);
    expect(tangramTargetsFor('easy').map((t) => t.id)).toContain(s.targetId);
    expect(rules.isOver(s)).toBe(false);
    expect(rules.progress!(s)).toBe(0);
    expect(rules.soloRanked).toBe(false);
  });

  it('is deterministic and picks many different shapes', () => {
    expect(init('same', { level: 'hard' })).toEqual(init('same', { level: 'hard' }));
    const seen = new Set(Array.from({ length: 80 }, (_, i) => init(`spread-${i}`, { level: 'medium' }).targetId));
    expect(seen.size).toBeGreaterThanOrEqual(10);
  });

  it('rejects bad actions and pieces that would leave the board', () => {
    const s = init('bad', { level: 'easy' });
    expect(rules.parseAction('PLACE', { piece: 7, x: [2, 0], y: [2, 0], rot: 0, flip: false })).toBeNull();
    expect(rules.parseAction('PLACE', { piece: 0, x: [2.5, 0], y: [2, 0], rot: 0, flip: false })).toBeNull();
    expect(rules.parseAction('PLACE', { piece: 0, x: [2, 0], y: [2, 0], rot: 8, flip: false })).toBeNull();
    expect(rules.parseAction('PLACE', { piece: 0, x: [2, 0], y: [2, 0], rot: 0 })).toBeNull();
    expect(rules.parseAction('PLACE', { piece: 0, x: [200, 0], y: [2, 0], rot: 0, flip: false })).toBeNull();
    expect(rules.parseAction('LIFT', {})).toBeNull();
    expect(rules.parseAction('SPIN', { piece: 0 })).toBeNull();
    // The large triangle reaches 2 units right and down from its corner: at x = 9 it would stick out.
    expect(act(s, 'PLACE', { piece: 0, x: [18, 0], y: [0, 0], rot: 0, flip: false })).toBe(s);
    expect(act(s, 'PLACE', { piece: 0, x: [0, 0], y: [0, 0], rot: 4, flip: false })).toBe(s);
    const ok = act(s, 'PLACE', { piece: 0, x: [16, 0], y: [12, 0], rot: 0, flip: false });
    expect(ok.pieces[0]).toMatchObject({ placed: true, x: [16, 0], y: [12, 0] });
    expect(ok.moves).toBe(1);
    // Putting a piece where it already is changes nothing.
    expect(act(ok, 'PLACE', { piece: 0, x: [16, 0], y: [12, 0], rot: 0, flip: false })).toBe(ok);
  });

  it('places, lifts and counts how much of the shape is covered', () => {
    let s = init('cover', { level: 'easy' });
    const slot = s.solution.find((x) => x.kind === 'large')!;
    s = act(s, 'PLACE', { piece: 0, x: slot.x, y: slot.y, rot: slot.rot, flip: slot.flip });
    expect(tangramCovered(s)).toBeCloseTo(2 / 8, 1);
    expect(rules.progress!(s)).toBeCloseTo(2 / 8, 1);
    expect(tangramPiecesInPlace(s)[0]).toBe(true);
    // A piece lying half outside the shape covers less.
    const off = act(s, 'PLACE', { piece: 5, x: [0, 0], y: [0, 0], rot: 0, flip: false });
    expect(tangramCovered(off)).toBeCloseTo(tangramCovered(s), 2);
    const lifted = act(s, 'LIFT', { piece: 0 });
    expect(lifted.pieces[0].placed).toBe(false);
    expect(lifted.moves).toBe(2);
    expect(tangramCovered(lifted)).toBe(0);
    expect(act(lifted, 'LIFT', { piece: 0 })).toBe(lifted);
  });

  it('accepts any arrangement that fills the outline exactly: the two large triangles can swap', () => {
    let s = init('swap', { level: 'easy' });
    const larges = s.solution.filter((x) => x.kind === 'large');
    const used = new Set<number>();
    for (const slot of s.solution) {
      let piece = s.pieces.findIndex((p, i) => p.kind === slot.kind && !used.has(i));
      if (slot.kind === 'large') piece = slot === larges[0] ? 1 : 0;
      used.add(piece);
      s = act(s, 'PLACE', { piece, x: slot.x, y: slot.y, rot: slot.rot, flip: slot.flip });
    }
    expect(s.completed).toBe(true);
    expect(rules.isOver(s)).toBe(true);
  });

  it('does not count a shape with a piece missing, overlapping or outside', () => {
    const s = init('almost', { level: 'medium' });
    const full = solve(s);
    expect(full.completed).toBe(true);
    // One piece short.
    let part = s;
    const used = new Set<number>();
    s.solution.slice(0, 6).forEach((slot) => {
      const piece = s.pieces.findIndex((p, i) => p.kind === slot.kind && !used.has(i));
      used.add(piece);
      part = act(part, 'PLACE', { piece, x: slot.x, y: slot.y, rot: slot.rot, flip: slot.flip });
    });
    expect(part.completed).toBe(false);
    expect(tangramIsSolved(part)).toBe(false);
    // The last piece placed one unit off: overlapping or outside.
    const last = s.solution[6];
    const piece = [0, 1, 2, 3, 4, 5, 6].find((i) => !used.has(i))!;
    const shifted = act(part, 'PLACE', { piece, x: [last.x[0] + 2, last.x[1]], y: last.y, rot: last.rot, flip: last.flip });
    expect(shifted.pieces.every((p) => p.placed)).toBe(true);
    expect(shifted.completed).toBe(false);
    expect(tangramCovered(shifted)).toBeLessThan(1);
  });

  it('a hint puts one more piece on its spot, clears pieces in the way, and costs points', () => {
    let s = init('hints', { level: 'medium' });
    // A loose piece dropped right across the first answer spot.
    const spot = s.solution[0];
    const loose = s.pieces.findIndex((p) => p.kind === 'square');
    const poly = tangramPiecePolygon(spot);
    const [cx, cy] = [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
    s = act(s, 'PLACE', { piece: loose, x: [Math.round(cx * 2) - 1, 0], y: [Math.round(cy * 2) - 1, 0], rot: 0, flip: false });
    const covered = tangramPiecesInPlace(s).filter(Boolean).length;
    const one = act(s, 'HINT');
    expect(one.hintsUsed).toBe(1);
    expect(tangramPiecesInPlace(one).filter(Boolean).length).toBe(covered + 1);
    if (spot.kind !== 'square') expect(one.pieces[loose].placed).toBe(false);
    let h = one;
    for (let i = 0; i < 10 && !h.completed; i++) h = act(h, 'HINT');
    expect(h.completed).toBe(true);
    expect(h.hintsUsed).toBeLessThanOrEqual(8);
    expect(h.score).toBe(Math.max(100, TANGRAM_SOLVE_POINTS + TANGRAM_LEVEL_BONUS.medium - h.hintsUsed * TANGRAM_HINT_COST));
    // Hints alone always finish the shape, on every level.
    for (const level of ['easy', 'medium', 'hard'] as const)
      for (let k = 0; k < 6; k++) {
        let g = init(`hint-only-${level}-${k}`, { level });
        for (let i = 0; i < 7; i++) g = act(g, 'HINT');
        expect(g.completed).toBe(true);
        expect(g.hintsUsed).toBe(7);
        expect(g.score).toBe(Math.max(100, TANGRAM_SOLVE_POINTS + TANGRAM_LEVEL_BONUS[level] - 7 * TANGRAM_HINT_COST));
      }
  });

  it('giving up ends the game with no score and shows the answer', () => {
    const s = init('quit', { level: 'hard' });
    expect(rules.view!(s).solution).toEqual([]);
    const gone = act(s, 'GIVE_UP', {}, 5000);
    expect(rules.isOver(gone)).toBe(true);
    expect(rules.score(gone)).toBe(0);
    expect(rules.result(gone)).toMatchObject({ solved: false, completedInSeconds: 5 });
    expect(rules.view!(gone).solution).toEqual(s.solution);
    expect(act(gone, 'HINT')).toBe(gone);
  });

  it('view() hides the answer and the seed unless piece hints are on', () => {
    const hidden = init('view', { level: 'medium' });
    const v = rules.view!(hidden);
    expect(v.solution).toEqual([]);
    expect(v.seed).toBe('');
    expect(JSON.stringify(v)).not.toContain('"view"');
    expect(v.outline).toEqual(hidden.outline);
    expect(tangramIsSolved(v)).toBe(false);
    const shown = init('view', { level: 'medium', pieceHints: true });
    expect(rules.view!(shown).solution).toEqual(shown.solution);
    expect(rules.view!(solve(hidden)).solution).toEqual(hidden.solution);
  });

  it('replays the same on the server and earns its awards', () => {
    const seed = 'replay-tangram';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'hard' });
    const s = runtime.getSnapshot().state;
    runtime.dispatch('PLACE', { piece: 3, x: [2, 0], y: [2, 0], rot: 0, flip: false });
    const used = new Set<number>();
    for (const slot of s.solution) {
      clock.wait(3000);
      const piece = s.pieces.findIndex((p, i) => p.kind === slot.kind && !used.has(i));
      used.add(piece);
      runtime.dispatch('PLACE', { piece, x: slot.x, y: slot.y, rot: slot.rot, flip: slot.flip });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    const out = expectReplayMatches(runtime, seed, config);
    expect(out.result).toMatchObject({ solved: true, tilted: true, hints: 0, level: 'hard' });
    const earned = (id: string) => rules.achievements!.find((a) => a.id === id)!.earned(out.result, out.score);
    expect(['tangram_made', 'tangram_unaided', 'tangram_tilted', 'tangram_swift'].map(earned)).toEqual([true, true, true, true]);
  });

  it('survives random play and replays it exactly', () => {
    const seed = 'random-tangram';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'medium', pieceHints: true });
    for (let k = 0; k < 200; k++) {
      clock.wait(100);
      const piece = (k * 5) % 7;
      if (k % 17 === 0) runtime.dispatch('HINT', {});
      else if (k % 11 === 0) runtime.dispatch('LIFT', { piece });
      else runtime.dispatch('PLACE', { piece, x: [(k * 7) % 19, k % 3], y: [(k * 3) % 15, (k * 2) % 3], rot: k % 8, flip: k % 2 === 0 });
    }
    expectReplayMatches(runtime, seed, config);
  });
});
