/**
 * The frame around a patience table on the web, shared by Solitaire, Free Cell and Spider
 * Solitaire: the level, score, moves and clock, the status line and the buttons, beside the table
 * on wide screens and above and below it on narrow ones.
 */
import React, { ReactNode } from 'react';
import { SageTheme } from '@sagegames/react-headless';
import { FloatUp, Pop, row, stack, Stat, typeStyle } from '../../ui';
import type { IconName } from '../../icons';

export interface PatienceStat {
  label: string;
  value: ReactNode;
  icon?: IconName;
  /** Points to float up over this stat. */
  float?: { trigger: unknown; text: string; color: string } | null;
}

export interface PatienceShellProps {
  theme: SageTheme;
  wide: boolean;
  areaRef: React.Ref<HTMLDivElement>;
  /** A short line above the stats (the level and the rules in play). */
  caption: string;
  stats: PatienceStat[];
  status: string | null;
  /** Shown in the warning colour (stuck). */
  warn: boolean;
  /** Changes when the status should pop. */
  statusPop: unknown;
  buttons: ReactNode;
  table: ReactNode;
}

export function PatienceShell({ theme, wide, areaRef, caption, stats, status, warn, statusPop, buttons, table }: PatienceShellProps) {
  const c = theme.colors;
  const align = wide ? 'left' : 'center';
  const statsEl = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      {stats.map((s) => (
        <div key={s.label} style={{ position: 'relative' }}>
          <Stat label={s.label} value={s.value} align={align} icon={s.icon} />
          {s.float ? <FloatUp trigger={s.float.trigger} text={s.float.text} color={s.float.color} style={{ top: 0, left: '50%' }} /> : null}
        </div>
      ))}
    </div>
  );
  const statusEl = (
    <Pop trigger={statusPop}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), minHeight: '1.4em', color: warn ? c.warning : c.textMuted, textAlign: align }}>
        {status ?? ''}
      </div>
    </Pop>
  );
  const buttonsEl = <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>{buttons}</div>;
  const captionEl = <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: align }}>{caption}</div>;

  if (wide) {
    return (
      <div ref={areaRef} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center' }}>{table}</div>
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {captionEl}
          {statsEl}
          {statusEl}
          {buttonsEl}
        </div>
      </div>
    );
  }
  return (
    <div ref={areaRef} style={stack(theme.spacing.sm, { alignItems: 'center', width: '100%' })}>
      {captionEl}
      {statsEl}
      {statusEl}
      {table}
      {buttonsEl}
    </div>
  );
}
