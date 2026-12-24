import type { DesignColor, GameLookNames } from '@sagegames/react-headless';

/** One game's design: its colours and parts, under the names an app can change them by. */
export interface Design<G extends keyof GameLookNames> {
  gameId: string;
  key: G;
  colors: Record<GameLookNames[G]['colors'], DesignColor>;
  accents: readonly GameLookNames[G]['colors'][];
  boards: readonly GameLookNames[G]['colors'][];
  show: Record<GameLookNames[G]['show'], boolean>;
}
