import React, { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleProp, Text, View, ViewStyle } from 'react-native';
import type { TournamentView } from '@sagegames/types';
import {
  alpha,
  BRACKET_LAYOUT,
  bracketColumnX,
  BracketGame,
  BracketRound,
  BracketSide,
  fmt,
  knockoutBracket,
  leagueRounds,
  roundName,
  SageLabels,
  shortDuration,
  TournamentGame,
  tournamentStatusLine,
  useSage,
  useTournament,
  UseTournamentOptions,
  yourLiveGame,
  playerName,
} from '@sagegames/react-headless';
import { Avatar, Body, Button, Card, Chip, Confetti, directionStyle, Heading, Icon, Loading, Surface, typeStyle } from './ui/primitives';
import { TileArt } from './ui/TileArt';

export interface TournamentBracketProps extends UseTournamentOptions {
  /** Your game is being played: open it (show a TurnGame with the player's seat). Without it, no Play button. */
  onPlay?: (game: TournamentGame) => void;
  /** A game was tapped: watch it or show how it went. Without it, games can't be tapped. */
  onOpenGame?: (game: TournamentGame) => void;
  onClose?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * A tournament's bracket for players to follow: every round of a knockout with lines joining each
 * game to the next (swipe sideways through the rounds), or a league's table and games, the
 * standings, and the player's own game ready to play.
 */
export function TournamentBracket(props: TournamentBracketProps) {
  const { theme, labels } = useSage();
  const { tournament, you, error, loading, refresh } = useTournament(props);
  const c = theme.colors;

  let body: ReactNode;
  if (!tournament) {
    body = error ? (
      <Card style={{ gap: theme.spacing.md }}>
        <Body center>{error.message}</Body>
        <Button label={labels.tryAgain} onPress={() => void refresh()} />
        {props.onClose && <Button variant="ghost" label={labels.close} onPress={props.onClose} />}
      </Card>
    ) : (
      <Loading label={labels.loading} />
    );
  } else {
    body = <TournamentBody view={tournament} you={you} props={props} refreshing={loading} onRefresh={props.seat || props.load ? () => void refresh() : undefined} />;
  }

  return (
    <ScrollView testID="tournament-bracket" style={[{ backgroundColor: c.background }, directionStyle(labels.direction), props.style]} contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
      {body}
    </ScrollView>
  );
}

type Tab = 'bracket' | 'standings' | 'games';

function TournamentBody({ view, you, props, refreshing, onRefresh }: { view: TournamentView; you: string | null; props: TournamentBracketProps; refreshing: boolean; onRefresh?: () => void }) {
  const { theme, labels, plugins } = useSage();
  const c = theme.colors;
  const knockout = view.format === 'knockout';
  const tabs: Tab[] = view.status === 'open' ? [] : knockout ? ['bracket', 'standings'] : ['standings', 'games'];
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'standings');
  const live = yourLiveGame(view, you);
  const gameTitle = plugins.get(view.gameId)?.title;
  const statusTone = view.status === 'running' ? 'success' : view.status === 'cancelled' ? 'danger' : view.status === 'finished' ? 'primary' : 'neutral';
  const statusLabel = { open: labels.tournamentOpen, running: labels.tournamentRunning, finished: labels.tournamentFinished, cancelled: labels.tournamentCancelled }[view.status];
  const tabLabel = (t: Tab) => (t === 'bracket' ? labels.tournamentBracket : t === 'games' ? labels.tournamentGames : labels.standings);

