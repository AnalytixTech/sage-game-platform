import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, defaultGuides, defaultLabels, guideFor, hasGuide, HowToPlay, SageGameProvider } from '@sagegames/react';

const wrap = (el: ReturnType<typeof h>, labels?: unknown) => renderToStaticMarkup(h(SageGameProvider, { games: allGames, labels } as never, el));

const TWO_PLAYER = ['game_ayo_001', 'game_draughts_001', 'game_whot_001', 'game_dara_001', 'game_fanorona_001', 'game_morabaraba_001', 'game_tsoro_001', 'game_tsoro_yematatu_001'];
/** The original five solo games have no guide; every game in the modern set has one. */
const ORIGINAL_SOLO = ['game_quiz_001', 'game_memory_001', 'game_sudoku_001', 'game_word_search_001', 'game_word_001'];
const MODERN = allGames.map((p) => p.rules.gameId).filter((id) => !TWO_PLAYER.includes(id) && !ORIGINAL_SOLO.includes(id));

describe('how to play', () => {
  it('has a guide for each two-player game and every modern game, and none for the original solo games', () => {
    for (const id of TWO_PLAYER) expect(hasGuide(id)).toBe(true);
    for (const id of ORIGINAL_SOLO) expect(hasGuide(id), id).toBe(false);
    expect(Object.keys(defaultGuides).sort()).toEqual([...TWO_PLAYER, ...MODERN].sort());
  });

  it('explains every rule set a game offers, with the chosen one before the last step', () => {
    for (const id of TWO_PLAYER) {
      const plugin = allGames.find((p) => p.rules.gameId === id)!;
      const guide = defaultGuides[id];
      const option = plugin.rules.options?.find((o) => o.key === guide.ruleKey);
      if (!option) {
        expect(guide.ruleSets).toBeUndefined();
        continue;
      }
      expect(Object.keys(guide.ruleSets!).sort()).toEqual(option.choices.map((c) => String(c.value)).sort());
    }
    const tanzanian = guideFor(defaultLabels, 'game_draughts_001', { rules: 'tanzanian' })!;
    expect(tanzanian.steps.at(-2)!.title).toBe('Tanzanian 8×8');
    expect(tanzanian.steps.at(-1)!.title).toBe('Your first game');
    expect(guideFor(defaultLabels, 'game_ayo_001', {})!.steps.at(-2)!.title).toBe('Ayo Olopon');
  });

  it('takes translations from the labels and keeps English for the rest', () => {
    const labels = { ...defaultLabels, guides: { game_dara_001: { goal: 'Bar abokin wasa da ƙasa da guda uku.' } } };
    const guide = guideFor(labels, 'game_dara_001')!;
    expect(guide.goal).toBe('Bar abokin wasa da ƙasa da guda uku.');
    expect(guide.steps[0].title).toBe('Placing');
  });

  it('shows the first step beside a practice board', () => {
    const plugin = allGames.find((p) => p.rules.gameId === 'game_ayo_001')!;
    const html = wrap(h(HowToPlay, { plugin, config: { variant: 'oware' }, onDone: () => {} }));
    expect(html).toContain('How to play');
    expect(html).toContain('Step 1 of 6');
    expect(html).toContain('The board');
    expect(html).toContain('Practice board: not ranked');
  });
});
