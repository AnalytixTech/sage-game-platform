import { describe, expect, it } from 'vitest';
import {
  canBuild,
  cpuAction,
  cpuAsk,
  groupSpaces,
  hidePropertyTrade,
  mortgageValue,
  PT_BOARD,
  PT_CARDS,
  PT_CHECKPOINT,
  PT_GROUPS,
  PT_SALARY,
  PT_SPACES,
  PT_START_CASH,
  ptDice,
  ptOptions,
  ptRent,
  ptSuggest,
  ptWorth,
  propertyTradeRules as rules,
  PropertyTradeLevel,
  PropertyTradeState,
  unmortgageCost,
} from '@sagegames/game-property-trade';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const act = (s: PropertyTradeState, type: string, payload: unknown = {}) => {
  const a = rules.parseAction(type, payload);
  expect(a, `${type} parses`).not.toBeNull();
  return rules.reduce(s, a!, 0);
};
const start = (config: Record<string, unknown> = {}, seed = 'pt') => rules.init(seed, rules.parseConfig({ opponents: 1, ...config }));
/** The roll count at which this seed's dice come up as wanted. */
function rollFor(seed: string, want: (d: [number, number]) => boolean, from = 0): number {
  for (let r = from; r < from + 5000; r++) if (want(ptDice(seed, r))) return r;
  throw new Error('no such roll');
}
const total = (n: number) => (d: [number, number]) => d[0] + d[1] === n && d[0] !== d[1];
const ownAll = (s: PropertyTradeState, spaces: number[], p: number): PropertyTradeState => {
  const owner = s.owner.slice();
  for (const i of spaces) owner[i] = p;
  return { ...s, owner };
};
const withCash = (s: PropertyTradeState, cash: number[]): PropertyTradeState => ({ ...s, players: s.players.map((p, i) => ({ ...p, cash: cash[i] ?? p.cash })) });
const at = (s: PropertyTradeState, pos: number[]): PropertyTradeState => ({ ...s, players: s.players.map((p, i) => ({ ...p, pos: pos[i] ?? p.pos })) });

function play(seed: string, config: Record<string, unknown>, me: PropertyTradeLevel = 'medium'): PropertyTradeState {
  let s = rules.init(seed, rules.parseConfig(config));
  for (let n = 0; n < 6000 && !s.over; n++) {
    const next = rules.reduce(s, ptSuggest(s, me), 0);
    expect(next).not.toBe(s);
    s = next;
  }
  return s;
}

describe('property trade: the board and setup', () => {
  it('has 36 spaces with seven colour groups and four corners', () => {
    expect(PT_SPACES).toBe(36);
    expect(PT_BOARD.filter((s) => s.kind === 'street')).toHaveLength(20);
    expect(PT_GROUPS).toHaveLength(7);
    expect(groupSpaces(0)).toHaveLength(2);
    for (let g = 1; g < 7; g++) expect(groupSpaces(g)).toHaveLength(3);
    expect([0, 9, 18, 27].map((i) => PT_BOARD[i].kind)).toEqual(['start', 'checkpoint', 'rest', 'roadblock']);
    expect(new Set(PT_BOARD.filter((s) => s.kind === 'street').map((s) => s.name)).size).toBe(20);
    for (const s of PT_BOARD.filter((x) => x.kind === 'street')) {
      expect(s.rents).toHaveLength(6);
      for (let k = 1; k < 6; k++) expect(s.rents![k]).toBeGreaterThan(s.rents![k - 1]);
    }
  });

  it('reads the config and rejects bad values', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', opponents: 2, rounds: 30, auctions: true, shadePot: false, doubleStart: false, jailRent: true });
    expect(rules.parseConfig({ rounds: 0 }).rounds).toBe(0);
    expect(() => rules.parseConfig({ opponents: 4 })).toThrow();
    expect(() => rules.parseConfig({ rounds: 3 })).toThrow();
    expect(() => rules.parseConfig({ auctions: 'no' })).toThrow();
  });

  it('starts everyone on Motor Park with 1500 cowries and shuffled decks', () => {
    const s = rules.init('setup', rules.parseConfig({ opponents: 3 }));
    expect(s.players).toHaveLength(4);
    for (const p of s.players) expect(p).toMatchObject({ cash: PT_START_CASH, pos: 0, jail: 0, out: false });
    expect(s.decks.lucky.slice().sort((a, b) => a - b)).toEqual(PT_CARDS.lucky.map((_, i) => i));
    expect(s.decks.hall.slice().sort((a, b) => a - b)).toEqual(PT_CARDS.hall.map((_, i) => i));
    expect(s.owner.every((o) => o === -1)).toBe(true);
    expect(ptOptions(s, 0).roll).toBe(true);
  });

  it('parses actions', () => {
    expect(rules.parseAction('ROLL', {})).toEqual({ type: 'ROLL', payload: {} });
    expect(rules.parseAction('BUILD', { space: 6 })).toEqual({ type: 'BUILD', payload: { space: 6 } });
    expect(rules.parseAction('BUILD', { space: 36 })).toBeNull();
    expect(rules.parseAction('BID', { amount: 0 })).toBeNull();
    expect(rules.parseAction('BID', { amount: 20 })).toEqual({ type: 'BID', payload: { amount: 20 } });
    expect(rules.parseAction('OFFER', { space: 6, amount: 1.5 })).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
  });
});

