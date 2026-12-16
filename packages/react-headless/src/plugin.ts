import { ComponentType } from 'react';
import { AnyGameRules } from '@sagegames/types';
import { SageLabels } from './labels';
import { SageTheme } from './theme';

/** Props every game view receives from a launcher. */
export interface GameViewProps<TState = unknown> {
  state: TState;
  dispatch: (type: string, payload?: unknown) => void;
  /** Active play time in ms (pauses excluded). */
  elapsedMs: number;
  paused: boolean;
  ended: boolean;
  theme: SageTheme;
  labels: SageLabels;
}

/** One choice the player can make on the intro card before playing, such as the level. */
export interface GameOption {
  /** The config key the choice sets, as the game's rules read it (for example `level`). */
  key: string;
  label: string;
  choices: ReadonlyArray<{ value: string | number | boolean; label: string }>;
  /** 'switch' for a rule the player turns on or off (see RulesOption.kind). */
  kind?: 'choice' | 'switch';
}

/** True when the option is an on/off rule switch rather than a list of choices. */
export function isSwitchOption(option: GameOption): boolean {
  return option.kind === 'switch' || (option.choices.length === 2 && option.choices.every((c) => typeof c.value === 'boolean'));
}

/**
 * A game the SDK can render: its deterministic rules (shared with the server) plus a view.
 * The web and React Native packages each ship plugins with their own views for the same rules.
 */
export interface GamePlugin {
  rules: AnyGameRules;
  title: string;
  /** One or two sentences shown on the intro card. */
  instructions: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  View: ComponentType<GameViewProps<any>>;
  /**
   * Warm-up work to do before play starts (for example decoding a word list), so it never
   * pauses a timed round. The launchers call it once while the intro or countdown is showing.
   */
  prepare?: () => void;
  /**
   * 'drag' when the game is played by dragging across the board, so the launcher keeps the
   * page from scrolling during play. Tap games ('tap', the default) leave scrolling on, so
   * nothing is ever out of reach on a short screen.
   */
  input?: 'tap' | 'drag';
  /**
   * Choices shown on the intro card when the launcher is given `gameOptions`, such as the level
   * or the rule set. A pick asks the host for a new session with that `config`.
   */
  options?: ReadonlyArray<GameOption>;
}

/** The usual easy, medium and hard choice. */
export const LEVEL_OPTION: GameOption = {
  key: 'level',
  label: 'Level',
  choices: [
    { value: 'easy', label: 'Easy' },
    { value: 'medium', label: 'Medium' },
    { value: 'hard', label: 'Hard' },
  ],
};

/**
 * The choices to show on the intro card. Every game played against the computer shows its level
 * and its rule switches by default; `gameOptions: true` shows all of a game's choices (rule set, board size…), and
 * `false` shows none. Choices need a way to ask for a new session (`getSession`).
 */
export function introChoices(plugin: GamePlugin | undefined, gameOptions: boolean | undefined, canPick: boolean): ReadonlyArray<GameOption> | undefined {
  if (!plugin?.options?.length || !canPick || gameOptions === false) return undefined;
  // By default a game shows its level and its rule switches; true adds every other choice.
  const list = gameOptions ? plugin.options : plugin.options.filter((o) => o.key === 'level' || isSwitchOption(o));
  return list.length ? list : undefined;
}

/**
 * The value of each option in a parsed config, or the first choice where the config holds none of them.
 */
export function chosenOptions(options: ReadonlyArray<GameOption>, config: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const o of options) {
    const v = config?.[o.key];
    const match = o.choices.find((ch) => ch.value === v);
    out[o.key] = match ? match.value : o.choices[0].value;
  }
  return out;
}

/**
 * The rule switches a config sets away from their usual position, for showing the rules of a game
 * someone else set up (Play a friend, a challenge). Empty when every switch is as usual.
 */
export function changedRules(plugin: GamePlugin | undefined, config: Record<string, unknown> | undefined): Array<{ option: GameOption; on: boolean }> {
  const out: Array<{ option: GameOption; on: boolean }> = [];
  for (const o of plugin?.options ?? []) {
    if (!isSwitchOption(o)) continue;
    const v = config?.[o.key];
    if (typeof v === 'boolean' && v !== o.choices[0].value) out.push({ option: o, on: v });
  }
  return out;
}

export function definePlugin<TState>(plugin: {
  rules: AnyGameRules;
  title: string;
  instructions: string;
  View: ComponentType<GameViewProps<TState>>;
  prepare?: () => void;
  input?: 'tap' | 'drag';
  options?: ReadonlyArray<GameOption>;
}): GamePlugin {
  // A game declares its choices once, in its rules, so the picker and the server agree.
  return { ...plugin, options: plugin.options ?? plugin.rules.options } as GamePlugin;
}

const prepared = new WeakSet<GamePlugin>();

/** Run a plugin's `prepare` once, after the current frame (never throws). */
export function preparePlugin(plugin: GamePlugin | undefined): void {
  if (!plugin?.prepare || prepared.has(plugin)) return;
  prepared.add(plugin);
  const run = () => {
    try {
      plugin.prepare?.();
    } catch {
      prepared.delete(plugin);
    }
  };
  setTimeout(run, 0);
}
