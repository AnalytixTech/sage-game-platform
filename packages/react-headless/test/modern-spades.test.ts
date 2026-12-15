import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import { chooseSpadesBid, chooseSpadesCard, SpadesPlay, spadesRules, SpadesState } from '@sagegames/game-spades';
import {
  defaultLabels,
  guideFor,
  spadesCardName,
  spadesEntryText,
  spadesEvents,
  spadesFrames,
  spadesGuide,
  spadesSeatLine,
  spadesStatus,
  spadesTeamContract,
  spadesText,
} from '@sagegames/react-headless';

const C = makeCard;
const init = (seed: string, config: Record<string, unknown> = {}) => spadesRules.init(seed, spadesRules.parseConfig(config));
const play = (s: SpadesState, card: number) => spadesRules.reduce(s, { type: 'PLAY', payload: { card } }, 0);
function position(hands: number[][], trick: SpadesPlay[] = [], bids: number[] = [3, 3, 3, 3]): SpadesState {
  const base = init('set');
  return { ...base, hands, phase: 'play', bids, trick, plays: trick.slice(), turn: 0, spadesBroken: false, tricksWon: [0, 0, 0, 0], log: [], logCount: 0 };
}
const step = (s: SpadesState) =>
  s.phase === 'bid' ? spadesRules.reduce(s, { type: 'BID', payload: { bid: chooseSpadesBid(s, 0, 'medium') } }, 0) : play(s, chooseSpadesCard(s, 0, 'medium'));

describe('spades headless', () => {
  it('names cards, seats, bids and what happened', () => {
    expect(spadesCardName(C('S', 1), spadesText)).toBe('Ace of spades');
    expect(spadesEntryText({ n: 1, by: 2, kind: 'bid', bid: 4 }, defaultLabels)).toBe('Partner bid 4');
    expect(spadesEntryText({ n: 2, by: 1, kind: 'bid', bid: 0 }, defaultLabels)).toBe('West bid nil');
    expect(spadesEntryText({ n: 3, by: 3, kind: 'trick' }, defaultLabels)).toBe('East took the trick');
    expect(spadesEntryText({ n: 4, by: -1, kind: 'hand', points: [62, -40] }, defaultLabels)).toBe('Hand over: your team 62, them -40');
    const s = { bids: [3, 0, null, 2], tricksWon: [1, 0, 0, 2] };
    expect(spadesSeatLine(s, 0, defaultLabels)).toBe('Bid 3 · took 1');
    expect(spadesSeatLine(s, 1, defaultLabels)).toBe('Nil · took 0');
    expect(spadesSeatLine(s, 2, defaultLabels)).toBe('Bidding…');
    expect(spadesTeamContract({ bids: [3, 0, 4, 2], tricksWon: [1, 0, 2, 2] }, 0)).toEqual({ bid: 7, took: 3 });
  });

  it('says what to do now', () => {
    const s = init('st');
    expect(spadesStatus(s, defaultLabels)).toContain('Your bid');
    const lead = position([[C('S', 3), C('H', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]]);
    expect(spadesStatus(lead, defaultLabels)).toBe('Your lead. Spades aren’t broken yet. Your team bid 6 and has 0.');
    const cant = position([[C('S', 3), C('H', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], [{ by: 3, card: C('D', 9) }]);
    expect(spadesStatus(cant, defaultLabels)).toContain('No diamonds left');
    expect(spadesStatus({ ...lead, turn: 1 }, defaultLabels)).toBeNull();
  });

  it('reports tricks for you, your partner and the others', () => {
    const hands = [
      [C('H', 1), C('C', 2)],
      [C('H', 2), C('D', 4)],
      [C('H', 3), C('D', 6)],
      [C('H', 7), C('D', 8)],
    ];
    const trick = [
      { by: 1, card: C('H', 9) },
      { by: 2, card: C('H', 13) },
      { by: 3, card: C('H', 4) },
    ];
    const mine = position(hands, trick);
    expect(spadesEvents(mine, play(mine, C('H', 1)))[0]).toEqual({ kind: 'trickWon', by: 'you' });
    const partner = position([[C('H', 5), C('C', 2)], ...hands.slice(1)], trick);
    expect(spadesEvents(partner, play(partner, C('H', 5)))[0]).toEqual({ kind: 'trickWon', by: 'partner' });
    const lost = position([[C('H', 5), C('C', 2)], ...hands.slice(1)], [{ by: 1, card: C('H', 9) }, { by: 2, card: C('H', 2) }, { by: 3, card: C('H', 10) }]);
    expect(spadesEvents(lost, play(lost, C('H', 5)))[0]).toEqual({ kind: 'trickLost' });
    expect(spadesEvents(mine, mine)).toEqual([]);
  });

  it('plays each bid and card back, ending on the real state, across deals and in hidden views', () => {
    let s = init('frames', { level: 'hard', target: 300 });
    let deals = 0;
    const v = spadesRules.view!;
    for (let k = 0; k < 160 && !s.over; k++) {
      const next = step(s);
      const frames = spadesFrames(s, next);
      expect(frames, `step ${k}`).not.toBeNull();
      expect(frames!.at(-1)!.state).toBe(next);
      const hidden = spadesFrames(v(s), v(next));
      expect(hidden, `hidden step ${k}`).not.toBeNull();
      expect(hidden!.at(-1)!.state).toEqual(v(next));
      for (const f of frames!) expect(f.state.hands.flat().length + f.state.plays.length).toBe(52);
      if (next.log.some((e) => e.n > s.logCount && e.kind === 'deal')) deals++;
      s = next;
    }
    expect(deals).toBeGreaterThan(0);
    expect(spadesFrames(s, s)).toBeNull();
  });

  it('has a guide note for every switch', () => {
    const switches = spadesRules.options!.filter((o) => o.kind === 'switch');
    expect(switches.length).toBe(2);
    for (const o of switches) {
      const flipped = `${o.key}=${String(o.choices[1].value)}`;
      expect(spadesGuide.switches![flipped], flipped).toBeDefined();
      const base = guideFor(defaultLabels, spadesRules.gameId, {})!;
      expect(guideFor(defaultLabels, spadesRules.gameId, { [o.key]: o.choices[1].value })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
