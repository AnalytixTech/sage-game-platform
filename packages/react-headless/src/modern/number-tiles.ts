/** Number Tiles: how to play, events, the status line, playback frames and the table you build up during your turn, for the web and React Native views. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  NT_COLOURS,
  NT_OPEN_MIN,
  NtCheck,
  ntCheckTable,
  ntArrange,
  ntColour,
  ntIsStar,
  ntKind,
  NtLogEntry,
  ntNumber,
  ntSetValues,
  ntSortByNumber,
  ntSortRack,
  NumberTilesState,
} from '@sagegames/game-number-tiles';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';

export const NUMBER_TILES_ID = 'game_number_tiles_001';

export const numberTilesGuide: GameGuide = {
  goal: 'Be the first to lay every tile on your rack in sets on the table.',
  steps: [
    { title: 'The tiles', text: 'There are 106 tiles: the numbers 1 to 13 in four colours (sun, sea, leaf and plum), two of each, and two star tiles. You and each computer start with 14 tiles on your rack; the rest stay face down in the pool.' },
    { title: 'Sets', text: 'A run is three or more numbers in a row in one colour, like sea 4, 5, 6. A group is three or four tiles of one number, each in a different colour. A star tile stands in for any tile a set needs.' },
    { title: 'Your first play', text: 'Your first play must come from your own rack alone and its sets must add up to at least 30. Until then you can’t touch the sets already on the table.' },
    { title: 'Building on the table', text: 'After that you may add tiles to any set, or take sets apart and rebuild them however you like, as long as every set is whole when you finish and at least one tile came from your rack.' },
    { title: 'Drawing', text: 'If you can’t play, or would rather not, draw a tile and your turn ends. When the pool is empty, drawing passes. If everyone passes in turn, the lightest rack wins (a star left on a rack counts 30).' },
    { title: 'Your first game', text: 'Pick tiles from your rack, then tap New set or tap a set on the table to add them there. Sets that aren’t whole yet are marked. Press Play when the table is right, or Undo to start your turn again.' },
  ],
  switches: {
    'opening=false': { title: 'No opening rule', text: 'In this game your first play can be any size, and you may add to and rebuild the sets on the table from your very first turn.' },
    'stars=false': { title: 'No star tiles', text: 'This game is played with the 104 number tiles only: no star tiles stand in for missing ones.' },
  },
};

/** Words used by Number Tiles only; a language pack can replace any of them (labels.gameText). */
export const numberTilesText = {
  sun: 'Sun',
  sea: 'Sea',
  leaf: 'Leaf',
  plum: 'Plum',
  tile: '{colour} {n}',
  star: 'Star tile',
  starAs: 'Star tile, standing for {colour} {n}',
  starAsNumber: 'Star tile, standing for {n}',
  hidden: 'Face-down tile',
  table: 'The table',
  emptyTable: 'No sets on the table yet',
  set: 'Set {n}',
  run: 'Run',
  group: 'Group',
  notWhole: 'Not a set yet',
  rack: 'Your rack',
  pool: '{n, plural, one {# tile} other {# tiles}} in the pool',
  poolEmpty: 'The pool is empty',
  computerN: 'Computer {n}',
  tilesLeft: '{n, plural, one {# tile} other {# tiles}}',
  notOpened: 'Hasn’t played yet',
  newSet: 'New set',
  addHere: 'Add the picked tiles to this set',
  backToRack: 'Back to rack',
  undo: 'Undo',
  play: 'Play',
  draw: 'Draw a tile',
  pass: 'Pass',
  sortColour: 'Sort by colour',
  sortNumber: 'Sort by number',
  picked: '{n, plural, one {# tile picked} other {# tiles picked}}',
  yourTurn: 'Your turn: pick tiles to lay, or draw a tile.',
  yourTurnFirst: 'Your turn: lay sets from your rack worth at least {min}, or draw a tile.',
  readyOpen: 'Ready: your first play, worth {n}. Press Play.',
  ready: 'Ready: you lay {count, plural, one {# tile} other {# tiles}}. Press Play.',
  notWholeYet: 'Some sets aren’t whole yet.',
  openingLow: 'Your first play must be worth at least {min}; this is {n}.',
  openingOwn: 'Your first play must come from your rack alone; leave the table’s sets as they were.',
  pickSome: 'Pick tiles from your rack, then New set or a set on the table.',
  noRackTile: 'Lay at least one tile from your rack.',
  waiting: '{name} is playing…',
  played: '{name} laid {count, plural, one {# tile} other {# tiles}}',
  playedFirst: '{name} made a first play worth {n}',
  rebuilt: '{name} rebuilt the table and laid {count, plural, one {# tile} other {# tiles}}',
  drew: '{name} drew a tile',
  youDrew: 'You drew {tile}',
  passed: '{name} passed',
  wentOut: '{name} laid the last tile and wins {n}',
  blocked: 'Nobody can play. {name} has the lightest rack',
  youWentOut: 'You laid your last tile and win {n}',
  youBlocked: 'Nobody can play. You have the lightest rack',
  keysHint: 'Arrows to move, Space to pick, N for a new set, Enter to add to a set, Backspace to take back, P to play, D to draw, U to undo',
} as const;
export type NumberTilesText = { [K in keyof typeof numberTilesText]: string };

