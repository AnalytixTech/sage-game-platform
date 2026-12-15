import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, Rng, ruleSwitch } from '@sagegames/engine';

export const FLEET_HUNT_GAME_ID = 'game_fleet_hunt_001';

/**
 * Fleet Hunt: two hidden fleets on 10 by 10 seas, and shots called in turn.
 *
 * Cells are numbered row by row from the top left (cell = row * 10 + col). Each side has the same
 * five ships, each a straight line of cells across or down. First you place your fleet (or let it
 * be placed for you), then you and the computer take turns calling shots at each other's sea: a
 * shot is a hit or a miss, and the owner says when a ship is sunk and which one. Sink the whole
 * enemy fleet first to win. You shoot first.
 *
 * Switches: "salvo" gives each side one shot per ship it still has afloat each turn (off by
 * default: one shot a turn). "touching" lets ships lie next to each other (on by default); off,
 * no two ships may touch, not even corner to corner.
 *
 * Two people (Play a friend): each places a fleet in turn (the first player, then the second), and
 * then they take turns firing, the first player first. Each sees only their own fleet and the
 * enemy ships they have sunk.
 */

export type FleetHuntLevel = 'easy' | 'medium' | 'hard';
export const FLEET_SIZE = 10;
export const FLEET_CELLS = FLEET_SIZE * FLEET_SIZE;

/** The fleet: every side has one of each. */
export const FLEET_SHIPS: ReadonlyArray<{
  id: string;
  name: string;
  size: number;
}> = [
  { id: 'galleon', name: 'Galleon', size: 5 },
  { id: 'clipper', name: 'Clipper', size: 4 },
  { id: 'corvette', name: 'Corvette', size: 3 },
  { id: 'sloop', name: 'Sloop', size: 2 },
  { id: 'skiff', name: 'Skiff', size: 2 },
];
const FLEET_TOTAL = FLEET_SHIPS.reduce((n, s) => n + s.size, 0);

export interface FleetHuntConfig {
  level: FleetHuntLevel;
  /** One shot per ship afloat each turn (off by default). */
  salvo: boolean;
  /** Ships may lie next to each other (on by default). */
  touching: boolean;
  /** Two people: the second fleet is placed by the other player, not by the computer (set by Play a friend). */
  twoPlayer: boolean;
}

/** Marks on a sea, by cell: 0 not shot, 1 miss, 2 hit, 3 part of a sunk ship. */
export type FleetMark = 0 | 1 | 2 | 3;

export interface FleetShot {
  by: 'you' | 'cpu';
  cell: number;
  result: 'miss' | 'hit' | 'sunk';
  /** The ship sunk by this shot, by index in FLEET_SHIPS. */
  sunk?: number;
}

export interface FleetHuntState {
  level: FleetHuntLevel;
  salvo: boolean;
  touching: boolean;
  seed: string;
  phase: 'setup' | 'battle';
  /** Your fleet is placed and you said so (START). */
  ready: boolean;
  /** The other fleet is placed: always for the computer, after their START for a friend. */
  cpuReady: boolean;
  /** Your ships' cells, by index in FLEET_SHIPS (empty while not yet placed). */
  ships: number[][];
  /** The computer's ships' cells; in the view only sunk ships keep their cells until the game ends. */
  cpuShips: number[][];
  /** Your shots on the computer's sea. */
  yourMarks: FleetMark[];
  /** The computer's shots on your sea. */
  cpuMarks: FleetMark[];
  /** Auto-placements asked for so far (each one draws a new layout). */
  autoPlaced: number;
  /** Your turns in the battle, and the other side's. */
  turns: number;
  cpuTurns: number;
  /** Your shots, hits among them. */
  shots: number;
  hits: number;
  /** Actions taken (placements and turns). */
  moves: number;
  plies: number;
  /** The shots of the latest turn: yours, then the computer's. */
  lastShots: FleetShot[];
  over: boolean;
  outcome?: 'win' | 'loss';
  elapsedMs: number;
}

export interface FleetHuntResult {
  outcome: 'win' | 'loss';
  shots: number;
  hits: number;
  shipsLost: number;
  level: FleetHuntLevel;
}

