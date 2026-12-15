/**
 * The frame around a patience table on React Native, shared by Solitaire, Free Cell and Spider
 * Solitaire: the level, score, moves and clock, the status line and the buttons, beside the table
 * on wide screens and above and below it on narrow ones.
 */
import React, { ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { SageTheme } from '@sagegames/react-headless';
import { FloatUp, IconName, Pop, SIDE_PANEL, Stat, typeStyle } from '../../ui/primitives';

export interface PatienceStat {
  label: string;
  value: string | number;
  icon?: IconName;
  float?: { trigger: unknown; text: string; color: string } | null;
}

export interface PatienceShellProps {
  theme: SageTheme;
  wide: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  caption: string;
  stats: PatienceStat[];
  status: string | null;
  warn: boolean;
  statusPop: unknown;
  buttons: ReactNode;
  table: ReactNode;
}

export function PatienceShell({ theme, wide, onLayout, caption, stats, status, warn, statusPop, buttons, table }: PatienceShellProps) {
  const c = theme.colors;
  const align = wide ? ('flex-start' as const) : ('center' as const);
  const statsEl = (
    <View style={wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      {stats.map((s) => (
        <View key={s.label}>
          <Stat label={s.label} value={s.value} align={align} icon={s.icon} />
          {s.float ? <FloatUp trigger={s.float.trigger} text={s.float.text} color={s.float.color} style={{ top: 0, left: '40%' }} /> : null}
        </View>
      ))}
    </View>
  );
  const statusEl = (
    <Pop trigger={statusPop}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { minHeight: 20, color: warn ? c.warning : c.textMuted, textAlign: wide ? 'left' : 'center' }]}>
        {status ?? ''}
      </Text>
    </Pop>
  );
  const buttonsEl = <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: wide ? 'flex-start' : 'center' }}>{buttons}</View>;
  const captionEl = <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, textAlign: wide ? 'left' : 'center' }]}>{caption}</Text>;

  if (wide) {
    return (
      <View onLayout={onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {table}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {captionEl}
          {statsEl}
          {statusEl}
          {buttonsEl}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={onLayout} style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
      {captionEl}
      {statsEl}
      {statusEl}
      {table}
      {buttonsEl}
    </View>
  );
}
