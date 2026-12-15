import { describe, expect, it } from 'vitest';
import { groupSpaces, hidePropertyTrade, PT_BOARD, ptDice, propertyTradeRules as rules, PropertyTradeState, ptSuggest } from '@sagegames/game-property-trade';
import {
  defaultGuides,
  defaultLabels,
  propertyTradeEvents,
  propertyTradeFrames,
  propertyTradeGuide,
  propertyTradeStatus,
  ptCardText,
  ptCell,
  ptDescribe,
  ptFeed,
  ptSpaceLabel,
  ptSpaceActions,
} from '@sagegames/react-headless';

const act = (s: PropertyTradeState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 0);
const rollFor = (seed: string, sum: number) => {
  for (let r = 0; r < 5000; r++) {
    const d = ptDice(seed, r);
    if (d[0] + d[1] === sum && d[0] !== d[1]) return r;
  }
  throw new Error('no roll');
};

describe('property trade headless', () => {
  it('has a guide with a note for every switch', () => {
    expect(defaultGuides.game_property_trade_001).toBe(propertyTradeGuide);
    const switches = (rules.options ?? []).filter((o) => o.kind === 'switch');
    expect(switches.length).toBe(4);
    for (const o of switches) {
      const flipped = `${o.key}=${String(o.choices[1].value)}`;
      expect(propertyTradeGuide.switches?.[flipped], flipped).toBeDefined();
    }
    expect(propertyTradeGuide.steps.length).toBeGreaterThanOrEqual(3);
  });

  it('lays the 36 spaces round a 10 by 10 ring', () => {
    const cells = new Set(PT_BOARD.map((_, i) => ptCell(i).join()));
    expect(cells.size).toBe(36);
    for (let i = 0; i < 36; i++) {
      const [c, r] = ptCell(i);
      expect(c === 0 || c === 9 || r === 0 || r === 9).toBe(true);
    }
    expect(ptCell(0)).toEqual([0, 0]);
    expect(ptCell(9)).toEqual([9, 0]);
    expect(ptCell(18)).toEqual([9, 9]);
    expect(ptCell(27)).toEqual([0, 9]);
  });

  it('has words for every card', () => {
    for (let c = 0; c < 14; c++) {
      expect(ptCardText(defaultLabels, 'lucky', c).length).toBeGreaterThan(10);
      expect(ptCardText(defaultLabels, 'hall', c).length).toBeGreaterThan(10);
    }
  });

  it('reports your roll, rent and the end', () => {
    const base = rules.init('ev', rules.parseConfig({ opponents: 1 }));
    const owner = base.owner.slice();
    for (const i of groupSpaces(1)) owner[i] = 1;
    const s = { ...base, owner, rolls: rollFor('ev', 6) };
    const next = act(s, 'ROLL');
    const events = propertyTradeEvents(s, next);
    expect(events[0]).toMatchObject({ kind: 'diceRolled' });
    expect(events).toContainEqual({ kind: 'pointsLost', points: PT_BOARD[6].rents![0] * 2 });
    expect(propertyTradeEvents(s, rules.advance(s, 900))).toEqual([]);
    expect(propertyTradeEvents(s, { ...s, over: true }).map((e) => e.kind)).toContain('complete');
  });

  it('says what to do', () => {
    const s = rules.init('st', rules.parseConfig({ opponents: 1 }));
    expect(propertyTradeStatus(s, defaultLabels)).toBe('Your turn: roll the dice.');
    const buy = act({ ...s, rolls: rollFor('st', 6) }, 'ROLL');
    expect(propertyTradeStatus(buy, defaultLabels)).toBe('Ojuelegba Road is for sale at 100 cowries. Buy it or put it up for auction.');
    const auction = act(buy, 'DECLINE');
    expect(propertyTradeStatus(auction, defaultLabels)).toMatch(/^Auction for Ojuelegba Road: no bids yet/);
    const bought = act(buy, 'BUY');
    expect(propertyTradeStatus(bought, defaultLabels)).toBe('You bought Ojuelegba Road for 100 cowries. Build, mortgage or make an offer, then end your turn.');
    const held = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, jail: 1, pos: 9 } : p)) };
    expect(propertyTradeStatus(held, defaultLabels)).toMatch(/held at the Checkpoint/);
    expect(propertyTradeStatus({ ...s, over: true }, defaultLabels)).toBeNull();
    expect(propertyTradeStatus({ ...s, turn: 1 }, defaultLabels)).toBeNull();
  });

  it('describes what happened and names each space', () => {
    const s = rules.init('feed', rules.parseConfig({ opponents: 2 }));
    let g = s;
    for (let n = 0; n < 40 && !g.over; n++) g = rules.reduce(g, ptSuggest(g), 0);
    const feed = ptFeed(g, defaultLabels, 8);
    expect(feed.length).toBeGreaterThan(0);
    for (const e of g.log) {
      const line = ptDescribe(g, e, defaultLabels);
      if (e.kind !== 'move') expect(line, e.kind).toBeTruthy();
      expect(line ?? '').not.toContain('{');
    }
    expect(ptSpaceLabel(s, 6, defaultLabels)).toBe('Ojuelegba Road, Teal group, For sale, Price 100 cowries');
    expect(ptSpaceLabel(s, 0, defaultLabels)).toBe('Motor Park, Here: You, Computer 1, Computer 2');
    expect(ptSpaceActions(s, 6)).toEqual([]);
  });

  it('plays the computers’ turns back step by step, ending on the real state', () => {
    let checked = 0;
    for (let g = 0; g < 3; g++) {
      let s = rules.init(`fr${g}`, rules.parseConfig({ opponents: 3, rounds: 8 }));
      for (let i = 0; i < 400 && !s.over; i++) {
        const next = rules.reduce(s, ptSuggest(s), 0);
        for (const [a, b] of [
          [s, next],
          [hidePropertyTrade(s), hidePropertyTrade(next)],
        ]) {
          const frames = propertyTradeFrames(a, b);
          if (!frames) continue;
          checked++;
          expect(frames.at(-1)!.state).toBe(b);
          expect(frames.at(-1)!.ms).toBe(0);
          for (const f of frames.slice(0, -1)) {
            expect(f.state.over).toBe(false);
            expect(f.state.players).toHaveLength(b.players.length);
          }
        }
        s = next;
      }
    }
    expect(checked).toBeGreaterThan(30);
  });
});