  return (
    <>
      <Card style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <TileArt gameId={view.gameId} size={44} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Heading size={20}>{view.name}</Heading>
            {gameTitle ? <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{gameTitle}</Text> : null}
          </View>
          {onRefresh && (
            <Pressable accessibilityRole="button" accessibilityLabel={labels.tournamentRefresh} onPress={onRefresh} disabled={refreshing} hitSlop={8} style={{ padding: 6 }}>
              {refreshing ? <ActivityIndicator size="small" color={c.textMuted} /> : <Text style={{ fontSize: 18, color: c.textMuted }}>↻</Text>}
            </Pressable>
          )}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={knockout ? labels.tournamentKnockout : labels.tournamentLeague} />
          <Chip label={statusLabel} tone={statusTone} />
          {view.status === 'open' && <Chip label={fmt(labels, labels.playersJoinedOf, { n: view.players.length, max: view.maxPlayers })} />}
        </View>
        <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: c.textMuted }]}>
          {tournamentStatusLine(view, labels, you)}
        </Text>
      </Card>

      {view.status === 'finished' && view.winner ? <WinnerBanner view={view} you={you} /> : null}

      {live && props.onPlay ? (
        <Surface gradient="primary" elevation="md" testID="tournament-your-game" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ gap: 2 }}>
            <Text style={[typeStyle(theme, theme.typography.heading), { color: c.onPrimary }]}>{labels.tournamentYourGame}</Text>
            {live.dueAt ? <Text style={[typeStyle(theme, theme.typography.caption), { color: alpha(c.onPrimary, 0.85) }]}>{fmt(labels, labels.tournamentTimeLeft, { time: shortDuration(Date.parse(live.dueAt) - Date.now()) })}</Text> : null}
          </View>
          <Button variant="secondary" icon="play" label={labels.tournamentPlayYourGame} onPress={() => props.onPlay!(live)} compact />
        </Surface>
      ) : null}

      {view.status === 'open' ? (
        <Card style={{ gap: theme.spacing.sm }}>
          <Heading size={16}>{fmt(labels, labels.tournamentPlayersIn, { n: view.players.length })}</Heading>
          {view.players.map((p) => (
            <PlayerRow key={p.externalUserId} name={playerName(labels, p)} avatarUrl={p.avatarUrl} you={you === p.externalUserId} />
          ))}
        </Card>
      ) : (
        <>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: theme.radii.pill, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border, alignSelf: 'flex-start' }}>
            {tabs.map((t) => (
              <Pressable
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                onPress={() => setTab(t)}
                style={{ borderRadius: theme.radii.pill, paddingHorizontal: 16, paddingVertical: 7, backgroundColor: tab === t ? c.primary : 'transparent' }}
              >
                <Text style={[typeStyle(theme, theme.typography.caption), { color: tab === t ? c.onPrimary : c.textMuted, fontWeight: '700' }]}>{tabLabel(t)}</Text>
              </Pressable>
            ))}
          </View>
          {tab === 'bracket' && <Bracket rounds={knockoutBracket(view, labels, you)} onOpen={props.onOpenGame} />}
          {tab === 'standings' && (knockout ? <KnockoutStandings view={view} you={you} /> : <LeagueTable view={view} you={you} />)}
          {tab === 'games' && <LeagueGames view={view} you={you} onOpen={props.onOpenGame} />}
        </>
      )}

      {props.onClose && <Button variant="ghost" label={labels.close} onPress={props.onClose} />}
    </>
  );
}

function WinnerBanner({ view, you }: { view: TournamentView; you: string | null }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const mine = !!you && view.winner === you;
  const name = playerName(labels, view.players.find((p) => p.externalUserId === view.winner));
  return (
    <Surface gradient="hero" elevation="lg" testID="tournament-winner" style={{ alignItems: 'center', gap: 6 }}>
      <Confetti fire={mine ? view.tournamentId : null} />
      <Icon name="trophy" size={40} />
      <Text style={[typeStyle(theme, theme.typography.title), { color: c.onPrimary, textAlign: 'center' }]}>{mine ? labels.tournamentYouWon : name}</Text>
      {!mine && <Text style={[typeStyle(theme, theme.typography.caption), { color: alpha(c.onPrimary, 0.85), textAlign: 'center' }]}>{fmt(labels, labels.tournamentWinner, { name })}</Text>}
    </Surface>
  );
}

