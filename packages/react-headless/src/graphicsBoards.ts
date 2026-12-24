/** What each game's view hands to a rich board (GameDesign.Board). The same on the web and in React Native. */
import type { AyoState } from '@sagegames/game-ayo';
import type { DraughtsState } from '@sagegames/game-draughts';
import type { WhotState } from '@sagegames/game-whot';
import type { AyoBoardModel } from './ayo';
import type { DraughtsBoardModel } from './draughts';
import type { GraphicsAnimation, ResolvedLook } from './graphics';
import type { SageLabels } from './labels';
import type { MotionSettings } from './motion';
import type { PlaybackView } from './playback';
import type { SageTheme } from './theme';
import type { WhotTableModel } from './whot';

export interface RichBoardProps<TState, TModel> {
  /** The state to draw (a playback frame while a move is replayed). */
  state: TState;
  /** What can be tapped, and what tapping does. */
  model: TModel;
  playback: PlaybackView<TState>;
  look: ResolvedLook;
  animation: GraphicsAnimation;
  motion: MotionSettings;
  theme: SageTheme;
  labels: SageLabels;
  /** Room for the board, in pixels (0 until it has been measured). */
  width: number;
  height: number;
  /** The stats are beside the board, on a wide, short screen. */
  wide: boolean;
  /** No moves now: paused, over, or a move is being replayed. */
  disabled: boolean;
}

export type AyoBoardProps = RichBoardProps<AyoState, AyoBoardModel>;
export type DraughtsBoardProps = RichBoardProps<DraughtsState, DraughtsBoardModel>;
export interface WhotBoardProps extends RichBoardProps<WhotState, WhotTableModel> {
  /** "Go to market", or how many cards must be picked. */
  marketLabel: string;
}
