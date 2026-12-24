import React, { CSSProperties, ReactNode, useEffect, useMemo, useState } from 'react';
import { CompletionResult, Game, GameCategory, SessionChallenge, SessionCredentials, UnrankedReason } from '@sagegames/types';
import { PlayableRuntime } from '@sagegames/core';
import {
  alpha,
  boardNote,
  boardRows,
  BoardSource,
  periodLabel,
  useBoard,
  CrashGuard,
  CrashSafe,
  OnCrash,
  catalogGroupLabel,
  CatalogGroup,
  chosenOptions,
  introChoices,
  isSwitchOption,
  formatClock,
  formatDuration,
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
  unrankedReasonOf,
  useCatalogFilter,
  useGames,
  useGroundColor,
  useLauncher,
  UseLauncherOptions,
  useLocalGame,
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
  GameOutcome,
  outcomeTitle,
} from '@sagegames/react-headless';
import { ChallengeCard, PracticeToggle, ProgressCard, ShareButton } from './progress';
import {
  Avatar,
  Body,
  Button,
  Card,
  Chip,
  GameArt,
  Confetti,
  CountUp,
  FadeSlide,
  font,
  gradientCss,
  Heading,
  Icon,
  IconButton,
  Loading,
  Pop,
  row,
  SageStyles,
  shadowCss,
  stack,
  Surface,
  typeStyle,
  useMotion,
} from './ui';
import { RenderReview, ReviewView } from './review';
import { HowToPlay } from './guide';
import { CrashView } from './crash';
import { GameBoard, GameTable } from './table';

export interface GameLauncherProps extends UseLauncherOptions {
  onClose?: () => void;
  /** Show the chat/group leaderboard on the result screen (default true). */
  showLeaderboard?: boolean;
  renderHeader?: (info: { title: string; score: number; elapsedMs: number; paused: boolean }) => ReactNode;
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
  /** "How to play" on the intro card of the two-player games: steps beside a practice board. Default true. */
  howToPlay?: boolean;
  /** Replace or wrap the intro card (receives the default element). */
  renderIntro?: RenderOverride<{ plugin: GamePlugin; play: () => void }>;
  /** Replace or wrap the result screen. */
  renderResult?: RenderOverride<{ result: CompletionResult; playAgain?: () => void; close?: () => void }>;
  /** Replace or wrap the "Checking your score..." screen. */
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
  className?: string;
  style?: CSSProperties;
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

  // Pause when the tab is hidden (games that allow pausing).
  useEffect(() => {
    const onVisibility = () => document.visibilityState === 'hidden' && launcher.pause();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launcher.pause]);

  const timed = !!plugin && !plugin.rules.limits.allowPause;
  const challenge = useSessionChallenge(state.session, state.play?.challengeId, view === 'result');
  const play = () => (timed && props.showCountdown !== false ? setCounting(true) : launcher.begin());

