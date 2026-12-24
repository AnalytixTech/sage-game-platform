import React, { CSSProperties, ReactNode, useEffect, useMemo, useState } from 'react';
import { REACTIONS, TurnMatchView } from '@sagegames/types';
import { MatchSeat, RemoteRuntime } from '@sagegames/core';
import { changedRules, CrashGuard, CrashSafe, fmt, friendLabels, gameAccent, GamePlugin, OnCrash, optionName, playerName, useFeedback, useRuntimeDispatch, useRuntimeSnapshot, useSage, useTurnGame } from '@sagegames/react-headless';
import { Avatar, Body, Button, Card, Chip, Confetti, FadeSlide, Loading, Pop, row, SageStyles, stack, typeStyle } from './ui';
import { CrashView } from './crash';
import { GameBoard, GameTable } from './table';

export interface TurnGameProps {
  /** Your seat (POST /v2/matches/:id/tokens on your backend)… */
  seat?: MatchSeat;
  getSeat?: () => Promise<MatchSeat>;
  /** …or a watch token (POST /v2/matches/:id/watch) to follow someone else's game. */
  watchToken?: string;
  onFinished?: (match: TurnMatchView) => void;
  /** A rematch is ready: show it (mount a new TurnGame with this seat). Without it, no Rematch button. */
  onRematch?: (seat: MatchSeat) => void;
  onClose?: () => void;
  /**
   * With `onClose`, a Close button stays at the top of the game: the player can leave and come back,
   * without resigning. `false` hides it, for a screen that has its own; the end of the game and the
   * error screens still offer Close.
   */
  closeButton?: boolean;
  /**
   * Called when the game stops working on screen, for your error reporting. The player sees a
   * plain message with Try again and Close, and your own screen around it keeps working.
   */
  onCrash?: OnCrash;
  className?: string;
  style?: CSSProperties;
}

/**
 * Play a friend: two people on one board, live or a move at a time. The board is turned so your
 * pieces are at the bottom; it only takes taps when it's your move.
 */
export function TurnGame(props: TurnGameProps) {
  const { labels } = useSage();
  return (
    <CrashSafe
      onCrash={props.onCrash}
      fallback={(retry) => <CrashView labels={labels} onRetry={retry} onClose={props.onClose} />}
      render={({ guard }) => <Friendly {...props} guard={guard} />}
    />
  );
}

