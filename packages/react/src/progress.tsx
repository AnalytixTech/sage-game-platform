import React, { useState } from 'react';
import type { ProgressGain, SessionChallenge } from '@sagegames/types';
import { alpha, challengeLine, fmt, mix, playerName, useSage } from '@sagegames/react-headless';
import { Avatar, Body, Button, Card, Chip, Heading, Icon, row, stack, typeStyle } from './ui';

/** Streak, level and XP bar, personal best and new badges, under the result. */
export function ProgressCard({ progress }: { progress: ProgressGain }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const levelStart = 50 * (progress.level - 1) ** 2;
  const levelEnd = 50 * progress.level ** 2;
  const share = Math.max(0, Math.min(1, (progress.xp - levelStart) / Math.max(1, levelEnd - levelStart)));
  return (
    <Card style={stack(theme.spacing.sm)}>
      <div data-testid="progress-card" style={row(8, { flexWrap: 'wrap', alignItems: 'center' })}>
        <Chip label={fmt(labels, labels.streakDays, { n: progress.streak })} color={c.warning} icon={<Icon name="fire" size={13} />} />
        <Chip label={fmt(labels, labels.xpGained, { n: progress.xpGained })} tone="success" />
        {progress.personalBest && <Chip label={labels.personalBest} color={c.primary} icon={<Icon name="star" size={13} color={c.primary} />} />}
      </div>
      <div style={stack(4)}>
        <div style={row(8, { justifyContent: 'space-between', ...typeStyle(theme, theme.typography.caption) })}>
          <strong>{progress.levelUp ? `${labels.levelUp} ${fmt(labels, labels.levelN, { n: progress.level })}` : fmt(labels, labels.levelN, { n: progress.level })}</strong>
          <span style={{ color: c.textMuted }}>{fmt(labels, labels.xpToNext, { n: progress.xpToNextLevel, level: progress.level + 1 })}</span>
        </div>
        <div
          role="progressbar"
          aria-label={fmt(labels, labels.levelN, { n: progress.level })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          style={{ height: 8, borderRadius: 4, background: mix(c.primary, c.surface, 0.85), overflow: 'hidden' }}
        >
          <div style={{ width: `${share * 100}%`, height: '100%', background: c.primary, borderRadius: 4 }} />
        </div>
      </div>
      {progress.achievements.length > 0 && (
        <div style={stack(6)}>
          <Heading size={15}>{fmt(labels, labels.newBadges, { n: progress.achievements.length })}</Heading>
          {progress.achievements.map((a) => (
            <div key={a.id} data-testid={`badge-${a.id}`} style={row(10, { alignItems: 'center' })}>
              <span aria-hidden style={{ width: 34, height: 34, borderRadius: 17, display: 'grid', placeItems: 'center', background: alpha(c.warning, 0.18), fontSize: 18 }}>🏅</span>
              <div style={stack(0)}>
                <strong style={typeStyle(theme, theme.typography.body)}>{a.name}</strong>
                <span style={{ color: c.textMuted, ...typeStyle(theme, theme.typography.caption) }}>{a.description}</span>
              </div>
            </div>
          ))}
        </div>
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
    <Card style={stack(theme.spacing.sm)}>
      <Heading size={17}>{challenge.challenge.kind === 'daily' ? labels.dailyChallenge : labels.challengeFriend}</Heading>
      {line && <Body>{line}</Body>}
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', ...stack(4) }}>
        {challenge.entries.slice(0, 5).map((e) => {
          const me = challenge.you?.externalUserId === e.externalUserId;
          return (
            <li key={e.externalUserId} style={row(10, { justifyContent: 'space-between', padding: '4px 8px', borderRadius: 8, background: me ? alpha(c.primary, 0.12) : 'transparent' })}>
              <span style={row(8, { alignItems: 'center' })}>
                {e.avatarUrl && <Avatar name={playerName(labels, e)} url={e.avatarUrl} size={22} />}
                {e.rank}. {me ? labels.you : playerName(labels, e)}
              </span>
              <strong>{e.score}</strong>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/**
 * "Challenge a friend": makes a beat-my-score challenge and opens the share sheet, or copies the
 * link where there is none.
 */
export function ShareButton({ make }: { make: () => Promise<{ text: string; url: string }> }) {
  const { labels } = useSage();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const onClick = async () => {
    setBusy(true);
    try {
      const { text, url } = await make();
      const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : undefined;
      if (nav?.share) {
        await nav.share({ text, url }).catch(() => undefined);
      } else if (nav?.clipboard) {
        await nav.clipboard.writeText(`${text} ${url}`);
        setNote(labels.shareCopied);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={stack(4, { alignItems: 'stretch' })}>
      <Button variant="secondary" icon="share" label={labels.challengeFriend} loading={busy} onClick={() => void onClick()} testId="share-result" />
      {note && (
        <span role="status" style={{ textAlign: 'center' }}>
          {note}
        </span>
      )}
    </div>
  );
}

/** The intro card's Practice switch. */
export function PracticeToggle({ on, accent, onChange }: { on: boolean; accent: string; onChange: (on: boolean) => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  return (
    <div style={stack(4)}>
      <div style={row(10, { alignItems: 'center', justifyContent: 'space-between' })}>
        <span id="sg-practice" style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
          {labels.practice}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="sg-practice"
          aria-describedby="sg-practice-hint"
          data-testid="practice-toggle"
          onClick={() => onChange(!on)}
          style={{
            ...typeStyle(theme, theme.typography.caption),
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
          {on ? labels.animationsOn : labels.animationsOff}
        </button>
      </div>
      <span id="sg-practice-hint" style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
        {labels.practiceHint}
      </span>
    </div>
  );
}
