import React, { useMemo, useRef } from 'react';
import { TANGRAM_BOARD, TANGRAM_GAME_ID, tangramPiecePolygon, tangramPiecesInPlace, TangramPoint, TangramState } from '@sagegames/game-tangram';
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
  tangramKey,
  tangramPath,
  tangramPieceName,
  tangramPiecePolygons,
  tangramStatus,
  tangramWords,
  useGameEvents,
  useTangramPlay,
} from '@sagegames/react-headless';
import { Button, Confetti, Pop, row, shadowCss, Shake, stack, Stat, typeStyle } from '../ui';
import { useBoardRoom, useGameKeys } from './views';

const BOARD_MAX = 620;
const W = TANGRAM_FIELD.width;
const H = TANGRAM_FIELD.height;

const points = (poly: readonly TangramPoint[]) => poly.map(([x, y]) => `${+x.toFixed(4)},${+y.toFixed(4)}`).join(' ');

export function TangramView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<TangramState>) {
  const words = tangramWords(labels);
  const { events, seq } = useGameEvents(real, tangramEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const svg = useRef<SVGSVGElement>(null);
  const c = theme.colors;
  const accent = gameAccent(theme, TANGRAM_GAME_ID);
  const over = real.completed || real.gaveUp;
  const off = !!paused || !!ended || over;
  const play = useTangramPlay(real, dispatch, off);
  const pick = play.pick;

  const inPlace = useMemo(() => tangramPiecesInPlace(real), [real]);
  const polys = useMemo(() => tangramPiecePolygons(real, play.poses), [real, play.poses]);
  const hints = useMemo(() => tangramHintPolygons(real), [real]);
  const outline = useMemo(() => tangramPath(real.outline), [real.outline]);
  const solved = findEvent(events, 'solved');

  useGameKeys((e) => tangramKey(play, e.key, e.shiftKey, () => dispatch('HINT', {})), !off);

  const at = (e: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || !box.width) return [0, 0] as const;
    return [((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H] as const;
  };
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (play.down(...at(e))) e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const drawn = play.dragging;
  const wide = room.wide;
  const align = wide ? 'left' : 'center';
  const maxW = room.width ? Math.min(room.width, room.height ? Math.max(260, (room.height * W) / H) : room.width) : BOARD_MAX;

  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={words.shape} value={real.targetName} align={align} />
      <Stat label={labels.moves} value={real.moves} align={align} />
      <Stat label={labels.hints} value={real.hintsUsed} align={align} />
      <Stat label={labels.score} value={real.score} align={align} icon="star" />
    </div>
  );

  const statusEl = (
    <Pop trigger={solved ? seq : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: real.completed ? c.success : c.textMuted, textAlign: align }}>
        {tangramStatus(real, pick !== null, labels)}
      </div>
    </Pop>
  );

  const placedPick = pick !== null && real.pieces[pick].placed;
  const buttons = (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: wide ? 'flex-start' : 'center' })}>
      <Button compact variant="ghost" label={words.turnLeft} onClick={() => play.turn(-1)} disabled={pick === null} testId="tangram-turn-left" />
      <Button compact variant="ghost" label={words.turnRight} onClick={() => play.turn(1)} disabled={pick === null} testId="tangram-turn-right" />
      <Button compact variant="ghost" label={words.flip} onClick={play.flip} disabled={pick === null} testId="tangram-flip" />
      <Button compact variant="ghost" label={words.toTray} onClick={play.toTray} disabled={!placedPick} />
      <Button compact variant="ghost" icon="bulb" label={labels.hint} onClick={() => dispatch('HINT', {})} disabled={off} />
      <Button compact variant="ghost" label={words.giveUp} onClick={() => dispatch('GIVE_UP', {})} disabled={off} />
    </div>
  );

  const board = (
    <div ref={room.board} data-testid="tangram-board" style={{ position: 'relative', width: room.width ? maxW : '100%', maxWidth: BOARD_MAX, flex: 'none' }}>
      <Shake trigger={play.bump || null}>
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          role="group"
          aria-label={fmt(labels, words.board, { name: real.targetName })}
          data-testid="tangram"
          onPointerDown={onDown}
          onPointerMove={(e) => play.move(...at(e))}
          onPointerUp={play.up}
          onPointerCancel={play.cancel}
          style={{ display: 'block', touchAction: 'none', userSelect: 'none', borderRadius: theme.radii.lg, boxShadow: shadowCss(theme, 'md'), background: mix(c.surface, accent, 0.08) }}
        >
          <rect x={0} y={0} width={TANGRAM_BOARD.width} height={TANGRAM_BOARD.height} fill={mix(c.surface, accent, 0.12)} />
          <g fill={alpha(c.text, 0.18)}>
            {Array.from({ length: (TANGRAM_BOARD.width - 1) * (TANGRAM_BOARD.height - 1) }, (_, k) => (
              <circle key={k} cx={(k % (TANGRAM_BOARD.width - 1)) + 1} cy={Math.floor(k / (TANGRAM_BOARD.width - 1)) + 1} r={0.035} />
            ))}
          </g>
          <path
            d={outline}
            fillRule="evenodd"
            fill={alpha(c.text, real.completed ? 0.15 : 0.62)}
            stroke={alpha(c.text, 0.8)}
            strokeWidth={0.04}
            strokeLinejoin="round"
            data-testid="tangram-outline"
          />
          {hints.length > 0 && (
            <g fill="none" stroke={alpha(c.surface, 0.75)} strokeWidth={0.03} strokeDasharray="0.12 0.08" data-testid="tangram-hints">
              {hints.map((poly, k) => (
                <polygon key={k} points={points(poly)} />
              ))}
            </g>
          )}
          <rect x={0.05} y={TANGRAM_FIELD.trayTop} width={W - 0.1} height={TANGRAM_FIELD.trayHeight} rx={0.2} fill={alpha(c.text, 0.06)} stroke={alpha(c.text, 0.15)} strokeWidth={0.02}>
            <title>{words.tray}</title>
          </rect>
          {play.order.map((i) => {
            if (drawn?.piece === i) return null;
            const isPick = pick === i;
            return (
              <polygon
                key={i}
                points={points(polys[i])}
                fill={TANGRAM_PIECE_COLORS[i]}
                fillOpacity={real.completed ? 1 : 0.92}
                stroke={isPick ? accent : mix(TANGRAM_PIECE_COLORS[i], '#000000', 0.35)}
                strokeWidth={isPick ? 0.09 : 0.035}
                strokeLinejoin="round"
                data-testid={`tangram-piece-${i}`}
                data-placed={real.pieces[i].placed ? 'yes' : 'no'}
                style={{ cursor: off ? 'default' : 'grab' }}
              >
                <title>{tangramPieceName(real, i, inPlace, words, labels.locale)}</title>
              </polygon>
            );
          })}
          {play.ghost && drawn && (
            <polygon
              points={points(tangramPiecePolygon({ kind: real.pieces[drawn.piece].kind, ...play.ghost }))}
              fill={alpha(TANGRAM_PIECE_COLORS[drawn.piece], 0.35)}
              stroke={accent}
              strokeWidth={0.04}
              strokeDasharray="0.15 0.1"
              style={{ pointerEvents: 'none' }}
            />
          )}
          {drawn && play.dragPolygon && (
            <polygon
              points={points(play.dragPolygon)}
              fill={TANGRAM_PIECE_COLORS[drawn.piece]}
              fillOpacity={0.8}
              stroke={accent}
              strokeWidth={0.07}
              strokeLinejoin="round"
              style={{ pointerEvents: 'none' }}
            />
          )}
        </svg>
      </Shake>
      <Confetti fire={solved ? seq : null} colors={[accent, ...TANGRAM_PIECE_COLORS.slice(0, 4)]} />
    </div>
  );

  const keys = <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: align }}>{words.keysHint}</div>;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {statusEl}
          {buttons}
          {keys}
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {buttons}
    </div>
  );
}