describe('property trade: moving, buying and rent', () => {
  it('rolls, moves by the dice and offers the property for sale', () => {
    const base = start({}, 'mv');
    const s = { ...base, rolls: rollFor('mv', total(6)) };
    const next = act(s, 'ROLL');
    expect(next.players[0].pos).toBe(6);
    expect(next.phase).toBe('buy');
    expect(next.pending).toBe(6);
    const bought = act(next, 'BUY');
    expect(bought.owner[6]).toBe(0);
    expect(bought.players[0].cash).toBe(PT_START_CASH - 100);
    expect(bought.phase).toBe('end');
    expect(bought.log.some((e) => e.kind === 'buy' && e.space === 6 && e.by === 0)).toBe(true);
  });

  it('passing Motor Park pays the salary, and Double pay pays twice on landing exactly', () => {
    const base = at(start({}, 'sal'), [30]);
    const s = { ...base, rolls: rollFor('sal', total(7)) };
    const next = act(s, 'ROLL');
    expect(next.players[0].pos).toBe(1);
    expect(next.log.some((e) => e.kind === 'salary' && e.amount === PT_SALARY)).toBe(true);
    const exact = { ...at(start({ doubleStart: true }, 'sal'), [28]), rolls: rollFor('sal', total(8)) };
    const landed = act(exact, 'ROLL');
    expect(landed.players[0].pos).toBe(0);
    expect(landed.log.find((e) => e.kind === 'salary')!.amount).toBe(PT_SALARY * 2);
    const plain = act({ ...exact, doubleStart: false }, 'ROLL');
    expect(plain.log.find((e) => e.kind === 'salary')!.amount).toBe(PT_SALARY);
  });

  it('ignores actions that are not allowed now', () => {
    const s = start();
    expect(act(s, 'BUY')).toBe(s);
    expect(act(s, 'END')).toBe(s);
    expect(act(s, 'BUILD', { space: 1 })).toBe(s);
    expect(act(s, 'BID', { amount: 50 })).toBe(s);
    expect(act(s, 'OFFER', { space: 1, amount: 100 })).toBe(s);
    expect(act(s, 'FINE')).toBe(s);
  });

  it('charges rent, doubled on a full unbuilt group, more with houses', () => {
    let s = start({}, 'rent');
    s = ownAll(s, [6], 1);
    expect(ptRent(s, 6, 7)).toBe(PT_BOARD[6].rents![0]);
    s = ownAll(s, groupSpaces(1), 1);
    expect(ptRent(s, 6, 7)).toBe(PT_BOARD[6].rents![0] * 2);
    const houses = s.houses.slice();
    houses[6] = 3;
    expect(ptRent({ ...s, houses }, 6, 7)).toBe(PT_BOARD[6].rents![3]);
    const mortgaged = s.mortgaged.slice();
    mortgaged[6] = true;
    expect(ptRent({ ...s, mortgaged }, 6, 7)).toBe(0);
    // Landing on it pays the owner.
    const landing = { ...s, rolls: rollFor('rent', total(6)) };
    const next = act(landing, 'ROLL');
    const rent = PT_BOARD[6].rents![0] * 2;
    const entry = next.log.find((e) => e.kind === 'rent');
    expect(entry).toMatchObject({ by: 0, to: 1, amount: rent, space: 6 });
    expect(next.stats.rentOut).toBe(rent);
  });

  it('stations pay more the more you own, utilities by the roll', () => {
    let s = start();
    s = ownAll(s, [5], 1);
    expect(ptRent(s, 5, 7)).toBe(25);
    s = ownAll(s, [5, 14, 23, 31], 1);
    expect(ptRent(s, 5, 7)).toBe(200);
    s = ownAll(s, [11], 1);
    expect(ptRent(s, 11, 9)).toBe(36);
    s = ownAll(s, [11, 26], 1);
    expect(ptRent(s, 11, 9)).toBe(90);
  });
});

