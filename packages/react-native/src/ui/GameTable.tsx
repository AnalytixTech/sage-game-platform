import React, { ReactNode } from 'react';
import { View } from 'react-native';
import { GamePlugin, GameViewProps, Graphics, LookProvider, useGraphics, useSage } from '@sagegames/react-headless';
import { BoardDirection } from './primitives';

type BoardProps = Omit<GameViewProps<unknown>, 'theme' | 'labels'> & { plugin: GamePlugin; labels?: GameViewProps<unknown>['labels'] };

/**
 * A game's own view, in the theme and direction of the screen it is on.
 *
 * On a phone, the z-indexes of pieces reach past a plain View, and Android's elevation past its
 * siblings, so pieces could cover a popup over the board and take its taps. With a zIndex of its
 * own the board keeps both to itself.
 */
export function GameBoard({ plugin, labels, ...view }: BoardProps) {
  const sage = useSage();
  const Game = plugin.View;
  return (
    <BoardDirection>
      <View collapsable={false} style={{ zIndex: 0, alignSelf: 'stretch' }}>
        <Game {...view} theme={sage.theme} labels={labels ?? sage.labels} />
      </View>
    </BoardDirection>
  );
}

/** Puts everything about a game on its rich ground, in its look's colours. Without rich graphics it adds nothing. */
export function GameTable({ gameId, children }: { gameId: string; children: ReactNode }) {
  const graphics = useGraphics(gameId);
  if (!graphics) return <>{children}</>;
  return (
    <LookProvider graphics={graphics}>
      <OnGround graphics={graphics}>{children}</OnGround>
    </LookProvider>
  );
}

function OnGround({ graphics, children }: { graphics: Graphics; children: ReactNode }) {
  const { theme } = useSage();
  const { look, art } = graphics;
  if (look.show.ground === false) return <>{children}</>;
  // Reaches into the screen's padding, so the board keeps its full width.
  const reach = -Math.round(theme.spacing.lg * 0.75);
  return (
    <View testID="game-table">
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', top: reach, left: reach, right: reach, bottom: reach, overflow: 'hidden', borderRadius: theme.radii.lg * Math.min(1.5, look.corners) }}
      >
        <art.Ground look={look} />
      </View>
      {children}
    </View>
  );
}
