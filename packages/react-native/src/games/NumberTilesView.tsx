import React, { memo, useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ntArrange, ntColour, ntIsStar, ntNumber, NumberTilesState } from '@sagegames/game-number-tiles';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  NT_COLOUR_MARKS,
  NT_TILE_COLOURS,
  ntFeed,
  ntPlayerName,
  ntSetFaces,
  ntSetLabel,
  ntTileName,
  numberTilesEvents,
  numberTilesFrames,
  numberTilesStatus,
  numberTilesWords,
  SageLabels,
  SageTheme,
  useGameEvents,
  useNtWork,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, Shake, SIDE_PANEL, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const NUMBER_TILES_ID = 'game_number_tiles_001';
const AREA_MAX = 760;

interface TileProps {
  t: number;
  size: number;
  theme: SageTheme;
  labels: SageLabels;
  face?: { n: number; colour: number };
  picked?: boolean;
  bump?: number | null;
  disabled?: boolean;
  testID?: string;
  onPress?: () => void;
}

/** One tile: its number in its colour with the colour's mark beneath, or a star. */
const Tile = memo(function Tile({ t, size, theme, labels, face, picked, bump, disabled, testID, onPress }: TileProps) {
  const c = theme.colors;
  const inks = NT_TILE_COLOURS[theme.mode];
  const star = ntIsStar(t);
  const skin = useSkin(NUMBER_TILES_ID);
  const colour = star ? (face && face.colour >= 0 ? face.colour : 4) : ntColour(t);
  const ink = inks[colour];
  const radius = Math.max(4, Math.round(size * 0.16));
  const body = skin ? (
    <View style={{ width: size, height: Math.round(size * 1.35), transform: picked ? [{ translateY: -Math.round(size * 0.2) }] : undefined }}>
      {skin.draw('tile', size, Math.round(size * 1.35), { suit: colour, n: star ? face?.n : ntNumber(t), star })}
      {picked ? <View style={{ position: 'absolute', left: -2, top: -2, right: -2, bottom: -2, borderRadius: radius + 2, borderWidth: 2, borderColor: c.primary }} /> : null}
    </View>
  ) : (
    <View
      style={{
        width: size,
        height: Math.round(size * 1.35),
        borderRadius: radius,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.mode === 'dark' ? mix(c.surfaceRaised, '#000000', 0.15) : '#fffdf6',
        borderWidth: picked ? 2 : 1,
        borderColor: picked ? c.primary : alpha(c.text, 0.18),
        transform: picked ? [{ translateY: -Math.round(size * 0.2) }] : undefined,
      }}
    >
      <Text style={{ color: ink, fontSize: Math.round(size * (star ? 0.6 : 0.54)), fontWeight: '800' }}>{star ? '★' : ntNumber(t)}</Text>
      <Text style={{ color: ink, fontSize: Math.round(size * 0.26) }}>{star ? (face ? String(face.n) : '') : NT_COLOUR_MARKS[colour]}</Text>
    </View>
  );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={ntTileName(t, labels, star ? face : undefined)}
      accessibilityState={{ selected: !!picked, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={2}
    >
      {bump ? <Pop trigger={bump}>{body}</Pop> : body}
    </Pressable>
  );
});

export function NumberTilesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<NumberTilesState>) {
  const motion = useMotion();
  // The computers' turns, played back one at a time.
  const pb = usePlayback(real, numberTilesFrames, motion.reduced);
  const state = pb.state;
  const w = numberTilesWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy || state.turn !== 0;
  const nt = useNtWork(real, dispatch, off);
  const { events, seq } = useGameEvents(state, numberTilesEvents, 'move');
  const room = useBoardFit(AREA_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(NUMBER_TILES_ID);
  const accent = gameAccent(theme, NUMBER_TILES_ID);
  const tile = Math.max(26, Math.min(42, Math.floor((room.width - 24) / 9)));
  const small = Math.max(22, Math.round(tile * 0.72));
  const caption = [typeStyle(theme, theme.typography.caption), { color: c.textMuted }];

  const showWork = !pb.busy && real.turn === 0 && !real.over;
  const sets = showWork ? nt.work.sets : state.table;
  const rack = showWork ? nt.rack : state.racks[0];
  const picked = new Set(showWork ? nt.work.picked : []);
  const last = state.log.length ? state.log[state.log.length - 1] : null;
  const fresh = useMemo(() => new Set(last && last.kind === 'play' ? (last.tiles ?? []) : []), [last]);
  const status = pb.busy ? labels.computerMoving : numberTilesStatus(real, labels, showWork ? nt.check : null, nt.work.picked.length);
  const scored = findEvent(events, 'scored');

  // The rack is drawn to fit its rows of tiles.
  const rackStep = Math.round(tile * 1.35) + 4;
  const rackRows = Math.max(1, Math.ceil(rack.length / Math.max(1, Math.floor((room.width - 12) / (tile + 4)))));
  const rackTop = Math.round(tile * 0.3);
  const rackHeight = rackTop + rackRows * rackStep + 8;
  const table = (
    <ScrollView
      testID="nt-table"
      accessibilityLabel={w.table}
      style={{ maxHeight: Math.max(tile * 5, room.height * 0.55), borderRadius: theme.radii.md, backgroundColor: skin ? alpha('#ffffff', 0.28) : mix(accent, c.surface, 0.86) }}
      contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: Math.round(tile * 0.35), padding: Math.round(tile * 0.3), minHeight: tile * 3 }}
    >
      {sets.length ? null : <Text style={caption}>{w.emptyTable}</Text>}
      {sets.map((set, i) => {
        const whole = !!ntArrange(set);
        const faces = whole ? ntSetFaces(set) : undefined;
        return (
          <View
            key={`${i}-${set[0]}`}
            testID={`nt-set-${i}`}
            accessible={false}
            accessibilityLabel={ntSetLabel(set, labels)}
            style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, padding: 3, borderRadius: theme.radii.sm, borderWidth: whole ? 0 : 2, borderColor: c.danger, backgroundColor: whole ? 'transparent' : alpha(c.danger, 0.14) }}
          >
            {set.map((t, j) => (
              <Tile key={t} t={t} size={small} theme={theme} labels={labels} face={faces?.[j]} picked={picked.has(t)} bump={fresh.has(t) ? state.logCount : null} disabled={off} testID={`nt-table-${t}`} onPress={() => nt.pick(t)} />
            ))}
            {showWork && nt.work.picked.length && !off ? <Button compact variant="ghost" label="+" accessibilityLabel={`${w.addHere} (${fmt(labels, w.set, { n: i + 1 })})`} onPress={() => nt.move(i)} testID={`nt-add-${i}`} /> : null}
          </View>
        );
      })}
    </ScrollView>
  );

  const rackEl = (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, fontWeight: '700' }]}>{w.rack}</Text>
        <Text style={caption}>{nt.work.picked.length ? fmt(labels, w.picked, { n: nt.work.picked.length }) : fmt(labels, w.tilesLeft, { n: rack.length })}</Text>
      </View>
      <View
        testID="nt-rack"
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 4,
          alignItems: 'flex-end',
          minHeight: Math.round(tile * 1.6),
          paddingTop: Math.round(tile * 0.3),
          paddingHorizontal: 8,
          paddingBottom: 8,
          borderRadius: theme.radii.md,
          ...(skin ? { height: rackHeight, alignContent: 'flex-start' as const } : { backgroundColor: theme.mode === 'dark' ? mix(accent, '#000000', 0.55) : mix(accent, '#3b2412', 0.55) }),
        }}
      >
        {skin?.behind('rack', room.width, rackHeight, { rows: rackRows, step: rackStep, top: rackTop })}
        {rack.map((t) => (
          <Tile key={t} t={t} size={tile} theme={theme} labels={labels} picked={picked.has(t)} disabled={off} testID={`nt-rack-${t}`} onPress={() => nt.pick(t)} />
        ))}
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ position: 'absolute', top: -6, right: 12 }} />
      </View>
    </View>
  );

  const buttons: React.ReactNode[] = [];
  if (!off && showWork) {
    if (nt.work.picked.length) {
      buttons.push(<Button key="new" compact label={w.newSet} onPress={() => nt.move('new')} testID="nt-new-set" />);
      if (nt.work.picked.some((t) => real.racks[0].includes(t))) buttons.push(<Button key="back" compact variant="secondary" label={w.backToRack} onPress={() => nt.move('rack')} testID="nt-back" />);
    }
    buttons.push(<Button key="play" compact label={w.play} disabled={!nt.check?.ok} onPress={nt.play} testID="nt-play" />);
    if (nt.changed) buttons.push(<Button key="undo" compact variant="secondary" label={w.undo} onPress={nt.undo} testID="nt-undo" />);
    else buttons.push(<Button key="draw" compact variant="secondary" label={real.pool.length ? w.draw : w.pass} onPress={nt.draw} testID="nt-draw" />);
    buttons.push(<Button key="sort" compact variant="ghost" label={nt.byNumber ? w.sortColour : w.sortNumber} onPress={() => nt.setByNumber(!nt.byNumber)} testID="nt-sort" />);
  }
  const actions = buttons.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: room.wide ? 'flex-start' : 'center' }}>{buttons}</View> : null;

  const players = (
    <View style={{ gap: 6, flexDirection: room.wide ? 'column' : 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
      {state.racks.map((r, p) => {
        const active = !state.over && state.turn === p;
        return (
          <View
            key={p}
            testID={`nt-player-${p}`}
            accessible
            accessibilityLabel={`${ntPlayerName(p, labels)}: ${fmt(labels, w.tilesLeft, { n: r.length })}`}
            style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 4, paddingHorizontal: 10, borderRadius: theme.radii.md, backgroundColor: active ? alpha(accent, 0.16) : c.surfaceAlt, borderWidth: 1, borderColor: active ? accent : 'transparent' }}
          >
            <Text style={[typeStyle(theme, theme.typography.caption), { color: c.text, fontWeight: '700' }]}>{ntPlayerName(p, labels)}</Text>
            <Pop trigger={r.length}>
              <Text style={[typeStyle(theme, theme.typography.caption), { color: r.length <= 2 && p > 0 ? c.danger : c.text }]}>{fmt(labels, w.tilesLeft, { n: r.length })}</Text>
            </Pop>
            {!state.opened[p] && state.opening && room.wide ? <Text style={caption}>{w.notOpened}</Text> : null}
          </View>
        );
      })}
      <Text testID="nt-pool" style={caption}>
        {state.pool.length ? fmt(labels, w.pool, { n: state.pool.length }) : w.poolEmpty}
      </Text>
    </View>
  );

  const feed = ntFeed(state, labels, room.wide ? 5 : 2);
  const feedEl = feed.length ? (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ gap: 2 }}>
      {feed.map((f) => (
        <Text key={f.n} style={[typeStyle(theme, theme.typography.caption), { color: f.by === 0 ? c.text : c.textMuted }]}>
          {f.text}
        </Text>
      ))}
    </View>
  ) : null;

  const statusEl = status ? (
    <Shake trigger={nt.check && !nt.check.ok && nt.check.reason === 'badSet' ? nt.bad.size : null}>
      <Text testID="nt-status" accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: c.text, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Shake>
  ) : null;

  const main = (
    <View onLayout={room.onBoardLayout} style={{ gap: theme.spacing.md, width: room.wide ? room.width : '100%' }}>
      {table}
      {rackEl}
    </View>
  );

  if (room.wide) {
    return (
      <View testID="number-tiles" onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {main}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {players}
          {statusEl}
          {actions}
          {feedEl}
        </View>
      </View>
    );
  }
  return (
    <View testID="number-tiles" onLayout={room.onLayout} style={{ gap: theme.spacing.md }}>
      {players}
      {feedEl}
      {main}
      {statusEl}
      {actions}
    </View>
  );
}