describe('property trade: auctions', () => {
  it('a property you don’t buy goes to auction, and the highest bid takes it', () => {
    const base = start({ level: 'easy' }, 'auc');
    const s = act({ ...base, rolls: rollFor('auc', total(6)) }, 'ROLL');
    const auction = act(s, 'DECLINE');
    expect(auction.auction).not.toBeNull();
    expect(auction.auction!.toAct).toBe(0);
    expect(ptOptions(auction, 0)).toMatchObject({ bid: true, minBid: 10, fold: true });
    expect(act(auction, 'BID', { amount: 5 })).toBe(auction);
    // Bid high: the easy computer drops out.
    const won = act(auction, 'BID', { amount: 140 });
    expect(won.auction).toBeNull();
    expect(won.owner[6]).toBe(0);
    expect(won.players[0].cash).toBe(PT_START_CASH - 140);
    expect(won.log.some((e) => e.kind === 'auction' && e.by === 0 && e.amount === 140)).toBe(true);
  });

  it('dropping out leaves the property to the other bidder or the bank', () => {
    const base = start({ level: 'hard' }, 'auc2');
    const s = act(act({ ...base, rolls: rollFor('auc2', total(6)) }, 'ROLL'), 'DECLINE');
    const folded = act(s, 'FOLD');
    expect(folded.auction).toBeNull();
    // The hard computer bids for a street at a fair price.
    expect(folded.owner[6]).toBe(1);
    expect(folded.log.some((e) => e.kind === 'auction' && e.by === 1)).toBe(true);
  });

  it('with auctions off, a property you don’t buy stays with the bank', () => {
    const base = start({ auctions: false }, 'noauc');
    const s = act({ ...base, rolls: rollFor('noauc', total(6)) }, 'ROLL');
    const left = act(s, 'DECLINE');
    expect(left.auction).toBeNull();
    expect(left.owner[6]).toBe(-1);
    expect(left.log.some((e) => e.kind === 'unsold')).toBe(true);
  });
});

