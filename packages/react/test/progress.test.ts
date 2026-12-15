import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, canShare, ChallengeCard, challengeLine, defaultLabels, PracticeToggle, ProgressCard, SageGameProvider, shareMessage } from '@sagegames/react';
import type { ChallengeView, CompletionResult, SessionChallenge } from '@sagegames/types';

const wrap = (el: ReturnType<typeof h>) => renderToStaticMarkup(h(SageGameProvider, { games: allGames } as never, el));

const challenge: ChallengeView = {
  challengeId: 'chal_1',
  kind: 'friend',
  gameId: 'game_memory_001',
  day: null,
  targetScore: 820,
  createdBy: { externalUserId: 'ada', displayName: 'Ada' },
  config: {},
  expiresAt: null,
};

describe('progress on the result screen', () => {
  it('shows the streak, level, personal best and new badges', () => {
    const html = wrap(
      h(ProgressCard, {
        progress: {
          streak: 3,
          bestStreak: 3,
          xp: 60,
          xpGained: 15,
          level: 2,
          levelUp: true,
          xpToNextLevel: 140,
          personalBest: true,
          achievements: [{ id: 'streak_3', name: 'On a roll', description: 'Play 3 days in a row', gameId: null }],
        },
      })
    );
    expect(html).toContain('3 days in a row');
    expect(html).toContain('+15 XP');
    expect(html).toContain('Level up! Level 2');
    expect(html).toContain('140 XP to level 3');
    expect(html).toContain('Personal best!');
    expect(html).toContain('On a roll');
    expect(html).toContain('aria-valuenow="7"');
  });

  it('says whether a friend’s score was beaten', () => {
    const base: SessionChallenge = { challenge, entries: [], you: null, beat: true };
    expect(challengeLine(defaultLabels, base)).toBe('You beat Ada’s 820!');
    expect(challengeLine(defaultLabels, { ...base, beat: false })).toBe('Ada scored 820. Try again?');
    expect(challengeLine(defaultLabels, { ...base, beat: null })).toBe('Beat Ada’s 820');
    const you = { rank: 2, externalUserId: 'ben', displayName: 'Ben', score: 700, durationMs: 1, completedAt: '' };
    expect(challengeLine(defaultLabels, { ...base, challenge: { ...challenge, kind: 'daily', targetScore: null }, you })).toBe('You placed #2');
    const html = wrap(h(ChallengeCard, { challenge: { ...base, entries: [{ ...you, rank: 1, externalUserId: 'ada', displayName: 'Ada', score: 820 }, you], you } }));
    expect(html).toContain('Ada');
    expect(html).toContain('You');
  });

  it('builds the share message with the host’s link', () => {
    const result = { score: 910 } as CompletionResult;
    expect(shareMessage(defaultLabels, { url: (c) => `https://example.ng/play?c=${c.challengeId}` }, challenge, result, 'Memory Match')).toEqual({
      text: 'I scored 910 in Memory Match. Can you beat it?',
      url: 'https://example.ng/play?c=chal_1',
    });
  });

  it('shares the platform short link when the host builds none', () => {
    const result = { score: 910 } as CompletionResult;
    const linked = { ...challenge, shareUrl: 'https://games.example.com/c/chal_1' };
    expect(shareMessage(defaultLabels, undefined, linked, result, 'Memory Match').url).toBe('https://games.example.com/c/chal_1');
    expect(shareMessage(defaultLabels, { text: () => 'Beat me' }, linked, result, 'Memory Match')).toEqual({ text: 'Beat me', url: 'https://games.example.com/c/chal_1' });
    // The host's own link wins.
    expect(shareMessage(defaultLabels, { url: () => 'https://example.ng/x' }, linked, result, 'Memory Match').url).toBe('https://example.ng/x');
    expect(() => shareMessage(defaultLabels, undefined, challenge, result, 'Memory Match')).toThrow(/challenge link address/);
  });

  it('shows Challenge a friend when there is a way to make the link', () => {
    expect(canShare(undefined, undefined)).toBe(false);
    expect(canShare({ text: () => 'x' }, false)).toBe(false);
    expect(canShare(undefined, true)).toBe(true);
    expect(canShare({ url: () => 'https://example.ng' }, false)).toBe(true);
  });

  it('labels practice as not ranked', () => {
    const html = wrap(h(PracticeToggle, { on: true, accent: '#000', onChange: () => undefined }));
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("aren&#x27;t ranked");
  });
});
