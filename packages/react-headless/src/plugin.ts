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
}

export function definePlugin<TState>(plugin: {
  rules: AnyGameRules;
  title: string;
  instructions: string;
  View: ComponentType<GameViewProps<TState>>;
  prepare?: () => void;
  input?: 'tap' | 'drag';
}): GamePlugin {
  return plugin as GamePlugin;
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