export const numberTilesWords = (labels: SageLabels): NumberTilesText => gameText(labels, NUMBER_TILES_ID, numberTilesText as NumberTilesText);

/** Colours for the four tile colours and the star, on light and dark tables. */
export const NT_TILE_COLOURS = {
  light: ['#b45309', '#1d4ed8', '#15803d', '#9d174d', '#111827'],
  dark: ['#fbbf24', '#60a5fa', '#4ade80', '#f472b6', '#f9fafb'],
} as const;

/** Marks that tell the colours apart without colour: sun, sea, leaf, plum. */
export const NT_COLOUR_MARKS = ['●', '▲', '◆', '■'] as const;

export const ntColourName = (c: number, labels: SageLabels): string => numberTilesWords(labels)[NT_COLOURS[c]];

/** A tile's spoken name: "Sea 7", "Star tile"; in a set, a star says what it stands for. */
export function ntTileName(t: number, labels: SageLabels, standsFor?: { colour: number; n: number }): string {
  const w = numberTilesWords(labels);
  if (t < 0) return w.hidden;
  if (ntIsStar(t)) {
    if (!standsFor) return w.star;
    return standsFor.colour >= 0 ? fmt(labels, w.starAs, { colour: ntColourName(standsFor.colour, labels), n: standsFor.n }) : fmt(labels, w.starAsNumber, { n: standsFor.n });
  }
  return fmt(labels, w.tile, { colour: ntColourName(ntColour(t), labels), n: ntNumber(t) });
}

export function ntPlayerName(p: number, labels: SageLabels): string {
  return p === 0 ? labels.you : fmt(labels, numberTilesWords(labels).computerN, { n: p });
}

/** What each tile of a laid-out set stands for: its number and, for a star in a run, the run's colour (-1 in a group). */
export function ntSetFaces(set: readonly number[]): Array<{ n: number; colour: number }> {
  const values = ntSetValues(set);
  const real = set.find((t) => !ntIsStar(t));
  const run = real !== undefined && new Set(values).size === values.length;
  return set.map((t, i) => ({ n: values[i], colour: ntIsStar(t) ? (run ? ntColour(real!) : -1) : ntColour(t) }));
}

/** A set's spoken name: "Run: Sea 4, Sea 5, Star tile, standing for Sea 6". */
export function ntSetLabel(set: readonly number[], labels: SageLabels): string {
  const w = numberTilesWords(labels);
  const arranged = ntArrange(set);
  if (!arranged) return `${w.notWhole}: ${set.map((t) => ntTileName(t, labels)).join(', ')}`;
  const faces = ntSetFaces(arranged);
  const run = new Set(faces.map((f) => f.n)).size === faces.length;
  return `${run ? w.run : w.group}: ${arranged.map((t, i) => ntTileName(t, labels, faces[i])).join(', ')}`;
}

const fresh = (prev: NumberTilesState, next: NumberTilesState): NtLogEntry[] => next.log.filter((e) => e.n > prev.logCount);