export type FleetHuntAction =
  | RulesAction<'PLACE', { ship: number; cell: number; down: boolean }>
  | RulesAction<'LIFT', { ship: number }>
  | RulesAction<'AUTO', Record<string, never>>
  | RulesAction<'START', Record<string, never>>
  | RulesAction<'FIRE', { cells: number[] }>;

const LEVEL_MULTIPLIER: Record<FleetHuntLevel, number> = {
  easy: 1,
  medium: 1.5,
  hard: 2,
};

// ---------------------------------------------------------------- Placing ships

/** The cells of a ship of `size` with its first cell at `cell`, going across or down; null when it leaves the sea. */
export function fleetShipCells(cell: number, size: number, down: boolean): number[] | null {
  const r = Math.floor(cell / FLEET_SIZE);
  const c = cell % FLEET_SIZE;
  if (down ? r + size > FLEET_SIZE : c + size > FLEET_SIZE) return null;
  return Array.from({ length: size }, (_, i) => (down ? cell + i * FLEET_SIZE : cell + i));
}

/** Cells next to `cell`, corners included. */
function around(cell: number): number[] {
  const r = Math.floor(cell / FLEET_SIZE);
  const c = cell % FLEET_SIZE;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr;
      const cc = c + dc;
      if ((dr || dc) && rr >= 0 && rr < FLEET_SIZE && cc >= 0 && cc < FLEET_SIZE) out.push(rr * FLEET_SIZE + cc);
    }
  return out;
}

/** True when `cells` can join the fleet `others` (ship index `skip` ignored): no overlap, and no touching when that is off. */
export function fleetFits(others: readonly (readonly number[])[], cells: readonly number[], touching: boolean, skip = -1): boolean {
  const taken = new Set<number>();
  others.forEach((ship, i) => {
    if (i === skip) return;
    for (const p of ship) {
      taken.add(p);
      if (!touching) for (const q of around(p)) taken.add(q);
    }
  });
  return cells.every((p) => !taken.has(p));
}

/** A whole fleet placed at random. */
export function fleetRandomLayout(rng: Rng, touching: boolean): number[][] {
  for (;;) {
    const ships: number[][] = [];
    let ok = true;
    for (const ship of FLEET_SHIPS) {
      const spots: number[][] = [];
      for (let cell = 0; cell < FLEET_CELLS; cell++)
        for (const down of [false, true]) {
          const cells = fleetShipCells(cell, ship.size, down);
          if (cells && fleetFits(ships, cells, touching)) spots.push(cells);
        }
      if (!spots.length) {
        ok = false;
        break;
      }
      ships.push(rng.pick(spots));
    }
    if (ok) return ships;
  }
}

/** Marks after a shot at `cell` on a sea with `fleet`: the result, and the ship sunk, if any. */
function shoot(marks: FleetMark[], fleet: readonly (readonly number[])[], cell: number): FleetShot['result'] {
  const ship = fleet.findIndex((s) => s.includes(cell));
  if (ship < 0) {
    marks[cell] = 1;
    return 'miss';
  }
  marks[cell] = 2;
  if (fleet[ship].every((p) => marks[p] >= 2)) {
    for (const p of fleet[ship]) marks[p] = 3;
    return 'sunk';
  }
  return 'hit';
}

/** Ships of a fleet not yet sunk, by index. */
export function fleetAfloat(fleet: readonly (readonly number[])[], marks: readonly FleetMark[]): number[] {
  return fleet.map((s, i) => (s.length && !s.every((p) => marks[p] === 3) ? i : -1)).filter((i) => i >= 0);
}

/** Shots `side` may call this turn: one, or one per ship afloat with the salvo rule. */
export function fleetShotsAllowed(state: Pick<FleetHuntState, 'salvo' | 'ships' | 'cpuShips' | 'yourMarks' | 'cpuMarks'>, side: 'you' | 'cpu'): number {
  if (!state.salvo) return 1;
  const left = side === 'you' ? fleetAfloat(state.ships, state.cpuMarks).length : fleetAfloat(state.cpuShips, state.yourMarks).length;
  const untried = (side === 'you' ? state.yourMarks : state.cpuMarks).filter((m) => m === 0).length;
  return Math.max(1, Math.min(left, untried));
}

