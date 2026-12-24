import React, { useMemo, useRef } from 'react';
import { GestureResponderEvent, PanResponder, Text, View } from 'react-native';
import { TANGRAM_BOARD, TANGRAM_GAME_ID, tangramPiecePolygon, TangramPoint, TangramState } from '@sagegames/game-tangram';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  TANGRAM_FIELD,
  TANGRAM_PIECE_COLORS,
  tangramEvents,
  tangramHintPolygons,
  tangramPath,
  tangramPiecePolygons,
  tangramStatus,
  tangramWords,
  useGameEvents,
  useTangramPlay,
  useSkin,
  tangramFold,
} from '@sagegames/react-headless';
import { Button, Confetti, Pop, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit } from '../ui/primitives';
import { bare } from '../skin';

/** react-native-svg draws the pieces when the app has it (Expo apps do). Metro treats a require inside try as optional. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Svg: Record<string, React.ComponentType<any>> | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const lib = require('react-native-svg');
  Svg = lib && lib.Svg && lib.Polygon && lib.Path ? lib : null;
} catch {
  Svg = null;
}

const W = TANGRAM_FIELD.width;
const H = TANGRAM_FIELD.height;
const points = (poly: readonly TangramPoint[]) => poly.map(([x, y]) => `${+x.toFixed(4)},${+y.toFixed(4)}`).join(' ');

export function TangramView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<TangramState>) {
  const words = tangramWords(labels);
  const { events, seq } = useGameEvents(real, tangramEvents, 'move');
  const room = useBoardFit(620, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(TANGRAM_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, TANGRAM_GAME_ID);
  const tone = (i: number) => skin?.color(`piece${i + 1}`) ?? TANGRAM_PIECE_COLORS[i];
  const over = real.completed || real.gaveUp;
  const off = !!paused || !!ended || over;
  const play = useTangramPlay(real, dispatch, off);
  const pick = play.pick;
  const solved = findEvent(events, 'solved');
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const textAlign = room.wide ? ('left' as const) : ('center' as const);

  const width = Math.max(1, Math.floor(Math.min(room.width, (room.height * W) / H)));
  const height = Math.round((width * H) / W);
  const polys = useMemo(() => tangramPiecePolygons(real, play.poses), [real, play.poses]);
  const hints = useMemo(() => tangramHintPolygons(real), [real]);
  const outline = useMemo(() => tangramPath(real.outline), [real.outline]);

  // The drawing never takes touches, so locationX/Y are relative to the board itself.
  const playRef = useRef(play);
  playRef.current = play;
  const scaleRef = useRef(width);
  scaleRef.current = width;
  const at = (e: GestureResponderEvent) => [(e.nativeEvent.locationX / scaleRef.current) * W, (e.nativeEvent.locationY / scaleRef.current) * W] as const;
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          playRef.current.down(...at(e));
        },
        onPanResponderMove: (e) => playRef.current.move(...at(e)),
        onPanResponderRelease: () => playRef.current.up(),
        onPanResponderTerminate: () => playRef.current.cancel(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={words.shape} value={real.targetName} align={align} />
      <Stat label={labels.moves} value={real.moves} align={align} />
      <Stat label={labels.hints} value={real.hintsUsed} align={align} />
      <Stat label={labels.score} value={real.score} align={align} icon="star" />
    </View>
  );

  const statusEl = (
    <Pop trigger={solved ? seq : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: real.completed ? c.success : c.textMuted, textAlign }]}>
        {tangramStatus(real, pick !== null, labels)}
      </Text>
    </Pop>
  );

  const placedPick = pick !== null && real.pieces[pick].placed;
  const buttons = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: align }}>
      <Button compact variant="ghost" label={words.turnLeft} onPress={() => play.turn(-1)} disabled={pick === null} testID="tangram-turn-left" />
      <Button compact variant="ghost" label={words.turnRight} onPress={() => play.turn(1)} disabled={pick === null} testID="tangram-turn-right" />
      <Button compact variant="ghost" label={words.flip} onPress={play.flip} disabled={pick === null} testID="tangram-flip" />
      <Button compact variant="ghost" label={words.toTray} onPress={play.toTray} disabled={!placedPick} />
      <Button compact variant="ghost" icon="bulb" label={labels.hint} onPress={() => dispatch('HINT', {})} disabled={off} />
      <Button compact variant="ghost" label={words.giveUp} onPress={() => dispatch('GIVE_UP', {})} disabled={off} />
    </View>
  );

  const S = Svg;
  const drawn = play.dragging;
  const drawing = S ? (
    <S.Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} pointerEvents="none">
      <S.Rect x={0} y={0} width={TANGRAM_BOARD.width} height={TANGRAM_BOARD.height} fill={skin ? 'none' : mix(c.surface, accent, 0.12)} />
      <S.Path d={outline} fillRule="evenodd" fill={alpha(skin?.color('outline') ?? c.text, real.completed ? 0.15 : skin ? 0.45 : 0.62)} stroke={alpha(skin?.color('outline') ?? c.text, 0.8)} strokeDasharray={skin ? '0.16 0.12' : undefined} strokeWidth={0.04} strokeLinejoin="round" />
      {hints.map((poly, k) => (
        <S.Polygon key={`h${k}`} points={points(poly)} fill="none" stroke={alpha(c.surface, 0.75)} strokeWidth={0.03} strokeDasharray="0.12 0.08" />
      ))}
      <S.Rect x={0.05} y={TANGRAM_FIELD.trayTop} width={W - 0.1} height={TANGRAM_FIELD.trayHeight} rx={0.2} fill={skin ? 'none' : alpha(c.text, 0.06)} stroke={skin ? 'none' : alpha(c.text, 0.15)} strokeWidth={0.02} />
      {play.order.map((i) =>
        drawn?.piece === i ? null : (
          <React.Fragment key={i}>
            {skin && skin.look.shadow > 0 ? <S.Polygon points={points(polys[i].map(([x, y]) => [x + 0.05, y + 0.08] as const))} fill="#000000" fillOpacity={Math.min(1, 0.28 * skin.look.shadow)} /> : null}
            <S.Polygon
              points={points(polys[i])}
              fill={tone(i)}
              fillOpacity={real.completed || skin ? 1 : 0.92}
              stroke={pick === i ? accent : mix(tone(i), '#000000', 0.35)}
              strokeWidth={pick === i ? 0.09 : 0.035}
              strokeLinejoin="round"
            />
            {skin?.on('folds') ? <S.Polygon points={points(tangramFold(polys[i]))} fill="#ffffff" fillOpacity={0.2} /> : null}
          </React.Fragment>
        )
      )}
      {drawn && play.ghost && (
        <S.Polygon
          points={points(tangramPiecePolygon({ kind: real.pieces[drawn.piece].kind, ...play.ghost }))}
          fill={alpha(tone(drawn.piece), 0.35)}
          stroke={accent}
          strokeWidth={0.04}
          strokeDasharray="0.15 0.1"
        />
      )}
      {drawn && play.dragPolygon && (
        <S.Polygon points={points(play.dragPolygon)} fill={tone(drawn.piece)} fillOpacity={0.8} stroke={accent} strokeWidth={0.07} strokeLinejoin="round" />
      )}
    </S.Svg>
  ) : (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.md }}>
      <Text style={[typeStyle(theme, theme.typography.body), { color: c.textMuted, textAlign: 'center' }]}>{fmt(labels, words.board, { name: real.targetName })}</Text>
    </View>
  );

  const board = (
    <Shake trigger={play.bump || null}>
      <View
        onLayout={room.onBoardLayout}
        testID="tangram"
        accessibilityLabel={fmt(labels, words.board, { name: real.targetName })}
        style={[{ width, height, borderRadius: theme.radii.lg, overflow: skin ? 'visible' : 'hidden', backgroundColor: mix(c.surface, accent, 0.08) }, skin ? bare : shadowStyle(theme, 'md')]}
        {...(S && !off ? responder.panHandlers : {})}
      >
        {skin?.behind('mat', width, height, { top: Math.round((width * TANGRAM_FIELD.trayTop) / W) })}
        <View pointerEvents="none">{drawing}</View>
        <Confetti fire={solved ? seq : null} colors={[accent, ...TANGRAM_PIECE_COLORS.slice(0, 4)]} />
      </View>
    </Shake>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {buttons}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {buttons}
    </View>
  );
}
