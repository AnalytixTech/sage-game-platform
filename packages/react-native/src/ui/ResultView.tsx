import React, { ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { CompletionResult, SessionChallenge, SessionCredentials, UnrankedReason } from '@sagegames/types';
import { alpha, boardNote, boardRows, BoardSource, formatDuration, periodLabel, unrankedReasonOf, useBoard, useFeedback, useSage, useSlot, useSlotStyle, GameOutcome } from '@sagegames/react-headless';
import { Avatar, Body, Button, Card, Chip, Confetti, CountUp, FadeSlide, Heading, Icon, Surface, typeStyle } from './primitives';
import { TileArt } from './TileArt';
import { ChallengeCard, ProgressCard, ShareButton } from './ProgressViews';

const MEDAL = ['medal1', 'medal2', 'medal3'] as const;

/**
 * A leaderboard: a player's session's (`session`), or one your backend fetched, for showing outside
 * a game (`board`, or `loadBoard` for tabs by period).
 */
export function LeaderboardList({
  highlightUserRank,
  unrankedReason,
  ...source
}: BoardSource & {
  /** Only used with older servers: newer ones say which row is the player's. */
  highlightUserRank?: number | null;
  /** Why this player's result isn't on the board (`result.unrankedReason`), so the board can say so. */
  unrankedReason?: UnrankedReason | null;
}) {
  const { theme, labels } = useSage();
  const { board, error, loading, reload, periods, period, setPeriod } = useBoard(source);
  const CustomRow = useSlot('LeaderboardRow');
  const rowStyle = useSlotStyle<StyleProp<ViewStyle>>('leaderboardRow');
  const c = theme.colors;
  const withTabs = (body: ReactNode) =>
    periods.length < 2 ? (
      <>{body}</>
    ) : (
      <View style={{ gap: theme.spacing.sm }}>
        <View accessibilityLabel={labels.boardPeriod} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: theme.radii.pill, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border, alignSelf: 'flex-start', maxWidth: '100%' }}>
          {periods.map((p) => (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: p === period }}
              onPress={() => setPeriod(p)}
              hitSlop={6}
              style={{ borderRadius: theme.radii.pill, paddingHorizontal: 14, paddingVertical: 9, flexShrink: 1, backgroundColor: p === period ? c.primary : 'transparent' }}
            >
              <Text numberOfLines={1} style={[typeStyle(theme, theme.typography.caption), { color: p === period ? c.onPrimary : c.textMuted, letterSpacing: 0, fontWeight: '700' }]}>{periodLabel(labels, p)}</Text>
            </Pressable>
          ))}
        </View>
        {body}
      </View>
    );
  if (!board) {
    if (!error || loading) return withTabs(<Body muted>{labels.loading}</Body>);
    return withTabs(
      <View accessibilityRole="alert" testID="sage-board-error" style={{ gap: theme.spacing.sm }}>
        <Body muted>{labels.boardFailed}</Body>
        <Button variant="ghost" label={labels.tryAgain} onPress={reload} />
      </View>
    );
  }
  const note = boardNote(labels, board, unrankedReason);
  if (board.entries.length === 0) return withTabs(<Body muted>{note}</Body>);
  const rows = boardRows(labels, board, highlightUserRank);
  // Initials only stand in for missing pictures: a board where nobody has one stays plain.
  const pictures = rows.some((r) => r.avatarUrl);
  return withTabs(
    <View style={{ gap: 4 }}>
      {board.casual && <Chip label={labels.casualBoard} style={{ alignSelf: 'flex-start' }} />}
      {rows.map((e, k) => {
        const me = e.isYou;
        const gap = e.apart ? { borderTopWidth: 1, borderTopColor: c.border, marginTop: 4, paddingTop: 8 } : undefined;
        if (CustomRow) {
          return (
            <View key={e.key} testID={me ? 'sage-board-you' : undefined} style={gap}>
              <CustomRow rank={e.rank} name={e.name} score={e.score} avatarUrl={e.avatarUrl} isYou={me} index={k} />
            </View>
          );
        }
        return (
          <View key={e.key} testID={me ? 'sage-board-you' : undefined} style={gap}>
          <FadeSlide from="right" delay={Math.min(k, 8) * 50}>
            <View
              style={[{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingVertical: 9,
                paddingHorizontal: 10,
                borderRadius: theme.radii.md,
                backgroundColor: me ? alpha(c.primary, 0.2) : 'transparent',
                borderWidth: 1,
                borderColor: me ? alpha(c.primary, 0.5) : 'transparent',
              }, rowStyle]}
            >
              <View style={{ width: 30, alignItems: 'center' }}>
                {e.rank <= 3 ? (
                  <Icon name={MEDAL[e.rank - 1]} size={20} />
                ) : (
                  <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, fontSize: 14 }]}>{e.rank}</Text>
                )}
              </View>
              {pictures && <Avatar name={e.name} url={e.avatarUrl} size={28} />}
              <Text numberOfLines={1} style={[typeStyle(theme, theme.typography.body), { flex: 1, color: c.text, fontWeight: me ? '700' : '400' }]}>
                {e.name}
              </Text>
              <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, fontVariant: ['tabular-nums'], fontWeight: '700' }]}>{e.score}</Text>
            </View>
          </FadeSlide>
          </View>
        );
      })}
      {note && <Body muted>{note}</Body>}
    </View>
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
  const heroStyle = useSlotStyle<StyleProp<ViewStyle>>('resultHero');
  const c = theme.colors;
  const status = result.status === 'rejected' ? labels.rejected : practice ? labels.practiceChip : result.valid ? labels.verified : labels.notRanked;
  const unrankedReason = unrankedReasonOf(result, { practice, challenge: !!challenge });
  // An unranked result can still carry the player's rank from an earlier game: not this score's.
  const rank = unrankedReason ? null : (result.rank ?? null);
  const top = result.valid && rank === 1;
  // Fire the confetti once the card is on screen.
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
    <View style={{ gap: theme.spacing.lg }}>
      {CustomHero ? (
        <CustomHero gameId={gameId} title={title} score={result.score} rank={rank} durationMs={result.durationMs} valid={result.valid} outcome={outcome} />
      ) : (
      <Surface gradient="hero" elevation="lg" style={[{ alignItems: 'center', gap: theme.spacing.sm, overflow: 'hidden', paddingVertical: theme.spacing.xl }, heroStyle]}>
        <Confetti fire={fire} />
        <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          {top || !gameId ? <Text style={{ fontSize: 34 }}>{top ? '🏆' : '⭐'}</Text> : <TileArt gameId={gameId} size={40} />}
        </View>
        <Text style={[typeStyle(theme, theme.typography.body), { color: alpha(c.onPrimary, 0.85) }]}>{title}</Text>
        {!!headline && (
          <Text testID="sage-result-outcome" style={[typeStyle(theme, theme.typography.title), { color: c.onPrimary, textAlign: 'center' }]}>
            {headline}
          </Text>
        )}
        <Text style={[typeStyle(theme, theme.typography.caption), { color: c.onPrimary, letterSpacing: 1.5, textTransform: 'uppercase' }]}>{labels.yourScore}</Text>
        <CountUp value={result.score} style={[typeStyle(theme, theme.typography.display), { color: c.onPrimary, fontSize: 60, lineHeight: 66, fontVariant: ['tabular-nums'] }]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 }}>
          {rank != null && <Chip label={`${labels.rank} #${rank}`} color={c.onPrimary} icon={<Icon name="trophy" size={12} />} />}
          <Chip label={formatDuration(result.durationMs)} color={c.onPrimary} icon={<Icon name="clock" size={12} color={c.onPrimary} />} />
        </View>
        {top && <Text style={[typeStyle(theme, theme.typography.heading), { color: c.onPrimary, marginTop: 4 }]}>{labels.newBest}</Text>}
      </Surface>
      )}

      <View style={{ alignItems: 'center' }}>
        <Chip
          label={status}
          tone={result.valid ? 'success' : result.status === 'rejected' ? 'danger' : 'neutral'}
          icon={result.valid ? <Icon name="check" size={12} color={c.success} /> : undefined}
          style={{ alignSelf: 'center' }}
        />
      </View>

      {result.progress && <ProgressCard progress={result.progress} />}

      {challenge && <ChallengeCard challenge={challenge} />}

      {showLeaderboard && session && (
        <Card style={{ gap: theme.spacing.sm }}>
          <Heading size={17}>{labels.leaderboard}</Heading>
          <LeaderboardList session={session} highlightUserRank={rank} unrankedReason={unrankedReason} />
        </Card>
      )}

      <View style={{ gap: theme.spacing.sm }}>
        {onPlayAgain && <Button label={labels.playAgain} icon="play" onPress={onPlayAgain} />}
        {onShare && <ShareButton make={onShare} />}
        {onClose && <Button variant="ghost" label={labels.close} onPress={onClose} />}
      </View>
    </View>
  );
}