// ---------------------------------------------------------------- Computer player

/** Ship indexes still afloat (sunk ships were announced). */
const unsunk = (sunkShips: ReadonlySet<number>) => FLEET_SHIPS.map((_, i) => i).filter((i) => !sunkShips.has(i));

/** Cells that can't hold a ship: when ships may not touch, every cell around a sunk ship. */
function ruledOut(marks: readonly FleetMark[], touching: boolean): Set<number> {
  const out = new Set<number>();
  if (touching) return out;
  marks.forEach((m, p) => {
    if (m === 3) for (const q of around(p)) if (marks[q] === 0) out.add(q);
  });
  return out;
}

/** Cells next to `cell` across and down. */
function cross(cell: number): number[] {
  const r = Math.floor(cell / FLEET_SIZE);
  const c = cell % FLEET_SIZE;
  const out: number[] = [];
  if (r > 0) out.push(cell - FLEET_SIZE);
  if (r < FLEET_SIZE - 1) out.push(cell + FLEET_SIZE);
  if (c > 0) out.push(cell - 1);
  if (c < FLEET_SIZE - 1) out.push(cell + 1);
  return out;
}

/** Hunt and target: shoot next to unsunk hits, along their line when there are two; else a random cell on the checkerboard. */
function huntTarget(marks: readonly FleetMark[], avoid: ReadonlySet<number>, empty: ReadonlySet<number>, rng: Rng): number {
  const open = (p: number) => marks[p] === 0 && !avoid.has(p) && !empty.has(p);
  const hits = marks.map((m, p) => (m === 2 ? p : -1)).filter((p) => p >= 0);
  if (hits.length) {
    const lined: number[] = [];
    const near: number[] = [];
    for (const h of hits)
      for (const n of cross(h)) {
        if (!open(n)) continue;
        near.push(n);
        // Behind a hit in the same row or column as another hit next to it: carry on along the line.
        const back = h - (n - h);
        const sameLine = Math.abs(n - h) === 1 ? Math.floor(back / FLEET_SIZE) === Math.floor(h / FLEET_SIZE) : back >= 0 && back < FLEET_CELLS;
        if (sameLine && marks[back] === 2) lined.push(n);
      }
    if (lined.length) return rng.pick(lined);
    if (near.length) return rng.pick(near);
  }
  const even = marks.map((_, p) => p).filter((p) => open(p) && (Math.floor(p / FLEET_SIZE) + (p % FLEET_SIZE)) % 2 === 0);
  const any = marks.map((_, p) => p).filter(open);
  const last = marks.map((_, p) => p).filter((p) => marks[p] === 0 && !avoid.has(p));
  return rng.pick(even.length ? even : any.length ? any : last);
}

/** Probability density: count every way the unsunk ships could still lie, and shoot where most of them cover. */
function density(marks: readonly FleetMark[], sunkShips: ReadonlySet<number>, avoid: ReadonlySet<number>, empty: ReadonlySet<number>, rng: Rng): number {
  const heat = new Array<number>(FLEET_CELLS).fill(0);
  const hitsLeft = marks.some((m) => m === 2);
  for (const i of unsunk(sunkShips)) {
    const size = FLEET_SHIPS[i].size;
    for (let cell = 0; cell < FLEET_CELLS; cell++)
      for (const down of [false, true]) {
        const cells = fleetShipCells(cell, size, down);
        if (!cells || cells.some((p) => marks[p] === 1 || marks[p] === 3 || empty.has(p))) continue;
        const covered = cells.filter((p) => marks[p] === 2).length;
        // While there are hits to finish off, only lines through them count, weighted by how many.
        if (hitsLeft && covered === 0) continue;
        const weight = hitsLeft ? 1 + covered * covered * 4 : 1;
        for (const p of cells) if (marks[p] === 0 && !avoid.has(p)) heat[p] += weight;
      }
  }
  let best = -1;
  let ties: number[] = [];
  for (let p = 0; p < FLEET_CELLS; p++) {
    if (marks[p] !== 0 || avoid.has(p)) continue;
    if (heat[p] > best) {
      best = heat[p];
      ties = [p];
    } else if (heat[p] === best) ties.push(p);
  }
  if (best <= 0 && hitsLeft) return density(marks.map((m) => (m === 2 ? 3 : m)) as FleetMark[], sunkShips, avoid, empty, rng);
  if (best <= 0) return huntTarget(marks, avoid, empty, rng);
  return rng.pick(ties);
}

