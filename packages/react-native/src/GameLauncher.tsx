import React, { ReactNode, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleProp, Text, View, ViewStyle } from 'react-native';
import { PlayableRuntime } from '@sagegames/core';
import { CompletionResult, SessionChallenge } from '@sagegames/types';
import {
  alpha,
  CrashGuard,
  CrashSafe,
  OnCrash,
  chosenOptions,
  introChoices,
  isSwitchOption,
  formatClock,
  gameAccent,
  GameOption,
  GamePlugin,
  hasGuide,
  mix,
  RenderOverride,
  reviewStat,
  useFeedback,
  useSlot,
  useSlotStyle,
  useGroundColor,
  useLauncher,
  UseLauncherOptions,
  useRuntimeSnapshot,
  useSage,
  useRuntimeDispatch,
  choiceName,
  optionName,
  challengeLine,
  canShare,
  shareMessage,
  ShareOptions,
  useSessionChallenge,
  createPlaybackTracker,
  PlaybackTrackerContext,
  useFinishHold,
  gameOutcome,
  outcomeTitle,
} from '@sagegames/react-headless';
import { PracticeToggle } from './ui/ProgressViews';
import { directionStyle,
  Body,
  Button,
  Card,
  Chip,
  CountUp,
  FadeSlide,
  gradientStyle,
  Heading,
  Icon,
  IconButton,
  Loading,
  Pop,
  Surface,
  typeStyle,
  useMotion,
} from './ui/primitives';
import { ResultView } from './ui/ResultView';
import { RenderReview, ReviewView } from './ui/ReviewView';
import { TileArt } from './ui/TileArt';
import { HowToPlay } from './HowToPlay';
import { CrashView } from './ui/CrashView';
import { GameBoard, GameTable } from './ui/GameTable';

export interface GameLauncherProps extends UseLauncherOptions {
  /** Called when the player taps Close (on the result or error screen). */
  onClose?: () => void;
  /** Show the chat/group leaderboard on the result screen (default true). */
  showLeaderboard?: boolean;
  /** Replace the top bar. */
  renderHeader?: (info: { title: string; score: number; elapsedMs: number; paused: boolean }) => ReactNode;
  /** Hide the top bar entirely. */
  hideChrome?: boolean;
  /** 3-2-1 before timed games (Quiz, Word Rush). Default true. */
  showCountdown?: boolean;
  /**
   * The player's choices on the intro card. Needs `getSession`: a pick calls it again with
   * `{ config }`, which your backend passes to the session API. By default players pick the level
   * of every game against the computer; true adds the game's other choices (rule set, board size),
   * false hides them all.
   */
  gameOptions?: boolean;
  /**
   * Show a Practice switch on the intro card. Needs `getSession`: switching it on calls it again
   * with `{ practice: true }`, and your backend creates the session with `ranked: false`.
   */
  practiceMode?: boolean;
  /**
   * "Challenge a friend" on the result screen. It shows by itself once the app's challenge link
   * address is set in the portal; pass this to change the message, or `url` to build the link yourself.
   */
  share?: ShareOptions;
  /** "How to play" on the intro card of the two-player games: steps above a practice board. Default true. */
  howToPlay?: boolean;
  /** Replace or wrap the intro card (receives the default element). */
  renderIntro?: RenderOverride<{ plugin: GamePlugin; play: () => void }>;
  /** Replace or wrap the result screen. */
  renderResult?: RenderOverride<{ result: CompletionResult; playAgain?: () => void; close?: () => void }>;
  /** Replace or wrap the "Checking your score…" screen. */
  renderSubmitting?: RenderOverride<{ attempt: number }>;
  /** Replace or wrap the error card. */
  renderError?: RenderOverride<{ message: string; retry?: () => void; close?: () => void }>;
  /**
   * Replace or wrap the review shown when a game ends (the finished board, a summary and
   * Continue). Turn the review off with `reviewBeforeResult={false}`.
   */
  renderReview?: RenderReview;
  /**
   * Called when the game stops working on screen, for your error reporting. The player sees a
   * plain message with Try again and Close, and your own screen around it keeps working.
   */
  onCrash?: OnCrash;
  style?: StyleProp<ViewStyle>;
}

