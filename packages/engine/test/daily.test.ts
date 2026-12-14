import { describe, expect, it } from 'vitest';
import { ayoRules } from '@sagegames/game-ayo';
import { memoryMatchRules } from '@sagegames/game-memory-match';
import { dailyConfigFor } from '../src/daily';

describe('dailyConfigFor', () => {
  it('is the same all day and changes across days', () => {
    expect(dailyConfigFor(ayoRules, '2026-12-14')).toEqual(dailyConfigFor(ayoRules, '2026-12-14'));
    const week = Array.from({ length: 14 }, (_, i) => JSON.stringify(dailyConfigFor(ayoRules, `2026-12-${String(i + 1).padStart(2, '0')}`)));
    expect(new Set(week).size).toBeGreaterThan(1);
  });

  it("rotates the game's own rule sets and levels", () => {
    const levels = new Set(ayoRules.options?.find((o) => o.key === 'level')?.choices.map((c) => c.value));
    const pick = dailyConfigFor(ayoRules, '2026-12-14');
    expect(levels.has(pick.level as never)).toBe(true);
  });

  it("keeps the app's own settings", () => {
    expect(dailyConfigFor(ayoRules, '2026-12-14', { level: 'easy' }).level).toBe('easy');
    expect(dailyConfigFor(memoryMatchRules, '2026-12-14', { pairs: 6 })).toMatchObject({ pairs: 6 });
  });
});
