import React, { CSSProperties } from 'react';
import { heartsPassTarget, HeartsState, heartsTrickWinner } from '@sagegames/game-hearts';
import {
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  heartsCardName,
  heartsEntryText,
  heartsEvents,
  heartsFrames,
  heartsPassLabel,
  heartsSeatName,
  heartsStatus,
  heartsWords,
  mix,
  useGameEvents,
  useHearts,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PlayingCard, CardSkin } from './cards';
import { CardHand, Seat, SuitMark, TrickArea } from './crazyEights/table';
import { useBoardRoom, useGameKeys } from './views';

const ID = 'game_hearts_001';
const TABLE_MAX = 660;

export function HeartsView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<HeartsState>) {
  const motion = useMotion();
  // Your card and each computer card after it, played back one at a time.
  const pb = usePlayback(real, heartsFrames, motion.reduced);
  const state = pb.state;
  const table = useHearts(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, heartsEvents, 'card');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const t = heartsWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);

  useGameKeys((e) => table.onKey(e.key), !paused && !ended);

  const width = room.width || 320;
  const inner = width - theme.spacing.md * 2;
  const cardW = Math.max(44, Math.min(74, Math.floor(inner / 6.5)));
  const trickW = Math.max(42, Math.min(70, Math.floor(inner / 7)));
  // Wide tables seat west and east beside the trick; narrow ones put all three seats on top.
  const cross = inner >= 520;
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : heartsStatus(state, table.picked.length, labels);
  const lost = findEvent(events, 'pointsLost');
  const moonShot = findEvent(events, 'scored');
  const cardName = (card: number) => heartsCardName(card, t);
  const seatName = (p: number) => heartsSeatName(p, labels);
  const news = table.since
    .map((e) => heartsEntryText(e, labels))
    .filter((x): x is string => !!x)
    .slice(-4);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const lastBy = pb.busy ? state.log[state.log.length - 1]?.by : undefined;
  const winner = state.trick.length === 4 ? heartsTrickWinner(state.trick) : null;

  const seat = (p: number, style?: CSSProperties) => {
    const points = fmt(labels, t.seatPoints, { now: state.handPoints[p], total: state.scores[p] });
    return (
      <Seat
        key={p}
        testId={`hearts-seat-${p}`}
        name={seatName(p)}
        count={state.hands[p].length}
        countLabel={`${fmt(labels, labels.a11yCardCount, { n: state.hands[p].length })}, ${points}`}
        detail={points}
        active={lastBy === p || (!pb.busy && !state.over && state.phase === 'play' && state.turn === p)}
        theme={theme}
        accent={accent}
        style={style}
      />
    );
  };

  const centreNote = (
    <div style={stack(4, { alignItems: 'center', ...typeStyle(theme, theme.typography.caption), color: c.textMuted, fontWeight: 700, textAlign: 'center' })}>
      <SuitMark suit="H" />
      <span>{state.phase === 'pass' ? heartsPassLabel(state, labels) : state.heartsBroken ? t.heartsBroken : t.heartsWhole}</span>
    </div>
  );
  const trickEl = <TrickArea trick={state.trick} cardW={trickW} theme={theme} seatName={seatName} cardName={cardName} winner={winner} testId="hearts-trick" label={t.trick} center={centreNote} />;

  const top = cross ? (
    seat(2)
  ) : (
    <div style={row(6, { justifyContent: 'center', alignSelf: 'stretch' })}>{[1, 2, 3].map((p) => seat(p, { minWidth: 0, flex: '1 1 0', padding: 6 }))}</div>
  );
  const middle = cross ? (
    <div style={row(theme.spacing.sm, { alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' })}>
      {seat(1)}
      {trickEl}
      {seat(3)}
    </div>
  ) : (
    trickEl
  );

  const hand = (
    <Shake trigger={lost ? seq : null}>
      <CardHand
        testId="hearts-hand"
        label={labels.cards}
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card, k) => {
          const picked = table.picked.includes(card);
          const can = !disabled && (table.passing || table.playable.has(card));
          const atCursor = !disabled && table.cursor === k;
          return (
            <PlayingCard
              card={card}
              width={cardW}
              theme={theme}
              accent={accent}
              highlight={(can && !table.passing) || (atCursor && table.passing)}
              selected={picked || (atCursor && !table.passing)}
              dimmed={!disabled && !can}
              onPress={() => table.tapCard(card)}
              disabled={disabled}
              label={`${cardName(card)}${picked ? `, ${labels.a11yOn}` : ''}${!table.passing && can ? `, ${labels.a11yCanPlay}` : ''}`}
              testId={`hearts-card-${card}`}
            />
          );
        }}
      />
    </Shake>
  );

  const passButton = table.passing ? (
    <Button label={fmt(labels, t.passButton, { who: seatName(heartsPassTarget(0, state.passDir)) })} onClick={table.pass} disabled={!table.canPass} compact testId="hearts-pass" />
  ) : null;

  const statusEl = status ? (
    <Pop trigger={state.turn === 0 && !pb.busy ? state.logCount : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;
  const newsEl = news.length ? (
    <div data-testid="hearts-news" style={stack(2, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' })}>
      {news.map((line, k) => (
        <div key={`${state.logCount}-${k}`}>{line}</div>
      ))}
    </div>
  ) : null;
  const cell: CSSProperties = { padding: '2px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
  const scoreTable = (
    <table data-testid="hearts-scores" aria-label={t.scores} style={{ ...typeStyle(theme, theme.typography.caption), color: c.text, borderCollapse: 'collapse', alignSelf: room.wide ? 'stretch' : 'center' }}>
      <thead>
        <tr style={{ color: c.textMuted }}>
          <th style={{ ...cell, textAlign: 'left' }}>{fmt(labels, t.target, { n: state.target })}</th>
          <th style={cell}>{t.thisHand}</th>
          <th style={cell}>{t.total}</th>
        </tr>
      </thead>
      <tbody>
        {[0, 1, 2, 3].map((p) => (
          <tr key={p} style={{ fontWeight: p === 0 ? 700 : 400 }}>
            <td style={{ ...cell, textAlign: 'left' }}>{seatName(p)}</td>
            <td style={cell}>{state.handPoints[p]}</td>
            <td style={cell}>{state.scores[p]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  const align = room.wide ? 'left' : 'center';
  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.score} value={state.scores[0]} align={align} icon="star" />
      <Stat label={t.thisHand} value={state.handPoints[0]} align={align} />
      <Stat label={t.hand} value={state.handNo + 1} align={align} />
      <Stat label={labels.optionNames?.level ?? 'Level'} value={level} align={align} />
    </div>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <div
        ref={room.board}
        data-testid="hearts-table"
        style={stack(theme.spacing.md, {
          position: 'relative',
          width: room.wide ? width : '100%',
          maxWidth: TABLE_MAX,
          boxSizing: 'border-box',
          padding: theme.spacing.md,
          borderRadius: theme.radii.lg,
          ...(skin ? null : { background: mix(accent, c.surface, 0.88), boxShadow: shadowCss(theme, 'md') }),
          alignItems: 'center',
        })}
      >
        {top}
        {middle}
        {passButton}
        {hand}
        <FloatUp trigger={lost ? seq : null} text={lost ? `+${lost.points}` : ''} color={c.warning} style={{ bottom: '20%', left: '46%' }} />
        <Confetti fire={state.over && state.outcome === 'win' ? 'won' : null} />
      </div>
    </CardSkin.Provider>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {tableEl}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {scoreTable}
          {statusEl}
          {newsEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{t.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {tableEl}
      {newsEl}
      {scoreTable}
    </div>
  );
}
