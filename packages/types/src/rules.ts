/**
 * Deterministic game rules contract.
 *
 * Every game is a pure reducer driven by a seed. The same code runs on the client (to play) and on
 * the server (to replay the recorded action log and compute the authoritative score).
 *
 * Rules must never read the clock or Math.random; time arrives as `tMs` (active play time in
 * milliseconds since the start, with pauses removed) and randomness comes from the seed.
 */

/** Reserved engine-level action types (handled by the engine, never passed to rules). */
export type EngineActionType = '$pause' | '$resume';

/** One recorded action: [t (ms since start, wall clock incl. pauses), type, payload?] */
export type ActionTuple = [t: number, type: string, payload?: unknown];

export type ActionLogEndReason = 'completed' | 'quit' | 'timeout';

export interface ActionLog {
  v: 1;
  gameId: string;
  rulesVersion: number;
  actions: ActionTuple[];
  /** Wall-clock ms since start when play ended. */
  endT: number;
  reason: ActionLogEndReason;
  /** Score the client displayed. Diagnostics only; never trusted. */
  clientScore?: number;
}

export interface RulesAction<TType extends string = string, TPayload = unknown> {
  type: TType;
  payload: TPayload;
}

export type RaceRanking = 'time_then_score' | 'score_then_time';

export interface RulesLimits<TConfig> {
  /** Hard cap on logged actions. */
  maxActions: number;
  /** Hard cap on active play time for a config. */
  maxDurationMs(config: TConfig): number;
  /** Actions arriving faster than this (on average) are flagged as implausible. */
  minActionIntervalMs?: number;
  /** Whether the player may pause. When false, pause actions are ignored and time keeps running. */
  allowPause: boolean;
}

/**
 * One choice a player may make before playing, such as the level or the rule set. Declared once
 * with the rules, so the launchers draw the picker from it and the server checks each pick.
 */
/** A value a player may pick for an option: a name, a number, or on/off for a rule switch. */
export type RulesOptionValue = string | number | boolean;

export interface RulesOption {
  /** The config key the choice sets, as parseConfig reads it (for example `level`). */
  key: string;
  /** English name; the SDKs show the label `option.<key>` when the host provides one. */
  label: string;
  choices: ReadonlyArray<{ value: RulesOptionValue; label: string }>;
  /**
   * 'switch' for a rule the player turns on or off before playing (choices true and false, the
   * default first); pickers draw it as a switch. Leave it out for an ordinary list of choices.
   */
  kind?: 'choice' | 'switch';
  /**
   * True when the choices are handy presets of a number the game accepts in a range (board size,
   * round length). The picker shows the presets, and the server accepts any value parseConfig
   * accepts; an app's limits still apply.
   */
  presets?: boolean;
}

/** A seat in a two-person game (Play a friend): 0 moves first. */
export type Seat = 0 | 1;

/**
 * Two-person play (Play a friend). The solo rules already play "you" against the computer; for two
 * people the server keeps one state oriented to seat 0 and turns it round for seat 1, so each
 * player sees the board from their own side and the solo views draw it unchanged.
 */
export interface VersusRules<TState, TAction extends RulesAction> {
  /**
   * The move of the player the state is oriented to ("you"), without the computer's reply.
   * Null when the move is illegal. `turnOver` false means the same player moves again (a capture
   * chain, a Whot "hold on").
   */
  ply(state: TState, action: TAction): { state: TState; turnOver: boolean } | null;
  /** The same position seen from the other seat: "you" and the opponent swap. flip(flip(s)) equals s. */
  flip(state: TState): TState;
  /** From the oriented player's side; null while the game goes on. */
  outcome(state: TState): 'win' | 'loss' | 'draw' | null;
  /** What the oriented player may see. Defaults to the rules' view. */
  hide?(state: TState): TState;
  /** Config values two-person play always uses, over the host's (Whot deals two hands). */
  config?: Readonly<Record<string, unknown>>;
}

export interface GameRules<TConfig, TState, TAction extends RulesAction, TResult> {
  gameId: string;
  rulesVersion: number;

  /** Apply defaults, validate and clamp host-supplied config. Throws ConfigError on invalid input. */
  parseConfig(input: unknown): TConfig;

  /** Deterministically build the starting state from the seed. */
  init(seed: string, config: TConfig): TState;

  /** Structural validation of a raw action. Returns null when malformed. */
  parseAction(type: string, payload: unknown): TAction | null;

  /**
   * Time-driven transitions (question timeouts, timer expiry). Must be composable:
   * advance(advance(s, t1), t2) === advance(s, t2) for t1 <= t2.
   */
  advance(state: TState, tMs: number): TState;

  /** Apply an action. Pure; never throws. Illegal moves return an unchanged or penalised state. */
  reduce(state: TState, action: TAction, tMs: number): TState;

  isOver(state: TState): boolean;
  score(state: TState): number;
  /** 0..1, used for live battle progress. */
  progress(state: TState): number;
  result(state: TState): TResult;

  limits: RulesLimits<TConfig>;
  race: { ranking: RaceRanking };

  /** Optional soft checks; returned codes are stored as flags and exclude the result from leaderboards. */
  plausibility?(state: TState, log: ActionLog): string[];

  /**
   * Games with hidden information (card faces, correct answers) define what a player may see.
   * In battles the server keeps the seed and the full state, and sends players only this view, so
   * the answers never reach the device. Return the same shape with secrets blanked, and without
   * fields that change on every tick (elapsedMs), so unchanged views compare equal.
   */
  view?(state: TState): TState;

  /** Choices players may make before playing (level, rule set, size). See RulesOption. */
  options?: ReadonlyArray<RulesOption>;

  /**
   * False when a solo game can't be trusted for public boards, because the device holds
   * information the player must not see (the computer's hand in Naija Whot). Solo results are
   * still verified and stored, but kept off leaderboards. Battles and Play a friend, where the
   * server holds the hidden state, are always ranked.
   */
  soloRanked?: boolean;

  /** Two-person play (Play a friend); games without it are solo or race only. */
  versus?: VersusRules<TState, TAction>;

  /**
   * Settings for the daily challenge, one picked per day so every player gets the same game (a
   * rule set, a level, a board). Without it, the daily challenge rotates through the game's own
   * level and rule-set choices.
   */
  dailyConfigs?: ReadonlyArray<Record<string, unknown>>;
  /**
   * Badges a player earns in this game, read from a verified result. Each is earned once per
   * player and app; the platform adds its own (first game, streaks, challenges, Play a friend).
   */
  achievements?: ReadonlyArray<GameAchievement<TResult>>;
}

export interface GameAchievement<TResult = unknown> {
  /** Stable id, unique within the game (stored per player). */
  id: string;
  /** English name and one-line description; the SDKs look up `achievement.<id>` labels first. */
  name: string;
  description: string;
  earned: (result: TResult, score: number) => boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameRules = GameRules<any, any, any, any>;

export interface ReplayOutcome<TState = unknown, TResult = unknown> {
  state: TState;
  score: number;
  result: TResult;
  over: boolean;
  /** Play stopped at the time limit, with the game itself unfinished. */
  expired?: boolean;
  /** Active play time in ms (pauses removed). */
  activeMs: number;
  flags: string[];
}
