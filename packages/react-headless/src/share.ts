import type { ChallengeView, CompletionResult, SessionChallenge } from '@sagegames/types';
import { fmt, SageLabels } from './labels';

/**
 * Sharing a result. Set your app's challenge link address in the portal (Settings) and the SDK
 * shares a short link that shows a preview, then opens that address with the challenge id: open
 * your app on the challenge there (start a session with `challengeId`). Or build the link
 * yourself with `url`.
 */
export interface ShareOptions {
  /**
   * The link friends open to play the same game, e.g. `https://myapp.ng/play?challenge=${c.challengeId}`.
   * Leave it out to share the platform's short link (`challenge.shareUrl`).
   */
  url?: (challenge: ChallengeView) => string;
  /** The message sent with the link (default: labels.shareText). */
  text?: (info: { challenge: ChallengeView; result: CompletionResult; title: string }) => string;
}

/** Whether "Challenge a friend" can make a link: your own `url`, or the app's address from the portal. */
export function canShare(share: ShareOptions | undefined, challengeLinks: boolean | undefined): boolean {
  return !!share?.url || !!challengeLinks;
}

export function shareMessage(labels: SageLabels, share: ShareOptions | undefined, challenge: ChallengeView, result: CompletionResult, title: string): { text: string; url: string } {
  const text = share?.text ? share.text({ challenge, result, title }) : fmt(labels, labels.shareText, { score: result.score, game: title });
  const url = share?.url ? share.url(challenge) : challenge.shareUrl;
  if (!url) throw new Error('No challenge link: set the challenge link address in the portal, or pass share.url');
  return { text, url };
}

/** One line about a challenge game's outcome: "You beat Ada's 820!", or the daily place. */
export function challengeLine(labels: SageLabels, c: SessionChallenge): string | null {
  if (c.challenge.kind === 'friend' && c.challenge.targetScore !== null) {
    const values = { name: c.challenge.createdBy?.displayName ?? c.challenge.createdBy?.externalUserId ?? labels.opponent, score: c.challenge.targetScore };
    if (c.beat === true) return fmt(labels, labels.challengeBeaten, values);
    if (c.beat === false) return fmt(labels, labels.challengeMissed, values);
    return fmt(labels, labels.beatScoreOf, values);
  }
  return c.you ? fmt(labels, labels.yourPlace, { n: c.you.rank }) : null;
}
