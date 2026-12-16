import type { RulesOption } from '@sagegames/types';

/** The usual easy, medium and hard choice, declared by every game with a computer player or puzzle level. */
export const LEVEL_RULES_OPTION: RulesOption = {
  key: 'level',
  label: 'Level',
  choices: [
    { value: 'easy', label: 'Easy' },
    { value: 'medium', label: 'Medium' },
    { value: 'hard', label: 'Hard' },
  ],
};

/** The same choice under another config key (Sudoku, Word Search and Quiz Master call it difficulty). */
export function difficultyOption(key = 'difficulty', extra: RulesOption['choices'] = []): RulesOption {
  return { ...LEVEL_RULES_OPTION, key, choices: [...LEVEL_RULES_OPTION.choices, ...extra] };
}

/**
 * A game rule the player can switch on or off before the game starts (for example "must capture").
 * The config value is true or false; `on` is how the game plays when the player leaves it alone,
 * and comes first so pickers and the server treat it as the default. Once a game has started its
 * rules are fixed: the config is read once, when the session is made.
 */
export function ruleSwitch(key: string, label: string, on = true): RulesOption {
  const yes = { value: true, label: 'On' };
  const no = { value: false, label: 'Off' };
  return { key, label, kind: 'switch', choices: on ? [yes, no] : [no, yes] };
}

/** True when the option is an on/off rule switch rather than a list of choices. */
export function isRuleSwitch(option: Pick<RulesOption, 'kind' | 'choices'>): boolean {
  return option.kind === 'switch' || (option.choices.length === 2 && option.choices.every((c) => typeof c.value === 'boolean'));
}
