import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, LEVEL_RULES_OPTION, readEnum } from '@sagegames/engine';

export const TIC_TAC_TOE_GAME_ID = 'game_tic_tac_toe_001';

// Placeholder rules: replaced by the real game.
export type TicTacToeLevel = 'easy' | 'medium' | 'hard';
export interface TicTacToeConfig {
  level: TicTacToeLevel;
}
export interface TicTacToeState {
  level: TicTacToeLevel;
  moves: number;
  over: boolean;
  elapsedMs: number;
}
export type TicTacToeAction = RulesAction<'MOVE', Record<string, never>>;
export interface TicTacToeResult {
  moves: number;
}

export const ticTacToeRules: GameRules<TicTacToeConfig, TicTacToeState, TicTacToeAction, TicTacToeResult> = {
  gameId: TIC_TAC_TOE_GAME_ID,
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
