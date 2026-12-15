import { describe, expect, it } from 'vitest';
import { FLEET_CELLS, fleetHuntRules as rules, FleetHuntState } from '@sagegames/game-fleet-hunt';
import {
  defaultLabels,
  fleetHuntAfloat,
  fleetHuntCellLabel,
  fleetHuntCellName,
  fleetHuntEnemyShown,
  fleetHuntEvents,
  fleetHuntFrames,
  fleetHuntGuide,
  fleetHuntNextShip,
  fleetHuntPlacement,
  fleetHuntStatus,
  fleetHuntStep,
  fleetHuntText,
  guideFor,
} from '@sagegames/react-headless';

const act = (s: FleetHuntState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 0);
const ready = (seed: string, config: Record<string, unknown> = {}) => act(act(rules.init(seed, rules.parseConfig(config)), 'AUTO'), 'START');
const water = (s: FleetHuntState) => Array.from({ length: FLEET_CELLS }, (_, p) => p).filter((p) => !s.cpuShips.flat().includes(p));

describe('fleet hunt (headless)', () => {
  it('names cells and moves the cursor inside the sea', () => {
    expect(fleetHuntCellName(0)).toBe('A1');
    expect(fleetHuntCellName(37)).toBe('H4');
    expect(fleetHuntCellName(99)).toBe('J10');
    expect(fleetHuntStep(0, -1, -1)).toBe(0);
    expect(fleetHuntStep(0, 1, 1)).toBe(11);
    expect(fleetHuntStep(99, 0, 1)).toBe(99);
    expect(fleetHuntCellLabel(defaultLabels, 0, 0, -1)).toBe('A1, water');
    expect(fleetHuntCellLabel(defaultLabels, 0, 2, 3)).toBe('A1, hit, your Sloop');
    expect(fleetHuntCellLabel(defaultLabels, 0, 0, 0, true)).toBe('A1, your Galleon, aimed');
  });

  it('guides placing ship by ship and previews a placement', () => {
    let s = rules.init('setup', rules.parseConfig({ touching: false }));
    expect(fleetHuntNextShip(s)).toBe(0);
    expect(fleetHuntStatus(s, 0, defaultLabels)).toBe('Place your Galleon (5 long): tap the cell where it starts');
    expect(fleetHuntPlacement(s, 0, 8, false)).toEqual({ cells: [8, 9], ok: false });
    s = act(s, 'PLACE', { ship: 0, cell: 0, down: false });
    expect(fleetHuntNextShip(s)).toBe(1);
    expect(fleetHuntPlacement(s, 1, 10, false).ok).toBe(false);
    expect(fleetHuntPlacement(s, 1, 20, false)).toEqual({ cells: [20, 21, 22, 23], ok: true });
    s = act(s, 'AUTO');
    expect(fleetHuntNextShip(s)).toBeNull();
    expect(fleetHuntStatus(s, 0, defaultLabels)).toBe(fleetHuntText.placeAll);
  });

  it('reports hits, sinkings, losses and the end', () => {
    const s = ready('events');
    expect(fleetHuntEvents(s, s)).toEqual([]);
    const hit = act(s, 'FIRE', { cells: [s.cpuShips[0][0]] });
    expect(fleetHuntEvents(s, hit)).toContainEqual({ kind: 'goodGuess' });
    let sunk = s;
    for (const p of s.cpuShips[3]) sunk = act(sunk, 'FIRE', { cells: [p] });
    const before = act(s, 'FIRE', { cells: [s.cpuShips[3][0]] });
    expect(fleetHuntEvents(before, sunk)[0]).toEqual({ kind: 'piecesCaptured', pieces: 1 });
    expect(fleetHuntStatus(sunk, 0, defaultLabels)).toMatch(/You sank their Sloop!|They/);
    expect(fleetHuntEnemyShown(sunk)[3]).toEqual(s.cpuShips[3]);
    expect(fleetHuntEnemyShown(sunk)[0]).toEqual([]);
    expect(fleetHuntAfloat(sunk)[1]).toBe(4);
    const lostShot = { ...sunk, lastShots: [{ by: 'cpu' as const, cell: sunk.ships[4][0], result: 'sunk' as const, sunk: 4 }], plies: sunk.plies + 2 };
    expect(fleetHuntEvents(sunk, lostShot)).toEqual([{ kind: 'piecesLost', pieces: 1 }]);
    expect(fleetHuntStatus(lostShot, 0, defaultLabels)).toBe('They sank your Skiff.');
    expect(fleetHuntEvents(sunk, { ...sunk, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
    expect(fleetHuntStatus({ ...sunk, over: true }, 0, defaultLabels)).toBeNull();
  });

  it('counts down a salvo being aimed', () => {
    const s = ready('salvo', { salvo: true });
    expect(fleetHuntStatus(s, 0, defaultLabels)).toBe('Your turn: pick 5 cells to fire at (5 to go)');
    expect(fleetHuntStatus(s, 2, defaultLabels)).toBe('Your turn: pick 5 cells to fire at (3 to go)');
    expect(fleetHuntStatus(s, 5, defaultLabels)).toBe(fleetHuntText.aimReady);
  });

  it('plays your shots, then the reply, ending on the real state', () => {
    const s = ready('frames', { salvo: true });
    const next = act(s, 'FIRE', { cells: water(s).slice(0, 5) });
    const frames = fleetHuntFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'you', 'you', 'you', 'you', 'cpu', 'cpu', 'cpu', 'cpu', 'cpu']);
    expect(frames[0].state.yourMarks.filter((m) => m !== 0)).toHaveLength(1);
    expect(frames[4].state.cpuMarks.every((m) => m === 0)).toBe(true);
    expect(frames[4].ms).toBeGreaterThan(frames[3].ms);
    expect(frames.at(-1)!.state).toBe(next);
    expect(fleetHuntFrames(next, next)).toBeNull();
    // A sinking marks the whole ship.
    let sunk = ready('sink');
    const ship = sunk.cpuShips[4];
    sunk = act(sunk, 'FIRE', { cells: [ship[0]] });
    const after = act(sunk, 'FIRE', { cells: [ship[1]] });
    expect(fleetHuntFrames(sunk, after)![0].state.yourMarks[ship[0]]).toBe(3);
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(fleetHuntGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_fleet_hunt_001', { salvo: true })!.steps.map((s) => s.title)).toContain('Salvo');
    expect(guideFor(defaultLabels, 'game_fleet_hunt_001', { touching: false })!.steps.map((s) => s.title)).toContain('Ships apart');
  });
});