  let body: ReactNode = null;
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
      body = state.runtime && plugin && (
        <GameTable gameId={plugin.rules.gameId}>
          <PlayingView runtime={state.runtime} plugin={plugin} launcher={launcher} renderHeader={props.renderHeader} hideChrome={props.hideChrome} />
        </GameTable>
      );
      break;
    case 'review':
      body = state.runtime && plugin && <LauncherReview runtime={state.runtime} plugin={plugin} launcher={launcher} render={props.renderReview} />;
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
        <Card style={stack(theme.spacing.md, { alignItems: 'stretch', textAlign: 'center' })}>
          <div style={{ alignSelf: 'center', width: 52, height: 52, borderRadius: 26, background: mix(c.danger, c.surface, 0.8), display: 'grid', placeItems: 'center' }}>
            <Icon name="cross" size={22} color={c.danger} />
          </div>
          <Body center>{state.error?.message}</Body>
          {state.error?.retryable && <Button label={labels.tryAgain} onClick={launcher.retry} />}
          {props.onClose && <Button variant="ghost" label={labels.close} onClick={props.onClose} />}
        </Card>
      );
      body = props.renderError
        ? props.renderError({ message: state.error?.message ?? '', retry: state.error?.retryable ? launcher.retry : undefined, close: props.onClose }, card)
        : card;
      break;
    }
  }

  return (
    <div
      className={`sg-root ${props.className ?? ''}`}
      dir={labels.direction}
      lang={labels.locale}
      style={{ background: ground ?? c.background, padding: theme.spacing.lg, color: c.text, ...stack(theme.spacing.lg), ...props.style }}
    >
      <SageStyles />
      <PlaybackTrackerContext.Provider value={tracker}>
        <FadeSlide trigger={`${view}${counting}`} from={view === 'result' || view === 'review' ? 'bottom' : 'none'}>
          {props.guard(body, view, plugin?.rules.gameId ?? null, launcher.pause)}
        </FadeSlide>
      </PlaybackTrackerContext.Provider>
    </div>
  );
}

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
      <div style={row(10, { alignItems: 'center', justifyContent: 'space-between' })}>
        <span id={`sg-opt-${option.key}`} style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
          {name}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`sg-opt-${option.key}`}
          data-testid={`option-${option.key}`}
          onClick={() => onChoose(option.key, !on)}
          style={{
            ...typeStyle(theme, theme.typography.caption),
            flexShrink: 0,
            minHeight: 36,
            minWidth: 64,
            padding: '6px 12px',
            borderRadius: theme.radii.pill,
            border: `1.5px solid ${on ? accent : c.border}`,
            background: on ? alpha(accent, 0.16) : 'transparent',
            color: on ? c.text : c.textMuted,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {on ? labels.ruleOn : labels.ruleOff}
        </button>
      </div>
    );
  }
  return (
    <div style={stack(6)}>
      <span id={`sg-opt-${option.key}`} style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
        {name}
      </span>
      <div role="radiogroup" aria-labelledby={`sg-opt-${option.key}`} style={row(6, { flexWrap: 'wrap' })}>
        {option.choices.map((ch) => {
          const on = ch.value === value;
          return (
            <button
              key={String(ch.value)}
              type="button"
              role="radio"
              aria-checked={on}
              data-testid={`option-${option.key}-${ch.value}`}
              onClick={() => !on && onChoose(option.key, ch.value)}
              style={{
                ...typeStyle(theme, theme.typography.caption),
                minHeight: 36,
                padding: '6px 12px',
                borderRadius: theme.radii.pill,
                border: `1.5px solid ${on ? accent : c.border}`,
                background: on ? alpha(accent, 0.16) : 'transparent',
                color: on ? c.text : c.textMuted,
                fontWeight: on ? 700 : 500,
                cursor: on ? 'default' : 'pointer',
              }}
            >
              {choiceName(labels, option.key, ch)}
            </button>
          );
        })}
      </div>
    </div>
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
    <div style={row(10, { alignItems: 'center', justifyContent: 'space-between' })}>
      <span id="sg-animations" style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
        {labels.animations}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="sg-animations"
        data-testid="animations-toggle"
        onClick={() => setAnimations(!on)}
        style={{
          ...typeStyle(theme, theme.typography.caption),
          minHeight: 36,
          minWidth: 64,
          padding: '6px 12px',
          borderRadius: theme.radii.pill,
          border: `1.5px solid ${on ? color : c.border}`,
          background: on ? alpha(color, 0.16) : 'transparent',
          color: on ? c.text : c.textMuted,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {on ? labels.animationsOn : labels.animationsOff}
      </button>
    </div>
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
  const slotStyle = useSlotStyle<CSSProperties>('intro');
  if (Custom) return <Custom gameId={plugin.rules.gameId} title={plugin.title} instructions={plugin.instructions} timed={timed} onPlay={onPlay} />;
  const c = theme.colors;
  const accent = gameAccent(theme, plugin.rules.gameId);
  return (
    <Surface padded={false} elevation="lg" style={{ overflow: 'hidden', ...slotStyle }}>
      <div style={{ position: 'relative', height: 150, display: 'grid', placeItems: 'center', background: gradientCss([accent, mix(accent, c.surface, 0.55)]) }}>
        <span aria-hidden style={{ position: 'absolute', top: 14, left: 20, fontSize: 18, color: 'rgba(255,255,255,.5)' }}>✦</span>
        <span aria-hidden style={{ position: 'absolute', bottom: 18, right: 26, fontSize: 26, color: 'rgba(255,255,255,.35)' }}>✦</span>
        <div style={{ width: 84, height: 84, borderRadius: 26, background: 'rgba(255,255,255,.18)', display: 'grid', placeItems: 'center', fontSize: 46 }}><GameArt gameId={plugin.rules.gameId} size={54} /></div>
      </div>
      <div style={stack(theme.spacing.md, { padding: theme.spacing.lg })}>
        <Heading size={26}>{plugin.title}</Heading>
        <Body muted>{plugin.instructions}</Body>
        <div style={row(8, { flexWrap: 'wrap' })}>
          <Chip label={timed ? labels.timed : labels.pauseAnytime} color={accent} icon={<Icon name="clock" size={12} color={accent} />} />
          {practice?.on ? (
            <Chip label={labels.practiceChip} tone="neutral" />
          ) : (
            <Chip label={labels.verified} tone="success" icon={<Icon name="check" size={12} color={c.success} />} />
          )}
          {challenge && <Chip label={challenge.challenge.kind === 'daily' ? labels.dailyChallenge : challengeLine(labels, challenge) ?? labels.challengeFriend} color={accent} icon={<Icon name="trophy" size={12} />} />}
        </div>
        {/* A challenge sets its own options. */}
        {!challenge && options && chosen && onChoose && options.map((o) => <OptionPicker key={o.key} option={o} value={chosen[o.key]} accent={accent} onChoose={onChoose} />)}
        {practice && <PracticeToggle on={practice.on} accent={accent} onChange={practice.set} />}
        <AnimationToggle accent={accent} />
        <Button label={labels.play} icon="play" onClick={onPlay} style={{ marginTop: 4 }} />
        {onHowToPlay && <Button variant="ghost" label={labels.howToPlay} onClick={onHowToPlay} testId="how-to-play-open" />}
      </div>
    </Surface>
  );
}

function GetReady({ onDone }: { onDone: () => void }) {
  const { theme, labels } = useSage();
  const Custom = useSlot('Countdown');
  const slotStyle = useSlotStyle<CSSProperties>('countdown');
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
    <div role="timer" style={stack(theme.spacing.md, { alignItems: 'center', justifyContent: 'center', padding: '80px 0', ...slotStyle })}>
      <div style={{ color: theme.colors.textMuted, ...typeStyle(theme, theme.typography.heading) }}>{labels.getReady}</div>
      <Pop trigger={n}>
        <div style={{ color: theme.colors.primary, ...typeStyle(theme, theme.typography.display), fontSize: 96, lineHeight: 1 }}>{n}</div>
      </Pop>
    </div>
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
  const boardStyle = useSlotStyle<CSSProperties>('gameBoard');
  const snap = useRuntimeSnapshot(runtime);
  const { state, review } = launcher;
  const board = (
    <div style={boardStyle}>
      <GameBoard plugin={plugin} state={snap.state} dispatch={() => undefined} elapsedMs={snap.elapsedMs} paused={false} ended />
    </div>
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
  const headerStyle = useSlotStyle<CSSProperties>('header');
  const boardStyle = useSlotStyle<CSSProperties>('gameBoard');
  const snap = useRuntimeSnapshot(runtime);
  const dispatch = useRuntimeDispatch(runtime);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const c = theme.colors;
  const canPause = plugin.rules.limits.allowPause;
  const accent = gameAccent(theme, plugin.rules.gameId);

  const header = renderHeader ? (
    renderHeader({ title: plugin.title, score: snap.score, elapsedMs: snap.elapsedMs, paused: snap.paused })
  ) : hideChrome ? null : (
    <div style={row(theme.spacing.sm, { alignItems: 'center', ...headerStyle })}>
      <div style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 20, background: gradientCss([accent, mix(accent, c.surface, 0.4)]) }}><GameArt gameId={plugin.rules.gameId} size={26} /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: c.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...typeStyle(theme, theme.typography.heading), fontSize: 17 }}>{plugin.title}</div>
        <div style={{ ...row(6, { alignItems: 'center' }), color: c.textMuted, ...typeStyle(theme, theme.typography.caption) }}>
          {labels.score} <CountUp value={snap.score} duration={400} style={{ color: c.text }} /> · <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatClock(snap.elapsedMs)}</span>
        </div>
      </div>
      {canPause && <IconButton icon={snap.paused ? 'play' : 'pause'} label={snap.paused ? labels.resume : labels.pause} onClick={snap.paused ? launcher.resume : launcher.pause} />}
      <IconButton icon="close" label={labels.quit} onClick={() => setConfirmQuit(true)} />
    </div>
  );

  return (
    <div style={stack(theme.spacing.lg)}>
      {header}
      {/* Pieces stack with z-indexes of their own (cards, pawns); while the cover is up they stay under it, and it stays off the host's page. */}
      <div style={{ position: 'relative', isolation: snap.paused || confirmQuit ? 'isolate' : undefined, ...boardStyle }}>
        <GameBoard
          plugin={plugin}
          state={snap.state}
          dispatch={dispatch}
          elapsedMs={snap.elapsedMs}
          paused={snap.paused}
          ended={snap.ended}
        />
        {(snap.paused || confirmQuit) && (
          <div
            data-testid="sage-cover"
            style={{
              position: 'absolute',
              inset: -theme.spacing.sm,
              background: c.overlay,
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              borderRadius: theme.radii.lg,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              paddingTop: 60,
              zIndex: 900,
            }}
          >
            <FadeSlide>
              <Surface tone="raised" elevation="lg" style={stack(theme.spacing.md, { minWidth: 260 })}>
                {confirmQuit ? (
                  <>
                    <Heading>{labels.quit}?</Heading>
                    <Body muted>{labels.quitConfirm}</Body>
                    <Button variant="danger" label={labels.quit} onClick={launcher.quit} />
                    <Button variant="ghost" label={labels.resume} onClick={() => setConfirmQuit(false)} />
                  </>
                ) : (
                  <>
                    <div style={stack(6, { alignItems: 'center' })}>
                      <Icon name="pause" size={28} color={c.textMuted} />
                      <Heading>{labels.paused}</Heading>
                    </div>
                    <Button label={labels.resume} icon="play" onClick={launcher.resume} />
                    <AnimationToggle />
                  </>
                )}
              </Surface>
            </FadeSlide>
          </div>
        )}
      </div>
    </div>
  );
}