describe('property trade: building and mortgages', () => {
  const group = groupSpaces(1);
  const setUp = () => ({ ...ownAll(start({}, 'bld'), group, 0), phase: 'end' as const });

  it('builds only on a full group, evenly, up to a tower', () => {
    let s = ownAll(start({}, 'bld'), [group[0], group[1]], 0);
    s = { ...s, phase: 'end' };
    expect(canBuild(s, 0, group[0])).toBe(false);
    s = setUp();
    expect(ptOptions(s, 0).build).toEqual(group);
    s = act(s, 'BUILD', { space: group[0] });
    expect(s.houses[group[0]]).toBe(1);
    expect(s.players[0].cash).toBe(PT_START_CASH - PT_BOARD[group[0]].house!);
    // Not a second house there before the others have one.
    expect(act(s, 'BUILD', { space: group[0] })).toBe(s);
    for (let round = 0; round < 5; round++) for (const i of group) if (s.houses[i] < 5 && canBuild(s, 0, i)) s = act(s, 'BUILD', { space: i });
    expect(group.map((i) => s.houses[i])).toEqual([5, 5, 5]);
    expect(s.stats.towers).toBe(3);
    expect(ptOptions(s, 0).build).toEqual([]);
  });

  it('sells evenly for half, and mortgages only a group without buildings', () => {
    let s = setUp();
    for (const i of group) s = act(s, 'BUILD', { space: i });
    s = act(s, 'BUILD', { space: group[1] });
    expect(ptOptions(s, 0).sell).toEqual([group[1]]);
    expect(ptOptions(s, 0).mortgage).not.toContain(group[0]);
    const cash = s.players[0].cash;
    s = act(s, 'SELL', { space: group[1] });
    expect(s.players[0].cash).toBe(cash + PT_BOARD[group[1]].house! / 2);
    for (const i of group) s = act(s, 'SELL', { space: i });
    expect(group.every((i) => s.houses[i] === 0)).toBe(true);
    const before = s.players[0].cash;
    s = act(s, 'MORTGAGE', { space: group[0] });
    expect(s.mortgaged[group[0]]).toBe(true);
    expect(s.players[0].cash).toBe(before + mortgageValue(group[0]));
    expect(ptOptions(s, 0).build).toEqual([]);
    s = act(s, 'UNMORTGAGE', { space: group[0] });
    expect(s.mortgaged[group[0]]).toBe(false);
    expect(s.players[0].cash).toBe(before + mortgageValue(group[0]) - unmortgageCost(group[0]));
  });
});

