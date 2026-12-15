import { describe, expect, it } from 'vitest';
import { versusInit, versusMove, versusView } from '@sagegames/engine';
import {
  chooseFleetShots,
  FLEET_CELLS,
  FLEET_SHIPS,
  fleetAfloat,
  fleetFits,
  FleetHuntLevel,
  fleetHuntRules as rules,
  FleetHuntState,
  FleetMark,
  fleetOpenCells,
  fleetRandomLayout,
  fleetShipCells,
  fleetShotsAllowed,
  flipFleetHunt,
} from '@sagegames/game-fleet-hunt';
import { createRng } from '@sagegames/engine';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const act = (s: FleetHuntState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 0);
const ready = (seed: string, config: Record<string, unknown> = {}) => act(act(rules.init(seed, rules.parseConfig(config)), 'AUTO'), 'START');
const sunkSet = (fleet: number[][], marks: readonly FleetMark[]) => new Set(fleet.map((s, i) => (s.every((p) => marks[p] === 3) ? i : -1)).filter((i) => i >= 0));

/** You shoot with the computer's own method at `you`; returns the finished game. */
function playOut(seed: string, you: FleetHuntLevel, cpu: FleetHuntLevel, config: Record<string, unknown> = {}) {
  let s = ready(seed, { level: cpu, ...config });
  let slowest = 0;
  let guard = 0;
  while (!s.over && guard++ < 200) {
    const t0 = performance.now();
    const cells = chooseFleetShots(s.yourMarks, sunkSet(s.cpuShips, s.yourMarks), fleetShotsAllowed(s, 'you'), you, `you-${seed}`, s.plies, s.touching);
    const next = act(s, 'FIRE', { cells });
    slowest = Math.max(slowest, performance.now() - t0);
    expect(next).not.toBe(s);
    s = next;
  }
  return { s, slowest };
}