function Friendly(props: TurnGameProps & CrashGuard) {
  const { theme, labels } = useSage();
  const g = useTurnGame({ seat: props.seat, getSeat: props.getSeat, watchToken: props.watchToken, onFinished: props.onFinished });
  const { state, plugin, opponent, me } = g;
  const match = state.match;
  const c = theme.colors;
  const feedback = useFeedback();
  const [confirmResign, setConfirmResign] = useState(false);
  const [asking, setAsking] = useState(false);

  // A little tap when the move comes back to you.
  const yourTurn = !!match?.yourTurn;
  useEffect(() => {
    if (yourTurn) feedback('tap');
  }, [yourTurn, feedback]);

  const nameOfSeat = (seat: 0 | 1) => (match ? playerName(labels, match.players[seat]) : labels.opponent);
  // The board's own line speaks to whoever moves, so it says whose move it is when that isn't you.
  const waiting =
    !match || match.winner !== null || match.yourTurn
      ? null
      : state.watching
        ? fmt(labels, labels.turnTheirs, { name: nameOfSeat(match.turn!) })
        : fmt(labels, labels.turnWaiting, { name: nameOfSeat((1 - match.seat!) as 0 | 1) });
  // Someone watching has no side, so the board names both players and says who won.
  const watching =
    state.watching && match
      ? {
          you: nameOfSeat(0),
          over: match.winner === null ? null : match.winner === 'draw' ? labels.turnDraw : fmt(labels, labels.turnYouLost, { name: nameOfSeat(match.winner) }),
        }
      : null;
  const gameLabels = useMemo(
    () => friendLabels(labels, state.watching ? (match ? nameOfSeat(1) : null) : opponent?.displayName, waiting, watching),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [labels, opponent?.displayName, state.watching, match?.matchId, waiting, watching?.you, watching?.over]
  );

  // The end of the game and the error card have a Close of their own.
  const canClose = !!props.onClose && props.closeButton !== false && state.phase !== 'error' && (!match || match.winner === null);

  let body: ReactNode = null;
  if (state.phase === 'connecting' || (!match && state.phase !== 'error')) {
    body = <Loading label={labels.connecting} />;
  } else if (state.phase === 'error') {
    body = (
      <Card style={stack(theme.spacing.md)}>
        <Body center>{state.error?.message}</Body>
        {state.error?.retryable && <Button label={labels.tryAgain} onClick={g.retry} />}
        {props.onClose && <Button variant="ghost" label={labels.close} onClick={props.onClose} />}
      </Card>
    );
  } else if (match && plugin && state.runtime) {
    const accent = gameAccent(theme, plugin.rules.gameId);
    const over = match.winner !== null;
    const loser = match.winner === 0 ? 1 : 0;
    const status = !over
      ? state.watching
        ? fmt(labels, labels.turnTheirs, { name: nameOfSeat(match.turn!) })
        : match.yourTurn
          ? labels.turnYours
          : fmt(labels, labels.turnWaiting, { name: nameOfSeat((1 - match.seat!) as 0 | 1) })
      : match.winner === 'draw'
        ? labels.turnDraw
        : match.ending === 'resigned'
          ? fmt(labels, labels.turnResigned, { name: nameOfSeat(loser) })
          : match.ending === 'timeout'
            ? fmt(labels, labels.turnTimedOut, { name: nameOfSeat(loser) })
            : g.outcome === 'won'
              ? labels.turnYouWon
              : fmt(labels, labels.turnYouLost, { name: nameOfSeat(match.winner as 0 | 1) });
    const askedByThem = !!match.rematch && !asking;
    body = (
      <div style={stack(theme.spacing.md)}>
        <div style={row(10, { alignItems: 'center', justifyContent: 'space-between' })}>
          <SeatTag url={state.watching ? match.players[1].avatarUrl : opponent?.avatarUrl} name={state.watching ? nameOfSeat(1) : opponent?.displayName?.trim() || labels.opponent} active={!over && (state.watching ? match.turn === 1 : !match.yourTurn)} />
          <div style={row(6, { alignItems: 'center' })}>
            {state.watching && <Chip label={labels.watchingLabel} tone="accent" />}
            {state.watchers > 0 && <Chip label={fmt(labels, labels.watchersCount, { n: state.watchers })} />}
          </div>
        </div>
        <div role="status" aria-live="polite" style={row(8, { alignItems: 'center', justifyContent: 'center', color: over ? c.text : match.yourTurn ? accent : c.textMuted, ...typeStyle(theme, theme.typography.heading) })}>
          <Pop trigger={status}>{status}</Pop>
          {!over && g.secondsLeft !== null && (
            <span style={{ color: g.secondsLeft < 30 ? c.danger : c.textMuted, ...typeStyle(theme, theme.typography.caption), letterSpacing: 0 }}>
              · {fmt(labels, labels.turnDeadline, { time: clock(g.secondsLeft) })}
            </span>
          )}
        </div>
        {/* Rules the game was set up with, when they differ from the usual ones. They can't change now. */}
        {changedRules(plugin, match.config).length > 0 && (
          <div data-testid="turn-rules" style={row(6, { flexWrap: 'wrap', justifyContent: 'center' })}>
            {changedRules(plugin, match.config).map(({ option, on }) => (
              <Chip key={option.key} label={`${optionName(labels, option)}: ${on ? labels.ruleOn : labels.ruleOff}`} />
            ))}
          </div>
        )}
        {state.refused && <Body center muted>{labels.moveRefused}</Body>}
        <div style={{ position: 'relative', pointerEvents: over || !match.yourTurn || state.sending ? 'none' : 'auto', opacity: !over && !match.yourTurn && !state.watching ? 0.92 : 1 }}>
          <Board runtime={state.runtime} plugin={plugin} labels={gameLabels} over={over} />
          <Reactions reactions={state.reactions} />
        </div>
        <SeatTag url={state.watching ? match.players[0].avatarUrl : me?.avatarUrl} name={state.watching ? nameOfSeat(0) : playerName(labels, me)} active={!over && (state.watching ? match.turn === 0 : match.yourTurn)} you={!state.watching} />
        <div role="group" aria-label="Reactions" style={row(4, { justifyContent: 'center', flexWrap: 'wrap' })}>
          {REACTIONS.map((e) => (
            <button key={e} type="button" onClick={() => g.react(e)} aria-label={`React ${e}`} style={{ fontSize: 22, background: 'transparent', border: 'none', cursor: 'pointer', padding: 4 }}>
              {e}
            </button>
          ))}
        </div>
        {over ? (
          <Card style={stack(theme.spacing.sm, { alignItems: 'center' })}>
            <Confetti fire={g.outcome === 'won' ? match.matchId : null} />
            {props.onRematch && !state.watching && (
              <Button
                label={askedByThem ? fmt(labels, labels.rematchWaiting, { name: nameOfSeat((1 - match.seat!) as 0 | 1) }) : labels.rematch}
                icon="refresh"
                loading={asking}
                onClick={async () => {
                  setAsking(true);
                  try {
                    props.onRematch!(await g.rematch());
                  } finally {
                    setAsking(false);
                  }
                }}
                style={{ alignSelf: 'stretch' }}
              />
            )}
            {props.onClose && <Button variant="ghost" label={labels.close} onClick={props.onClose} style={{ alignSelf: 'stretch' }} />}
          </Card>
        ) : (
          !state.watching &&
          (confirmResign ? (
            <Card style={stack(theme.spacing.sm)}>
              <Body center>{fmt(labels, labels.resignConfirm, { name: opponent?.displayName?.trim() || labels.opponent })}</Body>
              <div style={row(8)}>
                <Button variant="ghost" label={labels.keepPlaying} onClick={() => setConfirmResign(false)} style={{ flex: 1 }} />
                <Button label={labels.resign} onClick={() => (setConfirmResign(false), g.resign())} style={{ flex: 1 }} />
              </div>
            </Card>
          ) : (
            <Button compact variant="ghost" label={labels.resign} onClick={() => setConfirmResign(true)} />
          ))
        )}
      </div>
    );
  }

  return (
    <div className={`sg-root ${props.className ?? ''}`} dir={labels.direction} lang={labels.locale} style={{ background: c.background, color: c.text, padding: theme.spacing.lg, ...stack(theme.spacing.md), ...props.style }}>
      <SageStyles />
      {canClose && (
        <div style={row(theme.spacing.sm, { alignItems: 'center', justifyContent: 'space-between' })}>
          <span style={{ color: c.textMuted, ...typeStyle(theme, theme.typography.caption), letterSpacing: 0 }}>{match && !state.watching ? labels.turnSaved : null}</span>
          <Button compact variant="secondary" icon="close" label={labels.close} onClick={props.onClose!} testId="turn-close" />
        </div>
      )}
      {state.reconnecting && (
        <FadeSlide from="top" style={{ alignSelf: 'center' }}>
          <div role="status" style={{ background: c.warning, color: '#1f2937', borderRadius: theme.radii.pill, padding: '6px 14px', ...typeStyle(theme, theme.typography.caption), letterSpacing: 0 }}>
            {labels.reconnecting}
          </div>
        </FadeSlide>
      )}
      {props.guard(body, state.phase, plugin?.rules.gameId ?? null)}
    </div>
  );
}

