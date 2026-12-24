/** Fleet Hunt: how to play, events, the status line and shot playback, for the web and React Native views. */
import { FLEET_CELLS, FLEET_HUNT_GAME_ID, FLEET_SHIPS, FLEET_SIZE, fleetAfloat, fleetFits, FleetHuntState, FleetMark, fleetShipCells, fleetShotsAllowed, FleetShot } from '@sagegames/game-fleet-hunt';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const fleetHuntText = {
  place: 'Place your {ship} ({size} long): tap the cell where it starts',
  placeAll: 'Tap a ship of yours to move it, or start the battle',
  across: 'Across',
  down: 'Down',
  turn: 'Turn ship',
  shuffle: 'Shuffle',
  start: 'Start battle',
  fire: 'Fire',
  clear: 'Clear',
  aimOne: 'Your turn: tap a cell in the enemy waters to fire',
  aimMany: 'Your turn: pick {n, plural, one {# cell} other {# cells}} to fire at ({left} to go)',
  aimReady: 'Salvo ready: fire!',
  youHit: 'Hit! Look around it on your next turn.',
  youSank: 'You sank their {ship}!',
  theySank: 'They sank your {ship}.',
  theyHit: 'They hit your {ship}.',
  bothMissed: 'Both missed. Your turn.',
  waiting: 'Waiting for the other player to place their fleet…',
  enemy: 'Enemy waters',
  yours: 'Your fleet',
  shipsLeft: 'Enemy ships',
  afloat: 'Your ships',
  shots: 'Shots',
  hits: 'Hits',
  a11ySea: '{name}, 10 by 10 sea',
  a11yWater: 'water',
  a11yMiss: 'miss',
  a11yHit: 'hit',
  a11ySunk: 'sunk',
  a11yShip: 'your {ship}',
  a11yAimed: 'aimed',
  a11yShipButton: '{ship}, {size} long, {state}',
  placed: 'placed',
  notPlaced: 'not placed',
  keys: 'Arrows move, Enter fires or places, R turns the ship, F fires a salvo',
};
export type FleetHuntText = typeof fleetHuntText;
export const fleetHuntWords = (labels: SageLabels): FleetHuntText => gameText(labels, FLEET_HUNT_GAME_ID, fleetHuntText);

export const fleetHuntGuide: GameGuide = {
  goal: 'Find and sink all five enemy ships before they sink yours.',
  steps: [
    {
      title: 'Two fleets',
      text: 'Each side hides five ships on its own 10 by 10 sea: a Galleon (5 cells), a Clipper (4), a Corvette (3), a Sloop (2) and a Skiff (2). Ships lie straight, across or down.',
    },
    {
      title: 'Placing',
      text: 'Pick a ship, turn it if you like, and tap the cell where it starts. Shuffle places the whole fleet for you. Start the battle once all five are out.',
    },
    {
      title: 'Firing',
      text: 'Take turns calling a shot at the enemy sea. A dot is a miss, a flame is a hit. When every cell of a ship is hit it sinks, and you are told which one.',
    },
    {
      title: 'Hunting',
      text: 'After a hit, try the cells next to it to find which way the ship lies, then follow the line to sink it.',
    },
    {
      title: 'Your first game',
      text: 'Spread your ships out and shoot at every other cell, like the dark squares of a chessboard: even the smallest ship can’t hide between your shots.',
    },
  ],
  switches: {
    'salvo=true': {
      title: 'Salvo',
      text: 'In this game each side fires one shot for each of its ships still afloat, all at once, so losing ships also costs you shots.',
    },
    'touching=false': {
      title: 'Ships apart',
      text: 'In this game no two ships may touch, not even at the corners, so the water around a sunk ship is always empty.',
    },
  },
};

/** A cell's name: columns A to J from the left, rows 1 to 10 from the top ("C7"). */
export const fleetHuntCellName = (cell: number) => `${'ABCDEFGHIJ'[cell % FLEET_SIZE]}${Math.floor(cell / FLEET_SIZE) + 1}`;

/** One step across the sea from `cell` (stays put at the edge). */
export function fleetHuntStep(cell: number, dr: number, dc: number): number {
  const r = Math.min(FLEET_SIZE - 1, Math.max(0, Math.floor(cell / FLEET_SIZE) + dr));
  const c = Math.min(FLEET_SIZE - 1, Math.max(0, (cell % FLEET_SIZE) + dc));
  return r * FLEET_SIZE + c;
}