describe('fleet hunt: setup', () => {
  it('defaults to one shot a turn with ships allowed to touch', () => {
    expect(rules.parseConfig({})).toEqual({
      level: 'medium',
      salvo: false,
      touching: true,
      twoPlayer: false,
    });
    expect(() => rules.parseConfig({ level: 'admiral' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.phase).toBe('setup');
    expect(s.ships.every((x) => x.length === 0)).toBe(true);
    expect(s.cpuShips.map((x) => x.length)).toEqual(FLEET_SHIPS.map((x) => x.size));
  });

  it('parses actions and rejects bad ones', () => {
    expect(rules.parseAction('PLACE', { ship: 0, cell: 3, down: true })).toEqual({ type: 'PLACE', payload: { ship: 0, cell: 3, down: true } });
    expect(rules.parseAction('PLACE', { ship: 5, cell: 3, down: true })).toBeNull();
    expect(rules.parseAction('PLACE', { ship: 0, cell: 100, down: true })).toBeNull();
    expect(rules.parseAction('PLACE', { ship: 0, cell: 3 })).toBeNull();
    expect(rules.parseAction('FIRE', { cells: [1, 1] })).toBeNull();
    expect(rules.parseAction('FIRE', { cells: [] })).toBeNull();
    expect(rules.parseAction('FIRE', { cells: [1, 2, 3, 4, 5, 6] })).toBeNull();
    expect(rules.parseAction('FIRE', { cells: [99] })).toEqual({
      type: 'FIRE',
      payload: { cells: [99] },
    });
    expect(rules.parseAction('AUTO', {})).toEqual({
      type: 'AUTO',
      payload: {},
    });
    expect(rules.parseAction('SURRENDER', {})).toBeNull();
  });

  it('places ships inside the sea without overlaps', () => {
    expect(fleetShipCells(8, 3, false)).toBeNull();
    expect(fleetShipCells(70, 4, true)).toBeNull();
    expect(fleetShipCells(0, 3, true)).toEqual([0, 10, 20]);
    let s = rules.init('p', rules.parseConfig({}));
    s = act(s, 'PLACE', { ship: 0, cell: 0, down: false });
    expect(s.ships[0]).toEqual([0, 1, 2, 3, 4]);
    expect(act(s, 'PLACE', { ship: 1, cell: 2, down: true })).toBe(s);
    expect(act(s, 'PLACE', { ship: 1, cell: 7, down: false })).toBe(s);
    // Touching is allowed by default.
    const touching = act(s, 'PLACE', { ship: 1, cell: 10, down: false });
    expect(touching.ships[1]).toEqual([10, 11, 12, 13]);
    // A ship can be moved, or lifted off.
    const moved = act(touching, 'PLACE', { ship: 0, cell: 50, down: false });
    expect(moved.ships[0]).toEqual([50, 51, 52, 53, 54]);
    expect(act(moved, 'LIFT', { ship: 1 }).ships[1]).toEqual([]);
    expect(act(act(moved, 'LIFT', { ship: 1 }), 'LIFT', { ship: 1 }).moves).toBe(moved.moves + 1);
    // No battle until every ship is out, and no shots during setup.
    expect(act(moved, 'START')).toBe(moved);
    expect(act(moved, 'FIRE', { cells: [0] })).toBe(moved);
  });

  it('keeps ships apart, corners included, when touching is off', () => {
    let s = rules.init('t', rules.parseConfig({ touching: false }));
    s = act(s, 'PLACE', { ship: 0, cell: 0, down: false });
    expect(act(s, 'PLACE', { ship: 1, cell: 10, down: false })).toBe(s);
    expect(act(s, 'PLACE', { ship: 1, cell: 15, down: false })).toBe(s); // corner to corner with cell 4
    expect(act(s, 'PLACE', { ship: 1, cell: 20, down: false }).ships[1]).toEqual([20, 21, 22, 23]);
    for (let k = 0; k < 20; k++) {
      const fleet = fleetRandomLayout(createRng(`apart${k}`), false);
      fleet.forEach((ship, i) => expect(fleetFits(fleet, ship, false, i)).toBe(true));
    }
  });

  it('auto-places a new layout each time, the same for the same seed', () => {
    const s = rules.init('auto', rules.parseConfig({}));
    const a = act(s, 'AUTO');
    const b = act(a, 'AUTO');
    expect(a.ships.flat().length).toBe(16);
    expect(b.ships).not.toEqual(a.ships);
    expect(act(s, 'AUTO').ships).toEqual(a.ships);
    expect(act(a, 'START').phase).toBe('battle');
  });
});

describe('fleet hunt: battle', () => {
  it('marks hits, misses and sunk ships, and the computer fires back', () => {
    const s = ready('b');
    const target = s.cpuShips[4]; // the second two-cell ship
    const water = Array.from({ length: FLEET_CELLS }, (_, p) => p).find((p) => !s.cpuShips.flat().includes(p))!;
    const miss = act(s, 'FIRE', { cells: [water] });
    expect(miss.yourMarks[water]).toBe(1);
    expect(miss.lastShots[0]).toMatchObject({
      by: 'you',
      cell: water,
      result: 'miss',
    });
    expect(miss.lastShots[1].by).toBe('cpu');
    expect(miss.cpuMarks.filter((m) => m !== 0)).toHaveLength(1);
    expect(act(miss, 'FIRE', { cells: [water] })).toBe(miss);
    const hit = act(miss, 'FIRE', { cells: [target[0]] });
    expect(hit.yourMarks[target[0]]).toBe(2);
    expect(hit.lastShots[0].result).toBe('hit');
    const sunk = act(hit, 'FIRE', { cells: [target[1]] });
    expect(sunk.lastShots[0]).toMatchObject({ result: 'sunk', sunk: 4 });
    expect(target.every((p) => sunk.yourMarks[p] === 3)).toBe(true);
    expect(sunk.hits).toBe(2);
    expect(sunk.shots).toBe(3);
    expect(act(sunk, 'FIRE', { cells: [1, 2] })).toBe(sunk);
  });

  it('wins when the whole enemy fleet is sunk', () => {
    let s = ready('w', { level: 'easy' });
    for (const cell of s.cpuShips.flat()) s = act(s, 'FIRE', { cells: [cell] });
    expect(s.over).toBe(true);
    expect(s.outcome).toBe('win');
    expect(s.hits).toBe(16);
    expect(rules.score(s)).toBeGreaterThan(1000);
    expect(rules.result(s)).toMatchObject({
      outcome: 'win',
      shots: 16,
      hits: 16,
      level: 'easy',
    });
    const earned = rules.achievements!.filter((a) => a.earned(rules.result(s))).map((a) => a.id);
    expect(earned).toContain('fleet_hunt_win');
    expect(earned).toContain('fleet_hunt_sharp');
    expect(act(s, 'FIRE', { cells: [0] })).toBe(s);
  });

  it('loses when the computer sinks your fleet first', () => {
    const { s } = playOut('lose', 'easy', 'hard');
    expect(s.over).toBe(true);
    if (s.outcome === 'loss') {
      expect(fleetAfloat(s.ships, s.cpuMarks)).toEqual([]);
      expect(rules.score(s)).toBeLessThan(600);
    }
  });

  it('salvo gives one shot per ship still afloat', () => {
    const s = ready('salvo', { salvo: true });
    expect(fleetShotsAllowed(s, 'you')).toBe(5);
    expect(act(s, 'FIRE', { cells: [0] })).toBe(s);
    const open = fleetOpenCells(s).slice(0, 5);
    const next = act(s, 'FIRE', { cells: open });
    expect(next.shots).toBe(5);
    expect(next.lastShots.filter((x) => x.by === 'cpu')).toHaveLength(5);
    // Lose a ship and the salvo shrinks.
    const hurt = {
      ...next,
      cpuMarks: next.cpuMarks.map((m, p) => (next.ships[4].includes(p) ? 3 : m)) as FleetMark[],
    };
    expect(fleetShotsAllowed(hurt, 'you')).toBe(4);
    expect(fleetShotsAllowed(ready('one'), 'you')).toBe(1);
  });

  it('is deterministic and replays on the server', () => {
    const a = playOut('det', 'medium', 'medium').s;
    const b = playOut('det', 'medium', 'medium').s;
    expect(a).toEqual(b);
    const { runtime, config } = startGame(rules, 'replay', {
      level: 'hard',
      salvo: true,
    });
    runtime.dispatch('AUTO', {});
    runtime.dispatch('START', {});
    for (let k = 0; k < 6; k++)
      runtime.dispatch('FIRE', {
        cells: fleetOpenCells(runtime.getSnapshot().state).slice(k * 5, k * 5 + 5),
      });
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('fleet hunt: the computer', () => {
  it('plays whole games at every level, quickly', () => {
    for (const level of ['easy', 'medium', 'hard'] as const)
      for (const salvo of [false, true]) {
        const { s, slowest } = playOut(`lvl-${level}`, 'medium', level, {
          salvo,
          touching: !salvo,
        });
        expect(s.over).toBe(true);
        expect(slowest).toBeLessThan(100);
      }
  });

  it('needs fewer shots on hard than on easy', () => {
    const shotsToWin = (level: FleetHuntLevel, k: number) => {
      const fleet = fleetRandomLayout(createRng(`fleet${k}`), true);
      const marks = Array(FLEET_CELLS).fill(0) as FleetMark[];
      let n = 0;
      while (marks.filter((m) => m === 3).length < 16) {
        const [cell] = chooseFleetShots(marks, sunkSet(fleet, marks), 1, level, `s${k}`, n);
        const ship = fleet.findIndex((x) => x.includes(cell));
        marks[cell] = ship < 0 ? 1 : 2;
        if (ship >= 0 && fleet[ship].every((p) => marks[p] >= 2)) fleet[ship].forEach((p) => (marks[p] = 3));
        n++;
      }
      return n;
    };
    const avg = (level: FleetHuntLevel) => Array.from({ length: 40 }, (_, k) => shotsToWin(level, k)).reduce((a, b) => a + b, 0) / 40;
    const easy = avg('easy');
    const medium = avg('medium');
    const hard = avg('hard');
    expect(medium).toBeLessThan(easy);
    expect(hard).toBeLessThan(medium);
  });

  it('easy loses to hard', () => {
    let hardWins = 0;
    for (let k = 0; k < 6; k++) if (playOut(`match${k}`, 'easy', 'hard').s.outcome === 'loss') hardWins++;
    expect(hardWins).toBeGreaterThanOrEqual(5);
  });

  it('never shoots next to a sunk ship on hard when ships may not touch', () => {
    const marks = Array(FLEET_CELLS).fill(0) as FleetMark[];
    [44, 45].forEach((p) => (marks[p] = 3));
    for (let k = 0; k < 20; k++) {
      const [cell] = chooseFleetShots(marks, new Set([3]), 1, 'hard', `n${k}`, k, false);
      expect([33, 34, 35, 36, 43, 46, 53, 54, 55, 56]).not.toContain(cell);
    }
  });
});

describe('fleet hunt: hidden fleets and two players', () => {
  it('hides the computer’s fleet until each ship is sunk', () => {
    const s = ready('v');
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.cpuShips.every((x) => x.length === 0)).toBe(true);
    expect(v.ships).toEqual(s.ships);
    let sunk = s;
    for (const p of s.cpuShips[3]) sunk = act(sunk, 'FIRE', { cells: [p] });
    expect(rules.view!(sunk).cpuShips[3]).toEqual(s.cpuShips[3]);
    expect(rules.view!(sunk).cpuShips[0]).toEqual([]);
    expect(rules.view!({ ...sunk, over: true }).cpuShips).toEqual(s.cpuShips);
  });

  it('lets two people place fleets in turn and fire in turn', () => {
    const config = rules.parseConfig({ ...rules.versus!.config });
    let m = versusInit(rules, 'vs', config);
    const s0 = m.s as FleetHuntState;
    expect(s0.cpuShips.every((x) => x.length === 0)).toBe(true);
    const move = (seat: 0 | 1, type: string, payload: unknown = {}) => versusMove(rules, m, { seat, action: [type, payload] });
    expect(move(1, 'AUTO')).toBeNull();
    m = move(0, 'AUTO')!;
    expect(m.turn).toBe(0);
    m = move(0, 'START')!;
    expect(m.turn).toBe(1);
    expect((m.s as FleetHuntState).phase).toBe('setup');
    expect(move(0, 'AUTO')).toBeNull();
    m = move(1, 'PLACE', { ship: 0, cell: 0, down: false })!;
    expect(move(1, 'START')).toBeNull();
    m = move(1, 'AUTO')!;
    m = move(1, 'START')!;
    const s = m.s as FleetHuntState;
    expect(s.phase).toBe('battle');
    expect(m.turn).toBe(0);
    // Each seat sees only its own fleet.
    const v1 = versusView(rules, m, 1) as FleetHuntState;
    expect(v1.ships).toEqual(s.cpuShips);
    expect(v1.cpuShips.every((x) => x.length === 0)).toBe(true);
    // Seat 0 sinks seat 1's fleet while seat 1 fires at open water.
    const water = Array.from({ length: FLEET_CELLS }, (_, p) => p).filter((p) => !s.ships.flat().includes(p));
    s.cpuShips.flat().forEach((cell, i) => {
      m = move(0, 'FIRE', { cells: [cell] })!;
      expect((m.s as FleetHuntState).lastShots).toHaveLength(1);
      if (m.winner === null) m = move(1, 'FIRE', { cells: [water[i]] })!;
    });
    expect(m.winner).toBe(0);
    expect(flipFleetHunt(flipFleetHunt(m.s as FleetHuntState))).toEqual(m.s);
    expect((versusView(rules, m, 1) as FleetHuntState).outcome).toBe('loss');
  });

  it('a solo game set up for two people still gets a computer fleet', () => {
    const s = act(act(rules.init('x', rules.parseConfig({ twoPlayer: true })), 'AUTO'), 'START');
    expect(s.phase).toBe('battle');
    expect(s.cpuShips.flat()).toHaveLength(16);
  });
});