function clock(seconds: number): string {
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function SeatTag({ name, url, active, you }: { name: string; url?: string | null; active: boolean; you?: boolean }) {
  const { theme, labels } = useSage();
  return (
    <div style={row(8, { alignItems: 'center', opacity: active ? 1 : 0.7 })}>
      <Avatar name={name} url={url} size={30} />
      <span style={{ ...typeStyle(theme, theme.typography.body), fontWeight: active ? 700 : 400 }}>{name}</span>
      {you && <Chip label={labels.you} tone="primary" />}
      {active && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: theme.colors.success }} />}
    </div>
  );
}

function Board({ runtime, plugin, labels, over }: { runtime: RemoteRuntime; plugin: GamePlugin; labels: ReturnType<typeof friendLabels>; over: boolean }) {
  const { theme } = useSage();
  const snap = useRuntimeSnapshot(runtime);
  const dispatch = useRuntimeDispatch(runtime);
  return (
    <GameTable gameId={plugin.rules.gameId}>
      <GameBoard plugin={plugin} state={snap.state} dispatch={dispatch} elapsedMs={snap.elapsedMs} paused={false} ended={over} labels={labels} />
    </GameTable>
  );
}

function Reactions({ reactions }: { reactions: { emoji: string; at: number; name: string | null }[] }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!reactions.length) return;
    const id = setTimeout(() => setTick((n) => n + 1), 4000);
    return () => clearTimeout(id);
  }, [reactions]);
  const now = Date.now();
  return (
    <div aria-live="polite" style={{ position: 'absolute', right: 8, bottom: 8, display: 'flex', flexDirection: 'column', gap: 4, pointerEvents: 'none' }}>
      {reactions
        .filter((r) => now - r.at < 4000)
        .map((r) => (
          <FadeSlide key={r.at} from="bottom">
            <span title={r.name ?? undefined} style={{ fontSize: 30 }}>
              {r.emoji}
            </span>
          </FadeSlide>
        ))}
    </div>
  );
}