/** Points you laid, tiles you drew, passes, a computer down to its last tile, and the end. */
export const numberTilesEvents: EventDetector<NumberTilesState> = (prev, next) => {
  if (next.logCount === prev.logCount && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  for (const e of fresh(prev, next)) {
    if (e.kind === 'play' && e.by === 0 && e.points) events.push({ kind: 'scored', points: e.points });
    if (e.kind === 'draw' && e.by === 0) events.push({ kind: 'cardsPicked', cards: 1 });
    if (e.kind === 'pass') events.push({ kind: 'passed', by: e.by === 0 ? 'you' : 'cpu' });
    if (e.kind === 'play' && e.by > 0 && e.counts[e.by] === 1) events.push({ kind: 'lastCard', player: e.by });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** A line for one thing that happened. */
export function ntDescribe(e: NtLogEntry, labels: SageLabels): string {
  const w = numberTilesWords(labels);
  const name = ntPlayerName(e.by, labels);
  switch (e.kind) {
    case 'play': {
      const count = e.tiles?.length ?? 0;
      if (e.opened && e.by > 0) return fmt(labels, w.playedFirst, { name, n: e.points ?? 0 });
      return fmt(labels, e.rearranged ? w.rebuilt : w.played, { name, count });
    }
    case 'draw':
      return e.by === 0 && e.tiles?.length ? fmt(labels, w.youDrew, { tile: ntTileName(e.tiles[0], labels) }) : fmt(labels, w.drew, { name });
    case 'pass':
      return fmt(labels, w.passed, { name });
    case 'out':
      return fmt(labels, e.by === 0 ? w.youWentOut : w.wentOut, { name, n: e.points ?? 0 });
    case 'blocked':
      return fmt(labels, e.by === 0 ? w.youBlocked : w.blocked, { name });
  }
}

/** The latest lines, newest last. */
export function ntFeed(state: NumberTilesState, labels: SageLabels, count = 5): Array<{ n: number; by: number; text: string }> {
  return state.log.slice(-count).map((e) => ({ n: e.n, by: e.by, text: ntDescribe(e, labels) }));
}

/** The line under the table: what to do now, or what your built-up table still needs (null once the game is over). */
export function numberTilesStatus(state: NumberTilesState, labels: SageLabels, check?: NtCheck | null, picked = 0): string | null {
  if (state.over) return null;
  const w = numberTilesWords(labels);
  if (state.turn !== 0) return fmt(labels, w.waiting, { name: ntPlayerName(state.turn, labels) });
  if (check) {
    if (check.ok) return !state.opened[0] && state.opening ? fmt(labels, w.readyOpen, { n: check.points ?? 0 }) : fmt(labels, w.ready, { count: check.laid?.length ?? 0 });
    switch (check.reason) {
      case 'badSet':
        return w.notWholeYet;
      case 'openingLow':
        return fmt(labels, w.openingLow, { min: NT_OPEN_MIN, n: check.points ?? 0 });
      case 'opening':
        return w.openingOwn;
      case 'noTiles':
        return w.noRackTile;
      default:
        return w.pickSome;
    }
  }
  if (picked) return w.pickSome;
  return !state.opened[0] && state.opening ? fmt(labels, w.yourTurnFirst, { min: NT_OPEN_MIN }) : w.yourTurn;
}

// ---------------------------------------------------------------- Playback

/** Your move, then each computer's turn, one at a time, ending on the real new state. */
export function numberTilesFrames(prev: NumberTilesState, next: NumberTilesState): PlaybackFrame<NumberTilesState>[] | null {
  const entries = fresh(prev, next);
  if (entries.length < 2 || entries[0].n !== prev.logCount + 1) return null;
  const frames: PlaybackFrame<NumberTilesState>[] = [];
  entries.forEach((e, i) => {
    if (e.kind === 'out' || e.kind === 'blocked') return;
    const turn = (e.by + 1) % next.racks.length;
    const racks = next.racks.map((r, p) => (p === 0 ? r : Array.from({ length: e.counts[p] }, () => -1)));
    const state: NumberTilesState = {
      ...next,
      table: e.table,
      racks,
      pool: Array.from({ length: e.pool }, () => -1),
      turn,
      over: false,
      outcome: undefined,
      log: next.log.filter((x) => x.n <= e.n),
      logCount: e.n,
    };
    const ms = e.kind === 'play' ? PLAYBACK_MS.card : PLAYBACK_MS.note;
    frames.push({ state, ms: ms + (i === 0 ? PLAYBACK_MS.reply : 0), by: e.by === 0 ? 'you' : 'cpu' });
  });
  if (frames.length < 2) return null;
  frames[frames.length - 1] = { ...frames[frames.length - 1], state: next, ms: 0 };
  return frames;
}

// ---------------------------------------------------------------- Your turn's table

/** The table as you are building it this turn: sets (whole or not), what is left on your rack, and the tiles picked up. */
export interface NtWork {
  sets: number[][];
  rack: number[];
  picked: number[];
}

export const ntWorkStart = (state: NumberTilesState): NtWork => ({ sets: state.table.map((s) => s.slice()), rack: state.racks[0].slice(), picked: [] });

/** Whether you may pick up a tile: always from your rack, and from the table once you may rebuild it. */
export function ntCanPick(state: NumberTilesState, work: NtWork, t: number): boolean {
  if (state.over || state.turn !== 0) return false;
  if (work.rack.includes(t)) return true;
  if (!work.sets.some((s) => s.includes(t))) return false;
  // Before your first play you may only move your own tiles about.
  return state.opened[0] || !state.opening || state.racks[0].includes(t);
}

export function ntWorkPick(state: NumberTilesState, work: NtWork, t: number): NtWork {
  if (work.picked.includes(t)) return { ...work, picked: work.picked.filter((x) => x !== t) };
  if (!ntCanPick(state, work, t)) return work;
  return { ...work, picked: [...work.picked, t] };
}

/** Moves the picked tiles into set `to` (an index), a new set ('new'), or back to the rack ('rack': only tiles that were yours). */
export function ntWorkMove(state: NumberTilesState, work: NtWork, to: number | 'new' | 'rack'): NtWork {
  const moving = to === 'rack' ? work.picked.filter((t) => state.racks[0].includes(t)) : work.picked;
  if (!moving.length) return { ...work, picked: [] };
  const out = new Set(moving);
  let sets = work.sets.map((s) => s.filter((t) => !out.has(t)));
  const rack = work.rack.filter((t) => !out.has(t));
  if (to === 'rack') rack.push(...moving);
  else if (to === 'new') sets.push(moving.slice());
  else if (sets[to]) sets[to] = [...sets[to], ...moving];
  else sets.push(moving.slice());
  sets = sets.filter((s) => s.length).map((s) => ntArrange(s) ?? s.slice().sort((a, b) => ntKind(a) - ntKind(b)));
  return { sets, rack: ntSortRack(rack), picked: [] };
}

const sameTable = (a: readonly number[][], b: readonly number[][]) => a.length === b.length && a.every((s, i) => s.join() === b[i].join());

/** What the rules make of your built-up table (null while it is still the table as it was). */
export function ntWorkCheck(state: NumberTilesState, work: NtWork): NtCheck | null {
  if (sameTable(work.sets, state.table)) return null;
  return ntCheckTable(state, 0, work.sets);
}

/**
 * Your turn's table, for the views: picking, moving, undo, play and draw, and the rack's order.
 * It starts again from the real table whenever the game moves on.
 */
export function useNtWork(state: NumberTilesState, dispatch: (type: string, payload?: unknown) => void, off: boolean) {
  const [work, setWork] = useState<NtWork>(() => ntWorkStart(state));
  const [byNumber, setByNumber] = useState(false);
  useEffect(() => setWork(ntWorkStart(state)), [state.logCount, state.over, state.turn]);
  const check = useMemo(() => ntWorkCheck(state, work), [state, work]);
  const bad = useMemo(() => new Set(work.sets.map((s, i) => (ntArrange(s) ? -1 : i)).filter((i) => i >= 0)), [work.sets]);
  const rack = useMemo(() => (byNumber ? ntSortByNumber(work.rack) : ntSortRack(work.rack)), [work.rack, byNumber]);
  const pick = useCallback((t: number) => !off && setWork((w) => ntWorkPick(state, w, t)), [state, off]);
  const move = useCallback((to: number | 'new' | 'rack') => !off && setWork((w) => ntWorkMove(state, w, to)), [state, off]);
  const undo = useCallback(() => setWork(ntWorkStart(state)), [state]);
  const clearPicked = useCallback(() => setWork((w) => ({ ...w, picked: [] })), []);
  const play = useCallback(() => {
    if (off || !check?.ok) return;
    dispatch('PLAY', { table: work.sets });
  }, [off, check, dispatch, work.sets]);
  const draw = useCallback(() => {
    if (!off) dispatch('DRAW', {});
  }, [off, dispatch]);
  const changed = check !== null || work.picked.length > 0;
  return { work, rack, check, bad, pick, move, undo, clearPicked, play, draw, byNumber, setByNumber, changed };
}
