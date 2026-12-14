import type { ChallengeView, CompletionResult, SessionChallenge } from '@sagegames/types';
import { fmt, SageLabels } from './labels';

/**
 * Sharing a result. The SDK doesn't know your app's web address, so you build the link: it
 * should open your app on the challenge (start a session with `challengeId`).
 */
export interface ShareOptions {
  /** The link friends open to play the same game, e.g. `https://myapp.ng/play?challenge=${c.challengeId}`. */
  url: (challenge: ChallengeView) => string;
  /** The message sent with the link (default: labels.shareText). */
  text?: (info: { challenge: ChallengeView; result: CompletionResult; title: string }) => string;
}

export function shareMessage(labels: SageLabels, share: ShareOptions, challenge: ChallengeView, result: CompletionResult, title: string): { text: string; url: string } {
  const text = share.text ? share.text({ challenge, result, title }) : fmt(labels, labels.shareText, { score: result.score, game: title });
  return { text, url: share.url(challenge) };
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
