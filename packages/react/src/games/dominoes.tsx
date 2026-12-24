import React, { CSSProperties, memo, useMemo } from 'react';
import { DOMINO_TILES, dominoEndsFor, DominoesState, dominoOptions, lineEnds } from '@sagegames/game-dominoes';
import {
  alpha,
  dominoesEvents,
  dominoesFrames,
  dominoesStatus,
  dominoesWords,
  dominoName,
  dominoSnake,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  useDominoPick,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PIPS } from './dice';
import { useBoardRoom, useGameKeys } from './views';

const DOMINOES_ID = 'game_dominoes_001';
const TABLE_MAX = 720;
const IVORY = '#fbf8f0';
const INK = '#1f2937';

/** One half of a tile: 0 to 6 pips in a square. */
function Half({ n, size }: { n: number; size: number }) {
  const pip = Math.max(2, Math.round(size * 0.16));
  return (
    <span aria-hidden style={{ position: 'relative', width: size, height: size, display: 'block', flex: 'none' }}>
      {(PIPS[n] ?? []).map(([c, r], i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            width: pip,
            height: pip,
            borderRadius: '50%',
            background: INK,
            left: Math.round(size * (0.25 + c * 0.25) - pip / 2),
            top: Math.round(size * (0.25 + r * 0.25) - pip / 2),
          }}
        />
      ))}
    </span>
  );
}

interface TileProps {
  first: number;
  second: number;
  /** Side of one half, in pixels. */
  unit: number;
  upright: boolean;
  accent: string;
  /** Face down. */
  hidden?: boolean;
  glow?: boolean;
  dim?: boolean;
  style?: CSSProperties;
}

/** A domino face: two halves split by a line, ivory with dark pips. */
export const DominoFace = memo(function DominoFace({ first, second, unit, upright, accent, hidden, glow, dim, style }: TileProps) {
  const skin = useSkin(DOMINOES_ID);
  const [w, h] = upright ? [unit, unit * 2] : [unit * 2, unit];
  if (skin) {
    return (
      <span aria-hidden style={{ display: 'block', width: w, height: h, flex: 'none', opacity: dim ? 0.55 : 1, ...style }}>
        {hidden ? skin.draw('back', w, h) : skin.draw('tile', w, h, { a: first, b: second, glow })}
      </span>
    );
  }
  const back = mix(accent, '#000000', 0.25);
  return (
    <span
      aria-hidden
      style={{
        width: upright ? unit : unit * 2,
        height: upright ? unit * 2 : unit,
        display: 'flex',
        flexDirection: upright ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 'none',
        boxSizing: 'border-box',
        borderRadius: Math.max(3, Math.round(unit * 0.16)),
        background: hidden ? `repeating-linear-gradient(135deg, ${accent}, ${accent} 4px, ${back} 4px, ${back} 8px)` : IVORY,
        border: `1px solid ${alpha('#000000', 0.25)}`,
        boxShadow: `${glow ? `0 0 0 2px ${accent}, ` : ''}0 2px 0 ${alpha('#000000', 0.25)}`,
        opacity: dim ? 0.5 : 1,
        ...style,
      }}
    >
      {hidden ? null : (
        <>
          <Half n={first} size={unit - 2} />
          <span style={upright ? { height: 1, width: '64%', flex: 'none', background: alpha(INK, 0.45) } : { width: 1, height: '64%', flex: 'none', background: alpha(INK, 0.45) }} />
          <Half n={second} size={unit - 2} />
        </>
      )}
    </span>
  );
});

