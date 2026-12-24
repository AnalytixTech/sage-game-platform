import React, { useEffect, useMemo, useState } from 'react';
import { MAHJONG_MAX_SHUFFLES, mahjongCanShuffle, mahjongFreeSlots, MahjongSolitaireState, mahjongFace } from '@sagegames/game-mahjong-solitaire';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  mahjongFaceName,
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
import { Button, Confetti, FloatUp, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const MAHJONG_ID = 'game_mahjong_solitaire_001';
const BOARD_MAX = 920;
const FACE = '#fbf7ec';
const SIDE = '#d6c9a6';

export function MahjongSolitaireView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<MahjongSolitaireState>) {
  const motion = useMotion();
  const pb = usePlayback(real, mahjongSolitaireFrames, motion.reduced);
  const state = pb.state;
  const words = mahjongSolitaireWords(labels);
  const { events, seq } = useGameEvents(real, mahjongSolitaireEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const skin = useSkin(MAHJONG_ID);
  const accent = gameAccent(theme, MAHJONG_ID);
  const c = theme.colors;
  const [selected, setSelected] = useState<number | null>(null);
  const [rejected, setRejected] = useState<{ slot: number; key: number } | null>(null);
  const off = !!paused || !!ended || real.completed || real.lost;

  // A selection never outlives its tile (undo, shuffle).
  useEffect(() => setSelected(null), [real.history.length, real.shufflesUsed]);

  const free = useMemo(() => new Set(mahjongFreeSlots(state)), [state]);
  const tileWidth = room.width ? mahjongTileWidth(state.slots, room.width, Math.max(BOARD_MIN, room.height)) : 0;
  const layout = tileWidth ? mahjongTileBoxes(state.slots, tileWidth) : null;
  const hint = new Set(real.hint ?? []);
  const pairsLeft = real.pairsTotal - real.history.length;
  const status = mahjongSolitaireStatus(real, selected, labels);
  const scored = events.find((e) => e.kind === 'scored');

  const tap = (slot: number) => {
    if (off || pb.busy) return;
    const out = mahjongTap(real, selected, slot);
    if (out.rejected) setRejected({ slot, key: (rejected?.key ?? 0) + 1 });
    setSelected(out.selected);
    if (out.match) dispatch('MATCH', { a: out.match[0], b: out.match[1] });
  };

  useGameKeys((e) => {
    const key = e.key.toLowerCase();
    if (key === 'h') dispatch('HINT', {});
    else if (key === 'u') dispatch('UNDO', {});
    else if (key === 's' && mahjongCanShuffle(real)) dispatch('SHUFFLE', {});
    else if (e.key === 'Escape') setSelected(null);
    else return false;
    return true;
  }, !off);

  const wide = room.wide;
  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={words.pairsLeft} value={pairsLeft} align={wide ? 'left' : 'center'} />
      <div style={{ position: 'relative' }}>
        <Stat label={labels.score} value={Math.max(0, real.score)} align={wide ? 'left' : 'center'} icon="star" />
        <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: 0, left: '50%' }} />
      </div>
      {real.shufflesAllowed && <Stat label={words.shufflesLeft} value={MAHJONG_MAX_SHUFFLES - real.shufflesUsed} align={wide ? 'left' : 'center'} />}
    </div>
  );

  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: real.stuck || real.lost ? c.warning : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
      {status}
    </div>
  );

  const buttons = (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>
      <Button compact variant="ghost" icon="bulb" label={labels.hint} onClick={() => dispatch('HINT', {})} disabled={off || real.stuck} />
      <Button compact variant="ghost" icon="back" label={words.undo} onClick={() => dispatch('UNDO', {})} disabled={off || real.history.length === 0} />
      {real.shufflesAllowed && (
        <Button
          compact
          variant={real.stuck ? 'primary' : 'ghost'}
          icon="sparkle"
          label={words.shuffle}
          onClick={() => dispatch('SHUFFLE', {})}
          disabled={off || !mahjongCanShuffle(real)}
        />
      )}
    </div>
  );

  const board = layout ? (
    <div
      ref={room.board}
      role="group"
      aria-label={words.board}
      data-testid="mahjong-solitaire"
      // The tiles' stacking order runs into the thousands: keep it inside the board.
      style={{ position: 'relative', isolation: 'isolate', width: layout.width, height: layout.height, flex: 'none', margin: '0 auto' }}
    >
      {state.slots.map((slot, i) => {
        const face = state.faces[i];
        if (face < 0) return null;
        const box = layout.boxes[i];
        const isFree = free.has(i);
        const isSelected = selected === i;
        const isHint = hint.has(i);
        const doomed = pb.doomed.has(i);
        const name = `${fmt(labels, words.tile, { name: mahjongFaceName(face, words, labels.locale), layer: slot.z + 1 })}, ${isSelected ? words.selectedTile : isFree ? words.free : words.blocked}`;
        const edge = isSelected ? accent : isHint ? c.warning : alpha('#000000', 0.25);
        return (
          <div key={i} style={{ position: 'absolute', left: box.left, top: box.top, zIndex: box.order, width: tileWidth, height: layout.tileHeight }}>
            <Shake trigger={rejected?.slot === i ? rejected.key : null}>
              <button
                type="button"
                aria-label={name}
                aria-pressed={isSelected}
                data-testid={`mahjong-tile-${i}`}
                disabled={off || pb.busy}
                onClick={() => tap(i)}
                style={{
                  display: 'block',
                  width: tileWidth,
                  height: layout.tileHeight,
                  padding: 0,
                  border: skin ? 'none' : `${isSelected || isHint ? 2 : 1}px solid ${edge}`,
                  borderRadius: Math.max(3, tileWidth * 0.12),
                  background: skin ? 'none' : isSelected ? alpha(accent, 0.18) : FACE,
                  boxShadow: skin ? 'none' : `${layout.depth}px ${layout.depth}px 0 ${SIDE}, ${layout.depth + 1}px ${layout.depth + 1}px 0 ${alpha('#000000', 0.25)}${isHint ? `, 0 0 0 3px ${alpha(c.warning, 0.45)}` : ''}`,
                  filter: skin || isFree || off ? undefined : 'brightness(0.72) saturate(0.7)',
                  opacity: doomed ? 0 : 1,
                  transform: doomed ? 'scale(0.6)' : isSelected ? (skin ? 'translateY(-5px) scale(1.06)' : 'translateY(-2px)') : undefined,
                  transition: motion.reduced ? undefined : `opacity ${motion.ms('base')}ms, transform ${motion.ms('base')}ms`,
                  cursor: isFree ? 'pointer' : 'default',
                  animation: isHint && !motion.reduced ? 'sg-pulse 1.04s ease-in-out infinite' : undefined,
                }}
              >
                {skin ? (
                  skin.draw('tile', tileWidth, layout.tileHeight, { kind: mahjongFace(face).suit, rank: mahjongFace(face).rank, depth: layout.depth, blocked: !isFree && !off, ring: isSelected || isHint })
                ) : (
                  <svg viewBox="0 0 40 52" width="100%" height="100%" aria-hidden dangerouslySetInnerHTML={{ __html: mahjongFaceSvg(face) }} />
                )}
              </button>
            </Shake>
          </div>
        );
      })}
      <Confetti fire={real.completed ? seq : null} colors={[accent, c.success, c.warning]} />
    </div>
  ) : (
    <div ref={room.board} data-testid="mahjong-solitaire" />
  );

  const boardEl = <div style={{ boxShadow: shadowCss(theme, 'none'), width: '100%', display: 'flex', justifyContent: 'center' }}>{board}</div>;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        <div style={{ flex: 1, minWidth: 0 }}>{boardEl}</div>
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{real.layoutName}</div>
          {stats}
          <Pop trigger={real.stuck ? seq : null}>{statusEl}</Pop>
          {buttons}
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      <Pop trigger={real.stuck ? seq : null}>{statusEl}</Pop>
      {boardEl}
      {buttons}
    </div>
  );
}
