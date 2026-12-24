import React, { useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
import type { ProgressGain, SessionChallenge } from '@sagegames/types';
import { alpha, challengeLine, fmt, mix, playerName, useSage } from '@sagegames/react-headless';
import { Avatar, Body, Button, Card, Chip, Heading, Icon, typeStyle } from './primitives';

/** Streak, level and XP bar, personal best and new badges, under the result. */
export function ProgressCard({ progress }: { progress: ProgressGain }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const levelStart = 50 * (progress.level - 1) ** 2;
  const levelEnd = 50 * progress.level ** 2;
  const share = Math.max(0, Math.min(1, (progress.xp - levelStart) / Math.max(1, levelEnd - levelStart)));
  const levelText = fmt(labels, labels.levelN, { n: progress.level });
  return (
    <Card style={{ gap: theme.spacing.sm }}>
      <View testID="progress-card" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label={fmt(labels, labels.streakDays, { n: progress.streak })} color={c.warning} icon={<Icon name="fire" size={12} />} />
        <Chip label={fmt(labels, labels.xpGained, { n: progress.xpGained })} tone="success" />
        {progress.personalBest && <Chip label={labels.personalBest} color={c.primary} icon={<Icon name="star" size={12} color={c.primary} />} />}
      </View>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.text, fontWeight: '700' }]}>{progress.levelUp ? `${labels.levelUp} ${levelText}` : levelText}</Text>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{fmt(labels, labels.xpToNext, { n: progress.xpToNextLevel, level: progress.level + 1 })}</Text>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={levelText}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}
          style={{ height: 8, borderRadius: 4, backgroundColor: mix(c.primary, c.surface, 0.85), overflow: 'hidden' }}
        >
          <View style={{ width: `${share * 100}%`, height: '100%', backgroundColor: c.primary, borderRadius: 4 }} />
        </View>
      </View>
      {progress.achievements.length > 0 && (
        <View style={{ gap: 6 }}>
          <Heading size={15}>{fmt(labels, labels.newBadges, { n: progress.achievements.length })}</Heading>
          {progress.achievements.map((a) => (
            <View key={a.id} testID={`badge-${a.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(c.warning, 0.18) }}>
                <Text style={{ fontSize: 18 }}>🏅</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, fontWeight: '700' }]}>{a.name}</Text>
                <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{a.description}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

/** The challenge this game played: beat or missed, and the challenge board's top players. */
export function ChallengeCard({ challenge }: { challenge: SessionChallenge }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const line = challengeLine(labels, challenge);
  return (
    <Card style={{ gap: theme.spacing.sm }}>
      <Heading size={17}>{challenge.challenge.kind === 'daily' ? labels.dailyChallenge : labels.challengeFriend}</Heading>
      {line && <Body>{line}</Body>}
      {challenge.entries.slice(0, 5).map((e) => {
        const me = challenge.you?.externalUserId === e.externalUserId;
        return (
          <View key={e.externalUserId} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, backgroundColor: me ? alpha(c.primary, 0.12) : 'transparent' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
              {e.avatarUrl ? <Avatar name={playerName(labels, e)} url={e.avatarUrl} size={22} /> : null}
              <Text numberOfLines={1} style={[typeStyle(theme, theme.typography.body), { color: c.text, flexShrink: 1 }]}>
                {e.rank}. {me ? labels.you : playerName(labels, e)}
              </Text>
            </View>
            <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, fontWeight: '700' }]}>{e.score}</Text>
          </View>
        );
      })}
    </Card>
  );
}

/** "Challenge a friend": makes a beat-my-score challenge and opens the phone's share sheet. */
export function ShareButton({ make }: { make: () => Promise<{ text: string; url: string }> }) {
  const { labels } = useSage();
  const [busy, setBusy] = useState(false);
  const onPress = async () => {
    setBusy(true);
    try {
      const { text, url } = await make();
      // Android ignores `url`, so the link goes in the message too.
      await Share.share({ message: `${text} ${url}`, url }).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="secondary" icon="share" label={labels.challengeFriend} loading={busy} onPress={() => void onPress()} testID="share-result" />;
}

/** The intro card's Practice switch. */
export function PracticeToggle({ on, accent, onChange }: { on: boolean; accent: string; onChange: (on: boolean) => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{labels.practice}</Text>
        <Pressable
          testID="practice-toggle"
          accessibilityRole="switch"
          accessibilityLabel={labels.practice}
          accessibilityHint={labels.practiceHint}
          accessibilityState={{ checked: on }}
          onPress={() => onChange(!on)}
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
          <Text style={[typeStyle(theme, theme.typography.caption), { color: on ? c.text : c.textMuted, fontWeight: '700' }]}>{on ? labels.animationsOn : labels.animationsOff}</Text>
        </Pressable>
      </View>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{labels.practiceHint}</Text>
    </View>
  );
}