export function DominoesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DominoesState>) {
  const motion = useMotion();
  // Your tile, then the computer's draws and tiles, played back one at a time.
  const pb = usePlayback(real, dominoesFrames, motion.reduced);
  const state = pb.state;
  const w = dominoesWords(labels);
  const off = !!paused || !!ended || state.over || pb.busy || state.turn !== 0;
  const options = useMemo(() => (off ? { plays: [], draw: false, pass: false, next: false } : dominoOptions(state, 0)), [state, off]);
  const playable = useMemo(() => new Set(options.plays.map((m) => m.tile)), [options]);
  const hand = state.hands[0];
  const pick = useDominoPick(state, hand, dispatch, off);
  const { events, seq } = useGameEvents(state, dominoesEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const c = theme.colors;
  const skin = useSkin(DOMINOES_ID);
  const accent = gameAccent(theme, DOMINOES_ID);

  useGameKeys((e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowright' || k === 'arrowdown') pick.setCursor((i) => Math.min(hand.length - 1, i + 1));
    else if (k === 'arrowleft' || k === 'arrowup') pick.setCursor((i) => Math.max(0, i - 1));
    else if (k === 'enter' || k === ' ') {
      if (options.next) dispatch('NEXT');
      else if (hand[pick.cursor] !== undefined) pick.tap(hand[pick.cursor]);
    } else if (k === 'l' && pick.choosing !== null) pick.end('left');
    else if (k === 'r' && pick.choosing !== null) pick.end('right');
    else if (k === 'd' && options.draw) dispatch('DRAW');
    else if (k === 'p' && options.pass) dispatch('PASS');
    else if (k === 'n' && options.next) dispatch('NEXT');
    else if (k === 'escape') pick.setChoosing(null);
    else return false;
    return true;
  }, !paused && !ended);

  const width = room.width || 320;
  const unit = Math.max(16, Math.min(30, Math.floor(width / 16)));
  const cols = Math.floor((width - 8) / unit);
  const shownLine = state.phase === 'handOver' && state.lastHand ? state.lastHand.line : state.line;
  const snake = useMemo(() => dominoSnake(shownLine, cols), [shownLine, cols]);
  const ends = lineEnds(shownLine);
  const choosingEnds = pick.choosing !== null ? dominoEndsFor(state, pick.choosing) : [];
  const lastPlayed = [...state.log].reverse().find((e) => e.kind === 'play')?.tile;
  const status = pb.busy ? labels.computerMoving : dominoesStatus(state, labels, pick.choosing !== null);
  const scored = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const reveal = state.phase === 'handOver' && state.lastHand ? state.lastHand.hands[1] : null;
  const wide = room.wide;
  const handUnit = Math.max(20, Math.min(32, Math.floor((width - 8 * 7) / 8)));
  const cpuUnit = Math.max(10, Math.round(handUnit * 0.5));

  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <div style={{ position: 'relative' }}>
        <Stat label={labels.you} value={state.scores[0]} align={wide ? 'left' : 'center'} icon="star" />
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: -6, right: -18 }} />
      </div>
      <Shake trigger={lost ? seq : null}>
        <Stat label={labels.computer} value={state.scores[1]} align={wide ? 'left' : 'center'} />
      </Shake>
      <Stat label={fmt(labels, w.hand, { n: state.hand })} value={state.target > 0 ? fmt(labels, w.target, { n: state.target }) : w.oneHand} align={wide ? 'left' : 'center'} />
    </div>
  );

  const cpuHand = (
    <div style={row(theme.spacing.md, { alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' })}>
      <div role="img" aria-label={fmt(labels, w.cpuTiles, { cpu: labels.computer, n: (reveal ?? state.hands[1]).length })} style={row(3, { flexWrap: 'wrap' })}>
        {(reveal ?? state.hands[1]).map((t, i) => {
          const [a, b] = t >= 0 ? DOMINO_TILES[t] : [0, 0];
          return <DominoFace key={i} first={a} second={b} unit={cpuUnit} upright accent={accent} hidden={!reveal} />;
        })}
      </div>
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: 'right', flex: 'none' }}>
        {w.boneyard} · {state.boneyard.length}
      </div>
    </div>
  );

  const table = (
    <div
      ref={room.board}
      data-testid="dominoes-table"
      role="list"
      aria-label={shownLine.map((d) => `${d.a}-${d.b}`).join(', ')}
      style={{
        position: 'relative',
        alignSelf: 'stretch',
        height: Math.max(unit * 3, snake.height * unit + 8),
        borderRadius: theme.radii.lg,
        isolation: 'isolate',
        ...(skin ? null : { background: mix(accent, '#000000', 0.55), boxShadow: `inset 0 0 0 1px ${alpha('#ffffff', 0.08)}`, overflow: 'hidden' }),
      }}
    >
      {skin?.behind('table', width, Math.max(unit * 3, snake.height * unit + 8))}
      <div style={{ position: 'absolute', left: Math.max(4, Math.round((width - snake.width * unit) / 2)), top: 4 }}>
        {snake.spots.map((s) => {
          const isEnd = (s.i === 0 && choosingEnds.includes('left')) || (s.i === shownLine.length - 1 && choosingEnds.includes('right'));
          return (
            <div key={s.t} role="listitem" aria-label={dominoName(s.t, labels)} style={{ position: 'absolute', left: s.x * unit, top: s.y * unit }}>
              <Pop trigger={s.t === lastPlayed ? state.logCount : null}>
                <DominoFace first={s.first} second={s.second} unit={unit} upright={s.h > s.w} accent={accent} glow={isEnd || s.t === lastPlayed} />
              </Pop>
            </div>
          );
        })}
      </div>
    </div>
  );

  const endButtons =
    pick.choosing !== null && ends ? (
      <div style={row(theme.spacing.sm, { justifyContent: 'center', flexWrap: 'wrap' })}>
        <Button compact label={fmt(labels, w.playLeft, { n: ends[0] })} onClick={() => pick.end('left')} testId="dominoes-left" />
        <Button compact label={fmt(labels, w.playRight, { n: ends[1] })} onClick={() => pick.end('right')} testId="dominoes-right" />
      </div>
    ) : null;

  const actions =
    options.draw || options.pass || options.next ? (
      <div style={row(theme.spacing.sm, { justifyContent: 'center' })}>
        {options.draw ? <Button compact label={`${w.draw} (${state.boneyard.length})`} onClick={() => dispatch('DRAW')} testId="dominoes-draw" /> : null}
        {options.pass ? <Button compact variant="secondary" label={w.pass} onClick={() => dispatch('PASS')} testId="dominoes-pass" /> : null}
        {options.next ? <Button compact label={w.nextHand} onClick={() => dispatch('NEXT')} testId="dominoes-next" /> : null}
      </div>
    ) : null;

  const yourHand = (
    <div role="group" aria-label={labels.you} style={row(8, { flexWrap: 'wrap', justifyContent: 'center', alignSelf: 'stretch', paddingTop: 10 })}>
      {hand.map((t, i) => {
        const [a, b] = DOMINO_TILES[t];
        const can = playable.has(t);
        const chosen = pick.choosing === t;
        return (
          <button
            key={t}
            type="button"
            data-testid={`dominoes-tile-${t}`}
            aria-label={`${dominoName(t, labels)}${can ? `, ${w.canPlay}` : ''}`}
            aria-pressed={chosen}
            disabled={off || !can}
            onClick={() => {
              pick.setCursor(i);
              pick.tap(t);
            }}
            style={{
              padding: 0,
              border: 'none',
              background: 'none',
              borderRadius: 6,
              cursor: can && !off ? 'pointer' : 'default',
              transform: can && !off ? `translateY(${chosen ? -10 : -4}px)` : 'none',
              transition: motion.reduced ? undefined : 'transform 140ms ease-out',
              outline: !off && pick.cursor === i ? `3px solid ${c.focus}` : 'none',
              outlineOffset: 2,
              touchAction: 'manipulation',
            }}
          >
            <DominoFace first={a} second={b} unit={handUnit} upright accent={accent} glow={chosen} dim={!off && !can} />
          </button>
        );
      })}
    </div>
  );

  const handOver = state.phase === 'handOver';
  const statusEl = status ? (
    <Pop trigger={handOver ? state.hand : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: handOver ? c.text : c.textMuted, textAlign: wide ? 'left' : 'center', fontWeight: handOver ? 700 : undefined }}>
        {status}
      </div>
    </Pop>
  ) : null;

  const main = (
    <div style={stack(theme.spacing.md, { alignItems: 'center', flex: 1, minWidth: 0, width: wide ? undefined : '100%' })}>
      {cpuHand}
      {table}
      {endButtons}
      {yourHand}
    </div>
  );

  if (wide) {
    return (
      <div ref={room.area} data-testid="dominoes" style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {main}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {statusEl}
          {actions}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{w.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} data-testid="dominoes" style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {main}
      {actions}
    </div>
  );
}