const MEDAL = ['medal1', 'medal2', 'medal3'] as const;

/**
 * A leaderboard: a player's session's (`session`), or one your backend fetched, for showing outside
 * a game (`board`, or `loadBoard` for tabs by period).
 */
export function LeaderboardList({
  highlightRank,
  unrankedReason,
  ...source
}: BoardSource & {
  /** Only used with older servers: newer ones say which row is the player's. */
  highlightRank?: number | null;
  /** Why this player's result isn't on the board (`result.unrankedReason`), so the board can say so. */
  unrankedReason?: UnrankedReason | null;
}) {
  const { theme, labels } = useSage();
  const { board, error, loading, reload, periods, period, setPeriod } = useBoard(source);
  const CustomRow = useSlot('LeaderboardRow');
  const rowStyle = useSlotStyle<CSSProperties>('leaderboardRow');
  const c = theme.colors;
  const withTabs = (body: ReactNode) =>
    periods.length < 2 ? (
      <>{body}</>
    ) : (
      <div style={stack(theme.spacing.sm)}>
        <div role="group" aria-label={labels.boardPeriod} style={row(4, { padding: 4, borderRadius: theme.radii.pill, background: c.surfaceAlt, border: `1px solid ${c.border}`, alignSelf: 'flex-start', maxWidth: '100%' })}>
          {periods.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={p === period}
              onClick={() => setPeriod(p)}
              style={{ border: 'none', cursor: 'pointer', borderRadius: theme.radii.pill, padding: '9px 14px', whiteSpace: 'nowrap', background: p === period ? c.primary : 'transparent', color: p === period ? c.onPrimary : c.textMuted, ...typeStyle(theme, theme.typography.caption), letterSpacing: 0, ...font(theme, 'bold') }}
            >
              {periodLabel(labels, p)}
            </button>
          ))}
        </div>
        {body}
      </div>
    );
  if (!board) {
    if (!error || loading) return withTabs(<Body muted>{labels.loading}</Body>);
    return withTabs(
      <div role="alert" data-testid="sage-board-error" style={stack(theme.spacing.sm)}>
        <Body muted>{labels.boardFailed}</Body>
        <Button variant="ghost" label={labels.tryAgain} onClick={reload} />
      </div>
    );
  }
  const note = boardNote(labels, board, unrankedReason);
  if (board.entries.length === 0) return withTabs(<Body muted>{note}</Body>);
  const rows = boardRows(labels, board, highlightRank);
  // Initials only stand in for missing pictures: a board where nobody has one stays plain.
  const pictures = rows.some((r) => r.avatarUrl);
  return withTabs(
    <div style={stack(theme.spacing.sm)}>
    {board.casual && <div><Chip label={labels.casualBoard} /></div>}
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, ...stack(4) }}>
      {rows.map((e, k) => {
        const me = e.isYou;
        const gap = e.apart ? { borderTop: `1px solid ${c.border}`, marginTop: 4, paddingTop: 8 } : undefined;
        if (CustomRow) {
          return (
            <li key={e.key} data-testid={me ? 'sage-board-you' : undefined} style={gap}>
              <CustomRow rank={e.rank} name={e.name} score={e.score} avatarUrl={e.avatarUrl} isYou={me} index={k} />
            </li>
          );
        }
        return (
          <li key={e.key} data-testid={me ? 'sage-board-you' : undefined} style={gap}>
            <FadeSlide from="right" delay={Math.min(k, 8) * 50}>
              <div
                style={row(10, {
                  alignItems: 'center',
                  padding: '9px 10px',
                  borderRadius: theme.radii.md,
                  background: me ? alpha(c.primary, 0.2) : 'transparent',
                  border: `1px solid ${me ? alpha(c.primary, 0.5) : 'transparent'}`,
                  ...rowStyle,
                })}
              >
                <span style={{ width: 30, display: 'grid', placeItems: 'center', color: c.textMuted, ...font(theme, 'bold') }}>
                  {e.rank <= 3 ? <Icon name={MEDAL[e.rank - 1]} size={20} /> : e.rank}
                </span>
                {pictures && <Avatar name={e.name} url={e.avatarUrl} size={28} />}
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: c.text, fontSize: 15, ...font(theme, me ? 'bold' : 'regular') }}>{e.name}</span>
                <span style={{ color: c.text, fontSize: 15, fontVariantNumeric: 'tabular-nums', ...font(theme, 'bold') }}>{e.score}</span>
              </div>
            </FadeSlide>
          </li>
        );
      })}
    </ol>
    {note && <Body muted>{note}</Body>}
    </div>
  );
}