/**
 * The computer's shots at a sea it sees as `marks`, knowing which ships it has sunk: random on
 * easy, hunt and target on medium, probability density on hard (which also rules out the water
 * around sunk ships when ships may not touch). Deterministic for a seed and ply.
 */
export function chooseFleetShots(marks: readonly FleetMark[], sunkShips: ReadonlySet<number>, count: number, level: FleetHuntLevel, seed: string, plies: number, touching = true): number[] {
  const rng = createRng(`${seed}|${plies}`).fork('fleet-hunt-cpu');
  const chosen = new Set<number>();
  const empty = level === 'hard' ? ruledOut(marks, touching) : new Set<number>();
  for (let k = 0; k < count; k++) {
    const open = marks.map((_, p) => p).filter((p) => marks[p] === 0 && !chosen.has(p));
    if (!open.length) break;
    const cell = level === 'easy' ? rng.pick(open) : level === 'medium' ? huntTarget(marks, chosen, empty, rng) : density(marks, sunkShips, chosen, empty, rng);
    chosen.add(cell);
  }
  return [...chosen];
}

// ---------------------------------------------------------------- Game

const shipsSunk = (fleet: readonly (readonly number[])[], marks: readonly FleetMark[]) => new Set(fleet.map((s, i) => (s.length && s.every((p) => marks[p] === 3) ? i : -1)).filter((i) => i >= 0));
const allSunk = (marks: readonly FleetMark[]) => marks.filter((m) => m === 3).length === FLEET_TOTAL;

/** Fire a volley at a sea; returns the shots with their results. */
function volley(marks: FleetMark[], fleet: readonly (readonly number[])[], cells: readonly number[], by: 'you' | 'cpu'): FleetShot[] {
  return cells.map((cell) => {
    const result = shoot(marks, fleet, cell);
    return result === 'sunk' ? { by, cell, result, sunk: fleet.findIndex((s) => s.includes(cell)) } : { by, cell, result };
  });
}

