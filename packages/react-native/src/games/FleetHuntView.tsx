import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { FLEET_CELLS, FLEET_HUNT_GAME_ID, FLEET_SHIPS, FLEET_SIZE, FleetHuntState, FleetMark, fleetShotsAllowed } from '@sagegames/game-fleet-hunt';
import {
  alpha,
  findEvent,
  fleetHuntAfloat,
  fleetHuntCellLabel,
  fleetHuntEnemyShown,
  fleetHuntEnemySunk,
  fleetHuntEvents,
  fleetHuntFrames,
  fleetHuntLastShots,
  fleetHuntNextShip,
  fleetHuntPlacement,
  fleetHuntShipAt,
  fleetHuntStatus,
  fleetHuntWords,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageLabels,
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const BOARD_MAX = 560;

/** A shot mark drawn with views: a dot for a miss, a red burst for a hit, a white cross on a sunk ship. */
function MarkGlyph({ mark, size, theme }: { mark: FleetMark; size: number; theme: SageTheme }) {
  const skin = useSkin(FLEET_HUNT_GAME_ID);
  if (skin) return mark === 0 ? null : skin.draw(mark === 1 ? 'miss' : 'hit', size * 0.9, size * 0.9, { sunk: mark === 3 });
  const c = theme.colors;
  if (mark === 1) {
    const d = Math.max(4, size * 0.24);
    return <View style={{ width: d, height: d, borderRadius: d, backgroundColor: alpha(c.text, 0.45) }} />;
  }
  if (mark === 2) {
    const d = size * 0.6;
    return (
      <View style={{ width: d, height: d, alignItems: 'center', justifyContent: 'center' }}>
        {[0, 45].map((deg) => (
          <View key={deg} style={{ position: 'absolute', width: d * 0.8, height: d * 0.8, backgroundColor: c.danger, transform: [{ rotate: `${deg}deg` }] }} />
        ))}
        <View style={{ width: d * 0.34, height: d * 0.34, borderRadius: d, backgroundColor: '#ffd36b' }} />
      </View>
    );
  }
  if (mark === 3) {
    const d = size * 0.6;
    return (
      <View style={{ width: d, height: d, alignItems: 'center', justifyContent: 'center' }}>
        {[45, -45].map((deg) => (
          <View key={deg} style={{ position: 'absolute', width: d, height: Math.max(2, d * 0.16), borderRadius: d, backgroundColor: '#ffffff', transform: [{ rotate: `${deg}deg` }] }} />
        ))}
      </View>
    );
  }
  return null;
}

interface CellProps {
  cell: number;
  size: number;
  theme: SageTheme;
  sea: string;
  label: string;
  mark: FleetMark;
  hull: 0 | 1 | 2;
  ghost: 0 | 1 | 2;
  aimed: boolean;
  recent: boolean;
  open: boolean;
  shipColor: string;
  onTap: (cell: number) => void;
}

const SeaCell = memo(function SeaCell({ cell, size, theme, sea, label, mark, hull, ghost, aimed, recent, open, shipColor, onTap }: CellProps) {
  const c = theme.colors;
  const pad = Math.max(1, Math.round(size * 0.06));
  const skin = useSkin(FLEET_HUNT_GAME_ID);
  const bg =
    skin && !ghost ? 'transparent' : hull === 2 ? mix(shipColor, '#1b1f27', 0.55) : hull === 1 ? shipColor : ghost === 1 ? alpha(c.success, 0.55) : ghost === 2 ? alpha(c.danger, 0.45) : mark === 0 ? sea : mix(sea, '#ffffff', 0.12);
  return (
    <Pressable
      testID={`fleet-cell-${cell}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !open, selected: aimed }}
      disabled={!open}
      onPress={() => onTap(cell)}
      style={{ width: size, height: size, padding: pad }}
    >
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: hull ? Math.round(size * 0.3) : Math.max(2, Math.round(size * 0.14)),
          backgroundColor: bg,
          borderWidth: aimed || recent ? 2 : 0,
          borderColor: aimed ? c.warning : alpha('#ffffff', 0.7),
        }}
      >
        <Pop trigger={mark || null}>
          {aimed && mark === 0 && skin ? (
            skin.draw('aim', size * 0.7)
          ) : aimed && mark === 0 ? (
            <View style={{ width: size * 0.5, height: size * 0.5, borderRadius: size, borderWidth: 2, borderColor: c.warning }} />
          ) : (
            <MarkGlyph mark={mark} size={size} theme={theme} />
          )}
        </Pop>
      </View>
    </Pressable>
  );
});

interface SeaProps {
  testID: string;
  name: string;
  width: number;
  theme: SageTheme;
  labels: SageLabels;
  accent: string;
  marks: readonly FleetMark[];
  ships: readonly (readonly number[])[];
  own: boolean;
  ghost?: { cells: number[]; ok: boolean } | null;
  aimed?: ReadonlySet<number>;
  recent?: ReadonlySet<number>;
  open: (cell: number) => boolean;
  onTap: (cell: number) => void;
}

function Sea({ testID, name, width, theme, labels, accent, marks, ships, own, ghost, aimed, recent, open, onTap }: SeaProps) {
  const cell = Math.max(8, Math.floor((width - 4) / FLEET_SIZE));
  const sea = mix(accent, '#0e3a5c', 0.78);
  const shipAt = useMemo(() => fleetHuntShipAt(ships), [ships]);
  const skin = useSkin(FLEET_HUNT_GAME_ID);
  const ghostSet = useMemo(() => new Set(ghost?.cells ?? []), [ghost]);
  const shipColor = mix(accent, '#c9ced6', 0.55);
  return (
    <View
      testID={testID}
      accessibilityLabel={fmt(labels, fleetHuntWords(labels).a11ySea, { name })}
      style={{ width: cell * FLEET_SIZE + 4, padding: 2, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : mix(sea, '#000000', 0.25), flexDirection: 'row', flexWrap: 'wrap' }}
    >
      {skin?.behind('board', cell * FLEET_SIZE + 4)}
      {skin
        ? ships.map((at, i) => {
            if (!at.length) return null;
            const down = at.length > 1 && at[1] - at[0] === FLEET_SIZE;
            return (
              <View key={`s${i}`} pointerEvents="none" style={{ position: 'absolute', left: 2 + (at[0] % FLEET_SIZE) * cell, top: 2 + Math.floor(at[0] / FLEET_SIZE) * cell }}>
                {skin.draw('ship', down ? cell : cell * at.length, down ? cell * at.length : cell, { down, sunk: at.every((q) => marks[q] === 3) })}
              </View>
            );
          })
        : null}
      {Array.from({ length: FLEET_CELLS }, (_, p) => {
        const ship = shipAt[p];
        const hull: 0 | 1 | 2 = ship < 0 ? 0 : ships[ship].every((q) => marks[q] === 3) ? 2 : 1;
        return (
          <SeaCell
            key={p}
            cell={p}
            size={cell}
            theme={theme}
            sea={sea}
            label={fleetHuntCellLabel(labels, p, marks[p], own ? ship : -1, aimed?.has(p))}
            mark={marks[p]}
            hull={hull}
            ghost={ghostSet.has(p) ? (ghost!.ok ? 1 : 2) : 0}
            aimed={!!aimed?.has(p)}
            recent={!!recent?.has(p)}
            open={open(p)}
            shipColor={shipColor}
            onTap={onTap}
          />
        );
      })}
    </View>
  );
}

export function FleetHuntView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FleetHuntState>) {
  const motion = useMotion();
  const pb = usePlayback(real, fleetHuntFrames, motion.reduced);
  const state = pb.state;
  const t = fleetHuntWords(labels);
  const c = theme.colors;
  const accent = gameAccent(theme, FLEET_HUNT_GAME_ID);
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const { events, seq } = useGameEvents(state, fleetHuntEvents, 'move');
  const off = !!paused || !!ended || state.over || pb.busy;
  const setup = state.phase === 'setup';
  const placing = setup && !state.ready && !off;
  const battle = state.phase === 'battle' && !off;

  const [ship, setShip] = useState<number>(() => fleetHuntNextShip(state) ?? 0);
  const [down, setDown] = useState(false);
  const [aimed, setAimed] = useState<number[]>([]);
  const allowed = state.phase === 'battle' ? fleetShotsAllowed(state, 'you') : 1;

  useEffect(() => setAimed([]), [state.plies]);
  useEffect(() => {
    if (state.ships[ship]?.length) {
      const next = fleetHuntNextShip(state);
      if (next !== null) setShip(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ships]);

  const fire = useCallback((cells: number[]) => dispatch('FIRE', { cells }), [dispatch]);
  const shipAt = useMemo(() => fleetHuntShipAt(state.ships), [state.ships]);

  const tapOwn = useCallback(
    (cell: number) => {
      if (!placing) return;
      const there = shipAt[cell];
      if (there >= 0 && there !== ship) {
        setShip(there);
        setDown(state.ships[there].length > 1 && state.ships[there][1] - state.ships[there][0] === FLEET_SIZE);
        return;
      }
      dispatch('PLACE', { ship, cell, down });
    },
    [placing, shipAt, ship, down, dispatch, state.ships]
  );

  const tapEnemy = useCallback(
    (cell: number) => {
      if (!battle || state.yourMarks[cell] !== 0) return;
      if (allowed <= 1) {
        fire([cell]);
        return;
      }
      setAimed((list) => (list.includes(cell) ? list.filter((x) => x !== cell) : list.length < allowed ? [...list, cell] : list));
    },
    [battle, state.yourMarks, allowed, fire]
  );

  const width = Math.max(1, Math.floor(Math.min(room.width, room.height)));
  const status = pb.busy ? labels.computerMoving : fleetHuntStatus(state, aimed.length, labels);
  const [yoursAfloat, theirsAfloat] = fleetHuntAfloat(state);
  const recent = fleetHuntLastShots(state);
  const sank = findEvent(events, 'piecesCaptured');
  const lost = findEvent(events, 'piecesLost');
  const won = state.over && state.outcome === 'win';
  const wide = room.wide;
  const align = wide ? ('flex-start' as const) : ('center' as const);
  const aimedSet = useMemo(() => new Set(aimed), [aimed]);
  const enemySunk = fleetHuntEnemySunk(state);
  const caption = (text: string) => <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, textAlign: wide ? 'left' : 'center' }]}>{text}</Text>;

  const stats = (
    <View style={wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      {setup ? (
        <>
          <Stat label={t.afloat} value={`${state.ships.filter((s) => s.length).length}/${FLEET_SHIPS.length}`} align={align} />
          <Stat label={labels.moves} value={state.moves} align={align} />
        </>
      ) : (
        <>
          <Stat label={t.shipsLeft} value={theirsAfloat} align={align} icon="star" />
          <Stat label={t.afloat} value={yoursAfloat} align={align} />
          <Stat label={t.hits} value={`${state.hits}/${state.shots}`} align={align} />
        </>
      )}
    </View>
  );
  const statusEl = status ? (
    <Pop trigger={sank || lost ? seq : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: lost ? c.warning : sank ? c.success : c.textMuted, textAlign: wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  ) : null;

  const setupTools = (
    <View style={{ gap: theme.spacing.sm, alignItems: wide ? 'stretch' : 'center' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, justifyContent: wide ? 'flex-start' : 'center' }}>
        {FLEET_SHIPS.map((s, i) => (
          <Button
            key={s.id}
            compact
            variant={i === ship ? 'primary' : 'secondary'}
            label={`${s.name} ${s.size}`}
            accessibilityLabel={fmt(labels, t.a11yShipButton, { ship: s.name, size: s.size, state: state.ships[i].length ? t.placed : t.notPlaced })}
            onPress={() => setShip(i)}
            disabled={!placing}
            testID={`fleet-ship-${i}`}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: wide ? 'flex-start' : 'center' }}>
        <Button compact variant="ghost" label={`${t.turn}: ${down ? t.down : t.across}`} onPress={() => setDown((d) => !d)} disabled={!placing} />
        <Button compact variant="secondary" label={t.shuffle} onPress={() => dispatch('AUTO', {})} disabled={!placing} />
        <Button compact label={t.start} onPress={() => dispatch('START', {})} disabled={!placing || state.ships.some((s) => !s.length)} />
      </View>
    </View>
  );
  const battleTools =
    allowed > 1 && !state.over ? (
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: wide ? 'flex-start' : 'center' }}>
        <Button compact variant="ghost" label={t.clear} onPress={() => setAimed([])} disabled={!battle || !aimed.length} />
        <Button compact label={`${t.fire} ${aimed.length}/${allowed}`} onPress={() => fire(aimed)} disabled={!battle || aimed.length !== allowed} />
      </View>
    ) : null;
  const enemyList = !setup ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, justifyContent: wide ? 'flex-start' : 'center' }}>
      {FLEET_SHIPS.map((s, i) => (
        <Text
          key={s.id}
          style={[
            typeStyle(theme, theme.typography.caption),
            {
              color: enemySunk[i] ? c.textMuted : c.text,
              textDecorationLine: enemySunk[i] ? 'line-through' : 'none',
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: theme.radii.sm,
              backgroundColor: alpha(accent, enemySunk[i] ? 0.06 : 0.16),
            },
          ]}
        >
          {s.name} {s.size}
        </Text>
      ))}
    </View>
  ) : null;

  const own = (w: number) => (
    <Shake trigger={lost ? seq : null}>
      <Sea
        testID="fleet-own-sea"
        name={t.yours}
        width={w}
        theme={theme}
        labels={labels}
        accent={accent}
        marks={state.cpuMarks}
        ships={state.ships}
        own
        recent={recent.yours}
        open={() => placing}
        onTap={tapOwn}
      />
    </Shake>
  );
  const enemy = (w: number) => (
    <View>
      <Sea
        testID="fleet-enemy-sea"
        name={t.enemy}
        width={w}
        theme={theme}
        labels={labels}
        accent={accent}
        marks={state.yourMarks}
        ships={fleetHuntEnemyShown(state)}
        own={false}
        aimed={aimedSet}
        recent={recent.enemy}
        open={(p) => battle && state.yourMarks[p] === 0}
        onTap={tapEnemy}
      />
      <FloatUp trigger={sank ? seq : null} text={sank ? '+1' : ''} color={c.success} style={{ top: '10%', right: '10%' }} />
      <Confetti fire={won ? seq : null} />
    </View>
  );

  const boards = setup ? (
    <View onLayout={room.onBoardLayout}>{own(width)}</View>
  ) : wide ? (
    <View onLayout={room.onBoardLayout}>{enemy(width)}</View>
  ) : (
    <View onLayout={room.onBoardLayout} style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
      {enemy(width)}
      {caption(t.yours)}
      {own(Math.round(width * 0.62))}
    </View>
  );

  if (wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {boards}
        <ScrollView style={{ width: SIDE_PANEL, flexGrow: 0 }} contentContainerStyle={{ gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {setup ? setupTools : battleTools}
          {enemyList}
          {!setup ? (
            <>
              {caption(t.yours)}
              {own(SIDE_PANEL - 20)}
            </>
          ) : null}
        </ScrollView>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {enemyList}
      {boards}
      {setup ? setupTools : battleTools}
    </View>
  );
}