/**
 * Plays one SageGames session: intro → game → verified result, with pause, quit, retries and
 * a chat/group leaderboard. Give it `getSession` (preferred, enables "Play again") or `session`.
 */
export function GameLauncher(props: GameLauncherProps) {
  const { labels } = useSage();
  return (
    <CrashSafe
      onCrash={props.onCrash}
      fallback={(retry) => <CrashView labels={labels} onRetry={retry} onClose={props.onClose} />}
      render={({ guard }) => <Launcher {...props} guard={guard} />}
    />
  );
}

function Launcher(props: GameLauncherProps & CrashGuard) {
  const { theme, labels } = useSage();
  const launcher = useLauncher(props);
  const { state, plugin } = launcher;
  const c = theme.colors;
  const [counting, setCounting] = useState(false);
  const [guiding, setGuiding] = useState(false);
  // When a game ends on a move that is still playing back, keep the board up until it has
  // played (plus a short pause), then show the review or the result.
  const tracker = useMemo(createPlaybackTracker, []);
  const hold = useFinishHold(state.phase, state.runtime, tracker, useMotion().reduced);
  const view = hold ? 'playing' : launcher.view;
  // Rich graphics: the screen around a game takes the colour of its ground.
  const ground = useGroundColor(view === 'playing' || view === 'review' ? plugin?.rules.gameId : undefined);

  // Pause when the app goes to the background (games that allow pausing).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') launcher.pause();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launcher.pause]);

  const timed = !!plugin && !plugin.rules.limits.allowPause;
  const challenge = useSessionChallenge(state.session, state.play?.challengeId, view === 'result');
  const play = () => (timed && props.showCountdown !== false ? setCounting(true) : launcher.begin());

  let body: ReactNode;
  switch (view) {
    case 'loading':
      body = <Loading label={labels.loading} />;
      break;
    case 'ready':
      if (counting) {
        body = (
          <GetReady
            onDone={() => {
              setCounting(false);
              launcher.begin();
            }}
          />
        );
      } else if (plugin && guiding) {
        body = <HowToPlay plugin={plugin} config={parsedConfig(plugin, state.play?.config)} onDone={() => setGuiding(false)} />;
      } else if (plugin) {
        const choices = introChoices(plugin, props.gameOptions, launcher.canPlayAgain);
        const intro = (
          <IntroCard
            plugin={plugin}
            timed={timed}
            onPlay={play}
            options={choices}
            chosen={choices ? chosenOptions(choices, parsedConfig(plugin, state.play?.config)) : undefined}
            onChoose={(key, value) => void launcher.choose({ [key]: value })}
            practice={props.practiceMode && launcher.canPlayAgain && !state.play?.challengeId ? { on: launcher.practice, set: (on) => void launcher.setPractice(on) } : undefined}
            challenge={challenge}
            onHowToPlay={props.howToPlay !== false && hasGuide(plugin.rules.gameId) ? () => setGuiding(true) : undefined}
          />
        );
        body = props.renderIntro ? props.renderIntro({ plugin, play }, intro) : intro;
      }
      break;
    case 'playing':
      body = state.runtime && plugin ? (
        <GameTable gameId={plugin.rules.gameId}>
          <PlayingView runtime={state.runtime} plugin={plugin} launcher={launcher} renderHeader={props.renderHeader} hideChrome={props.hideChrome} />
        </GameTable>
      ) : null;
      break;
    case 'review':
      body =
        state.runtime && plugin ? (
          <LauncherReview runtime={state.runtime} plugin={plugin} launcher={launcher} render={props.renderReview} />
        ) : null;
      break;
    case 'submitting': {
      const waiting = <Loading label={state.attempt > 1 ? labels.retrying : labels.submitting} />;
      body = props.renderSubmitting ? props.renderSubmitting({ attempt: state.attempt }, waiting) : waiting;
      break;
    }
    case 'result': {
      const finalState = state.runtime?.getSnapshot().state;
      const result = state.result && (
        <ResultView
          outcome={plugin ? gameOutcome(plugin.rules.gameId, finalState) : null}
          headline={plugin ? outcomeTitle(plugin.rules.gameId, finalState, labels) : null}
          result={state.result}
          title={plugin?.title ?? ''}
          gameId={plugin?.rules.gameId}
          session={state.session}
          showLeaderboard={props.showLeaderboard !== false && !state.play?.practice && !state.play?.challengeId}
          onPlayAgain={launcher.canPlayAgain ? launcher.playAgain : undefined}
          onClose={props.onClose}
          practice={!!state.play?.practice}
          challenge={challenge}
          onShare={
            canShare(props.share, state.play?.challengeLinks) && state.result?.status === 'verified' && !state.play?.practice
              ? async () => shareMessage(labels, props.share, await launcher.createChallenge(), state.result!, plugin?.title ?? '')
              : undefined
          }
        />
      );
      body =
        props.renderResult && state.result
          ? props.renderResult({ result: state.result, playAgain: launcher.canPlayAgain ? launcher.playAgain : undefined, close: props.onClose }, result)
          : result;
      break;
    }
    case 'error': {
      const card = (
        <Card style={{ gap: theme.spacing.md, alignItems: 'center' }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: mix(c.danger, c.surface, 0.8), alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="cross" size={22} color={c.danger} />
          </View>
          <Body center>{state.error?.message}</Body>
          {state.error?.retryable && <Button label={labels.tryAgain} onPress={launcher.retry} style={{ alignSelf: 'stretch' }} />}
          {props.onClose && <Button variant="ghost" label={labels.close} onPress={props.onClose} style={{ alignSelf: 'stretch' }} />}
        </Card>
      );
      body = props.renderError
        ? props.renderError({ message: state.error?.message ?? '', retry: state.error?.retryable ? launcher.retry : undefined, close: props.onClose }, card)
        : card;
      break;
    }
  }

  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: ground ?? c.background }, directionStyle(labels.direction), props.style]}
      contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: theme.spacing.xl * 2, gap: theme.spacing.lg }}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={view !== 'playing' || plugin?.input !== 'drag'}
    >
      <PlaybackTrackerContext.Provider value={tracker}>
        <FadeSlide trigger={`${view}${counting}`} from={view === 'result' || view === 'review' ? 'bottom' : 'none'}>
          {props.guard(body, view, plugin?.rules.gameId ?? null, launcher.pause)}
        </FadeSlide>
      </PlaybackTrackerContext.Provider>
    </ScrollView>
  );
}