/** The knockout: one column per round, swiped sideways, each game joined to the game its winner goes on to. */
function Bracket({ rounds, onOpen }: { rounds: BracketRound[]; onOpen?: (game: TournamentGame) => void }) {
  const { theme } = useSage();
  const c = theme.colors;
  const scroller = useRef<{ scrollTo(o: { x: number; animated?: boolean }): void } | null>(null);
  const { cardWidth, cellHeight, gap } = BRACKET_LAYOUT;
  const height = (rounds[0]?.games.length ?? 1) * cellHeight;
  const current = rounds.findIndex((r) => r.current);

  // Bring the round being played into view, once the columns are laid out (and again when it moves on).
  const shownRound = useRef(-1);
  const toCurrent = () => {
    if (current > 0 && shownRound.current !== current) {
      shownRound.current = current;
      scroller.current?.scrollTo({ x: Math.max(0, bracketColumnX(current) - gap), animated: false });
    }
  };
  useEffect(toCurrent);

  return (
    <ScrollView
      ref={scroller as never}
      horizontal
      testID="tournament-bracket-scroll"
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={() => {
        shownRound.current = -1;
        toCurrent();
      }}
      style={{ direction: 'ltr' } as ViewStyle}
      contentContainerStyle={{ paddingBottom: 8 }}
    >
      {rounds.map((r, i) => (
        <View key={r.round} accessibilityLabel={r.name} style={{ width: cardWidth, marginRight: i < rounds.length - 1 ? gap : 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, marginBottom: 6 }}>
            {r.current && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.success }} />}
            <Text style={[typeStyle(theme, theme.typography.caption), { color: r.current ? c.primary : c.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }]}>{r.name}</Text>
          </View>
          <View style={{ position: 'relative', height }}>
            {r.games.map((g) => (
              <BracketCell key={g.key} game={g} index={i} last={i === rounds.length - 1} cell={height / r.games.length} onOpen={onOpen} />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function BracketCell({ game, index, last, cell, onOpen }: { game: BracketGame; index: number; last: boolean; cell: number; onOpen?: (game: TournamentGame) => void }) {
  const { theme } = useSage();
  const c = theme.colors;
  const { cardWidth, gap, rowHeight } = BRACKET_LAYOUT;
  const mid = cell / 2;
  const decided = game.status === 'finished' || game.status === 'bye' || game.status === 'forfeit';
  const lineOut = decided ? c.primary : c.border;
  const cardHeight = rowHeight * 2 + 2;
  return (
    <View style={{ position: 'absolute', left: 0, top: game.slot * cell, width: cardWidth, height: cell }}>
      {index > 0 && <View style={{ position: 'absolute', left: -gap / 2, top: mid - 1, width: gap / 2, height: 2, backgroundColor: game.sides.some((s) => s.id) ? c.primary : c.border }} />}
      {!last && (
        <>
          <View style={{ position: 'absolute', left: cardWidth, top: mid - 1, width: gap / 2, height: 2, backgroundColor: lineOut }} />
          <View
            style={{ position: 'absolute', left: cardWidth + gap / 2 - 1, width: 2, backgroundColor: lineOut, top: game.slot % 2 === 0 ? mid - 1 : 0, height: game.slot % 2 === 0 ? cell - mid + 1 : mid + 1 }}
          />
        </>
      )}
      <View style={{ position: 'absolute', left: 0, right: 0, top: mid - cardHeight / 2 }}>
        <GameCard game={game} onOpen={onOpen} />
      </View>
    </View>
  );
}

function gameCaption(game: BracketGame, labels: SageLabels): string | null {
  if (game.status === 'playing') return game.dueAt ? `${labels.tournamentLive} · ${fmt(labels, labels.tournamentTimeLeft, { time: shortDuration(Date.parse(game.dueAt) - Date.now()) })}` : labels.tournamentLive;
  if (game.status === 'forfeit') return labels.tournamentWalkover;
  if (game.status === 'finished' && game.sides.every((s) => s.result === 'draw')) return labels.tournamentDraw;
  return null;
}

function GameCard({ game, onOpen }: { game: BracketGame; onOpen?: (game: TournamentGame) => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const caption = gameCaption(game, labels);
  const openable = !!onOpen && !!game.game && !!game.matchId && (game.status === 'playing' || game.status === 'finished');
  const style: ViewStyle = {
    borderRadius: theme.radii.md,
    backgroundColor: game.status === 'upcoming' ? 'transparent' : c.surface,
    borderWidth: game.yours ? 2 : 1,
    borderStyle: game.status === 'upcoming' ? 'dashed' : 'solid',
    borderColor: game.yours ? c.primary : game.status === 'playing' ? alpha(c.success, 0.7) : c.border,
  };
  const label = `${game.sides[0].name} – ${game.sides[1].name}${caption ? `, ${caption}` : ''}`;
  const inner = (
    <>
      <SideRow side={game.sides[0]} divider />
      <SideRow side={game.sides[1]} divider={false} />
      {caption ? (
        <View style={{ position: 'absolute', right: 8, top: -9, paddingHorizontal: 6, borderRadius: theme.radii.pill, backgroundColor: game.status === 'playing' ? c.success : c.surfaceAlt }}>
          <Text style={{ fontSize: 10, lineHeight: 16, fontWeight: '700', color: game.status === 'playing' ? '#04130c' : c.textMuted }}>{caption}</Text>
        </View>
      ) : null}
    </>
  );
  return openable ? (
    <Pressable testID={`bracket-game-${game.key}`} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen!(game.game!)} style={({ pressed }) => [style, pressed && { opacity: 0.85 }]}>
      {inner}
    </Pressable>
  ) : (
    <View testID={`bracket-game-${game.key}`} accessible accessibilityLabel={label} style={style}>
      {inner}
    </View>
  );
}

function SideRow({ side, divider }: { side: BracketSide; divider: boolean }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const muted = side.result === 'lost' || side.result === 'tbd' || side.result === 'bye';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height: BRACKET_LAYOUT.rowHeight,
        paddingHorizontal: 10,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: c.border,
        backgroundColor: side.you ? alpha(c.primary, 0.12) : 'transparent',
      }}
    >
      <Text style={{ width: 16, textAlign: 'right', color: c.textMuted, fontSize: 11 }}>{side.seed ?? ''}</Text>
      <Text
        numberOfLines={1}
        style={{ flex: 1, color: muted ? c.textMuted : c.text, fontStyle: side.result === 'tbd' || side.result === 'bye' ? 'italic' : 'normal', fontWeight: side.result === 'won' ? '700' : '500', fontSize: 14 }}
      >
        {side.you ? `${side.name} (${labels.you})` : side.name}
      </Text>
      {side.result === 'won' && <Icon name="check" size={14} color={c.success} />}
      {side.result === 'playing' && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.success }} />}
    </View>
  );
}

function PlayerRow({ name, avatarUrl, you, children }: { name: string; avatarUrl?: string | null; you: boolean; children?: ReactNode }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 8, borderRadius: theme.radii.sm, backgroundColor: you ? alpha(c.primary, 0.12) : 'transparent' }}>
      <Avatar name={name} url={avatarUrl} size={28} />
      <Text style={[typeStyle(theme, theme.typography.body), { color: c.text, flex: 1 }]} numberOfLines={1}>
        {name}
      </Text>
      {you && <Chip label={labels.you} tone="primary" />}
      {children}
    </View>
  );
}

