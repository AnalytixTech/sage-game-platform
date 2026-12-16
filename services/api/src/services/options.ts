/**
 * Player choices before a game (level, rule set, board size). Each game's rules declare their
 * options once; the SDK picker is drawn from them, and the server checks every pick here:
 *
 * - a value must be one of the game's declared choices;
 * - an app can narrow the choices its players get (portal: Games, then Player choices), stored as
 *   `$playerOptions` in the app's game settings, for example { level: ['easy', 'medium'] }.
 */
import { AnyGameRules, RulesOption } from '@sagegames/types';
import { HttpError } from '../http/errors';

export const PLAYER_OPTIONS_KEY = '$playerOptions';

export type PlayerOptionLimits = Record<string, Array<string | number | boolean>>;

/** Split an app's stored game settings into the default config and the player choice limits. */
export function splitGameSettings(stored: Record<string, unknown> | null | undefined): {
  defaults: Record<string, unknown>;
  limits: PlayerOptionLimits;
} {
  const { [PLAYER_OPTIONS_KEY]: raw, ...defaults } = stored ?? {};
  const limits: PlayerOptionLimits = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(v)) limits[k] = v.filter((x): x is string | number | boolean => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean');
    }
  }
  return { defaults, limits };
}

/** The choices players of an app may pick for each of a game's options. */
export function allowedChoices(rules: AnyGameRules, limits: PlayerOptionLimits): RulesOption[] {
  return (rules.options ?? []).map((o) => {
    const only = limits[o.key];
    return only ? { ...o, choices: o.choices.filter((c) => only.includes(c.value)) } : o;
  });
}

/** Throw a 400 when the requested config picks a choice the game or the app doesn't allow. */
export function checkOptions(rules: AnyGameRules, requested: Record<string, unknown> | undefined, limits: PlayerOptionLimits): void {
  if (!requested) return;
  for (const option of rules.options ?? []) {
    if (!(option.key in requested)) continue;
    const value = requested[option.key];
    const declared = option.presets || option.choices.some((c) => c.value === value);
    if (!declared) {
      // The same code as any other bad config, so hosts that already handle it keep working.
      throw new HttpError(400, `'${String(value)}' is not a choice for ${option.key}`, 'invalid_config', {
        option: option.key,
        choices: option.choices.map((c) => c.value),
      });
    }
    const only = limits[option.key];
    if (only && !only.includes(value as string | number | boolean)) {
      throw new HttpError(403, `This app doesn't let players choose ${option.key} '${String(value)}'`, 'option_not_allowed', {
        option: option.key,
        choices: only,
      });
    }
  }
}

/** Check stored limits against the game's options (portal input). */
export function validateLimits(rules: AnyGameRules, limits: PlayerOptionLimits): PlayerOptionLimits {
  const out: PlayerOptionLimits = {};
  for (const [key, values] of Object.entries(limits)) {
    const option = (rules.options ?? []).find((o) => o.key === key);
    if (!option) throw new HttpError(400, `This game has no option '${key}'`, 'invalid_option');
    const ok = values.filter((v) => option.choices.some((c) => c.value === v));
    // For presets, a limit is a list of the presets players may pick.
    if (ok.length !== values.length || ok.length === 0) {
      throw new HttpError(400, `Pick at least one of ${option.choices.map((c) => c.value).join(', ')} for ${key}`, 'invalid_option');
    }
    out[key] = ok;
  }
  return out;
}

/**
 * A short description of what was played, for usage reports: the game's declared options as
 * "key=value" pairs, for example "rules=kenyan;level=hard". Null for games without options.
 */
export function variantOf(rules: AnyGameRules, config: unknown): string | null {
  const options = rules.options ?? [];
  if (!options.length || !config || typeof config !== 'object') return null;
  const c = config as Record<string, unknown>;
  const parts = options.filter((o) => c[o.key] !== undefined).map((o) => `${o.key}=${String(c[o.key])}`);
  return parts.length ? parts.join(';').slice(0, 128) : null;
}