describe('property trade: the Checkpoint, cards and doubles', () => {
  it('the Roadblock sends you to the Checkpoint; a double or the fine lets you out', () => {
    const base = at(start({}, 'jail'), [21]);
    const s = act({ ...base, rolls: rollFor('jail', total(6)) }, 'ROLL');
    expect(s.players[0]).toMatchObject({ pos: PT_CHECKPOINT, jail: 1 });
    expect(s.phase).toBe('end');
    const held = { ...s, phase: 'roll' as const };
    expect(ptOptions(held, 0)).toMatchObject({ roll: true, fine: true, usePass: false });
    const paid = act(held, 'FINE');
    expect(paid.players[0]).toMatchObject({ jail: 0, cash: s.players[0].cash - 50 });
    const miss = act({ ...held, rolls: rollFor('jail', (d) => d[0] !== d[1]) }, 'ROLL');
    expect(miss.players[0]).toMatchObject({ pos: PT_CHECKPOINT, jail: 2 });
    const free = act({ ...held, rolls: rollFor('jail', (d) => d[0] === d[1]) }, 'ROLL');
    expect(free.players[0].jail).toBe(0);
    expect(free.players[0].pos).not.toBe(PT_CHECKPOINT);
    expect(free.log.some((e) => e.kind === 'free' && e.how === 'double')).toBe(true);
    // After the third miss you pay and move.
    const third = act({ ...held, players: held.players.map((p, i) => (i === 0 ? { ...p, jail: 3 } : p)), rolls: rollFor('jail', (d) => d[0] !== d[1]) }, 'ROLL');
    expect(third.players[0].jail).toBe(0);
    expect(third.players[0].pos).not.toBe(PT_CHECKPOINT);
    expect(third.log.some((e) => e.kind === 'free' && e.how === 'fine')).toBe(true);
  });

  it('a double rolls again; three in a row go to the Checkpoint', () => {
    const base = start({}, 'dbl');
    const r = rollFor('dbl', (d) => d[0] === d[1] && d[0] + d[1] !== 4 && d[0] + d[1] !== 8);
    let s = act({ ...base, rolls: r }, 'ROLL');
    if (s.phase === 'buy') s = act(s, 'BUY');
    expect(s.phase).toBe('roll');
    expect(s.rollAgain).toBe(true);
    const third = act({ ...s, doubles: 2, rolls: r }, 'ROLL');
    expect(third.players[0]).toMatchObject({ pos: PT_CHECKPOINT, jail: 1 });
  });

  it('draws the top card and does what it says', () => {
    const base = at(start({}, 'card'), [11]);
    const collect = PT_CARDS.lucky.findIndex((c) => c.kind === 'cash' && c.amount === 150);
    const s = { ...base, decks: { ...base.decks, lucky: [collect, ...base.decks.lucky.filter((c) => c !== collect)] }, rolls: rollFor('card', total(5)) };
    const next = act(s, 'ROLL');
    expect(next.log.some((e) => e.kind === 'card' && e.deck === 'lucky' && e.card === collect)).toBe(true);
    expect(next.players[0].cash).toBe(PT_START_CASH + 150);
    expect(next.decks.lucky[next.decks.lucky.length - 1]).toBe(collect);
    const pass = PT_CARDS.lucky.findIndex((c) => c.kind === 'pass');
    const kept = act({ ...s, decks: { ...s.decks, lucky: [pass, ...s.decks.lucky.filter((c) => c !== pass)] } }, 'ROLL');
    expect(kept.players[0].passes).toEqual(['lucky']);
    expect(kept.decks.lucky).not.toContain(pass);
    const jail = PT_CARDS.lucky.findIndex((c) => c.kind === 'jail');
    const sent = act({ ...s, decks: { ...s.decks, lucky: [jail, ...s.decks.lucky.filter((c) => c !== jail)] } }, 'ROLL');
    expect(sent.players[0].jail).toBe(1);
  });
});

describe('property trade: debt and bankruptcy', () => {
  it('short of cash you raise money or go bankrupt', () => {
    let s = start({}, 'debt');
    const group = groupSpaces(1);
    s = ownAll(s, group, 1);
    const houses = s.houses.slice();
    for (const i of group) houses[i] = 4;
    s = withCash({ ...s, houses, rolls: rollFor('debt', total(6)) }, [100]);
    // With something to mortgage you can raise it.
    const rich = ownAll(s, [31, 32, 35], 0);
    const owe = act(rich, 'ROLL');
    expect(owe.phase).toBe('debt');
    expect(ptOptions(owe, 0)).toMatchObject({ pay: false, raise: true, bankrupt: false });
    const raised = act(owe, 'RAISE');
    expect(raised.phase).not.toBe('debt');
    expect(raised.mortgaged[35] || raised.mortgaged[31]).toBe(true);
    // With nothing, you are bankrupt and the game ends.
    const poor = act(s, 'ROLL');
    expect(ptOptions(poor, 0)).toMatchObject({ pay: false, raise: false, bankrupt: true });
    const broke = act(poor, 'BANKRUPT');
    expect(broke.over).toBe(true);
    expect(broke.outcome).toBe('loss');
    expect(broke.players[0].out).toBe(true);
    expect(broke.players[1].cash).toBe(PT_START_CASH + 100);
  });

  it('the last player left wins', () => {
    const s = play('last', { opponents: 1, rounds: 0, level: 'easy' }, 'hard');
    expect(s.over).toBe(true);
    if (s.outcome === 'win' && s.players[1].out) expect(rules.result(s).bankrupted).toBe(1);
    expect(['win', 'loss', 'draw']).toContain(s.outcome);
  });
});

