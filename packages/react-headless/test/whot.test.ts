import { describe, expect, it } from 'vitest';
import { WHOT_DECK, whotRules, WhotState } from '@sagegames/game-whot';
import { arcadeTheme, defaultLabels, gameAccent, gameGlyph, lightTheme, sortWhotHand, whotCardName, whotEntryText, whotEvents, whotPlayerName } from '@sagegames/react-headless';

const id = (shape: string, number: number) => WHOT_DECK.findIndex((c) => c.shape === shape && c.number === number);
const base = (opponents = 2): WhotState => whotRules.init('events', whotRules.parseConfig({ opponents }));

describe('whot events', () => {
  it('reports nothing when no move was made', () => {
    const s = base();
    expect(whotEvents(s, whotRules.advance(s, 1000))).toEqual([]);
  });

  it('reports cards you had to pick, a player on last card and the end of the round', () => {
    const prev = base();
    const next: WhotState = {
      ...prev,
      logCount: prev.logCount + 2,
      log: [
        { n: prev.logCount + 1, by: 1, kind: 'play', card: id('circle', 2) },
        { n: prev.logCount + 2, by: 0, kind: 'pick', count: 2 },
      ],
      hands: [prev.hands[0], [id('star', 3)], prev.hands[2]],
    };
    expect(whotEvents(prev, next)).toEqual([{ kind: 'cardsPicked', cards: 2 }, { kind: 'lastCard', player: 1 }]);
    expect(whotEvents(next, { ...next, over: true, outcome: 'loss' })).toEqual([{ kind: 'complete' }]);
  });

  it('sorts a hand by shape, then number, with Whot cards last', () => {
    expect(sortWhotHand([id('whot', 20), id('star', 1), id('circle', 14), id('circle', 2)])).toEqual([id('circle', 2), id('circle', 14), id('star', 1), id('whot', 20)]);
  });

  it('names cards, players and what they did', () => {
    const s = base();
    expect(whotCardName(id('star', 7), defaultLabels)).toBe('Star 7');
    expect(whotPlayerName(s, 2, defaultLabels)).toBe('Computer 2');
    expect(whotPlayerName(base(1), 1, defaultLabels)).toBe('Computer');
    expect(whotEntryText(s, { n: 1, by: 1, kind: 'play', card: id('whot', 20), call: 'star' }, defaultLabels)).toBe('Computer 1 played Whot and wants Star');
    expect(whotEntryText(s, { n: 2, by: 2, kind: 'pick', count: 3 }, defaultLabels)).toBe('Computer 2 picked 3');
  });

  it('has its own accent and glyph without changing the shared accent palette', () => {
    expect(gameGlyph('game_whot_001')).toBe('🎴');
    expect(gameAccent(arcadeTheme, 'game_whot_001')).toBe('#e11d48');
    expect(gameAccent(lightTheme, 'game_whot_001')).toBe('#be123c');
    expect(Object.keys(arcadeTheme.colors.gameAccents)).toHaveLength(5);
  });
});
