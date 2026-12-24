import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { tsoro4PlayableHoles, Tsoro4State, TSORO4_LOOP } from '@sagegames/game-tsoro';
import {
  alpha,
  findEvent,
  gameAccent,
  GameViewProps,
  SageTheme,
  TSORO_KEY_LAYOUT,
  TSORO_ROWS,
  tsoroEvents,
  tsoroHoleName,
  tsoroFrames,
  tsoroStatus,
  useGameEvents,
  usePlayback,
  usePointPick,
  SageLabels,
  Skin,
  useSkin,
} from '@sagegames/react-headless';
import { Bump, FloatUp, gradientStyle, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const TSORO_ID = 'game_tsoro_001';
const BOARD_MAX = 760;
const COLS = 8;

interface PitProps {
  labels?: SageLabels;
  /** Wait before the seeds bump, so a sowing move ripples round the loop (ms). */
  sowDelay?: number;
  side: 0 | 1;
  hole: number;
  seeds: number;
  size: number;
  skin: Skin | null;
  theme: SageTheme;
  playable: boolean;
  mark: 'you' | 'cpu' | 'taken' | null;
  disabled: boolean;
  onSow: (hole: number) => void;
}

/** One pit. Memoised so a move only redraws the pits that changed. */
const Pit = memo(function Pit({ labels, sowDelay = 0, side, hole, seeds, size, skin, theme, playable, mark, disabled, onSow }: PitProps) {
  const c = theme.colors;
  const mine = side === 0;
  const ring = mark === 'taken' ? c.danger : mark === 'cpu' ? c.text : mark === 'you' ? c.primary : playable ? alpha(c.primary, 0.45) : c.border;
  const dots = Math.min(seeds, 6);
  return (
    <Pressable
      testID={mine ? `tsoro4-pit-${hole}` : undefined}
      accessibilityRole={mine ? 'button' : undefined}
      accessibilityLabel={tsoroHoleName(side, hole, seeds, labels)}
      accessibilityState={{ disabled: !mine || disabled || !playable }}
      disabled={!mine || disabled || !playable}
      onPress={() => onSow(hole)}
      hitSlop={2}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: mark ? 3 : 2,
          borderColor: skin && !mark && !playable ? 'transparent' : ring,
          backgroundColor: skin ? 'transparent' : c.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: mine && !playable && !disabled ? (skin ? 0.8 : 0.6) : 1,
        }}
      >
        {skin ? <View style={{ position: 'absolute', left: mark ? -3 : -2, top: mark ? -3 : -2, width: size, height: size }}>{skin.behind('hole', size)}</View> : null}
        <Bump value={seeds} delay={sowDelay}>
          <View style={skin ? undefined : { flexDirection: 'row', flexWrap: 'wrap', width: size * 0.56, justifyContent: 'center', gap: 2 }}>
            {skin ? (seeds > 0 ? skin.draw('pebbles', size, size, { n: Math.min(seeds, 12), mine, seed: hole }) : null) : Array.from({ length: dots }, (_, i) => (
              <View
                key={i}
                style={[
                  { width: Math.max(4, size * 0.11), height: Math.max(4, size * 0.11), borderRadius: size * 0.055 },
                  mine ? gradientStyle([c.primary, c.primaryAlt]) : { backgroundColor: '#f7f6f8' },
                ]}
              />
            ))}
          </View>
        </Bump>
        <Text style={[typeStyle(theme, theme.typography.caption), { position: 'absolute', bottom: size * 0.04, color: c.text, fontSize: Math.max(10, size * 0.22) }, skin ? { textShadowColor: skin.color('hole', 'dark'), textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 } : null]}>{seeds}</Text>
      </View>
    </Pressable>
  );
});

export function TsoroView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<Tsoro4State>) {
  const motion = useMotion();
  // Your sowing and the computer's reply, played back seed by seed.
  const pb = usePlayback(real, tsoroFrames, motion.reduced);
  const state = pb.state;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : tsoro4PlayableHoles(state).map((h) => [h])), [state, off]);
  const play = useCallback((path: number[]) => dispatch('SOW', { hole: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, TSORO_KEY_LAYOUT);
  const sow = useCallback((hole: number) => pick.tap(hole), [pick]);
  const { events, seq } = useGameEvents(state, tsoroEvents, 'sow');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const skin = useSkin(TSORO_ID);
  const c = theme.colors;
  const accent = gameAccent(theme, TSORO_ID);

  const gap = room.width < 520 ? 4 : theme.spacing.sm;
  const pad = room.width < 520 ? theme.spacing.sm : theme.spacing.md;
  const middle = gap * 3;
  const byWidth = (room.width - pad * 2 - 4 - gap * (COLS - 1)) / COLS;
  const byHeight = (room.height - pad * 2 - 4 - gap * 2 - middle) / 4;
  const pit = Math.max(30, Math.floor(Math.min(byWidth, byHeight, 80)));

  const youGain = findEvent(events, 'seedsCaptured');
  const cpuGain = findEvent(events, 'seedsLost');
  const status = pb.busy ? labels.computerMoving : tsoroStatus(state, labels);
  const disabled = off || pick.locked;
  const last = state.lastMoves.slice(-2);
  const mark = (s: 0 | 1, hole: number): PitProps['mark'] => {
    // Holes about to be emptied by a capture being played back.
    if (pb.doomed.has(s * TSORO4_LOOP + hole)) return 'taken';
    for (const m of last) {
      if (m.captured && (m.by === 'you' ? 0 : 1) !== s && m.from.includes(hole)) return 'taken';
    }
    const own = last.find((m) => (m.by === 'you' ? 0 : 1) === s && m.hole === hole);
    return own ? own.by : null;
  };
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.you} value={state.captured[0]} align={align} icon="star" />
      <Shake trigger={cpuGain ? seq : null}>
        <Stat label={labels.computer} value={state.captured[1]} align={align} />
      </Shake>
      <Stat label={labels.moves} value={state.moves} align={align} />
    </View>
  );
  const statusEl = status ? (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  ) : null;

  const board = (
    <View
      testID="tsoro4-board"
      onLayout={room.onBoardLayout}
      style={[
        {
          padding: pad,
          gap,
          borderRadius: theme.radii.xl,
          borderWidth: 2,
          borderColor: skin ? 'transparent' : alpha(accent, 0.55),
          backgroundColor: skin ? 'transparent' : c.surface,
        },
        skin ? null : shadowStyle(theme, 'md'),
      ]}
    >
      {skin?.behind('board', pit * COLS + gap * (COLS - 1) + pad * 2, pit * 4 + gap * 2 + middle + pad * 2)}
      {TSORO_ROWS.map((holes, r) => (
        <View key={r} style={{ flexDirection: 'row', gap, marginTop: r === 2 ? middle - gap : 0 }}>
          {holes.map(({ side: s, hole }) => (
            <Pit
              labels={labels}
              key={`${s}-${hole}`}
              side={s}
              hole={hole}
              seeds={state.holes[s][hole]}
              size={pit}
              skin={skin}
              theme={theme}
              playable={s === 0 && pick.targets.has(hole)}
              mark={mark(s, hole)}
              disabled={disabled}
              onSow={sow}
            />
          ))}
        </View>
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', display: skin ? 'none' : 'flex', left: pad, right: pad, top: pad + 2 + pit * 2 + gap + middle / 2, height: 2, backgroundColor: alpha(accent, 0.45) }} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.seeds}` : ''} color={c.success} style={{ top: '40%', right: '10%' }} />
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
    </View>
  );
}
