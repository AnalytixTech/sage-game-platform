/** Every game drawn at the start, through its first moves and when over, for view tests. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AnyGameRules } from '@sagegames/types';
import { arcadeTheme, defaultLabels, GamePlugin, mergeTheme, parseColor, PartialTheme, SageTheme } from '@sagegames/react-headless';
import { statesDuringPlay } from './autoplay';

/** Every plain colour token, rewritten by `change`. */
function recolored(change: (hex: string) => string): SageTheme {
  const colors: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(arcadeTheme.colors)) {
    if (typeof value === 'string') colors[key] = change(value);
    else if (Array.isArray(value)) colors[key] = value.map(change);
    else colors[key] = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, change(v)]));
  }
  return mergeTheme(arcadeTheme, { colors } as PartialTheme);
}

/** Themes whose colours aren't plain #rrggbb. */
export const awkwardThemes: Record<string, SageTheme> = {
  'see-through text and borders': mergeTheme(arcadeTheme, { colors: { textMuted: 'rgba(255, 255, 255, 0.6)', border: 'rgba(255, 255, 255, 0.12)' } }),
  'rgba() everywhere': recolored((v) => {
    const c = parseColor(v)!;
    return `rgba(${c.r}, ${c.g}, ${c.b}, 0.9)`;
  }),
  'colours that cannot be read': recolored(() => 'rebeccapurple'),
};

// Working out a game's states (the computer's replies too) is the slow part, so each theme reuses them.
const played = new Map<string, unknown[]>();
const statesOf = (rules: AnyGameRules, moves: number): unknown[] => {
  const key = `${rules.gameId}|${moves}`;
  if (!played.has(key)) played.set(key, statesDuringPlay(rules, 'views', {}, moves));
  return played.get(key)!;
};

/** Draws a game's view in each state; returns the message of the first that throws, or null. */
export function firstCrash(Provider: unknown, games: GamePlugin[], plugin: GamePlugin, theme: SageTheme, moves = 6): { drawn: number; crash: string | null } {
  const states = statesOf(plugin.rules as AnyGameRules, moves);
  let drawn = 0;
  for (const [i, state] of states.entries()) {
    for (const ended of i === states.length - 1 ? [false, true] : [false]) {
      try {
        renderToStaticMarkup(
          h(
            Provider as never,
            { games, theme, reduceMotion: true } as never,
            h(plugin.View as never, { state, dispatch: () => undefined, elapsedMs: i * 3000, paused: false, ended, theme, labels: defaultLabels } as never)
          )
        );
        drawn++;
      } catch (err) {
        return { drawn, crash: `move ${i}${ended ? ' (over)' : ''}: ${(err as Error).message}` };
      }
    }
  }
  return { drawn, crash: null };
}
