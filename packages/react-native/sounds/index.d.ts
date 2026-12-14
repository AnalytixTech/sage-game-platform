import type { FeedbackKind, GameSound } from '@sagegames/react-headless';

/** Asset ids for each moment, as React Native's bundler gives them (pass to your audio player). */
export declare const SAGE_SOUND_PACK: Readonly<Record<FeedbackKind | GameSound, number>>;