export const fleetHuntRules: GameRules<FleetHuntConfig, FleetHuntState, FleetHuntAction, FleetHuntResult> = {
  gameId: FLEET_HUNT_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('salvo', 'Salvo: one shot per ship afloat', false), ruleSwitch('touching', 'Ships may touch')],
  // The computer's fleet is on the device, so solo games stay off the public boards.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      salvo: readBool(config, 'salvo', false),
      touching: readBool(config, 'touching', true),
      twoPlayer: readBool(config, 'twoPlayer', false),
    };
  },

  init(seed, config) {
    return {
      level: config.level,
      salvo: config.salvo,
      touching: config.touching,
      seed,
      phase: 'setup',
      ready: false,
      cpuReady: !config.twoPlayer,
      ships: FLEET_SHIPS.map(() => []),
      cpuShips: config.twoPlayer ? FLEET_SHIPS.map(() => []) : cpuFleet(seed, config.touching),
      yourMarks: Array(FLEET_CELLS).fill(0) as FleetMark[],
      cpuMarks: Array(FLEET_CELLS).fill(0) as FleetMark[],
      autoPlaced: 0,
      turns: 0,
      cpuTurns: 0,
      shots: 0,
      hits: 0,
      moves: 0,
      plies: 0,
      lastShots: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): FleetHuntAction | null {
    const p = isRecord(payload) ? payload : {};
    const shipOk = (v: unknown): v is number => isNonNegativeInt(v) && v < FLEET_SHIPS.length;
    switch (type) {
      case 'PLACE':
        if (!shipOk(p.ship) || !isNonNegativeInt(p.cell) || p.cell >= FLEET_CELLS || typeof p.down !== 'boolean') return null;
        return { type, payload: { ship: p.ship, cell: p.cell, down: p.down } };
      case 'LIFT':
        return shipOk(p.ship) ? { type, payload: { ship: p.ship } } : null;
      case 'AUTO':
        return { type: 'AUTO', payload: {} };
      case 'START':
        return { type: 'START', payload: {} };
      case 'FIRE': {
        const cells = p.cells;
        if (!Array.isArray(cells) || cells.length < 1 || cells.length > FLEET_SHIPS.length) return null;
        if (!cells.every((c) => isNonNegativeInt(c) && c < FLEET_CELLS) || new Set(cells).size !== cells.length) return null;
        return { type, payload: { cells: cells.slice() as number[] } };
      }
      default:
        return null;
    }
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    if (state.phase === 'setup') {
      const next = setup(state, action);
      if (!next || action.type !== 'START') return next ?? state;
      // Solo: the computer's fleet is already out (placed now if a two-person config left it empty).
      const cpuShips = next.cpuShips.some((s) => !s.length) ? cpuFleet(next.seed, next.touching) : next.cpuShips;
      return { ...next, cpuShips, cpuReady: true, phase: 'battle' };
    }
    const next = fire(state, action);
    if (!next || next.over) return next ?? state;
    // The computer fires back straight away, inside the same deterministic step.
    const reply = chooseFleetShots(next.cpuMarks, shipsSunk(next.ships, next.cpuMarks), fleetShotsAllowed(next, 'cpu'), next.level, next.seed, next.plies, next.touching);
    const cpuMarks = next.cpuMarks.slice();
    const theirs = volley(cpuMarks, next.ships, reply, 'cpu');
    const after: FleetHuntState = {
      ...next,
      cpuMarks,
      cpuTurns: next.cpuTurns + 1,
      plies: next.plies + 1,
      lastShots: [...next.lastShots, ...theirs],
    };
    if (allSunk(cpuMarks)) return { ...after, over: true, outcome: 'loss' };
    return after;
  },

  isOver: (state) => state.over,

  score: (state) => {
    if (!state.over) return 0;
    if (state.outcome === 'loss') return Math.round(state.hits * 10 * LEVEL_MULTIPLIER[state.level]);
    const accuracy = state.shots ? state.hits / state.shots : 0;
    const afloat = fleetAfloat(state.ships, state.cpuMarks).length;
    return Math.round((600 + Math.round(accuracy * 400) + afloat * 40) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.yourMarks.filter((m) => m >= 2).length / FLEET_TOTAL)),

  result: (state) => ({
    outcome: state.outcome ?? 'loss',
    shots: state.shots,
    hits: state.hits,
    shipsLost: FLEET_SHIPS.length - fleetAfloat(state.ships, state.cpuMarks).length,
    level: state.level,
  }),

  achievements: [
    {
      id: 'fleet_hunt_win',
      name: 'Admiral',
      description: 'Sink the whole enemy fleet',
      earned: (r) => r.outcome === 'win',
    },
    {
      id: 'fleet_hunt_sharp',
      name: 'Sharp eye',
      description: 'Win with at least half your shots on target',
      earned: (r) => r.outcome === 'win' && r.shots > 0 && r.hits * 2 >= r.shots,
    },
    {
      id: 'fleet_hunt_hard',
      name: 'Sea wolf',
      description: 'Beat the computer on Hard',
      earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)),
    },
    {
      id: 'fleet_hunt_untouched',
      name: 'Full fleet',
      description: 'Win without losing a ship',
      earned: (r) => r.outcome === 'win' && r.shipsLost === 0,
    },
  ],

  limits: {
    maxActions: 400,
    maxDurationMs: () => 40 * 60 * 1000,
    minActionIntervalMs: 150,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The computer's ships stay hidden until sunk (all of them show once the game is over).
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    cpuShips: state.over ? state.cpuShips : state.cpuShips.map((s) => (s.length && s.every((p) => state.yourMarks[p] === 3) ? s : [])),
  }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      if (state.phase === 'setup') {
        if (state.ready) return null;
        const next = setup(state, action);
        if (!next) return null;
        if (action.type !== 'START') return { state: next, turnOver: false };
        // Both fleets out: the battle starts, and the first player fires first.
        return {
          state: next.cpuReady ? { ...next, phase: 'battle' } : next,
          turnOver: true,
        };
      }
      const next = fire(state, action);
      return next ? { state: next, turnOver: true } : null;
    },
    flip: flipFleetHunt,
    outcome: (state) => (state.over ? (state.outcome ?? null) : null),
    config: { twoPlayer: true },
  },
};

