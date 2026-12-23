import React, { useEffect, useState } from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { CompletionResult, SessionChallenge, SessionCredentials, UnrankedReason } from '@sagegames/types';
import { alpha, boardNote, boardRows, formatDuration, unrankedReasonOf, useFeedback, useLeaderboard, useSage, useSlot, useSlotStyle } from '@sagegames/react-headless';
import { Body, Button, Card, Chip, Confetti, CountUp, FadeSlide, Heading, Icon, Surface, typeStyle } from './primitives';
import { TileArt } from './TileArt';
import { ChallengeCard, ProgressCard, ShareButton } from './ProgressViews';

const MEDAL = ['medal1', 'medal2', 'medal3'] as const;

export function LeaderboardList({
  session,
  highlightUserRank,
  unrankedReason,
}: {
  session: SessionCredentials;
  /** Only used with older servers: newer ones say which row is the player's. */
  highlightUserRank?: number | null;
  /** Why this player's result isn't on the board (`result.unrankedReason`), so the board can say so. */
  unrankedReason?: UnrankedReason | null;
}) {
  const { theme, labels } = useSage();
  const { board, error, loading, reload } = useLeaderboard(session, { scope: 'context', limit: 10 });
  const CustomRow = useSlot('LeaderboardRow');
  const rowStyle = useSlotStyle<StyleProp<ViewStyle>>('leaderboardRow');
  const c = theme.colors;
  if (!board) {
    if (!error || loading) return <Body muted>{labels.loading}</Body>;
    return (
      <View accessibilityRole="alert" testID="sage-board-error" style={{ gap: theme.spacing.sm }}>
        <Body muted>{labels.boardFailed}</Body>
        <Button variant="ghost" label={labels.tryAgain} onPress={reload} />
      </View>
    );
  }
  const note = boardNote(labels, board, unrankedReason);
  if (board.entries.length === 0) return <Body muted>{note}</Body>;
  return (
    <View style={{ gap: 4 }}>
      {board.casual && <Chip label={labels.casualBoard} style={{ alignSelf: 'flex-start' }} />}
      {boardRows(labels, board, highlightUserRank).map((e, k) => {
        const me = e.isYou;
        const gap = e.apart ? { borderTopWidth: 1, borderTopColor: c.border, marginTop: 4, paddingTop: 8 } : undefined;
        if (CustomRow) {
          return (
            <View key={e.key} testID={me ? 'sage-board-you' : undefined} style={gap}>
              <CustomRow rank={e.rank} name={e.name} score={e.score} isYou={me} index={k} />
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
    if (!result.valid) return;
    const id = setTimeout(() => {
      setFire(1);
      feedback(top ? 'celebrate' : 'success');
    }, 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={{ gap: theme.spacing.lg }}>
      {CustomHero ? (
        <CustomHero gameId={gameId} title={title} score={result.score} rank={rank} durationMs={result.durationMs} valid={result.valid} />
      ) : (
      <Surface gradient="hero" elevation="lg" style={[{ alignItems: 'center', gap: theme.spacing.sm, overflow: 'hidden', paddingVertical: theme.spacing.xl }, heroStyle]}>
        <Confetti fire={fire} />
        <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          {top || !gameId ? <Text style={{ fontSize: 34 }}>{top ? '🏆' : '⭐'}</Text> : <TileArt gameId={gameId} size={40} />}
        </View>
        <Text style={[typeStyle(theme, theme.typography.body), { color: alpha(c.onPrimary, 0.85) }]}>{title}</Text>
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