describe('property trade: offers', () => {
  it('a computer sells for its asking price and turns down less', () => {
    let s = { ...start({ level: 'medium' }, 'offer'), phase: 'end' as const };
    s = ownAll(s, [6], 1);
    expect(ptOptions(s, 0).offer).toEqual([6]);
    const ask = cpuAsk(s, 1, 6);
    expect(ask).toBe(150);
    const no = act(s, 'OFFER', { space: 6, amount: ask - 1 });
    expect(no.owner[6]).toBe(1);
    expect(no.offersLeft).toBe(2);
    expect(no.log.at(-1)).toMatchObject({ kind: 'refused', space: 6 });
    const yes = act(no, 'OFFER', { space: 6, amount: ask });
    expect(yes.owner[6]).toBe(0);
    expect(yes.players[0].cash).toBe(PT_START_CASH - ask);
    expect(yes.players[1].cash).toBe(PT_START_CASH + ask);
    // Three offers a turn at most.
    const spent = { ...s, offersLeft: 0 };
    expect(act(spent, 'OFFER', { space: 6, amount: 1000 })).toBe(spent);
  });

  it('asks more when the street completes your group, and keeps its own full group', () => {
    let s = { ...start({ level: 'hard' }, 'offer2'), phase: 'end' as const };
    const g = groupSpaces(2);
    s = ownAll(ownAll(s, [g[0], g[1]], 0), [g[2]], 1);
    expect(cpuAsk(s, 1, g[2])).toBeGreaterThan(cpuAsk(ownAll(s, [g[0]], -1), 1, g[2]));
    const full = ownAll(s, g, 1);
    expect(cpuAsk(full, 1, g[0])).toBe(Infinity);
  });
});

describe('property trade: the computers', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    it(`play whole games on ${level} without errors`, () => {
      for (const opponents of [1, 3]) {
        const s = play(`full-${level}-${opponents}`, { level, opponents, rounds: 40 });
        expect(s.over).toBe(true);
        expect(s.finalWorth).toHaveLength(opponents + 1);
        expect(s.place).toBeGreaterThanOrEqual(1);
      }
    });
  }

  it('a computer turn takes well under 100 ms on hard', () => {
    let worst = 0;
    for (let g = 0; g < 3; g++) {
      let s = rules.init(`speed${g}`, rules.parseConfig({ level: 'hard', opponents: 3, rounds: 60 }));
      for (let n = 0; n < 3000 && !s.over; n++) {
        const a = ptSuggest(s, 'medium');
        const t0 = performance.now();
        s = rules.reduce(s, a, 0);
        worst = Math.max(worst, performance.now() - t0);
      }
    }
    console.info(`property-trade: slowest action with three hard computers ${worst.toFixed(1)} ms`);
    expect(worst).toBeLessThan(100);
  });

  it('hard beats easy over a few seeded games', () => {
    let hard = 0;
    let easy = 0;
    for (let g = 0; g < 16; g++) {
      // You play as the easy computer; the rules' computer is on hard.
      const s = play(`hve${g}`, { level: 'hard', opponents: 1, rounds: 40 }, 'easy');
      if (s.outcome === 'loss') hard++;
      if (s.outcome === 'win') easy++;
    }
    expect(hard).toBeGreaterThan(easy);
  });

  it('chooses legal actions for any seat', () => {
    let s = rules.init('legal', rules.parseConfig({ opponents: 2, level: 'hard' }));
    for (let n = 0; n < 300 && !s.over; n++) {
      const a = cpuAction(s, 0, 'hard');
      const next = rules.reduce(s, a, 0);
      expect(next, JSON.stringify(a)).not.toBe(s);
      s = next;
    }
  });
});

