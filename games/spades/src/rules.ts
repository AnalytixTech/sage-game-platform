import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, LEVEL_RULES_OPTION, readEnum } from '@sagegames/engine';

export const SPADES_GAME_ID = 'game_spades_001';

// Placeholder rules: replaced by the real game.
export type SpadesLevel = 'easy' | 'medium' | 'hard';
export interface SpadesConfig {
  level: SpadesLevel;
}
export interface SpadesState {
  level: SpadesLevel;
  moves: number;
  over: boolean;
  elapsedMs: number;
}
export type SpadesAction = RulesAction<'MOVE', Record<string, never>>;
export interface SpadesResult {
  moves: number;
}

export const spadesRules: GameRules<SpadesConfig, SpadesState, SpadesAction, SpadesResult> = {
  gameId: SPADES_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION],
  parseConfig: (input) => ({ level: readEnum(asConfigRecord(input), 'level', ['easy', 'medium', 'hard'] as const, 'medium') }),
  init: (_seed, config) => ({ level: config.level, moves: 0, over: false, elapsedMs: 0 }),
  parseAction: (type) => (type === 'MOVE' ? { type: 'MOVE', payload: {} } : null),
  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),
  reduce: (state) => (state.over ? state : { ...state, moves: state.moves + 1, over: true }),
  isOver: (state) => state.over,
  score: (state) => (state.over ? 1 : 0),
  progress: (state) => (state.over ? 1 : 0),
  result: (state) => ({ moves: state.moves }),
  limits: { maxActions: 10, maxDurationMs: () => 10 * 60 * 1000, allowPause: true },
  race: { ranking: 'score_then_time' },
};
