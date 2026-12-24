import React from 'react';
import { View } from 'react-native';
import { GamePlugin, useLocalGame, useSage, useRuntimeDispatch } from '@sagegames/react-headless';
import { GameBoard, GameTable } from './ui/GameTable';

/**
 * Renders a game locally with no session (demos, tutorials, design work).
 * Scores are not submitted or verified.
 */
export function GamePreview({ plugin, seed = 'preview', config }: { plugin: GamePlugin; seed?: string; config?: Record<string, unknown> }) {
  const { theme, labels } = useSage();
  const { runtime, snapshot } = useLocalGame(plugin.rules, seed, config);
  const dispatch = useRuntimeDispatch(runtime);
  return (
    <View style={{ padding: theme.spacing.lg, backgroundColor: theme.colors.background }}>
      <GameTable gameId={plugin.rules.gameId}>
        <GameBoard
          plugin={plugin}
          state={snapshot.state}
          dispatch={dispatch}
          elapsedMs={snapshot.elapsedMs}
          paused={snapshot.paused}
          ended={snapshot.ended}
        />
      </GameTable>
    </View>
  );
}