describe('property trade: switches', () => {
  const seeds = ['a', 'b', 'c', 'd'];
  it('auctions on hold auctions; off never do', () => {
    expect(seeds.some((seed) => play(seed, { opponents: 2, rounds: 20, level: 'easy' }).log.length > 0)).toBe(true);
    for (const seed of seeds) {
      let s = rules.init(seed, rules.parseConfig({ auctions: false, rounds: 15, level: 'easy' }));
      for (let n = 0; n < 3000 && !s.over; n++) {
        expect(s.auction).toBeNull();
        s = rules.reduce(s, ptSuggest(s, 'easy'), 0);
      }
    }
    let seen = false;
    for (const seed of seeds) {
      let s = rules.init(seed, rules.parseConfig({ auctions: true, rounds: 15, level: 'easy' }));
      for (let n = 0; n < 3000 && !s.over && !seen; n++) {
        seen = seen || !!s.auction || s.log.some((e) => e.kind === 'auction');
        s = rules.reduce(s, ptSuggest(s, 'easy'), 0);
      }
    }
    expect(seen).toBe(true);
  });

  it('rent from the Checkpoint: off, an owner held there charges nothing', () => {
    let s = ownAll(start({}, 'jr'), [6], 1);
    s = { ...s, players: s.players.map((p, i) => (i === 1 ? { ...p, jail: 1, pos: PT_CHECKPOINT } : p)) };
    expect(ptRent(s, 6, 7)).toBeGreaterThan(0);
    expect(ptRent({ ...s, jailRent: false }, 6, 7)).toBe(0);
  });

  it('Shade Tree pot: taxes go to the pot and the Shade Tree pays it out', () => {
    const base = at(start({ shadePot: true }, 'pot'), [0]);
    const taxed = act({ ...base, rolls: rollFor('pot', total(4)) }, 'ROLL');
    expect(taxed.pot).toBe(150);
    const plain = act({ ...base, shadePot: false, rolls: rollFor('pot', total(4)) }, 'ROLL');
    expect(plain.pot).toBe(0);
    const tree = act({ ...at(base, [10]), pot: 300, rolls: rollFor('pot', total(8)) }, 'ROLL');
    expect(tree.players[0].pos).toBe(18);
    expect(tree.pot).toBe(0);
    expect(tree.players[0].cash).toBe(PT_START_CASH + 300);
  });

  it('a quick game ends at its round limit and the richest wins', () => {
    const s = play('quick', { opponents: 2, rounds: 10 });
    expect(s.over).toBe(true);
    expect(s.round).toBeLessThanOrEqual(10);
    const worth = s.finalWorth!;
    const best = Math.max(...worth);
    if (worth[0] === best && worth.filter((w) => w === best).length === 1) expect(s.outcome).toBe('win');
    if (worth[0] < best) expect(s.outcome).toBe('loss');
    expect(s.log.some((e) => e.kind === 'worth') || s.players.some((p) => p.out)).toBe(true);
  });
});

describe('property trade: replay and the view', () => {
  it('is deterministic and replays identically on the server', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'hard', opponents: 2, rounds: 12 });
    for (let i = 0; i < 2000 && !runtime.getSnapshot().over; i++) {
      clock.wait(400);
      const a = ptSuggest(runtime.getSnapshot().state as PropertyTradeState, 'medium');
      runtime.dispatch(a.type, a.payload);
    }
    expectReplayMatches(runtime, seed, config);
    expect(play('same', { rounds: 10 })).toEqual(play('same', { rounds: 10 }));
  });

  it('the view hides the card order and the seed', () => {
    const s = play('v', { rounds: 5 });
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.decks.lucky.every((c) => c === -1)).toBe(true);
    expect(v.decks.hall.every((c) => c === -1)).toBe(true);
    expect(hidePropertyTrade(s).owner).toEqual(s.owner);
    expect(rules.soloRanked).toBe(false);
  });

  it('scores a win above a loss and counts worth', () => {
    const s = play('score', { rounds: 8 });
    expect(rules.score(s)).toBeGreaterThanOrEqual(0);
    expect(rules.result(s).worth).toBe(ptWorth(s, 0));
    expect(rules.progress(s)).toBe(1);
    const won = rules.score({ ...s, outcome: 'win' });
    const lost = rules.score({ ...s, outcome: 'loss' });
    expect(won).toBeGreaterThan(lost);
  });
});
