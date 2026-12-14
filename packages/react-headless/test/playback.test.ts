import { describe, expect, it } from 'vitest';
import { ayoPlayablePits, ayoRules, AyoState } from '@sagegames/game-ayo';
import { daraPlayerMoves, daraRules } from '@sagegames/game-dara';
import { draughtsPlayerMoves, draughtsRules, DraughtsState } from '@sagegames/game-draughts';
import { fanoronaPlayerMoves, fanoronaRules } from '@sagegames/game-fanorona';
import { moraPlayerMoves, morabarabaRules } from '@sagegames/game-morabaraba';
import { tsoro4PlayableHoles, tsoroRules } from '@sagegames/game-tsoro';
import { tsoroPlayerMoves, tsoroYematatuRules } from '@sagegames/game-tsoro-yematatu';
import { WHOT_DECK, whotPlayableCards, whotRules } from '@sagegames/game-whot';
import {
  ayoFrames,
  createPlaybackTracker,
  daraFrames,
  draughtsFrames,
  fanoronaFrames,
  FrameBuilder,
  morabarabaFrames,
  PlaybackFrame,
  tsoroFrames,
  tsoroYematatuFrames,
  whotFrames,
} from '@sagegames/react-headless';

type Action = { type: string; payload: unknown };

interface Case {
  name: string;
  rules: {
    parseConfig(input: unknown): unknown;
    init(seed: string, config: never): unknown;
    reduce(state: never, action: never, tMs: number): unknown;
  };
  /** The actions you could take now (the test picks one by turn number). */
  actions(state: never): Action[];
  build: FrameBuilder<never>;
}

const move = (path: number[]): Action => ({ type: 'MOVE', payload: { path } });

const cases: Case[] = [
  { name: 'Ayo', rules: ayoRules, actions: (s: AyoState) => ayoPlayablePits(s).map((pit) => ({ type: 'SOW', payload: { pit } })), build: ayoFrames },
  {
    name: 'Tsoro',
    rules: tsoroRules,
    actions: (s: Parameters<typeof tsoro4PlayableHoles>[0]) => tsoro4PlayableHoles(s).map((hole) => ({ type: 'SOW', payload: { hole } })),
    build: tsoroFrames,
  },
  {
    name: 'Draughts',
    rules: draughtsRules,
    actions: (s: DraughtsState) => draughtsPlayerMoves(s).map((m) => ({ type: 'MOVE', payload: { from: m.from, path: m.path } })),
    build: draughtsFrames,
  },
  { name: 'Dara', rules: daraRules, actions: (s: Parameters<typeof daraPlayerMoves>[0]) => daraPlayerMoves(s).map(move), build: daraFrames },
  { name: 'Morabaraba', rules: morabarabaRules, actions: (s: Parameters<typeof moraPlayerMoves>[0]) => moraPlayerMoves(s).map(move), build: morabarabaFrames },
  {
    name: 'Tsoro Yematatu',
    rules: tsoroYematatuRules,
    actions: (s: Parameters<typeof tsoroPlayerMoves>[0]) => tsoroPlayerMoves(s).map(move),
    build: tsoroYematatuFrames,
  },
  {
    name: 'Fanorona',
    rules: fanoronaRules,
    actions: (s: Parameters<typeof fanoronaPlayerMoves>[0]) => {
      const paths = fanoronaPlayerMoves(s).map(move);
      return paths.length ? paths : [{ type: 'STOP', payload: {} }];
    },
    build: fanoronaFrames,
  },
  {
    name: 'Whot',
    rules: whotRules,
    actions: (s: Parameters<typeof whotPlayableCards>[0]) => [
      ...whotPlayableCards(s).map((card) => ({ type: 'PLAY', payload: WHOT_DECK[card].shape === 'whot' ? { card, call: 'circle' } : { card } })),
      { type: 'DRAW', payload: {} },
    ],
    build: whotFrames,
  },
];

