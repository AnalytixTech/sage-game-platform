import { describe, expect, it } from 'vitest';
import type { AnyGameRules, Seat } from '@sagegames/types';
import { createRng, versusForfeit, versusInit, versusMove, versusReplay, versusView, versusWatchView, VersusMatch, VersusMove } from '../src';
import { ayoPlayablePits, ayoRules } from '@sagegames/game-ayo';
import { daraPlayerMoves, daraRules } from '@sagegames/game-dara';
import { draughtsPlayerMoves, draughtsRules } from '@sagegames/game-draughts';
import { fanoronaPlayerMoves, fanoronaRules } from '@sagegames/game-fanorona';
import { moraPlayerMoves, morabarabaRules } from '@sagegames/game-morabaraba';
import { tsoro4PlayableHoles, tsoroRules } from '@sagegames/game-tsoro';
import { tsoroPlayerMoves, tsoroYematatuRules } from '@sagegames/game-tsoro-yematatu';
import { whotPlayableCards, whotRules, WHOT_DECK } from '@sagegames/game-whot';

type Pick = (state: any) => [string, unknown][]; // eslint-disable-line @typescript-eslint/no-explicit-any

const GAMES: [AnyGameRules, Pick, Record<string, unknown>][] = [
  [ayoRules, (s) => ayoPlayablePits(s).map((pit) => ['SOW', { pit }]), {}],
  [draughtsRules, (s) => draughtsPlayerMoves(s).map((m) => ['MOVE', { from: m.from, path: m.path }]), { rules: 'tanzanian' }],
  [daraRules, (s) => daraPlayerMoves(s).map((path) => ['MOVE', { path }]), {}],
  [fanoronaRules, (s) => [...fanoronaPlayerMoves(s).map((path): [string, unknown] => ['MOVE', { path }]), ...(s.chain ? [['STOP', {}] as [string, unknown]] : [])], {}],
  [morabarabaRules, (s) => moraPlayerMoves(s).map((path) => ['MOVE', { path }]), {}],
  [tsoroRules, (s) => tsoro4PlayableHoles(s).map((hole) => ['SOW', { hole }]), {}],
  [tsoroYematatuRules, (s) => tsoroPlayerMoves(s).map((path) => ['MOVE', { path }]), {}],
  [
    whotRules,
    (s) => [
      ...whotPlayableCards(s).map((card): [string, unknown] => ['PLAY', WHOT_DECK[card].shape === 'whot' ? { card, call: 'star' } : { card }]),
      ['DRAW', {}],
    ],
    { opponents: 1 },
  ],
];

function playOut(rules: AnyGameRules, pick: Pick, config: unknown, seed: string) {
  const rng = createRng(`${seed}|test`);
  let match: VersusMatch = versusInit(rules, seed, config);
  const moves: VersusMove[] = [];
  for (let i = 0; i < 3000 && match.winner === null; i++) {
    const seat = match.turn;
    const mine = seat === 0 ? match.s : rules.versus!.flip(match.s);
    expect(rules.versus!.flip(rules.versus!.flip(match.s))).toEqual(match.s);
    const options = pick(mine);
    expect(options.length).toBeGreaterThan(0);
    const move: VersusMove = { seat, action: options[rng.int(options.length)] as [string, unknown] };
    // The other seat can't move out of turn.
    expect(versusMove(rules, match, { ...move, seat: (1 - seat) as Seat })).toBeNull();
    const next = versusMove(rules, match, move);
    expect(next).not.toBeNull();
    match = next!;
    moves.push(move);
  }
  return { match, moves };
}

describe('Play a friend: two people on one position', () => {
  for (const [rules, pick, config] of GAMES) {
    it(`${rules.gameId} plays to an end, replays the same and agrees on the outcome`, () => {
      const parsed = rules.parseConfig(config);
      for (const seed of ['a1', 'b2', 'c3']) {
        const { match, moves } = playOut(rules, pick, parsed, seed);
        expect(match.winner).not.toBeNull();
        expect(versusReplay(rules, seed, parsed, moves)).toEqual(match);
        const o0 = rules.versus!.outcome(match.s);
        const o1 = rules.versus!.outcome(rules.versus!.flip(match.s));
        expect(o0 === 'draw' ? o1 : o0 === 'win' ? o1 === 'loss' : o1 === 'win').toBeTruthy();
        expect(match.winner).toBe(o0 === 'draw' ? 'draw' : o0 === 'win' ? 0 : 1);
      }
    });
  }

  it('hides the opponent’s Whot hand from each seat and from watchers', () => {
    const config = whotRules.parseConfig({ opponents: 1 });
    const match = versusInit(whotRules, 'seed', config) as VersusMatch<ReturnType<typeof whotRules.init>>;
    const seat0 = versusView(whotRules, match, 0) as typeof match.s;
    const seat1 = versusView(whotRules, match, 1) as typeof match.s;
    expect(seat0.hands[0]).toEqual(match.s.hands[0]);
    expect(seat0.hands[1].every((c) => c === -1)).toBe(true);
    expect(seat1.hands[0]).toEqual(match.s.hands[1]);
    expect(seat1.hands[1].every((c) => c === -1)).toBe(true);
    expect(seat0.stock.every((c) => c === -1)).toBe(true);
    const watch = versusWatchView(whotRules, match) as typeof match.s;
    expect(watch.hands.flat().every((c) => c === -1)).toBe(true);
  });

  it('turns the draughts board round for the second player', () => {
    const config = draughtsRules.parseConfig({ rules: 'tanzanian' });
    const match = versusInit(draughtsRules, 's', config);
    const seat1 = versusView(draughtsRules, match, 1) as ReturnType<typeof draughtsRules.init>;
    // Both players see their own men at the bottom, moving up.
    expect(seat1.board).toEqual((versusView(draughtsRules, match, 0) as typeof seat1).board);
    expect(draughtsPlayerMoves(seat1).length).toBeGreaterThan(0);
  });

  it('gives the game to the other seat on a resignation', () => {
    const match = versusForfeit(versusInit(ayoRules, 's', ayoRules.parseConfig({})), 0, 'resigned');
    expect(match.winner).toBe(1);
    expect(match.ending).toBe('resigned');
  });
});
