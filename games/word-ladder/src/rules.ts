import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, LEVEL_RULES_OPTION, readEnum } from '@sagegames/engine';

export const WORD_LADDER_GAME_ID = 'game_word_ladder_001';

// Placeholder rules: replaced by the real game.
export type WordLadderLevel = 'easy' | 'medium' | 'hard';
export interface WordLadderConfig {
  level: WordLadderLevel;
}
export interface WordLadderState {
  level: WordLadderLevel;
  moves: number;
  over: boolean;
  elapsedMs: number;
}
export type WordLadderAction = RulesAction<'MOVE', Record<string, never>>;
export interface WordLadderResult {
  moves: number;
}

export const wordLadderRules: GameRules<WordLadderConfig, WordLadderState, WordLadderAction, WordLadderResult> = {
  gameId: WORD_LADDER_GAME_ID,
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
