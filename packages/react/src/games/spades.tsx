import React, { CSSProperties } from 'react';
import { SpadesState, spadesTrickWinner } from '@sagegames/game-spades';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  spadesBidName,
  spadesCardName,
  spadesEntryText,
  spadesEvents,
  spadesFrames,
  spadesSeatLine,
  spadesSeatName,
  spadesStatus,
  spadesTeamContract,
  spadesWords,
  useGameEvents,
  usePlayback,
  useSpades,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { PlayingCard, CardSkin } from './cards';
import { CardHand, Seat, SuitMark, TrickArea } from './crazyEights/table';
import { useBoardRoom, useGameKeys } from './views';

const ID = 'game_spades_001';
const TABLE_MAX = 660;

export function SpadesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<SpadesState>) {
  const motion = useMotion();
  // Your bid or card and each computer turn after it, played back one at a time.
  const pb = usePlayback(real, spadesFrames, motion.reduced);
  const state = pb.state;
  const table = useSpades(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, spadesEvents, 'card');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const t = spadesWords(labels);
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
  const status = pb.busy ? labels.computerMoving : spadesStatus(state, labels);
  const gained = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const cardName = (card: number) => spadesCardName(card, t);
  const seatName = (p: number) => spadesSeatName(p, labels);
  const news = table.since
    .map((e) => spadesEntryText(e, labels))
    .filter((x): x is string => !!x)
    .slice(-4);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const lastBy = pb.busy ? state.log[state.log.length - 1]?.by : undefined;
  const winner = state.trick.length === 4 ? spadesTrickWinner(state.trick) : null;
  const ours = spadesTeamContract(state, 0);
  const theirs = spadesTeamContract(state, 1);

  const seat = (p: number, style?: CSSProperties) => {
    const line = spadesSeatLine(state, p, labels);
    return (
      <Seat
        key={p}
        testId={`spades-seat-${p}`}
        name={seatName(p)}
        count={state.hands[p].length}
        countLabel={`${fmt(labels, labels.a11yCardCount, { n: state.hands[p].length })}, ${line}`}
        detail={line}
        active={lastBy === p || (!pb.busy && !state.over && state.turn === p)}
        theme={theme}
        accent={accent}
        style={{ ...(p === 2 ? { borderStyle: 'dashed' } : null), ...style }}
      />
    );
  };

  const centreNote = (
    <div style={stack(4, { alignItems: 'center', ...typeStyle(theme, theme.typography.caption), color: c.textMuted, fontWeight: 700, textAlign: 'center' })}>
      <SuitMark suit="S" />
      <span>{state.spadesBroken ? t.spadesBroken : t.spadesWhole}</span>
    </div>
  );
  const trickEl = <TrickArea trick={state.trick} cardW={trickW} theme={theme} seatName={seatName} cardName={cardName} winner={winner} testId="spades-trick" label={t.trick} center={centreNote} />;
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

  const bidPicker = table.bidding ? (
    <div role="group" aria-label={t.yourBid} data-testid="spades-bids" style={stack(8, { alignItems: 'center' })}>
      <div style={row(6, { flexWrap: 'wrap', justifyContent: 'center', maxWidth: inner })}>
        {table.bidChoices.map((b) => {
          const on = table.bid === b;
          return (
            <button
              key={b}
              type="button"
              data-testid={`spades-bid-${b}`}
              aria-pressed={on}
              aria-label={b === 0 ? t.nil : `${t.bid} ${b}`}
              onClick={() => table.pickBid(b)}
              style={{
                ...typeStyle(theme, theme.typography.body),
                minWidth: b === 0 ? 48 : 36,
                height: 36,
                borderRadius: theme.radii.md,
                border: `2px solid ${on ? accent : alpha(c.text, 0.18)}`,
                background: on ? accent : c.surface,
                color: on ? (skin ? c.onPrimary : '#ffffff') : c.text,
                fontWeight: 700,
                cursor: 'pointer',
                touchAction: 'manipulation',
              }}
            >
              {spadesBidName(b, t)}
            </button>
          );
        })}
      </div>
      <Button label={table.bid === 0 ? t.bidNil : fmt(labels, t.bidButton, { n: table.bid })} onClick={table.confirmBid} disabled={disabled} compact testId="spades-bid" />
    </div>
  ) : null;

  const hand = (
    <Shake trigger={lost ? seq : null}>
      <CardHand
        testId="spades-hand"
        label={labels.cards}
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card, k) => {
          const can = !disabled && table.playable.has(card);
          return (
            <PlayingCard
              card={card}
              width={cardW}
              theme={theme}
              accent={accent}
              highlight={can}
              selected={!disabled && !table.bidding && table.cursor === k}
              dimmed={!disabled && !table.bidding && !can}
              onPress={() => table.tapCard(card)}
              disabled={disabled || table.bidding}
              label={`${cardName(card)}${can ? `, ${labels.a11yCanPlay}` : ''}`}
              testId={`spades-card-${card}`}
            />
          );
        }}
      />
    </Shake>
  );

  const statusEl = status ? (
    <Pop trigger={state.turn === 0 && !pb.busy ? state.logCount : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;
  const newsEl = news.length ? (
    <div data-testid="spades-news" style={stack(2, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' })}>
      {news.map((line, k) => (
        <div key={`${state.logCount}-${k}`}>{line}</div>
      ))}
    </div>
  ) : null;
  const cell: CSSProperties = { padding: '2px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
  const scoreTable = (
    <table data-testid="spades-scores" aria-label={t.scores} style={{ ...typeStyle(theme, theme.typography.caption), color: c.text, borderCollapse: 'collapse', alignSelf: room.wide ? 'stretch' : 'center' }}>
      <thead>
        <tr style={{ color: c.textMuted }}>
          <th style={{ ...cell, textAlign: 'left' }}>{fmt(labels, t.target, { n: state.target })}</th>
          <th style={cell}>{t.tricks}</th>
          <th style={cell}>{t.bags}</th>
          <th style={cell}>{labels.score}</th>
        </tr>
      </thead>
      <tbody>
        {[
          { name: t.yourTeam, team: ours, i: 0 },
          { name: t.theirTeam, team: theirs, i: 1 },
        ].map((r) => (
          <tr key={r.i} style={{ fontWeight: r.i === 0 ? 700 : 400 }}>
            <td style={{ ...cell, textAlign: 'left' }}>{r.name}</td>
            <td style={cell}>{state.phase === 'play' ? `${r.team.took} / ${r.team.bid}` : '–'}</td>
            <td style={cell}>{state.bagCount[r.i]}</td>
            <td style={cell}>{state.scores[r.i]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  const align = room.wide ? 'left' : 'center';
  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={t.yourTeam} value={state.scores[0]} align={align} icon="star" />
      <Stat label={t.theirTeam} value={state.scores[1]} align={align} />
      <Stat label={t.hand} value={state.handNo + 1} align={align} />
      <Stat label={labels.optionNames?.level ?? 'Level'} value={level} align={align} />
    </div>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <div
        ref={room.board}
        data-testid="spades-table"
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
        {bidPicker}
        {hand}
        <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
        <FloatUp trigger={lost ? seq : null} text={lost ? `−${lost.points}` : ''} color={c.danger} style={{ top: '40%', left: '45%' }} />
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
