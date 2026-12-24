import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MAHJONG_MAX_SHUFFLES, mahjongCanShuffle, mahjongFreeSlots, MahjongSolitaireState, mahjongFace } from '@sagegames/game-mahjong-solitaire';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  mahjongFaceName,
  mahjongFaceShort,
  mahjongFaceSvg,
  mahjongSolitaireEvents,
  mahjongSolitaireFrames,
  mahjongSolitaireStatus,
  mahjongSolitaireWords,
  mahjongTap,
  mahjongTileBoxes,
  mahjongTileWidth,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';

const MAHJONG_ID = 'game_mahjong_solitaire_001';
const BOARD_MAX = 920;
const FACE = '#fbf7ec';
const SIDE = '#d6c9a6';

/** react-native-svg draws the tile pictures when the app has it; otherwise a symbol and number stand in. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SvgXml: React.ComponentType<any> | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  SvgXml = require('react-native-svg').SvgXml ?? null;
} catch {
  SvgXml = null;
}

const TileFace = React.memo(function TileFace({ face, width, height }: { face: number; width: number; height: number }) {
  if (SvgXml) return <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 52">${mahjongFaceSvg(face)}</svg>`} width={width} height={height} />;
  const short = mahjongFaceShort(face);
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: short.color, fontSize: Math.max(9, Math.round(width * 0.36)), fontWeight: '700' }}>{short.text}</Text>
    </View>
  );
});

export function MahjongSolitaireView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<MahjongSolitaireState>) {
  const motion = useMotion();
  const pb = usePlayback(real, mahjongSolitaireFrames, motion.reduced);
  const state = pb.state;
  const words = mahjongSolitaireWords(labels);
  const { events, seq } = useGameEvents(real, mahjongSolitaireEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const skin = useSkin(MAHJONG_ID);
  const accent = gameAccent(theme, MAHJONG_ID);
  const c = theme.colors;
  const [selected, setSelected] = useState<number | null>(null);
  const [rejected, setRejected] = useState<{ slot: number; key: number } | null>(null);
  const off = !!paused || !!ended || real.completed || real.lost;

  useEffect(() => setSelected(null), [real.history.length, real.shufflesUsed]);

  const free = useMemo(() => new Set(mahjongFreeSlots(state)), [state]);
  const tileWidth = mahjongTileWidth(state.slots, Math.max(1, room.width), Math.max(1, room.height));
  const layout = mahjongTileBoxes(state.slots, tileWidth);
  const hint = new Set(real.hint ?? []);
  const pairsLeft = real.pairsTotal - real.history.length;
  const status = mahjongSolitaireStatus(real, selected, labels);
  const scored = events.find((e) => e.kind === 'scored');
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const tap = (slot: number) => {
    if (off || pb.busy) return;
    const out = mahjongTap(real, selected, slot);
    if (out.rejected) setRejected({ slot, key: (rejected?.key ?? 0) + 1 });
    setSelected(out.selected);
    if (out.match) dispatch('MATCH', { a: out.match[0], b: out.match[1] });
  };

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={words.pairsLeft} value={pairsLeft} align={align} />
      <View>
        <Stat label={labels.score} value={Math.max(0, real.score)} align={align} icon="star" />
        <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: 0, left: '40%' }} />
      </View>
      {real.shufflesAllowed && <Stat label={words.shufflesLeft} value={MAHJONG_MAX_SHUFFLES - real.shufflesUsed} align={align} />}
    </View>
  );

  const statusEl = (
    <Pop trigger={real.stuck ? seq : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: real.stuck || real.lost ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  );

  const buttons = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: room.wide ? 'flex-start' : 'center' }}>
      <Button compact variant="ghost" icon="bulb" label={labels.hint} onPress={() => dispatch('HINT', {})} disabled={off || real.stuck} />
      <Button compact variant="ghost" icon="back" label={words.undo} onPress={() => dispatch('UNDO', {})} disabled={off || real.history.length === 0} />
      {real.shufflesAllowed && (
        <Button compact variant={real.stuck ? 'primary' : 'ghost'} icon="sparkle" label={words.shuffle} onPress={() => dispatch('SHUFFLE', {})} disabled={off || !mahjongCanShuffle(real)} />
      )}
    </View>
  );

  const board = (
    <View onLayout={room.onBoardLayout} testID="mahjong-solitaire" accessibilityLabel={words.board} style={{ width: layout.width, height: layout.height }}>
      {state.slots
        .map((slot, i) => ({ slot, i }))
        .filter(({ i }) => state.faces[i] >= 0)
        .sort((a, b) => layout.boxes[a.i].order - layout.boxes[b.i].order)
        .map(({ slot, i }) => {
          const face = state.faces[i];
          const box = layout.boxes[i];
          const isFree = free.has(i);
          const isSelected = selected === i;
          const isHint = hint.has(i);
          const doomed = pb.doomed.has(i);
          const name = `${fmt(labels, words.tile, { name: mahjongFaceName(face, words, labels.locale), layer: slot.z + 1 })}, ${isSelected ? words.selectedTile : isFree ? words.free : words.blocked}`;
          return (
            <View key={i} style={{ position: 'absolute', left: box.left, top: box.top, width: tileWidth + layout.depth, height: layout.tileHeight + layout.depth }}>
              <Shake trigger={rejected?.slot === i ? rejected.key : null}>
                {skin ? null : <View style={{ position: 'absolute', left: layout.depth, top: layout.depth, width: tileWidth, height: layout.tileHeight, borderRadius: Math.max(3, tileWidth * 0.12), backgroundColor: SIDE }} />}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  accessibilityState={{ selected: isSelected, disabled: !isFree }}
                  testID={`mahjong-tile-${i}`}
                  disabled={off || pb.busy}
                  onPress={() => tap(i)}
                  style={{
                    width: tileWidth,
                    height: layout.tileHeight,
                    borderRadius: Math.max(3, tileWidth * 0.12),
                    borderWidth: skin ? 0 : isSelected || isHint ? 2 : 1,
                    borderColor: isSelected ? accent : isHint ? c.warning : alpha('#000000', 0.25),
                    backgroundColor: skin ? 'transparent' : isSelected ? alpha(accent, 0.22) : FACE,
                    opacity: doomed ? 0.25 : skin || isFree || off ? 1 : 0.62,
                    overflow: skin ? 'visible' : 'hidden',
                    transform: isSelected ? [{ translateY: skin ? -5 : -2 }] : undefined,
                  }}
                >
                  {skin ? skin.draw('tile', tileWidth, layout.tileHeight, { kind: mahjongFace(face).suit, rank: mahjongFace(face).rank, depth: layout.depth, blocked: !isFree && !off, ring: isSelected || isHint }) : <TileFace face={face} width={tileWidth - 2} height={layout.tileHeight - 2} />}
                </Pressable>
              </Shake>
            </View>
          );
        })}
      <Confetti fire={real.completed ? seq : null} colors={[accent, c.success, c.warning]} />
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'medium'), { color: c.textMuted }]}>{real.layoutName}</Text>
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
