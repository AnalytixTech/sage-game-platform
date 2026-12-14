/**
 * The intro-card choices for the African games. The games now declare these in their rules
 * (`rules.options`), and the plugins read them from there; these stay for hosts that import them.
 */
import { GameOption, LEVEL_OPTION } from './plugin';

export const AYO_OPTIONS: ReadonlyArray<GameOption> = [
  {
    key: 'variant',
    label: 'Rules',
    choices: [
      { value: 'ayo', label: 'Ayo Olopon' },
      { value: 'oware', label: 'Oware (Abapa)' },
    ],
  },
  LEVEL_OPTION,
];

export const DRAUGHTS_OPTIONS: ReadonlyArray<GameOption> = [
  {
    key: 'rules',
    label: 'Rules',
    choices: [
      { value: 'african', label: 'African 10×10' },
      { value: 'ghanaian', label: 'Ghanaian 10×10' },
      { value: 'tanzanian', label: 'Tanzanian 8×8' },
      { value: 'kenyan', label: 'Kenyan 8×8' },
      { value: 'mozambican', label: 'Mozambican 8×8' },
      { value: 'international', label: 'International 10×10' },
    ],
  },
  LEVEL_OPTION,
];

export const WHOT_OPTIONS: ReadonlyArray<GameOption> = [
  {
    key: 'opponents',
    label: 'Computer players',
    choices: [
      { value: 1, label: '1' },
      { value: 2, label: '2' },
      { value: 3, label: '3' },
    ],
  },
  LEVEL_OPTION,
];

/** Games with only a level to pick. */
export const LEVEL_OPTIONS: ReadonlyArray<GameOption> = [LEVEL_OPTION];
