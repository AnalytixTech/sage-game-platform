import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import { chooseRummyAction, RummyMeld, rummyRules, RummyState } from '@sagegames/game-rummy';
import {
  defaultLabels,
  friendLabels,
  guideFor,
  rummyCardName,
  rummyEntryText,
  rummyEvents,
  rummyFrames,
  rummyGuide,
  rummyLayoffTargets,
  rummyMeldName,
  rummyStatus,
  rummyText,
  rummyYourDeadwood,
} from '@sagegames/react-headless';

const C = makeCard;
const init = (seed: string, config: Record<string, unknown> = {}) => rummyRules.init(seed, rummyRules.parseConfig(config));
const go = (s: RummyState, type: string, payload: unknown) => rummyRules.reduce(s, rummyRules.parseAction(type, payload)!, 0);
function position(hands: number[][], melds: RummyMeld[] = [], phase: 'draw' | 'play' = 'play'): RummyState {
  const base = init('set');
  return { ...base, hands, melds, phase, turn: 0, discard: [C('D', 13)], stock: [C('C', 2), C('C', 3), C('C', 4)], log: [], logCount: 0 };
}
const step = (s: RummyState) => rummyRules.reduce(s, chooseRummyAction(s, 0, 'medium')!, 0);

describe('rummy headless', () => {
  it('names cards, melds and what happened', () => {
    expect(rummyCardName(C('H', 12), rummyText)).toBe('Queen of hearts');
    expect(rummyEntryText({ n: 1, by: 1, kind: 'take', card: C('S', 7) }, defaultLabels)).toBe('Computer took 7 of spades');
    expect(rummyEntryText({ n: 2, by: 0, kind: 'meld', cards: [C('S', 1), C('H', 1), C('D', 1)] }, defaultLabels)).toBe('You laid down Ace of spades, Ace of hearts, Ace of diamonds');
    expect(rummyEntryText({ n: 3, by: 1, kind: 'out', points: 30, rummy: true }, defaultLabels)).toBe('Computer went rummy: +30');
    expect(rummyEntryText({ n: 4, by: 1, kind: 'draw' }, friendLabels(defaultLabels, 'Sam'))).toBe('Sam drew from the stock');
    expect(rummyMeldName({ cards: [], kind: 'run', owner: 1 }, defaultLabels)).toBe('Computer’s run');
    expect(rummyMeldName({ cards: [], kind: 'set', owner: 0 }, defaultLabels)).toBe('Your set');
  });

  it('says what to do now, and which melds a card fits', () => {
    const run: RummyMeld = { cards: [C('H', 9), C('H', 10), C('H', 11)], kind: 'run', owner: 1 };
    const s = position([[C('S', 5), C('S', 6), C('S', 7), C('H', 8), C('D', 2)], [C('C', 9)]], [run]);
    expect(rummyStatus({ ...s, phase: 'draw' }, [], defaultLabels)).toBe('Draw a card: tap the stock, or take the king of diamonds from the discard pile.');
    expect(rummyStatus(s, [], defaultLabels)).toBe('Lay down melds or lay off cards, then discard one card.');
    expect(rummyStatus(s, [C('S', 5), C('S', 6), C('S', 7)], defaultLabels)).toBe('Those cards make a run: press Meld.');
    expect(rummyStatus(s, [C('S', 5), C('S', 6), C('D', 2)], defaultLabels)).toContain('don’t make');
    expect(rummyStatus(s, [C('H', 8)], defaultLabels)).toContain('lay it off');
    expect(rummyStatus({ ...s, taken: C('D', 2) }, [C('D', 2)], defaultLabels)).toBe('You can’t throw back the card you just took.');
    expect(rummyStatus({ ...s, turn: 1 }, [], defaultLabels)).toBeNull();
    expect(rummyLayoffTargets(s, C('H', 8))).toEqual([0]);
    expect(rummyLayoffTargets(s, C('D', 2))).toEqual([]);
    // 2♦ is left: the run melds and 8♥ lays off.
    expect(rummyYourDeadwood(s)).toBe(2);
  });

  it('reports points won when you go out and lost when the other player does', () => {
    const left = [C('C', 13), C('C', 9)];
    const s = position([[C('S', 5), C('S', 6), C('S', 7), C('H', 9)], left]);
    const out = go(go(s, 'MELD', { cards: [C('S', 5), C('S', 6), C('S', 7)] }), 'DISCARD', { card: C('H', 9) });
    expect(rummyEvents(s, out)).toEqual([{ kind: 'scored', points: 38 }]);
    expect(rummyEvents(out, out)).toEqual([]);
    expect(rummyEvents(s, { ...s, logCount: 1, log: [{ n: 1, by: 1, kind: 'out', points: 12 }], over: true })).toEqual([
      { kind: 'pointsLost', points: 12 },
      { kind: 'complete' },
    ]);
  });

  it('plays each move back, ending on the real state, across deals and in hidden views', () => {
    let s = init('frames', { level: 'hard', target: 50 });
    let deals = 0;
    let played = 0;
    const v = rummyRules.view!;
    for (let k = 0; k < 800 && !s.over; k++) {
      const next = step(s);
      const frames = rummyFrames(s, next);
      const fresh = next.logCount - s.logCount;
      if (fresh >= 2) {
        expect(frames, `step ${k}`).not.toBeNull();
        expect(frames!.at(-1)!.state).toBe(next);
        const hidden = rummyFrames(v(s), v(next));
        expect(hidden, `hidden step ${k}`).not.toBeNull();
        expect(hidden!.at(-1)!.state).toEqual(v(next));
        for (const f of frames!.slice(0, -1)) {
          const cards = f.state.hands.flat().length + f.state.stock.length + f.state.discard.length + f.state.melds.flatMap((m) => m.cards).length;
          expect(cards, `step ${k}`).toBe(52);
        }
        played++;
      } else expect(frames).toBeNull();
      if (next.log.some((e) => e.n > s.logCount && e.kind === 'deal')) deals++;
      s = next;
    }
    expect(played).toBeGreaterThan(10);
    expect(deals).toBeGreaterThan(0);
  });

  it('has a guide note for every switch', () => {
    const switches = rummyRules.options!.filter((o) => o.kind === 'switch');
    expect(switches.length).toBe(2);
    for (const o of switches) {
      const flipped = `${o.key}=${String(o.choices[1].value)}`;
      expect(rummyGuide.switches![flipped], flipped).toBeDefined();
      const base = guideFor(defaultLabels, rummyRules.gameId, {})!;
      expect(guideFor(defaultLabels, rummyRules.gameId, { [o.key]: o.choices[1].value })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