/** Your hits and sinkings, the ships you lose, and the end of the game. */
export const fleetHuntEvents: EventDetector<FleetHuntState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  if (next.plies > prev.plies) {
    const sank = next.lastShots.filter((s) => s.by === 'you' && s.result === 'sunk').length;
    const lost = next.lastShots.filter((s) => s.by === 'cpu' && s.result === 'sunk').length;
    if (sank) events.push({ kind: 'piecesCaptured', pieces: sank });
    else if (next.lastShots.some((s) => s.by === 'you' && s.result === 'hit')) events.push({ kind: 'goodGuess' });
    if (lost) events.push({ kind: 'piecesLost', pieces: lost });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The ship to place next while setting up: the first one not yet out, or null when all are. */
export const fleetHuntNextShip = (state: Pick<FleetHuntState, 'ships'>): number | null => {
  const i = state.ships.findIndex((s) => !s.length);
  return i < 0 ? null : i;
};

/** Where a ship would go if placed at `cell`, and whether it may (off the edge: the part that fits, not allowed). */
export function fleetHuntPlacement(state: Pick<FleetHuntState, 'ships' | 'touching'>, ship: number, cell: number, down: boolean): { cells: number[]; ok: boolean } {
  const size = FLEET_SHIPS[ship].size;
  const cells = fleetShipCells(cell, size, down);
  if (cells) return { cells, ok: fleetFits(state.ships, cells, state.touching, ship) };
  const r = Math.floor(cell / FLEET_SIZE);
  const c = cell % FLEET_SIZE;
  const part: number[] = [];
  for (let k = 0; k < size; k++) if (down ? r + k < FLEET_SIZE : c + k < FLEET_SIZE) part.push(down ? cell + k * FLEET_SIZE : cell + k);
  return { cells: part, ok: false };
}

/** The enemy ships to draw: those you have sunk, and all of them once the game is over. */
export function fleetHuntEnemyShown(state: Pick<FleetHuntState, 'cpuShips' | 'yourMarks' | 'over'>): number[][] {
  return state.cpuShips.map((s) => (s.length && (state.over || s.every((p) => state.yourMarks[p] === 3)) ? s : []));
}

/** Which ship covers each cell (-1 for none). */
export function fleetHuntShipAt(ships: readonly (readonly number[])[]): number[] {
  const at = Array(FLEET_CELLS).fill(-1) as number[];
  ships.forEach((s, i) => s.forEach((p) => (at[p] = i)));
  return at;
}

/** Ships still afloat on each side: [yours, theirs]. */
export function fleetHuntAfloat(state: FleetHuntState): [number, number] {
  return [fleetAfloat(state.ships, state.cpuMarks).length, FLEET_SHIPS.length - sunkIndexes(state).length];
}

/** The enemy ships you have sunk, by index (known from the shots: each sinking is announced). */
function sunkIndexes(state: Pick<FleetHuntState, 'cpuShips' | 'yourMarks'>): number[] {
  return state.cpuShips.map((s, i) => (s.length && s.every((p) => state.yourMarks[p] === 3) ? i : -1)).filter((i) => i >= 0);
}

/** True for each enemy ship you have sunk. */
export const fleetHuntEnemySunk = (state: Pick<FleetHuntState, 'cpuShips' | 'yourMarks'>): boolean[] => {
  const sunk = new Set(sunkIndexes(state));
  return FLEET_SHIPS.map((_, i) => sunk.has(i));
};

/** The line under the board: what to do now (null once the game is over). */
export function fleetHuntStatus(state: FleetHuntState, aimed: number, labels: SageLabels): string | null {
  if (state.over) return null;
  if (labels.boardWaiting) return labels.boardWaiting;
  const t = fleetHuntWords(labels);
  if (state.phase === 'setup') {
    if (state.ready) return t.waiting;
    const next = fleetHuntNextShip(state);
    return next === null
      ? t.placeAll
      : fmt(labels, t.place, {
          ship: FLEET_SHIPS[next].name,
          size: FLEET_SHIPS[next].size,
        });
  }
  const allowed = fleetShotsAllowed(state, 'you');
  if (allowed > 1 && aimed > 0) return aimed >= allowed ? t.aimReady : fmt(labels, t.aimMany, { n: allowed, left: allowed - aimed });
  const mine = state.lastShots.filter((s) => s.by === 'you');
  const theirs = state.lastShots.filter((s) => s.by === 'cpu');
  const sankMine = theirs.find((s) => s.result === 'sunk');
  if (sankMine) return fmt(labels, t.theySank, { ship: FLEET_SHIPS[sankMine.sunk!].name });
  const sankTheirs = mine.find((s) => s.result === 'sunk');
  if (sankTheirs) return fmt(labels, t.youSank, { ship: FLEET_SHIPS[sankTheirs.sunk!].name });
  const hitMine = theirs.find((s) => s.result === 'hit');
  const hitShip = hitMine ? state.ships.findIndex((s) => s.includes(hitMine.cell)) : -1;
  if (hitShip >= 0) return fmt(labels, t.theyHit, { ship: FLEET_SHIPS[hitShip].name });
  if (mine.some((s) => s.result === 'hit')) return t.youHit;
  if (mine.length && theirs.length) return t.bothMissed;
  return allowed > 1 ? fmt(labels, t.aimMany, { n: allowed, left: allowed }) : t.aimOne;
}

/** A cell's spoken name and what is known about it ("C7, hit, your Sloop"). */
export function fleetHuntCellLabel(labels: SageLabels, cell: number, mark: FleetMark, ownShip: number, aimed = false): string {
  const t = fleetHuntWords(labels);
  const what = mark === 3 ? t.a11ySunk : mark === 2 ? t.a11yHit : mark === 1 ? t.a11yMiss : ownShip < 0 ? t.a11yWater : '';
  const own = ownShip >= 0 ? fmt(labels, t.a11yShip, { ship: FLEET_SHIPS[ownShip].name }) : '';
  return [fleetHuntCellName(cell), what, own, aimed ? t.a11yAimed : ''].filter(Boolean).join(', ');
}

/** One shot landing on a sea: a miss, a hit, or a whole ship going down. */
function land(marks: FleetMark[], shot: FleetShot, fleet: readonly (readonly number[])[]) {
  if (shot.result === 'miss') marks[shot.cell] = 1;
  else if (shot.result === 'hit') marks[shot.cell] = 2;
  else {
    const ship = fleet[shot.sunk ?? -1];
    for (const p of ship && ship.length ? ship : [shot.cell]) marks[p] = 3;
  }
}

/** Your shots land one by one, then the reply after a pause. */
export function fleetHuntFrames(prev: FleetHuntState, next: FleetHuntState): PlaybackFrame<FleetHuntState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > 2 || prev.phase !== 'battle' || !next.lastShots.length) return null;
  const yourMarks = prev.yourMarks.slice();
  const cpuMarks = prev.cpuMarks.slice();
  const frames: PlaybackFrame<FleetHuntState>[] = next.lastShots.map((shot, i) => {
    if (shot.by === 'you') land(yourMarks, shot, next.cpuShips);
    else land(cpuMarks, shot, next.ships);
    const following = next.lastShots[i + 1];
    return {
      state: {
        ...prev,
        yourMarks: yourMarks.slice(),
        cpuMarks: cpuMarks.slice(),
        lastShots: next.lastShots.slice(0, i + 1),
        plies: prev.plies + (shot.by === 'you' ? 1 : 2),
      },
      ms: Math.round(shot.result === 'miss' ? PLAYBACK_MS.note * 0.6 : PLAYBACK_MS.note) + (following && following.by !== shot.by ? PLAYBACK_MS.reply : 0),
      by: shot.by,
    };
  });
  if (yourMarks.some((m, p) => m !== next.yourMarks[p]) || cpuMarks.some((m, p) => m !== next.cpuMarks[p])) return null;
  frames[frames.length - 1] = {
    ...frames[frames.length - 1],
    state: next,
    ms: 0,
  };
  return frames;
}

/** The cells most recently shot at, on the enemy sea and on yours. */
export function fleetHuntLastShots(state: Pick<FleetHuntState, 'lastShots'>): {
  enemy: Set<number>;
  yours: Set<number>;
} {
  return {
    enemy: new Set(state.lastShots.filter((s) => s.by === 'you').map((s) => s.cell)),
    yours: new Set(state.lastShots.filter((s) => s.by === 'cpu').map((s) => s.cell)),
  };
}
