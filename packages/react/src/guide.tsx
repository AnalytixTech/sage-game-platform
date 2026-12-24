import React, { useMemo, useState } from 'react';
import { fmt, guideFor, GamePlugin, useLocalGame, useRuntimeDispatch, useSage } from '@sagegames/react-headless';
import { Body, Button, Chip, Heading, Surface, row, stack, typeStyle } from './ui';
import { GameBoard, GameTable } from './table';

/**
 * How to play: short steps beside a practice board the player can try moves on. The practice game
 * is local (no session, never ranked) and played against the computer on easy. Two-player games only.
 */
export function HowToPlay({
  plugin,
  config,
  onDone,
}: {
  plugin: GamePlugin;
  /** The chosen settings, so the guide explains this rule set and the board matches it. */
  config?: Record<string, unknown>;
  onDone: () => void;
}) {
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
    <div data-testid="how-to-play" dir={labels.direction} style={stack(theme.spacing.md)}>
      <Surface style={stack(theme.spacing.sm)}>
        <div style={row(8, { justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' })}>
          <Heading size={20}>{labels.howToPlay}</Heading>
          <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }} aria-live="polite">
            {fmt(labels, labels.guideStepOf, { n: step + 1, total: guide.steps.length })}
          </span>
        </div>
        <Body muted>
          <strong>{labels.guideGoal}:</strong> {guide.goal}
        </Body>
        <div data-testid="guide-step" style={stack(4)}>
          <Heading size={16}>{current.title}</Heading>
          <Body>{current.text}</Body>
        </div>
        <div role="presentation" style={row(4, { justifyContent: 'center' })}>
          {guide.steps.map((s, i) => (
            <span key={s.title} aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: i === step ? c.primary : c.border }} />
          ))}
        </div>
        <div style={row(8, { justifyContent: 'space-between' })}>
          <Button variant="ghost" compact label={labels.guideBack} disabled={step === 0} onClick={() => setStep((n) => Math.max(0, n - 1))} />
          {last ? (
            <Button compact icon="play" label={labels.guideDone} onClick={onDone} testId="guide-done" />
          ) : (
            <Button compact label={labels.guideNext} onClick={() => setStep((n) => n + 1)} testId="guide-next" />
          )}
        </div>
      </Surface>
      <div style={stack(theme.spacing.sm)}>
        <Chip label={labels.guidePracticeBoard} tone="neutral" />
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
      </div>
    </div>
  );
}
