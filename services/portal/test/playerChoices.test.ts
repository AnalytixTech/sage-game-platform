import { describe, expect, it } from 'vitest';
import type { PlayerChoices } from '../src/api';
import { limitsFrom, tickedFrom } from '../src/pages/PlayerChoices';

const info: PlayerChoices = {
  gameId: 'draughts',
  options: [
    { key: 'level', label: 'Computer', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
    { key: 'size', label: 'Board', choices: [{ value: 8, label: '8 x 8' }, { value: 10, label: '10 x 10' }] },
  ],
  allowed: [],
  limits: { level: ['easy', 'medium'] },
};

describe('player choices editor', () => {
  it('ticks the limited choices, and every choice where nothing is limited', () => {
    expect(tickedFrom(info)).toEqual({ level: ['easy', 'medium'], size: [8, 10] });
  });

  it('leaves out options with every choice ticked and keeps the game order', () => {
    expect(limitsFrom(info, { level: ['hard', 'easy'], size: [8, 10] })).toEqual({ level: ['easy', 'hard'] });
    expect(limitsFrom(info, { level: ['easy', 'medium', 'hard'], size: [10] })).toEqual({ size: [10] });
    expect(limitsFrom(info, tickedFrom({ ...info, limits: {} }))).toEqual({});
  });
});
