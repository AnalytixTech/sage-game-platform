import type { SageLabels } from '../labels';

/** A translation of the labels into one language. */
export interface LanguagePack {
  /** BCP 47 code, e.g. 'yo' or 'pcm'. */
  locale: string;
  /** The language's name in itself, for a language picker. */
  name: string;
  /** The language's name in English. */
  englishName: string;
  direction: 'ltr' | 'rtl';
  /**
   * Whether a native speaker has checked the pack. Packs that are not reviewed stay hidden:
   * `availableLanguages()` leaves them out and `labelsFor()` only returns them with `preview`.
   */
  reviewed: boolean;
  /** Who checked it and when, once reviewed. */
  reviewedBy?: string;
  /** The translated labels; anything missing falls back to English. */
  labels: Partial<Record<keyof SageLabels, unknown>>;
}

/**
 * The labels every pack translates first: what a player reads while launching, playing and
 * finishing a game. The rest (screen reader text, keyboard hints) falls back to English until a
 * reviewer adds it.
 */
export const CORE_LABEL_KEYS = [
  'loading',
  'play',
  'playAgain',
  'pause',
  'resume',
  'paused',
  'quit',
  'quitConfirm',
  'submitting',
  'retrying',
  'tryAgain',
  'close',
  'score',
  'time',
  'yourScore',
  'rank',
  'leaderboard',
  'verified',
  'notRanked',
  'rejected',
  'you',
  'noScoresYet',
  'getReady',
  'timed',
  'pauseAnytime',
  'newBest',
  'catalogAll',
  'catalogAfrican',
  'catalogCards',
  'catalogWord',
  'catalogPuzzle',
  'catalogQuiz',
  'practice',
  'practiceChip',
  'levelN',
  'levelUp',
  'personalBest',
  'dailyChallenge',
  'challengeFriend',
  'shareText',
  'continue',
  'computer',
  'yourTurn',
  'pickPiece',
  'pickLanding',
  'mustCapture',
  'crowned',
  'seeds',
  'pieces',
  'cards',
  'moves',
  'hint',
  'mistakes',
  'whotMarket',
  'whotGoToMarket',
  'whotYourTurn',
  'playFriend',
  'turnYours',
  'turnTheirs',
  'turnYouWon',
  'turnYouLost',
  'turnDraw',
  'resign',
  'rematch',
  'opponent',
  'winner',
  'standings',
  'youWon',
  'howToPlay',
  'guideNext',
  'guideBack',
  'guideDone',
  'animations',
  'animationsOn',
  'animationsOff',
] as const satisfies ReadonlyArray<keyof SageLabels>;
