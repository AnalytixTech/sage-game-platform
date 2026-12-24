import React from 'react';
import { CardSuit } from '@sagegames/engine';
import { CrazyEightsState } from '@sagegames/game-crazy-eights';
import {
  crazyEightsCardName,
  crazyEightsEntryText,
  crazyEightsEvents,
  crazyEightsFrames,
  crazyEightsPlayerName,
  crazyEightsSpecial,
  crazyEightsStatus,
  crazyEightsSuitName,
  crazyEightsWords,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  useCrazyEights,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, FloatUp, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useLand, useMotion } from '../ui';
import { PlayingCard, CardSkin } from './cards';
import { CardHand, Seat, SuitMark, SuitPicker } from './crazyEights/table';
import { useBoardRoom, useGameKeys } from './views';

const ID = 'game_crazy_eights_001';
const TABLE_MAX = 640;

export function CrazyEightsView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<CrazyEightsState>) {
  const motion = useMotion();
  // Your move and each computer turn after it, played back one at a time.
  const pb = usePlayback(real, crazyEightsFrames, motion.reduced);
  const state = pb.state;
  const table = useCrazyEights(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, crazyEightsEvents, 'card');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const t = crazyEightsWords(labels);
  const c = theme.colors;
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);

  useGameKeys((e) => table.onKey(e.key), !paused && !ended);

  const width = room.width || 320;
  const inner = width - theme.spacing.md * 2;
  const cardW = Math.max(48, Math.min(78, Math.floor(inner / 6)));
  const pileW = Math.max(60, Math.min(96, Math.round(cardW * 1.2)));
  const top = state.pile[state.pile.length - 1];
  const pileRef = useLand<HTMLDivElement>(state.pile.length);
  const disabled = !!paused || !!ended || table.locked || state.over || state.turn !== 0 || pb.busy;
  const status = pb.busy ? labels.computerMoving : crazyEightsStatus(state, table.choosing !== null, labels);
  const picked = findEvent(events, 'cardsPicked');
  const lastCard = findEvent(events, 'lastCard');
  const scored = findEvent(events, 'scored');
  const suitNames: Record<CardSuit, string> = { S: t.suitS, H: t.suitH, D: t.suitD, C: t.suitC };
  const news = table.since
    .map((e) => crazyEightsEntryText(state, e, labels))
    .filter((x): x is string => !!x)
    .slice(-3);
  const level = labels.choiceNames?.[`level.${state.level}`] ?? state.level;

  const opponents = (
    <div style={row(8, { justifyContent: 'center', flexWrap: 'wrap', alignSelf: 'stretch' })}>
      {state.hands.slice(1).map((h, i) => {
        const p = i + 1;
        const onLast = h.length === 1 && !state.over;
        return (
          <Seat
            key={p}
            testId={`crazy-eights-opponent-${p}`}
            name={crazyEightsPlayerName(state, p, labels)}
            count={h.length}
            countLabel={fmt(labels, labels.a11yCardCount, { n: h.length })}
            detail={onLast ? t.lastCardShort : undefined}
            warn={onLast}
            active={pb.busy && pb.by === 'cpu' && state.log[state.log.length - 1]?.by === p}
            theme={theme}
            accent={accent}
          />
        );
      })}
    </div>
  );

  const centre = (
    <div style={row(theme.spacing.lg, { justifyContent: 'center', alignItems: 'center', position: 'relative', isolation: 'isolate' })}>
      {skin ? <div style={{ position: 'absolute', zIndex: -1, left: `calc(50% - ${pileW * 1.45}px)`, top: `calc(50% - ${pileW * 1.45}px)` }}>{skin.draw('disc', pileW * 2.9, pileW * 2.9)}</div> : null}
      <div style={stack(6, { alignItems: 'center' })}>
        <PlayingCard
          card={null}
          width={pileW}
          theme={theme}
          accent={accent}
          highlight={!disabled && table.canDraw}
          selected={!disabled && table.canDraw && table.cursor === table.hand.length}
          onPress={table.draw}
          disabled={disabled || !table.canDraw || table.choosing !== null}
          label={`${state.pending > 0 ? fmt(labels, t.mustPick, { n: state.pending }) : t.draw}, ${fmt(labels, labels.a11yCardCount, { n: state.stock.length })}`}
          testId="crazy-eights-stock"
        />
        <div style={{ ...typeStyle(theme, theme.typography.caption), color: state.pending ? c.warning : c.textMuted, fontWeight: 700 }}>
          {t.stock} · {state.stock.length}
        </div>
      </div>
      <div style={stack(6, { alignItems: 'center' })}>
        <div ref={pileRef}>
          <PlayingCard card={top} width={pileW} theme={theme} label={`${t.pile}: ${crazyEightsCardName(top, t)}`} testId="crazy-eights-pile" />
        </div>
        <div style={row(6, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, fontWeight: 700, minHeight: 24, alignItems: 'center' })}>
          {state.suit ? (
            <>
              <SuitMark suit={state.suit} />
              {crazyEightsSuitName(state.suit, t)}
            </>
          ) : (
            crazyEightsCardName(top, t)
          )}
        </div>
      </div>
    </div>
  );

  const picker =
    table.choosing !== null ? (
      <SuitPicker
        theme={theme}
        label={t.chooseSuit}
        names={suitNames}
        cursor={table.suitCursor}
        onPick={table.chooseSuit}
        cancel={{ label: t.putBack, onPress: table.cancel }}
        testId="crazy-eights-suits"
      />
    ) : null;

  const hand = (
    <Shake trigger={picked ? seq : null}>
      <CardHand
        testId="crazy-eights-hand"
        label={labels.cards}
        items={table.hand}
        width={inner}
        cardW={cardW}
        render={(card, k) => {
          const can = !disabled && table.playable.has(card);
          const special = crazyEightsSpecial(state, card);
          return (
            <PlayingCard
              card={card}
              width={cardW}
              theme={theme}
              accent={accent}
              highlight={can}
              selected={(!disabled && table.cursor === k) || table.choosing === card}
              dimmed={!disabled && !can}
              onPress={() => table.tapCard(card)}
              disabled={disabled}
              label={`${crazyEightsCardName(card, t)}${special === 'wild' ? ' (wild)' : ''}${can ? `, ${labels.a11yCanPlay}` : ''}`}
              testId={`crazy-eights-card-${card}`}
            />
          );
        }}
      />
    </Shake>
  );

  const passButton = table.canPass && !disabled ? (
    <Button label={t.pass} onClick={table.pass} variant="secondary" compact testId="crazy-eights-pass" />
  ) : null;

  const statusEl = status ? (
    <Pop trigger={state.turn === 0 && !pb.busy ? state.logCount : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.pending ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }}>
        {lastCard ? `${fmt(labels, t.lastCard, { who: crazyEightsPlayerName(state, lastCard.player, labels) })} ` : ''}
        {status}
      </div>
    </Pop>
  ) : null;
  const newsEl = news.length ? (
    <div data-testid="crazy-eights-news" style={stack(2, { ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: room.wide ? 'left' : 'center' })}>
      {news.map((line, k) => (
        <div key={`${state.logCount}-${k}`}>{line}</div>
      ))}
    </div>
  ) : null;
  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.cards} value={state.hands[0].length} align={room.wide ? 'left' : 'center'} icon="star" />
      <Stat label={t.stock} value={state.stock.length} align={room.wide ? 'left' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={room.wide ? 'left' : 'center'} />
      <Stat label={labels.optionNames?.level ?? 'Level'} value={level} align={room.wide ? 'left' : 'center'} />
    </div>
  );

  const tableEl = (
    <CardSkin.Provider value={skin}>
      <div
        ref={room.board}
        data-testid="crazy-eights-table"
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
        {opponents}
        {centre}
        {picker}
        {passButton}
        {hand}
        <FloatUp trigger={picked ? seq : null} text={picked ? `+${picked.cards}` : ''} color={c.warning} style={{ bottom: '18%', right: '12%' }} />
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
      </div>
    </CardSkin.Provider>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {tableEl}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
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
      {newsEl}
      {tableEl}
    </div>
  );
}
