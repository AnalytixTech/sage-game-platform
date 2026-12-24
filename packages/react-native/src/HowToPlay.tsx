import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { fmt, guideFor, GamePlugin, useLocalGame, useRuntimeDispatch, useSage } from '@sagegames/react-headless';
import { directionStyle, Body, Button, Chip, Heading, Surface, typeStyle } from './ui/primitives';
import { GameBoard, GameTable } from './ui/GameTable';

/**
 * How to play: short steps above a practice board the player can try moves on. The practice game
 * is local (no session, never ranked) and played against the computer on easy. Two-player games only.
 */
export function HowToPlay({ plugin, config, onDone }: { plugin: GamePlugin; config?: Record<string, unknown>; onDone: () => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const guide = guideFor(labels, plugin.rules.gameId, config);
  const [step, setStep] = useState(0);
  const practiceConfig = useMemo(() => ({ ...(config ?? {}), level: 'easy' }), [config]);
  const { runtime, snapshot } = useLocalGame(plugin.rules, `guide|${plugin.rules.gameId}`, practiceConfig);
  const dispatch = useRuntimeDispatch(runtime);
  if (!guide) return null;
  const last = step === guide.steps.length - 1;
  const current = guide.steps[step];
  return (
    <View testID="how-to-play" style={[{ gap: theme.spacing.md }, directionStyle(labels.direction)]}>
      <Surface style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Heading size={20}>{labels.howToPlay}</Heading>
          <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>
            {fmt(labels, labels.guideStepOf, { n: step + 1, total: guide.steps.length })}
          </Text>
        </View>
        <Body muted>{`${labels.guideGoal}: ${guide.goal}`}</Body>
        <View testID="guide-step" style={{ gap: 4 }}>
          <Heading size={16}>{current.title}</Heading>
          <Body>{current.text}</Body>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
          {guide.steps.map((s, i) => (
            <View key={s.title} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === step ? c.primary : c.border }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Button variant="ghost" compact label={labels.guideBack} disabled={step === 0} onPress={() => setStep((n) => Math.max(0, n - 1))} />
          {last ? (
            <Button compact icon="play" label={labels.guideDone} onPress={onDone} testID="guide-done" />
          ) : (
            <Button compact label={labels.guideNext} onPress={() => setStep((n) => n + 1)} testID="guide-next" />
          )}
        </View>
      </Surface>
      <View style={{ gap: theme.spacing.sm }}>
        <Chip label={labels.guidePracticeBoard} tone="neutral" />
        <GameTable gameId={plugin.rules.gameId}>
          <GameBoard plugin={plugin} state={snapshot.state} dispatch={dispatch} elapsedMs={snapshot.elapsedMs} paused={snapshot.paused} ended={snapshot.ended} />
        </GameTable>
      </View>
    </View>
  );
}