function KnockoutStandings({ view, you }: { view: TournamentView; you: string | null }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const total = view.totalRounds ?? view.currentRound;
  return (
    <Card style={{ gap: 2 }}>
      {view.players.map((p) => {
        const name = playerName(labels, p);
        const me = you === p.externalUserId;
        const won = view.winner === p.externalUserId;
        const note = won ? labels.winner : p.eliminatedRound ? fmt(labels, labels.tournamentOut, { round: roundName(labels, p.eliminatedRound, total) }) : view.status === 'running' ? labels.tournamentRunning : '';
        return (
          <View key={p.externalUserId} testID={`standing-${p.externalUserId}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: theme.radii.sm, backgroundColor: me ? alpha(c.primary, 0.12) : 'transparent' }}>
            <Text style={{ width: 24, textAlign: 'right', color: c.textMuted, fontWeight: '700' }}>{p.rank}</Text>
            <Avatar name={name} url={p.avatarUrl} size={28} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[typeStyle(theme, theme.typography.body), { color: c.text, fontWeight: won ? '700' : '500' }]}>
                {name}
                {me ? ` (${labels.you})` : ''}
              </Text>
              <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{fmt(labels, labels.tournamentSeed, { n: p.seed })}</Text>
            </View>
            {won ? <Icon name="trophy" size={18} /> : <Text style={[typeStyle(theme, theme.typography.caption), { color: p.eliminatedRound ? c.textMuted : c.success }]}>{note}</Text>}
          </View>
        );
      })}
    </Card>
  );
}

function LeagueTable({ view, you }: { view: TournamentView; you: string | null }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const cols: [string, string, (p: TournamentView['players'][number]) => number][] = [
    [labels.tournamentPlayedShort, labels.tournamentPlayed, (p) => p.wins + p.draws + p.losses],
    [labels.tournamentWonShort, labels.tournamentWon, (p) => p.wins],
    [labels.tournamentDrawnShort, labels.tournamentDrawn, (p) => p.draws],
    [labels.tournamentLostShort, labels.tournamentLost, (p) => p.losses],
    [labels.tournamentPointsShort, labels.tournamentPoints, (p) => p.points],
  ];
  const num = { width: 34, textAlign: 'center' as const };
  return (
    <Card style={{ paddingHorizontal: 8, gap: 0 }}>
      <View style={{ flexDirection: 'row', paddingVertical: 6 }}>
        <Text style={[num, { width: 28, color: c.textMuted }]}>#</Text>
        <Text style={[typeStyle(theme, theme.typography.caption), { flex: 1, color: c.textMuted }]}>{labels.standings}</Text>
        {cols.map(([short, full]) => (
          <Text key={full} accessibilityLabel={full} style={[typeStyle(theme, theme.typography.caption), num, { color: c.textMuted }]}>
            {short}
          </Text>
        ))}
      </View>
      {view.players.map((p) => {
        const me = you === p.externalUserId;
        const name = playerName(labels, p);
        return (
          <View key={p.externalUserId} testID={`standing-${p.externalUserId}`} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: me ? alpha(c.primary, 0.12) : 'transparent' }}>
            <Text style={[num, { width: 28, color: c.textMuted, fontWeight: '700' }]}>{p.rank}</Text>
            <Text numberOfLines={1} style={[typeStyle(theme, theme.typography.body), { flex: 1, color: c.text, fontWeight: view.winner === p.externalUserId ? '700' : '500' }]}>
              {name}
              {me ? ` (${labels.you})` : ''}
              {view.winner === p.externalUserId ? ' 🏆' : ''}
            </Text>
            {cols.map(([, full, value], i) => (
              <Text key={full} style={[typeStyle(theme, theme.typography.body), num, { color: c.text, fontWeight: i === cols.length - 1 ? '700' : '400' }]}>
                {value(p)}
              </Text>
            ))}
          </View>
        );
      })}
    </Card>
  );
}

function LeagueGames({ view, you, onOpen }: { view: TournamentView; you: string | null; onOpen?: (game: TournamentGame) => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const rounds = useMemo(() => leagueRounds(view, labels, you), [view, labels, you]);
  const more = view.totalRounds ? view.totalRounds - (rounds[rounds.length - 1]?.round ?? 0) : 0;
  return (
    <View style={{ gap: theme.spacing.md }}>
      {[...rounds].reverse().map((r) => (
        <View key={r.round} accessibilityLabel={r.name} style={{ gap: theme.spacing.md }}>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: r.current ? c.primary : c.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }]}>{r.name}</Text>
          {r.games.map((g) => (
            <GameCard key={g.key} game={g} onOpen={onOpen} />
          ))}
        </View>
      ))}
      {more > 0 && <Body muted center>{fmt(labels, labels.tournamentMoreRounds, { n: more })}</Body>}
    </View>
  );
}
