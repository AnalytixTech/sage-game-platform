import { describe, expect, it } from 'vitest';
import { QUIZ_PACKS, quizMasterRules } from '@sagegames/game-quiz-master';

describe('quiz packs', () => {
  it('has enough sound questions at every level', () => {
    for (const pack of Object.values(QUIZ_PACKS)) {
      const ids = new Set(pack.questions.map((q) => q.id));
      expect(ids.size).toBe(pack.questions.length);
      for (const level of ['easy', 'medium', 'hard'] as const) {
        expect(pack.questions.filter((q) => q.difficulty === level).length).toBeGreaterThanOrEqual(10);
      }
      for (const q of pack.questions) {
        expect(q.wrong).toHaveLength(3);
        expect(new Set([q.answer, ...q.wrong]).size).toBe(4);
      }
      const texts = pack.questions.map((q) => q.question);
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('draws only from the chosen pack, at the chosen level', () => {
    for (const pack of ['africa', 'nigeria'] as const) {
      const config = quizMasterRules.parseConfig({ pack, difficulty: 'hard', questionCount: 10 });
      const state = quizMasterRules.init('seed-1', config);
      const hard = new Set(QUIZ_PACKS[pack].questions.filter((q) => q.difficulty === 'hard').map((q) => q.id));
      expect(state.questions).toHaveLength(10);
      for (const q of state.questions) expect(hard.has(q.id)).toBe(true);
    }
  });

  it('keeps the world bank as the default', () => {
    expect(quizMasterRules.parseConfig({}).pack).toBe('world');
    expect(() => quizMasterRules.parseConfig({ pack: 'mars' })).toThrow(/pack/);
    const state = quizMasterRules.init('seed-1', quizMasterRules.parseConfig({}));
    expect(state.questions.every((q) => q.id.startsWith('bank_'))).toBe(true);
  });
});
