import type { AnyGameRules } from '@sagegames/types';
import { createRng } from './prng';

/** Options the daily challenge rotates through when a game lists no dailyConfigs. */
const ROTATING = ['rules', 'variant', 'level', 'difficulty'];

/**
 * The settings for a game's daily challenge on `day` (YYYY-MM-DD): the same for every player that
 * day. Picks from the game's dailyConfigs, or from every mix of its rule-set and level choices.
 * `base` (the app's own defaults) is kept for everything the pick doesn't set.
 */
export function dailyConfigFor(rules: AnyGameRules, day: string, base: Record<string, unknown> = {}): Record<string, unknown> {
  let pool: Record<string, unknown>[] = rules.dailyConfigs ? [...rules.dailyConfigs] : [];
  if (!pool.length) {
    pool = [{}];
    for (const option of rules.options ?? []) {
      if (!ROTATING.includes(option.key) || option.presets || base[option.key] !== undefined) continue;
      pool = pool.flatMap((c) => option.choices.map((choice) => ({ ...c, [option.key]: choice.value })));
    }
  }
  const pick = pool[createRng(`daily|${rules.gameId}|${day}`).int(pool.length)];
  return { ...base, ...pick };
}
