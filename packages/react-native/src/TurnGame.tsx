import React, { ReactNode, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleProp, Text, View, ViewStyle } from 'react-native';
import { REACTIONS, TurnMatchView } from '@sagegames/types';
import { MatchSeat, RemoteRuntime } from '@sagegames/core';
import { changedRules, CrashGuard, CrashSafe, fmt, friendLabels, gameAccent, GamePlugin, OnCrash, optionName, playerName, SageLabels, useFeedback, useRuntimeDispatch, useRuntimeSnapshot, useSage, useTurnGame } from '@sagegames/react-headless';
import { directionStyle, Avatar, Body, Button, Card, Chip, Confetti, FadeSlide, Loading, Pop, typeStyle } from './ui/primitives';
import { CrashView } from './ui/CrashView';
import { GameBoard, GameTable } from './ui/GameTable';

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
  style?: StyleProp<ViewStyle>;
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

  const yourTurn = !!match?.yourTurn;
  useEffect(() => {
    if (yourTurn) feedback('tap');
  }, [yourTurn, feedback]);

  const nameOfSeat = (seat: 0 | 1) => (match ? playerName(labels, match.players[seat]) : labels.opponent);
  const opponentName = opponent?.displayName?.trim() || labels.opponent;
  // The board's own line speaks to whoever moves, so it says whose move it is when that isn't you.
  const waiting =
    !match || match.winner !== null || match.yourTurn
      ? null
      : state.watching
        ? fmt(labels, labels.turnTheirs, { name: nameOfSeat(match.turn!) })
        : fmt(labels, labels.turnWaiting, { name: opponentName });
  // Someone watching has no side, so the board names both players and says who won.
  const watching =
    state.watching && match
      ? {
          you: nameOfSeat(0),
          over: match.winner === null ? null : match.winner === 'draw' ? labels.turnDraw : fmt(labels, labels.turnYouLost, { name: nameOfSeat(match.winner) }),
        }
      : null;
  const gameLabels = useMemo(
    () => friendLabels(labels, state.watching ? (match ? nameOfSeat(1) : null) : opponentName, waiting, watching),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [labels, opponentName, state.watching, match?.matchId, waiting, watching?.you, watching?.over]
  );

  // The end of the game and the error card have a Close of their own.
  const canClose = !!props.onClose && props.closeButton !== false && state.phase !== 'error' && (!match || match.winner === null);

  let body: ReactNode = null;
  if (state.phase === 'error') {
    body = (
      <Card style={{ gap: theme.spacing.md }}>
        <Body center>{state.error?.message}</Body>
        {state.error?.retryable && <Button label={labels.tryAgain} onPress={g.retry} />}
        {props.onClose && <Button variant="ghost" label={labels.close} onPress={props.onClose} />}
      </Card>
    );
  } else if (!match || !plugin || !state.runtime) {
    body = <Loading label={labels.connecting} />;
  } else {
    const accent = gameAccent(theme, plugin.rules.gameId);
    const over = match.winner !== null;
    const loser = match.winner === 0 ? 1 : 0;
    const status = !over
      ? state.watching
        ? fmt(labels, labels.turnTheirs, { name: nameOfSeat(match.turn!) })
        : match.yourTurn
          ? labels.turnYours
          : fmt(labels, labels.turnWaiting, { name: opponentName })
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
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <SeatTag url={state.watching ? match.players[1].avatarUrl : opponent?.avatarUrl} name={state.watching ? nameOfSeat(1) : opponentName} active={!over && (state.watching ? match.turn === 1 : !match.yourTurn)} labels={labels} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {state.watching && <Chip label={labels.watchingLabel} tone="accent" />}
            {state.watchers > 0 && <Chip label={fmt(labels, labels.watchersCount, { n: state.watchers })} />}
          </View>
        </View>
        <View accessibilityLiveRegion="polite" style={{ alignItems: 'center' }}>
          <Pop trigger={status}>
            <Text style={[typeStyle(theme, theme.typography.heading), { color: over ? c.text : match.yourTurn ? accent : c.textMuted }]}>{status}</Text>
          </Pop>
          {!over && g.secondsLeft !== null && (
            <Text style={[typeStyle(theme, theme.typography.caption), { color: g.secondsLeft < 30 ? c.danger : c.textMuted }]}>
              {fmt(labels, labels.turnDeadline, { time: clock(g.secondsLeft) })}
            </Text>
          )}
        </View>
        {/* Rules the game was set up with, when they differ from the usual ones. They can't change now. */}
        {changedRules(plugin, match.config).length > 0 && (
          <View testID="turn-rules" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {changedRules(plugin, match.config).map(({ option, on }) => (
              <Chip key={option.key} label={`${optionName(labels, option)}: ${on ? labels.ruleOn : labels.ruleOff}`} />
            ))}
          </View>
        )}
        {state.refused && <Body center muted>{labels.moveRefused}</Body>}
        <View pointerEvents={over || !match.yourTurn || state.sending ? 'none' : 'auto'}>
          <Board runtime={state.runtime} plugin={plugin} labels={gameLabels} over={over} />
          <Reactions reactions={state.reactions} />
        </View>
        <SeatTag url={state.watching ? match.players[0].avatarUrl : me?.avatarUrl} name={state.watching ? nameOfSeat(0) : playerName(labels, me)} active={!over && (state.watching ? match.turn === 0 : match.yourTurn)} you={!state.watching} labels={labels} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 4 }}>
          {REACTIONS.map((e) => (
            <Pressable key={e} onPress={() => g.react(e)} accessibilityRole="button" accessibilityLabel={`React ${e}`} hitSlop={6} style={{ padding: 4 }}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
        {over ? (
          <Card style={{ gap: theme.spacing.sm }}>
            <Confetti fire={g.outcome === 'won' ? match.matchId : null} />
            {props.onRematch && !state.watching && (
              <Button
                label={askedByThem ? fmt(labels, labels.rematchWaiting, { name: opponentName }) : labels.rematch}
                loading={asking}
                onPress={async () => {
                  setAsking(true);
                  try {
                    props.onRematch!(await g.rematch());
                  } finally {
                    setAsking(false);
                  }
                }}
              />
            )}
            {props.onClose && <Button variant="ghost" label={labels.close} onPress={props.onClose} />}
          </Card>
        ) : (
          !state.watching &&
          (confirmResign ? (
            <Card style={{ gap: theme.spacing.sm }}>
              <Body center>{fmt(labels, labels.resignConfirm, { name: opponentName })}</Body>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button variant="ghost" label={labels.keepPlaying} onPress={() => setConfirmResign(false)} style={{ flex: 1 }} />
                <Button label={labels.resign} onPress={() => (setConfirmResign(false), g.resign())} style={{ flex: 1 }} />
              </View>
            </Card>
          ) : (
            <Button compact variant="ghost" label={labels.resign} onPress={() => setConfirmResign(true)} />
          ))
        )}
      </View>
    );
  }

  return (
    <ScrollView style={[{ backgroundColor: c.background }, directionStyle(labels.direction), props.style]} contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
      {canClose && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm }}>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, flexShrink: 1 }]}>{match && !state.watching ? labels.turnSaved : ''}</Text>
          <Button compact variant="secondary" icon="close" label={labels.close} onPress={props.onClose!} testID="turn-close" />
        </View>
      )}
      {state.reconnecting && (
        <FadeSlide from="top" style={{ alignSelf: 'center' }}>
          <View accessibilityRole="alert" style={{ backgroundColor: c.warning, borderRadius: theme.radii.pill, paddingHorizontal: 14, paddingVertical: 6 }}>
            <Text style={[typeStyle(theme, theme.typography.caption), { color: '#1f2937' }]}>{labels.reconnecting}</Text>
          </View>
        </FadeSlide>
      )}
      {props.guard(body, state.phase, plugin?.rules.gameId ?? null)}
    </ScrollView>
  );
}

function clock(seconds: number): string {
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function SeatTag({ name, url, active, you, labels }: { name: string; url?: string | null; active: boolean; you?: boolean; labels: SageLabels }) {
  const { theme } = useSage();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: active ? 1 : 0.7 }}>
      <Avatar name={name} url={url} size={30} />
      <Text style={[typeStyle(theme, theme.typography.body), { color: theme.colors.text, fontWeight: active ? '700' : '400' }]}>{name}</Text>
      {you && <Chip label={labels.you} tone="primary" />}
      {active && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.success }} />}
    </View>
  );
}

function Board({ runtime, plugin, labels, over }: { runtime: RemoteRuntime; plugin: GamePlugin; labels: SageLabels; over: boolean }) {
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
    <View pointerEvents="none" style={{ position: 'absolute', right: 8, bottom: 8, gap: 4 }}>
      {reactions
        .filter((r) => now - r.at < 4000)
        .map((r) => (
          <FadeSlide key={r.at} from="bottom">
            <Text style={{ fontSize: 30 }}>{r.emoji}</Text>
          </FadeSlide>
        ))}
    </View>
  );
}