export function ResultView({
  result,
  title,
  gameId,
  session,
  showLeaderboard,
  onPlayAgain,
  onClose,
  practice,
  challenge,
  onShare,
  outcome = null,
  headline,
}: {
  result: CompletionResult;
  title: string;
  gameId?: string;
  session: SessionCredentials | null;
  showLeaderboard: boolean;
  onPlayAgain?: () => void;
  onClose?: () => void;
  /** A practice game: says so in place of the ranked status. */
  practice?: boolean;
  /** The challenge this game played, when it was one. */
  challenge?: SessionChallenge | null;
  /** Makes the share text and link for "Challenge a friend". */
  onShare?: () => Promise<{ text: string; url: string }>;
  /** Won, lost or drawn: only a win gets confetti. */
  outcome?: GameOutcome | null;
  /** Says how the game went ("You won!", "Computer won"). */
  headline?: string | null;
}) {
  const { theme, labels } = useSage();
  const feedback = useFeedback();
  const CustomHero = useSlot('ResultHero');
  const heroStyle = useSlotStyle<CSSProperties>('resultHero');
  const c = theme.colors;
  const status = result.status === 'rejected' ? labels.rejected : practice ? labels.practiceChip : result.valid ? labels.verified : labels.notRanked;
  const unrankedReason = unrankedReasonOf(result, { practice, challenge: !!challenge });
  // An unranked result can still carry the player's rank from an earlier game: not this score's.
  const rank = unrankedReason ? null : (result.rank ?? null);
  const top = result.valid && rank === 1;
  const [fire, setFire] = useState(0);
  useEffect(() => {
    // Confetti is for winning only; a loss gets no fanfare either, unless it topped the board.
    const won = outcome === 'win' && result.status !== 'rejected';
    if (!won && !(result.valid && (top || !outcome))) return;
    const id = setTimeout(() => {
      if (won) setFire(1);
      feedback(top ? 'celebrate' : 'success');
    }, 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div style={stack(theme.spacing.lg)}>
      {CustomHero ? (
        <CustomHero gameId={gameId} title={title} score={result.score} rank={rank} durationMs={result.durationMs} valid={result.valid} outcome={outcome} />
      ) : (
      <Surface gradient="hero" elevation="lg" style={stack(theme.spacing.sm, { position: 'relative', alignItems: 'center', textAlign: 'center', overflow: 'hidden', padding: `${theme.spacing.xl}px ${theme.spacing.lg}px`, ...heroStyle })}>
        <Confetti fire={fire} />
        <div style={{ width: 64, height: 64, borderRadius: 22, background: 'rgba(255,255,255,.18)', display: 'grid', placeItems: 'center', fontSize: 34 }}>{top ? '🏆' : gameId ? <GameArt gameId={gameId} size={40} /> : '⭐'}</div>
        <div style={{ color: alpha(c.onPrimary, 0.85), ...typeStyle(theme, theme.typography.body) }}>{title}</div>
        {headline && <div data-testid="sage-result-outcome" style={{ color: c.onPrimary, ...typeStyle(theme, theme.typography.title) }}>{headline}</div>}
        <div style={{ color: c.onPrimary, letterSpacing: 1.5, textTransform: 'uppercase', ...typeStyle(theme, theme.typography.caption) }}>{labels.yourScore}</div>
        <CountUp value={result.score} style={{ color: c.onPrimary, ...typeStyle(theme, theme.typography.display), fontSize: 60, lineHeight: 1.05 }} />
        <div style={row(8, { flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 })}>
          {rank != null && <Chip label={`${labels.rank} #${rank}`} color={c.onPrimary} icon={<Icon name="trophy" size={13} />} />}
          <Chip label={formatDuration(result.durationMs)} color={c.onPrimary} icon={<Icon name="clock" size={13} color={c.onPrimary} />} />
        </div>
        {top && <div style={{ color: c.onPrimary, marginTop: 4, ...typeStyle(theme, theme.typography.heading) }}>{labels.newBest}</div>}
      </Surface>
      )}

      <div style={{ textAlign: 'center' }}>
        <Chip label={status} tone={result.valid ? 'success' : result.status === 'rejected' ? 'danger' : 'neutral'} icon={result.valid ? <Icon name="check" size={13} color={c.success} /> : undefined} />
      </div>

      {result.progress && <ProgressCard progress={result.progress} />}

      {challenge && <ChallengeCard challenge={challenge} />}

      {showLeaderboard && session && (
        <Card style={stack(theme.spacing.sm)}>
          <Heading size={17}>{labels.leaderboard}</Heading>
          <LeaderboardList session={session} highlightRank={rank} unrankedReason={unrankedReason} />
        </Card>
      )}

      <div style={stack(theme.spacing.sm)}>
        {onPlayAgain && <Button label={labels.playAgain} icon="play" onClick={onPlayAgain} />}
        {onShare && <ShareButton make={onShare} />}
        {onClose && <Button variant="ghost" label={labels.close} onClick={onClose} />}
      </div>
    </div>
  );
}

/** Renders a game locally with no session (demos, tutorials, design work). Not verified. */
export function GamePreview({ plugin, seed = 'preview', config }: { plugin: GamePlugin; seed?: string; config?: Record<string, unknown> }) {
  const { theme, labels } = useSage();
  const { runtime, snapshot } = useLocalGame(plugin.rules, seed, config);
  const dispatch = useRuntimeDispatch(runtime);
  return (
    <div className="sg-root" dir={labels.direction} lang={labels.locale} style={{ background: theme.colors.background, padding: theme.spacing.lg }}>
      <SageStyles />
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
  );
}

/** A row of toggles that narrows the catalog to one group of games. */
function CatalogFilter({ groups, group, onChoose }: { groups: CatalogGroup[]; group: CatalogGroup; onChoose: (g: CatalogGroup) => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  return (
    <div role="radiogroup" aria-label={labels.catalogFilter} style={row(6, { flexWrap: 'wrap', gridColumn: '1 / -1' })}>
      {groups.map((g) => {
        const on = g === group;
        return (
          <button
            key={g}
            type="button"
            role="radio"
            aria-checked={on}
            data-testid={`catalog-filter-${g}`}
            onClick={() => onChoose(g)}
            style={{
              ...typeStyle(theme, theme.typography.caption),
              minHeight: 36,
              padding: '6px 14px',
              borderRadius: theme.radii.pill,
              border: `1.5px solid ${on ? c.primary : c.border}`,
              background: on ? alpha(c.primary, 0.16) : 'transparent',
              color: on ? c.text : c.textMuted,
              fontWeight: on ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            {catalogGroupLabel(labels, g)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Games this app can play, from the public catalog, as a grid of tiles. Players can narrow it to
 * African board games, cards, word, puzzle or quiz games; pass `filters={false}` to hide that row.
 */
export function GameCatalog({ onSelectGame, category, filters = true }: { onSelectGame: (game: Game) => void; category?: GameCategory; filters?: boolean }) {
  const { theme, labels, plugins } = useSage();
  const { games: all, loading, error } = useGames({ category });
  const { groups, group, setGroup, games } = useCatalogFilter(all);
  const c = theme.colors;
  if (loading) return <Loading label={labels.loading} />;
  if (error) return <Body muted>{error.message}</Body>;
  return (
    <div className="sg-root" dir={labels.direction} lang={labels.locale} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: theme.spacing.md }}>
      <SageStyles />
      {filters && groups.length > 0 && <CatalogFilter groups={groups} group={group} onChoose={setGroup} />}
      {games.map((g, i) => {
        const accent = gameAccent(theme, g.id);
        return (
          <FadeSlide key={g.id} delay={i * 60}>
            <button
              type="button"
              className="sg-press"
              onClick={() => onSelectGame(g)}
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
                textAlign: 'left',
                padding: 0,
                overflow: 'hidden',
                background: c.surface,
                border: `1px solid ${c.border}`,
                borderRadius: theme.radii.lg,
                boxShadow: shadowCss(theme, 'md'),
                color: c.text,
              }}
            >
              <div style={{ height: 92, display: 'grid', placeItems: 'center', fontSize: 40, background: gradientCss([accent, mix(accent, c.surface, 0.5)]) }}><GameArt gameId={g.id} size={52} /></div>
              <div style={stack(4, { padding: theme.spacing.md })}>
                <span style={{ ...typeStyle(theme, theme.typography.heading), fontSize: 16 }}>{plugins.get(g.id)?.title ?? g.name}</span>
                <span style={{ fontSize: 13, color: c.textMuted, ...font(theme, 'regular') }}>{g.description}</span>
              </div>
            </button>
          </FadeSlide>
        );
      })}
    </div>
  );
}
