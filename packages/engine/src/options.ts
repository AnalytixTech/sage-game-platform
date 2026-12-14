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