/** The computer's fleet for a game, from its seed. */
function cpuFleet(seed: string, touching: boolean): number[][] {
  return fleetRandomLayout(createRng(seed).fork('fleet-hunt-cpu-fleet'), touching);
}

/** A placing action on your own sea; null when it isn't allowed. */
function setup(state: FleetHuntState, action: FleetHuntAction): FleetHuntState | null {
  if (action.type === 'PLACE') {
    const { ship, cell, down } = action.payload;
    const cells = fleetShipCells(cell, FLEET_SHIPS[ship].size, down);
    if (!cells || !fleetFits(state.ships, cells, state.touching, ship)) return null;
    return {
      ...state,
      ships: state.ships.map((s, i) => (i === ship ? cells : s)),
      moves: state.moves + 1,
    };
  }
  if (action.type === 'LIFT') {
    if (!state.ships[action.payload.ship].length) return null;
    return {
      ...state,
      ships: state.ships.map((s, i) => (i === action.payload.ship ? [] : s)),
      moves: state.moves + 1,
    };
  }
  if (action.type === 'AUTO') {
    const ships = fleetRandomLayout(createRng(`${state.seed}|auto|${state.autoPlaced}`).fork('fleet-hunt-auto'), state.touching);
    return {
      ...state,
      ships,
      autoPlaced: state.autoPlaced + 1,
      moves: state.moves + 1,
    };
  }
  if (action.type === 'START') {
    if (state.ships.some((s) => !s.length)) return null;
    return { ...state, ready: true, moves: state.moves + 1 };
  }
  return null;
}

/** Your volley in the battle; null when it isn't a legal one. */
function fire(state: FleetHuntState, action: FleetHuntAction): FleetHuntState | null {
  if (action.type !== 'FIRE') return null;
  const cells = action.payload.cells;
  if (cells.length !== fleetShotsAllowed(state, 'you') || cells.some((c) => state.yourMarks[c] !== 0)) return null;
  const yourMarks = state.yourMarks.slice();
  const mine = volley(yourMarks, state.cpuShips, cells, 'you');
  const hits = mine.filter((s) => s.result !== 'miss').length;
  const next: FleetHuntState = {
    ...state,
    yourMarks,
    turns: state.turns + 1,
    shots: state.shots + cells.length,
    hits: state.hits + hits,
    moves: state.moves + 1,
    plies: state.plies + 1,
    lastShots: mine,
  };
  return allSunk(yourMarks) ? { ...next, over: true, outcome: 'win' } : next;
}

/** Shots called at a sea, and how many of them hit. */
const tally = (marks: readonly FleetMark[]) => ({
  shots: marks.filter((m) => m !== 0).length,
  hits: marks.filter((m) => m >= 2).length,
});

/** The game from the other player's side: the fleets, the seas and the counts swap. */
export function flipFleetHunt(state: FleetHuntState): FleetHuntState {
  const theirs = tally(state.cpuMarks);
  return {
    ...state,
    ready: state.cpuReady,
    cpuReady: state.ready,
    ships: state.cpuShips,
    cpuShips: state.ships,
    yourMarks: state.cpuMarks,
    cpuMarks: state.yourMarks,
    turns: state.cpuTurns,
    cpuTurns: state.turns,
    shots: theirs.shots,
    hits: theirs.hits,
    lastShots: state.lastShots.map((s) => ({ ...s, by: flipBy(s.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** Your shots for the turn are still open on these cells. */
export const fleetOpenCells = (state: Pick<FleetHuntState, 'yourMarks'>) => state.yourMarks.map((m, p) => (m === 0 ? p : -1)).filter((p) => p >= 0);
