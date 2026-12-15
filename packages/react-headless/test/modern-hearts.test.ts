import { describe, expect, it } from 'vitest';
import { makeCard } from '@sagegames/engine';
import { chooseHeartsCard, chooseHeartsPass, HeartsPlay, heartsRules, HeartsState } from '@sagegames/game-hearts';
import { defaultLabels, guideFor, heartsCardName, heartsEntryText, heartsEvents, heartsFrames, heartsGuide, heartsPassLabel, heartsStatus, heartsText } from '@sagegames/react-headless';

const C = makeCard;
const init = (seed: string, config: Record<string, unknown> = {}) => heartsRules.init(seed, heartsRules.parseConfig(config));
const play = (s: HeartsState, card: number) => heartsRules.reduce(s, { type: 'PLAY', payload: { card } }, 0);
function position(hands: number[][], trick: HeartsPlay[] = []): HeartsState {
  const base = init('set', { passing: false });
  const before = Array.from({ length: 4 }, (_, k) => ({ by: k, card: 51 - k }));
  return { ...base, hands, phase: 'play', trick, plays: [...before, ...trick], turn: 0, heartsBroken: false, handPoints: [0, 0, 0, 0], log: [], logCount: 0 };
}
const step = (s: HeartsState) => (s.phase === 'pass' ? heartsRules.reduce(s, { type: 'PASS', payload: { cards: chooseHeartsPass(s, 0, 'medium') } }, 0) : play(s, chooseHeartsCard(s, 0, 'medium')));

describe('hearts headless', () => {
  it('names cards, seats and what happened', () => {
    expect(heartsCardName(C('S', 12), heartsText)).toBe('Queen of spades');
    expect(heartsEntryText({ n: 1, by: 1, kind: 'play', card: C('H', 7) }, defaultLabels)).toBe('West played 7 of hearts');
    expect(heartsEntryText({ n: 2, by: 2, kind: 'trick', points: 3 }, defaultLabels)).toBe('North took the trick, 3 points');
    expect(heartsEntryText({ n: 3, by: 3, kind: 'trick', points: 0 }, defaultLabels)).toBe('East took the trick');
    expect(heartsEntryText({ n: 4, by: -1, kind: 'hand', hand: [0, 26, 26, 26] }, defaultLabels)).toBe('Hand over: You 0, West 26, North 26, East 26');
    expect(heartsPassLabel({ passDir: 'across' }, defaultLabels)).toBe('Pass across');
    expect(heartsPassLabel({ passDir: 'none' }, defaultLabels)).toBe('No passing');
  });

  it('says what to do now', () => {
    const s = init('st');
    expect(heartsStatus(s, 2, defaultLabels)).toBe('Choose three cards to pass to West: 2 of 3 picked.');
    const lead = position([[C('H', 3), C('S', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]]);
    expect(heartsStatus(lead, 0, defaultLabels)).toBe('Your lead. Hearts aren’t broken yet.');
    const follow = position([[C('D', 3), C('S', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], [{ by: 3, card: C('D', 9) }]);
    expect(heartsStatus(follow, 0, defaultLabels)).toBe('Follow diamonds.');
    const cant = position([[C('S', 3), C('S', 4)], [C('C', 3)], [C('C', 4)], [C('C', 5)]], [{ by: 3, card: C('D', 9) }]);
    expect(heartsStatus(cant, 0, defaultLabels)).toBe('No diamonds left: play any card.');
    expect(heartsStatus({ ...lead, turn: 2 }, 0, defaultLabels)).toBeNull();
  });

  it('reports tricks taken with and without points, and lost', () => {
    const base = position(
      [
        [C('S', 1), C('C', 2)],
        [C('S', 2), C('D', 4)],
        [C('S', 3), C('D', 6)],
        [C('H', 7), C('D', 8)],
      ],
      [
        { by: 1, card: C('S', 9) },
        { by: 2, card: C('S', 13) },
        { by: 3, card: C('H', 4) },
      ]
    );
    expect(heartsEvents(base, play(base, C('S', 1))).map((e) => e.kind)).toContain('pointsLost');
    const clean = position(base.hands, [
      { by: 1, card: C('S', 9) },
      { by: 2, card: C('S', 13) },
      { by: 3, card: C('S', 10) },
    ]);
    expect(heartsEvents(clean, play(clean, C('S', 1)))[0]).toEqual({ kind: 'trickWon', by: 'you' });
    const lost = position([[C('S', 5), C('C', 2)], base.hands[1], base.hands[2], base.hands[3]], clean.trick);
    expect(heartsEvents(lost, play(lost, C('S', 5)))[0]).toEqual({ kind: 'trickLost' });
    expect(heartsEvents(base, base)).toEqual([]);
  });

  it('plays each card back, ending on the real state, also across a new deal and in hidden views', () => {
    let s = init('frames', { level: 'hard' });
    let checked = 0;
    let deals = 0;
    const v = heartsRules.view!;
    for (let k = 0; k < 120 && !s.over; k++) {
      const next = step(s);
      const frames = heartsFrames(s, next);
      expect(frames, `step ${k}`).not.toBeNull();
      expect(frames!.at(-1)!.state).toBe(next);
      const hidden = heartsFrames(v(s), v(next));
      expect(hidden, `hidden step ${k}`).not.toBeNull();
      expect(hidden!.at(-1)!.state).toEqual(v(next));
      for (const f of frames!) expect(f.state.hands.flat().length + f.state.plays.length).toBe(52);
      if (next.log.some((e) => e.n > s.logCount && e.kind === 'deal')) deals++;
      checked++;
      s = next;
    }
    expect(checked).toBeGreaterThan(20);
    expect(deals).toBeGreaterThan(0);
    expect(heartsFrames(s, s)).toBeNull();
  });

  it('has a guide note for every switch', () => {
    const switches = heartsRules.options!.filter((o) => o.kind === 'switch');
    expect(switches.length).toBe(3);
    for (const o of switches) {
      const flipped = `${o.key}=${String(o.choices[1].value)}`;
      expect(heartsGuide.switches![flipped], flipped).toBeDefined();
      const base = guideFor(defaultLabels, heartsRules.gameId, {})!;
      expect(guideFor(defaultLabels, heartsRules.gameId, { [o.key]: o.choices[1].value })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