/** The game's hero card: accent gradient, glyph, rules and a big Play button. */
/** The session's config as the rules read it, defaults filled in (the raw config if it doesn't parse). */
function parsedConfig(plugin: GamePlugin, config: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  try {
    return plugin.rules.parseConfig(config ?? {}) as Record<string, unknown>;
  } catch {
    return config;
  }
}

/** One option's choices as a row of toggles; picking another asks for a new session. */
function OptionPicker({ option, value, accent, onChoose }: { option: GameOption; value: string | number | boolean; accent: string; onChoose: (key: string, value: string | number | boolean) => void }) {
  const { theme, labels } = useSage();
  const name = optionName(labels, option);
  const c = theme.colors;
  if (isSwitchOption(option)) {
    // A rule switch: flipping it asks for a new session, so the rules are fixed once play starts.
    const on = value === true;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, flexShrink: 1 }]}>{name}</Text>
        <Pressable
          testID={`option-${option.key}`}
          accessibilityRole="switch"
          accessibilityLabel={name}
          accessibilityState={{ checked: on }}
          aria-checked={on}
          onPress={() => onChoose(option.key, !on)}
          hitSlop={4}
          style={{
            minHeight: 36,
            minWidth: 64,
            paddingHorizontal: 12,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radii.pill,
            borderWidth: 1.5,
            borderColor: on ? accent : c.border,
            backgroundColor: on ? alpha(accent, 0.16) : 'transparent',
          }}
        >
          <Text style={[typeStyle(theme, theme.typography.caption), { color: on ? c.text : c.textMuted, fontWeight: '700' }]}>{on ? labels.ruleOn : labels.ruleOff}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{name}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={name} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {option.choices.map((ch) => {
          const on = ch.value === value;
          return (
            <Pressable
              key={String(ch.value)}
              testID={`option-${option.key}-${ch.value}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${name}: ${choiceName(labels, option.key, ch)}`}
              onPress={() => !on && onChoose(option.key, ch.value)}
              hitSlop={4}
              style={{
                minHeight: 36,
                paddingHorizontal: 12,
                justifyContent: 'center',
                borderRadius: theme.radii.pill,
                borderWidth: 1.5,
                borderColor: on ? accent : c.border,
                backgroundColor: on ? alpha(accent, 0.16) : 'transparent',
              }}
            >
              <Text style={[typeStyle(theme, theme.typography.caption), { color: on ? c.text : c.textMuted, fontWeight: on ? '700' : '500' }]}>{choiceName(labels, option.key, ch)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The player's Animations switch: on or off, remembered for them. Shown on the intro card and pause screen. */
export function AnimationToggle({ accent }: { accent?: string }) {
  const { theme, labels, animations, setAnimations } = useSage();
  const motion = useMotion();
  const c = theme.colors;
  const on = animations ?? !motion.reduced;
  const color = accent ?? c.primary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{labels.animations}</Text>
      <Pressable
        testID="animations-toggle"
        accessibilityRole="switch"
        accessibilityLabel={labels.animations}
        accessibilityState={{ checked: on }}
        onPress={() => setAnimations(!on)}
        hitSlop={4}
        style={{
          minHeight: 36,
          minWidth: 64,
          paddingHorizontal: 12,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.pill,
          borderWidth: 1.5,
          borderColor: on ? color : c.border,
          backgroundColor: on ? alpha(color, 0.16) : 'transparent',
        }}
      >
        <Text style={[typeStyle(theme, theme.typography.caption), { color: on ? c.text : c.textMuted, fontWeight: '700' }]}>{on ? labels.animationsOn : labels.animationsOff}</Text>
      </Pressable>
    </View>
  );
}

function IntroCard({
  plugin,
  timed,
  onPlay,
  options,
  chosen,
  onChoose,
  practice,
  challenge,
  onHowToPlay,
}: {
  plugin: GamePlugin;
  timed: boolean;
  onPlay: () => void;
  options?: ReadonlyArray<GameOption>;
  chosen?: Record<string, string | number | boolean>;
  onChoose?: (key: string, value: string | number | boolean) => void;
  practice?: { on: boolean; set: (on: boolean) => void };
  challenge?: SessionChallenge | null;
  onHowToPlay?: () => void;
}) {
  const { theme, labels } = useSage();
  const Custom = useSlot('IntroCard');
  const slotStyle = useSlotStyle<StyleProp<ViewStyle>>('intro');
  if (Custom) return <Custom gameId={plugin.rules.gameId} title={plugin.title} instructions={plugin.instructions} timed={timed} onPlay={onPlay} />;
  const c = theme.colors;
  const accent = gameAccent(theme, plugin.rules.gameId);
  return (
    <Surface padded={false} style={[{ overflow: 'hidden' }, slotStyle]} elevation="lg">
      <View style={[{ height: 150, alignItems: 'center', justifyContent: 'center' }, gradientStyle([accent, mix(accent, c.surface, 0.55)])]}>
        <Text style={{ position: 'absolute', top: 14, left: 20, fontSize: 18, color: 'rgba(255,255,255,0.5)' }}>✦</Text>
        <Text style={{ position: 'absolute', bottom: 18, right: 26, fontSize: 26, color: 'rgba(255,255,255,0.35)' }}>✦</Text>
        <View style={{ width: 84, height: 84, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          <TileArt gameId={plugin.rules.gameId} size={54} />
        </View>
      </View>
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Heading size={26}>{plugin.title}</Heading>
        <Body muted>{plugin.instructions}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label={timed ? labels.timed : labels.pauseAnytime} color={accent} icon={<Icon name="clock" size={11} color={accent} />} />
          {practice?.on ? (
            <Chip label={labels.practiceChip} tone="neutral" />
          ) : (
            <Chip label={labels.verified} tone="success" icon={<Icon name="check" size={11} color={c.success} />} />
          )}
          {challenge && <Chip label={challenge.challenge.kind === 'daily' ? labels.dailyChallenge : challengeLine(labels, challenge) ?? labels.challengeFriend} color={accent} icon={<Icon name="trophy" size={11} />} />}
        </View>
        {/* A challenge sets its own options. */}
        {!challenge && options && chosen && onChoose && options.map((o) => <OptionPicker key={o.key} option={o} value={chosen[o.key]} accent={accent} onChoose={onChoose} />)}
        {practice && <PracticeToggle on={practice.on} accent={accent} onChange={practice.set} />}
        <AnimationToggle accent={accent} />
        <Button label={labels.play} icon="play" onPress={onPlay} style={{ marginTop: 4 }} />
        {onHowToPlay && <Button variant="ghost" label={labels.howToPlay} onPress={onHowToPlay} testID="how-to-play-open" />}
      </View>
    </Surface>
  );
}

/** 3 · 2 · 1 before a timed game starts. */
function GetReady({ onDone }: { onDone: () => void }) {
  const { theme, labels } = useSage();
  const Custom = useSlot('Countdown');
  const slotStyle = useSlotStyle<StyleProp<ViewStyle>>('countdown');
  const motion = useMotion();
  const tick = useFeedback();
  const [n, setN] = useState(3);
  useEffect(() => {
    if (motion.reduced) {
      onDone();
      return;
    }
    tick('tap');
    const id = setTimeout(() => (n > 1 ? setN(n - 1) : onDone()), 650);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  if (Custom) return <Custom value={n} kind="getReady" />;
  return (
    <View accessibilityRole="timer" style={[{ alignItems: 'center', justifyContent: 'center', paddingVertical: 80, gap: theme.spacing.md }, slotStyle]}>
      <Text style={[typeStyle(theme, theme.typography.heading), { color: theme.colors.textMuted }]}>{labels.getReady}</Text>
      <Pop trigger={n} peak={1.35}>
        <Text style={[typeStyle(theme, theme.typography.display), { color: theme.colors.primary, fontSize: 96, lineHeight: 104 }]}>{n}</Text>
      </Pop>
    </View>
  );
}

/** The finished board (read-only) with the score, a key stat and Continue. */
function LauncherReview({
  runtime,
  plugin,
  launcher,
  render,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  runtime: PlayableRuntime<any>;
  plugin: GamePlugin;
  launcher: ReturnType<typeof useLauncher>;
  render?: RenderReview;
}) {
  const { theme, labels } = useSage();
  const boardStyle = useSlotStyle<StyleProp<ViewStyle>>('gameBoard');
  const snap = useRuntimeSnapshot(runtime);
  const { state, review } = launcher;
  const board = (
    <View style={boardStyle}>
      <GameBoard plugin={plugin} state={snap.state} dispatch={() => undefined} elapsedMs={snap.elapsedMs} paused={false} ended />
    </View>
  );
  const status =
    state.phase === 'submitting' ? (state.attempt > 1 ? labels.retrying : labels.submitting) : state.phase === 'error' ? (state.error?.message ?? null) : null;
  return (
    <GameTable gameId={plugin.rules.gameId}>
      <ReviewView
        board={board}
        score={state.result?.score ?? snap.score}
        elapsedMs={snap.elapsedMs}
        reason={review.reason ?? 'completed'}
        game={{ gameId: plugin.rules.gameId, state: snap.state }}
        stat={reviewStat(plugin.rules.gameId, snap.state, labels)}
        status={status}
        statusTone={state.phase === 'error' ? 'danger' : 'muted'}
        verifying={review.verifying}
        onContinue={review.continue}
        render={render}
      />
    </GameTable>
  );
}

function PlayingView({
  runtime,
  plugin,
  launcher,
  renderHeader,
  hideChrome,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  runtime: PlayableRuntime<any>;
  plugin: GamePlugin;
  launcher: ReturnType<typeof useLauncher>;
  renderHeader?: GameLauncherProps['renderHeader'];
  hideChrome?: boolean;
}) {
  const { theme, labels } = useSage();
  const headerStyle = useSlotStyle<StyleProp<ViewStyle>>('header');
  const boardStyle = useSlotStyle<StyleProp<ViewStyle>>('gameBoard');
  const snap = useRuntimeSnapshot(runtime);
  const dispatch = useRuntimeDispatch(runtime);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const c = theme.colors;
  const canPause = plugin.rules.limits.allowPause;
  const accent = gameAccent(theme, plugin.rules.gameId);

  const header = renderHeader ? (
    renderHeader({ title: plugin.title, score: snap.score, elapsedMs: snap.elapsedMs, paused: snap.paused })
  ) : hideChrome ? null : (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }, headerStyle]}>
      <View style={[{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, gradientStyle([accent, mix(accent, c.surface, 0.4)])]}>
        <TileArt gameId={plugin.rules.gameId} size={26} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[typeStyle(theme, theme.typography.heading), { color: c.text, fontSize: 17 }]}>
          {plugin.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{labels.score}</Text>
          <CountUp value={snap.score} duration={400} style={[typeStyle(theme, theme.typography.caption), { color: c.text, fontVariant: ['tabular-nums'] }]} />
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, fontVariant: ['tabular-nums'] }]}>· {formatClock(snap.elapsedMs)}</Text>
        </View>
      </View>
      {canPause && (
        <IconButton icon={snap.paused ? 'play' : 'pause'} label={snap.paused ? labels.resume : labels.pause} onPress={snap.paused ? launcher.resume : launcher.pause} />
      )}
      <IconButton icon="close" label={labels.quit} onPress={() => setConfirmQuit(true)} />
    </View>
  );

  return (
    <View style={{ gap: theme.spacing.lg }}>
      {header}

      <View style={[{ zIndex: 0 }, boardStyle]}>
        <GameBoard
          plugin={plugin}
          state={snap.state}
          dispatch={dispatch}
          elapsedMs={snap.elapsedMs}
          paused={snap.paused}
          ended={snap.ended}
        />
        {(snap.paused || confirmQuit) && (
          <View
            testID="sage-cover"
            style={{
              position: 'absolute',
              zIndex: 1,
              top: -theme.spacing.sm,
              left: -theme.spacing.sm,
              right: -theme.spacing.sm,
              bottom: -theme.spacing.sm,
              backgroundColor: c.overlay,
              borderRadius: theme.radii.lg,
              alignItems: 'center',
              justifyContent: 'flex-start',
              paddingTop: 60,
            }}
          >
            <FadeSlide from="bottom">
              <Surface tone="raised" elevation="lg" style={{ gap: theme.spacing.md, minWidth: 260, alignItems: 'stretch' }}>
                {confirmQuit ? (
                  <>
                    <Heading>{labels.quit}?</Heading>
                    <Body muted>{labels.quitConfirm}</Body>
                    <Button variant="danger" label={labels.quit} onPress={launcher.quit} />
                    <Button variant="ghost" label={labels.resume} onPress={() => setConfirmQuit(false)} />
                  </>
                ) : (
                  <>
                    <View style={{ alignItems: 'center', gap: 6 }}>
                      <Icon name="pause" size={28} color={c.textMuted} />
                      <Heading>{labels.paused}</Heading>
                    </View>
                    <Button label={labels.resume} icon="play" onPress={launcher.resume} />
                    <AnimationToggle />
                  </>
                )}
              </Surface>
            </FadeSlide>
          </View>
        )}
      </View>
    </View>
  );
}
