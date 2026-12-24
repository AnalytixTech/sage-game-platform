import React, { CSSProperties } from 'react';
import { RummyState } from '@sagegames/game-rummy';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  rummyCardName,
  rummyEntryText,
  rummyEvents,
  rummyFrames,
  rummyMeldName,
  rummySeatName,
  rummyStatus,
  rummyWords,
  rummyYourDeadwood,
  useGameEvents,
  usePlayback,
  useRummy,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { CARD_ASPECT, PlayingCard, CardSkin } from './cards';
import { CardHand, Seat } from './crazyEights/table';
import { useBoardRoom, useGameKeys } from './views';

const ID = 'game_rummy_001';
const TABLE_MAX = 640;

export function RummyView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<RummyState>) {
  const motion = useMotion();
  // Your move and the other player's turn after it, played back one card at a time.
  const pb = usePlayback(real, rummyFrames, motion.reduced);
  const state = pb.state;
  const table = useRummy(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, rummyEvents, 'card');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const t = rummyWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);

  useGameKeys((e) => table.onKey(e.key), !paused && !ended);

  const width = room.width || 320;
  const inner = width - theme.spacing.md * 2;
  const cardW = Math.max(44, Math.min(72, Math.floor(inner / 6)));
  const pileW = Math.max(52, Math.min(80, Math.round(cardW * 1.1)));
  const meldW = Math.max(30, Math.min(44, Math.floor(inner / 12)));
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : rummyStatus(state, table.selected, labels);
  const gained = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const cardName = (card: number) => rummyCardName(card, t);
  const top = state.discard[state.discard.length - 1];
  const news = table.since
    .map((e) => rummyEntryText(e, labels))
    .filter((x): x is string => !!x)
    .slice(-4);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;
  const otherActive = pb.busy ? state.log[state.log.length - 1]?.by === 1 : !state.over && state.turn === 1;
  const deadwood = rummyYourDeadwood(state);
  const wentRummy = !!gained && state.lastRound?.winner === 0 && state.lastRound.rummy;

  const piles = (
    <div style={row(theme.spacing.md, { justifyContent: 'center', alignItems: 'flex-end' })}>
      <div style={stack(4, { alignItems: 'center' })}>
        <PlayingCard
          card={null}
          width={pileW}
          theme={theme}
          accent={accent}
          highlight={!disabled && table.drawing}
          onPress={table.drawStock}
          disabled={disabled || !table.drawing}
          label={`${t.stock}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
          testId="rummy-stock"
        />
        <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
          {t.stock} · {state.stock.length}
        </div>
      </div>
      <div style={stack(4, { alignItems: 'center' })}>
        {top === undefined ? (
          <div
            data-testid="rummy-pile"
            style={{ width: pileW, height: Math.round(pileW * CARD_ASPECT), borderRadius: 6, border: `2px dashed ${alpha(c.text, 0.25)}`, boxSizing: 'border-box' }}
            aria-label={`${t.pile}: ${t.pileEmpty}`}
          />
        ) : (
          <PlayingCard
            card={top}
            width={pileW}
            theme={theme}
            accent={accent}
            highlight={!disabled && table.canTake}
            onPress={table.takeDiscard}
            disabled={disabled || !table.canTake}
            label={`${t.pile}: ${cardName(top)}`}
            testId="rummy-pile"
          />
        )}
        <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
          {t.pile} · {state.discard.length}
        </div>
      </div>
    </div>
  );

  const meldsEl = (
    <div data-testid="rummy-melds" role="group" aria-label={t.table} style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: 'center', alignSelf: 'stretch', minHeight: Math.round(meldW * CARD_ASPECT) + 12 })}>
      {state.melds.length === 0 ? (
        <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, alignSelf: 'center' }}>{t.noMelds}</div>
      ) : (
        state.melds.map((m, i) => {
          const target = !disabled && table.layoffTargets.includes(i);
          const name = rummyMeldName(m, labels);
          return (
            <button
              key={i}
              type="button"
              data-testid={`rummy-meld-${i}`}
              aria-label={`${name}: ${m.cards.map(cardName).join(', ')}${target ? `, ${t.layOffHere}` : ''}`}
              onClick={() => table.tapMeld(i)}
              disabled={!target}
              style={{
                ...row(0),
                padding: 4,
                borderRadius: theme.radii.md,
                border: `2px solid ${target ? accent : m.owner === 0 ? alpha(accent, 0.35) : 'transparent'}`,
                background: target ? alpha(accent, 0.15) : 'transparent',
                cursor: target ? 'pointer' : 'default',
                touchAction: 'manipulation',
              }}
            >
              {m.cards.map((card, k) => (
                <div key={card} style={{ marginLeft: k ? -Math.round(meldW * 0.45) : 0 }}>
                  <PlayingCard card={card} width={meldW} theme={theme} />
                </div>
              ))}
            </button>
          );
        })
      )}
    </div>
  );

  const pickedSet = new Set(table.selected);
  const hand = (
    <Shake trigger={lost ? seq : null}>
      <CardHand
        testId="rummy-hand"
        label={labels.cards}
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card, k) => (
          <PlayingCard
            card={card}
            width={cardW}
            theme={theme}
            accent={accent}
            selected={pickedSet.has(card)}
            highlight={!disabled && table.playing && table.cursor === k}
            onPress={() => table.tapCard(card)}
            disabled={disabled || !table.playing}
            label={cardName(card)}
            testId={`rummy-card-${card}`}
          />
        )}
      />
    </Shake>
  );

  const buttons = table.playing && !disabled ? (
    <div style={row(theme.spacing.sm, { justifyContent: 'center', flexWrap: 'wrap' })}>
      <Button label={t.meld} onClick={table.meld} disabled={!table.canMeld} compact testId="rummy-meld" />
      <Button label={t.discard} onClick={table.discard} disabled={!table.canDiscard} variant="secondary" compact testId="rummy-discard" />
      {table.selected.length > 0 ? <Button label={t.clear} onClick={table.clear} variant="ghost" compact testId="rummy-clear" /> : null}
    </div>
  ) : null;

  const statusEl = status ? (
    <Pop trigger={state.turn === 0 && !pb.busy ? state.logCount : null}>
      <div aria-live="polite" data-testid="rummy-status" style={{ ...typeStyle(theme, theme.typography.body), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }}>
        {status}
      </div>
    </Pop>
  ) : null;
  const newsEl = news.length ? (
    <div data-testid="rummy-news" style={stack(2, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' })}>
      {news.map((line, k) => (
        <div key={`${state.logCount}-${k}`}>{line}</div>
      ))}
    </div>
  ) : null;
  const align = room.wide ? 'left' : 'center';
  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.scores[0]} align={align} icon="star" />
      <Stat label={rummySeatName(1, labels)} value={state.scores[1]} align={align} />
      <Stat label={t.round} value={state.roundNo + 1} align={align} />
      <Stat label={t.deadwood} value={deadwood} align={align} />
    </div>
  );
  const facts: CSSProperties = { ...typeStyle(theme, theme.typography.caption), color: c.textMuted };

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <div
        ref={room.board}
        data-testid="rummy-table"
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
        <Seat
          testId="rummy-seat"
          name={rummySeatName(1, labels)}
          count={state.hands[1].length}
          countLabel={fmt(labels, labels.a11yCardCount, { n: state.hands[1].length })}
          active={otherActive}
          warn={state.hands[1].length <= 2}
          theme={theme}
          accent={accent}
        />
        {meldsEl}
        {piles}
        {hand}
        {buttons}
        <FloatUp trigger={gained ? seq : null} text={gained ? `+${gained.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
        <FloatUp trigger={lost ? seq : null} text={lost ? `−${lost.points}` : ''} color={c.danger} style={{ top: '30%', left: '45%' }} />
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
          <div style={facts}>
            {fmt(labels, t.target, { n: state.target })} · {labels.optionNames?.level ?? 'Level'}: {level}
          </div>
          {statusEl}
          {newsEl}
          <div style={facts}>{t.keysHint}</div>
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
      <div style={facts}>
        {fmt(labels, t.target, { n: state.target })} · {labels.optionNames?.level ?? 'Level'}: {level}
      </div>
    </div>
  );
}