/** Play a game with simple picks, building the playback for every move. */
function playThrough(c: Case, seed: string, turns: number) {
  let state = c.rules.init(seed, c.rules.parseConfig({}) as never) as { over: boolean };
  const played: { prev: unknown; next: unknown; frames: PlaybackFrame<unknown>[] | null }[] = [];
  for (let t = 0; t < turns && !state.over; t++) {
    const options = c.actions(state as never);
    if (!options.length) break;
    const action = options[(t * 7 + 3) % options.length];
    const next = c.rules.reduce(state as never, action as never, 0) as { over: boolean };
    if (next === state) continue;
    played.push({ prev: state, next, frames: c.build(state as never, next as never) as PlaybackFrame<unknown>[] | null });
    state = next;
  }
  return played;
}

describe('move playback', () => {
  for (const c of cases) {
    it(`${c.name}: every move plays back step by step and ends on the real board`, () => {
      let moves = 0;
      let stepped = 0;
      for (const seed of ['playback-1', 'playback-2', 'playback-3']) {
        for (const { next, frames } of playThrough(c, seed, 40)) {
          moves += 1;
          expect(frames, `${c.name} ${seed} move ${moves}`).not.toBeNull();
          const list = frames!;
          expect(list.length).toBeGreaterThan(0);
          if (list.length > 1) stepped += 1;
          // The last frame is the real state, so the view ends exactly where the game is.
          expect(list[list.length - 1].state).toBe(next);
          // Nothing before the last frame says the game is over (the result waits for the last move).
          for (const f of list.slice(0, -1)) {
            expect((f.state as { over: boolean }).over).toBe(false);
            expect(f.ms).toBeGreaterThanOrEqual(0);
          }
        }
      }
      expect(moves).toBeGreaterThan(0);
      // Moves really are broken into steps, not shown in one jump.
      expect(stepped).toBeGreaterThan(moves / 2);
    });
  }

  it('gives up (no playback) when the moves do not lead to the new board', () => {
    const [ayo] = playThrough(cases[0], 'playback-1', 1);
    const prev = ayo.prev as AyoState;
    const next = ayo.next as AyoState;
    expect(ayoFrames(prev, next)).not.toBeNull();
    const pits = next.pits.slice();
    pits[0] += 1;
    expect(ayoFrames(prev, { ...next, pits })).toBeNull();

    const [draughts] = playThrough(cases[2], 'playback-1', 1);
    const dPrev = draughts.prev as DraughtsState;
    const dNext = draughts.next as DraughtsState;
    const board = dNext.board.slice();
    const empty = board.findIndex((p, sq) => p === 0 && (Math.floor(sq / dNext.size) + (sq % dNext.size)) % 2 === 1);
    board[empty] = 1;
    expect(draughtsFrames(dPrev, { ...dNext, board })).toBeNull();
  });

  it('steps a multi-step move: a slide for each square, a crowning only once the piece lands', () => {
    for (const { prev, next, frames } of playThrough(cases[2], 'playback-2', 40)) {
      const p = prev as DraughtsState;
      const n = next as DraughtsState;
      const fresh = n.lastMoves.slice(n.lastMoves.length - (n.plies - p.plies));
      const hops = fresh.reduce((sum, m) => sum + m.path.length, 0);
      expect(frames!.filter((f) => f.slide).length).toBe(hops);
      // Before a move lands it isn't counted yet.
      const first = frames![0].state as DraughtsState;
      if (fresh[0].path.length > 1) expect(first.plies).toBe(p.plies);
    }
  });

  it('tracks which boards are playing a move back, for the launcher to wait on', () => {
    const tracker = createPlaybackTracker();
    let heard = 0;
    const stop = tracker.subscribe(() => heard++);
    const unregister = tracker.register();
    expect(tracker.registered()).toBe(1);
    const view = {};
    tracker.set(view, true);
    tracker.set(view, true);
    expect(tracker.busy()).toBe(true);
    tracker.set(view, false);
    expect(tracker.busy()).toBe(false);
    expect(heard).toBe(2);
    unregister();
    unregister();
    expect(tracker.registered()).toBe(0);
    stop();
  });
});
