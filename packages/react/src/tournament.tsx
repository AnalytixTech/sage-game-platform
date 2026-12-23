import React, { CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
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
  shortDuration,
  TournamentGame,
  tournamentStatusLine,
  useSage,
  useTournament,
  UseTournamentOptions,
  yourLiveGame,
  playerName,
} from '@sagegames/react-headless';
import { Avatar, Body, Button, Card, Chip, Confetti, GameArt, Heading, Icon, Loading, row, SageStyles, stack, Surface, typeStyle } from './ui';

export interface TournamentBracketProps extends UseTournamentOptions {
  /** Your game is being played: open it (mount a TurnGame with the player's seat). Without it, no Play button. */
  onPlay?: (game: TournamentGame) => void;
  /** A game was tapped: watch it or show how it went. Without it, games aren't buttons. */
  onOpenGame?: (game: TournamentGame) => void;
  onClose?: () => void;
  className?: string;
  style?: CSSProperties;
}

/**
 * A tournament's bracket for players to follow: every round of a knockout with lines joining each
 * game to the next, or a league's table and games, the standings, and the player's own game ready
 * to play. Pass a player's `seat` to read it as them, or a `tournament` from your backend.
 */
export function TournamentBracket(props: TournamentBracketProps) {
  const { theme, labels } = useSage();
  const { tournament, you, error, loading, refresh } = useTournament(props);
  const c = theme.colors;

  let body: React.ReactNode;
  if (!tournament) {
    body = error ? (
      <Card style={stack(theme.spacing.md)}>
        <Body center>{error.message}</Body>
        <Button label={labels.tryAgain} onClick={() => void refresh()} />
        {props.onClose && <Button variant="ghost" label={labels.close} onClick={props.onClose} />}
      </Card>
    ) : (
      <Loading label={labels.loading} />
    );
  } else {
    body = <TournamentBody view={tournament} you={you} props={props} refreshing={loading} onRefresh={props.seat || props.load ? () => void refresh() : undefined} />;
  }

  return (
    <div
      className={`sg-root ${props.className ?? ''}`}
      dir={labels.direction}
      lang={labels.locale}
      data-testid="tournament-bracket"
      style={{ background: c.background, color: c.text, padding: theme.spacing.lg, ...stack(theme.spacing.md), ...props.style }}
    >
      <SageStyles />
      {body}
    </div>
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
      <Card style={stack(theme.spacing.sm)}>
        <div style={row(12, { alignItems: 'center' })}>
          <GameArt gameId={view.gameId} size={44} />
          <div style={stack(2, { flex: 1, minWidth: 0 })}>
            <Heading size={20}>{view.name}</Heading>
            {gameTitle && <span style={{ color: c.textMuted, ...typeStyle(theme, theme.typography.caption) }}>{gameTitle}</span>}
          </div>
          {onRefresh && (
            <button type="button" className="sg-press" aria-label={labels.tournamentRefresh} onClick={onRefresh} disabled={refreshing} style={{ background: 'transparent', border: 'none', color: c.textMuted, padding: 6 }}>
              {refreshing ? <span className="sg-spinner-sm" style={{ display: 'inline-block' }} /> : <span aria-hidden style={{ fontSize: 18 }}>↻</span>}
            </button>
          )}
        </div>
        <div style={row(6, { flexWrap: 'wrap', alignItems: 'center' })}>
          <Chip label={knockout ? labels.tournamentKnockout : labels.tournamentLeague} />
          <Chip label={statusLabel} tone={statusTone} />
          {view.status === 'open' && <Chip label={fmt(labels, labels.playersJoinedOf, { n: view.players.length, max: view.maxPlayers })} icon={<Icon name="users" size={13} />} />}
        </div>
        <div role="status" style={{ color: c.textMuted, ...typeStyle(theme, theme.typography.body) }}>
          {tournamentStatusLine(view, labels, you)}
        </div>
      </Card>

      {view.status === 'finished' && view.winner && <WinnerBanner view={view} you={you} />}

      {live && props.onPlay && (
        <Surface gradient="primary" elevation="md" testId="tournament-your-game" style={row(12, { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' })}>
          <div style={stack(2)}>
            <strong style={{ color: c.onPrimary, ...typeStyle(theme, theme.typography.heading) }}>{labels.tournamentYourGame}</strong>
            {live.dueAt && <span style={{ color: alpha(c.onPrimary, 0.85), ...typeStyle(theme, theme.typography.caption) }}>{fmt(labels, labels.tournamentTimeLeft, { time: shortDuration(Date.parse(live.dueAt) - Date.now()) })}</span>}
          </div>
          <Button variant="secondary" icon="play" label={labels.tournamentPlayYourGame} onClick={() => props.onPlay!(live)} />
        </Surface>
      )}

      {view.status === 'open' ? (
        <Card style={stack(theme.spacing.sm)}>
          <Heading size={16}>{fmt(labels, labels.tournamentPlayersIn, { n: view.players.length })}</Heading>
          <PlayerList view={view} you={you} />
        </Card>
      ) : (
        <>
          <div role="tablist" aria-label={view.name} style={row(4, { padding: 4, borderRadius: theme.radii.pill, background: c.surfaceAlt, border: `1px solid ${c.border}`, alignSelf: 'flex-start' })}>
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className="sg-press"
                onClick={() => setTab(t)}
                style={{
                  border: 'none',
                  borderRadius: theme.radii.pill,
                  padding: '6px 16px',
                  background: tab === t ? c.primary : 'transparent',
                  color: tab === t ? c.onPrimary : c.textMuted,
                  ...typeStyle(theme, theme.typography.caption),
                  fontWeight: 700,
                }}
              >
                {tabLabel(t)}
              </button>
            ))}
          </div>
          <div role="tabpanel">
            {tab === 'bracket' && <Bracket rounds={knockoutBracket(view, labels, you)} onOpen={props.onOpenGame} />}
            {tab === 'standings' && (knockout ? <KnockoutStandings view={view} you={you} /> : <LeagueTable view={view} you={you} />)}
            {tab === 'games' && <LeagueGames view={view} you={you} onOpen={props.onOpenGame} />}
          </div>
        </>
      )}

      {props.onClose && <Button variant="ghost" label={labels.close} onClick={props.onClose} />}
    </>
  );
}

function WinnerBanner({ view, you }: { view: TournamentView; you: string | null }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const mine = !!you && view.winner === you;
  const name = playerName(labels, view.players.find((p) => p.externalUserId === view.winner));
  return (
    <Surface gradient="hero" elevation="lg" testId="tournament-winner" style={stack(6, { alignItems: 'center', textAlign: 'center' })}>
      <Confetti fire={mine ? view.tournamentId : null} />
      <Icon name="trophy" size={40} />
      <strong style={{ color: c.onPrimary, ...typeStyle(theme, theme.typography.title) }}>{mine ? labels.tournamentYouWon : name}</strong>
      {!mine && <span style={{ color: alpha(c.onPrimary, 0.85), ...typeStyle(theme, theme.typography.caption) }}>{fmt(labels, labels.tournamentWinner, { name })}</span>}
    </Surface>
  );
}

/** The knockout: one column per round, each game joined to the game its winner goes on to. */
function Bracket({ rounds, onOpen }: { rounds: BracketRound[]; onOpen?: (game: TournamentGame) => void }) {
  const { theme } = useSage();
  const c = theme.colors;
  const scroller = useRef<HTMLDivElement>(null);
  const { cardWidth, cellHeight, gap } = BRACKET_LAYOUT;
  const height = (rounds[0]?.games.length ?? 1) * cellHeight;
  const current = rounds.findIndex((r) => r.current);

  // Bring the round being played into view on a narrow screen.
  useEffect(() => {
    const el = scroller.current;
    if (el && current > 0 && typeof el.scrollTo === 'function') el.scrollTo({ left: Math.max(0, bracketColumnX(current) - gap), behavior: 'auto' });
  }, [current, gap]);

  return (
    <div ref={scroller} data-testid="tournament-bracket-scroll" dir="ltr" style={{ overflowX: 'auto', overflowY: 'hidden', paddingBottom: 8, WebkitOverflowScrolling: 'touch' }}>
      <div style={{ display: 'flex', width: bracketColumnX(rounds.length) - gap, minWidth: '100%' }}>
        {rounds.map((r, i) => (
          <div key={r.round} role="group" aria-label={r.name} style={{ width: cardWidth, flex: 'none', marginRight: i < rounds.length - 1 ? gap : 0 }}>
            <div style={row(6, { alignItems: 'center', height: 28, marginBottom: 6, color: r.current ? c.primary : c.textMuted, ...typeStyle(theme, theme.typography.caption), fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6 })}>
              {r.current && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: c.success }} />}
              {r.name}
            </div>
            <div style={{ position: 'relative', height }}>
              {r.games.map((g) => (
                <BracketCell key={g.key} game={g} index={i} last={i === rounds.length - 1} cell={height / r.games.length} onOpen={onOpen} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BracketCell({ game, index, last, cell, onOpen }: { game: BracketGame; index: number; last: boolean; cell: number; onOpen?: (game: TournamentGame) => void }) {
  const { theme } = useSage();
  const c = theme.colors;
  const { cardWidth, gap, rowHeight } = BRACKET_LAYOUT;
  const top = game.slot * cell;
  const mid = cell / 2;
  const decided = game.status === 'finished' || game.status === 'bye' || game.status === 'forfeit';
  const lineOut = decided ? c.primary : c.border;
  const cardHeight = rowHeight * 2 + 2;
  return (
    <div style={{ position: 'absolute', left: 0, top, width: cardWidth, height: cell }}>
      {index > 0 && <span aria-hidden style={{ position: 'absolute', left: -gap / 2, top: mid - 1, width: gap / 2, height: 2, background: game.sides.some((s) => s.id) ? c.primary : c.border }} />}
      {!last && (
        <>
          <span aria-hidden style={{ position: 'absolute', left: cardWidth, top: mid - 1, width: gap / 2, height: 2, background: lineOut }} />
          <span
            aria-hidden
            style={{ position: 'absolute', left: cardWidth + gap / 2 - 1, width: 2, background: lineOut, top: game.slot % 2 === 0 ? mid - 1 : 0, height: game.slot % 2 === 0 ? cell - mid + 1 : mid + 1 }}
          />
        </>
      )}
      <div style={{ position: 'absolute', left: 0, right: 0, top: mid - cardHeight / 2 }}>
        <GameCard game={game} onOpen={onOpen} />
      </div>
    </div>
  );
}

function gameCaption(game: BracketGame, labels: ReturnType<typeof useSage>['labels']): string | null {
  if (game.status === 'playing') return game.dueAt ? `${labels.tournamentLive} · ${fmt(labels, labels.tournamentTimeLeft, { time: shortDuration(Date.parse(game.dueAt) - Date.now()) })}` : labels.tournamentLive;
  if (game.status === 'forfeit') return labels.tournamentWalkover;
  if (game.status === 'finished' && game.sides.every((s) => s.result === 'draw')) return labels.tournamentDraw;
  return null;
}

/** One game: two players, the one who went through in bold. */
function GameCard({ game, onOpen }: { game: BracketGame; onOpen?: (game: TournamentGame) => void }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const caption = gameCaption(game, labels);
  const openable = !!onOpen && !!game.game && !!game.matchId && (game.status === 'playing' || game.status === 'finished');
  const sides = game.sides.map((s, i) => (
    <SideRow key={i} side={s} divider={i === 0} />
  ));
  const card: CSSProperties = {
    position: 'relative',
    display: 'block',
    width: '100%',
    textAlign: 'start',
    padding: 0,
    borderRadius: theme.radii.md,
    background: game.status === 'upcoming' ? 'transparent' : c.surface,
    border: `1px ${game.status === 'upcoming' ? 'dashed' : 'solid'} ${game.yours ? c.primary : game.status === 'playing' ? alpha(c.success, 0.7) : c.border}`,
    boxShadow: game.yours ? `0 0 0 2px ${alpha(c.primary, 0.25)}` : undefined,
    color: c.text,
    overflow: 'visible',
  };
  const label = `${game.sides[0].name} – ${game.sides[1].name}${caption ? `, ${caption}` : ''}`;
  const inner = (
    <>
      {caption && (
        <span
          style={{
            position: 'absolute',
            right: 8,
            top: -9,
            padding: '0 6px',
            borderRadius: theme.radii.pill,
            background: game.status === 'playing' ? c.success : c.surfaceAlt,
            color: game.status === 'playing' ? '#04130c' : c.textMuted,
            fontSize: 10,
            lineHeight: '16px',
            fontWeight: 700,
          }}
        >
          {caption}
        </span>
      )}
      {sides}
    </>
  );
  return openable ? (
    <button type="button" className="sg-press" aria-label={label} data-testid={`bracket-game-${game.key}`} onClick={() => onOpen!(game.game!)} style={card}>
      {inner}
    </button>
  ) : (
    <div aria-label={label} role="group" data-testid={`bracket-game-${game.key}`} style={card}>
      {inner}
    </div>
  );
}

function SideRow({ side, divider }: { side: BracketSide; divider: boolean }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const muted = side.result === 'lost' || side.result === 'tbd' || side.result === 'bye';
  return (
    <div
      style={row(8, {
        alignItems: 'center',
        height: BRACKET_LAYOUT.rowHeight,
        padding: '0 10px',
        borderBottom: divider ? `1px solid ${c.border}` : 'none',
        background: side.you ? alpha(c.primary, 0.12) : 'transparent',
        borderRadius: divider ? `${theme.radii.md}px ${theme.radii.md}px 0 0` : `0 0 ${theme.radii.md}px ${theme.radii.md}px`,
      })}
    >
      <span style={{ width: 16, textAlign: 'end', color: c.textMuted, fontSize: 11, flex: 'none' }}>{side.seed ?? ''}</span>
      <span
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          color: muted ? c.textMuted : c.text,
          fontStyle: side.result === 'tbd' || side.result === 'bye' ? 'italic' : 'normal',
          fontWeight: side.result === 'won' ? 700 : 500,
          fontSize: 14,
        }}
      >
        {side.you ? `${side.name} (${labels.you})` : side.name}
      </span>
      {side.result === 'won' && <Icon name="check" size={14} color={c.success} />}
      {side.result === 'playing' && <span aria-hidden style={{ width: 6, height: 6, borderRadius: 3, background: c.success }} />}
    </div>
  );
}

function PlayerList({ view, you }: { view: TournamentView; you: string | null }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: 'none', ...stack(4) }}>
      {view.players.map((p) => {
        const name = playerName(labels, p);
        const me = you === p.externalUserId;
        return (
          <li key={p.externalUserId} style={row(10, { alignItems: 'center', padding: '6px 8px', borderRadius: theme.radii.sm, background: me ? alpha(c.primary, 0.12) : 'transparent' })}>
            <Avatar name={name} url={p.avatarUrl} size={28} />
            <span style={{ flex: 1 }}>{name}</span>
            {me && <Chip label={labels.you} tone="primary" />}
          </li>
        );
      })}
    </ol>
  );
}

function KnockoutStandings({ view, you }: { view: TournamentView; you: string | null }) {
  const { theme, labels } = useSage();
  const c = theme.colors;
  const total = view.totalRounds ?? view.currentRound;
  return (
    <Card style={stack(4)}>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', ...stack(2) }}>
        {view.players.map((p) => {
          const name = playerName(labels, p);
          const me = you === p.externalUserId;
          const won = view.winner === p.externalUserId;
          const note = won ? labels.winner : p.eliminatedRound ? fmt(labels, labels.tournamentOut, { round: roundName(labels, p.eliminatedRound, total) }) : view.status === 'running' ? labels.tournamentRunning : '';
          return (
            <li key={p.externalUserId} data-testid={`standing-${p.externalUserId}`} style={row(10, { alignItems: 'center', padding: '8px 8px', borderRadius: theme.radii.sm, background: me ? alpha(c.primary, 0.12) : 'transparent' })}>
              <span style={{ width: 24, textAlign: 'end', color: c.textMuted, fontWeight: 700 }}>{p.rank}</span>
              <Avatar name={name} url={p.avatarUrl} size={28} />
              <div style={stack(0, { flex: 1, minWidth: 0 })}>
                <span style={{ fontWeight: won ? 700 : 500 }}>
                  {name}
                  {me ? ` (${labels.you})` : ''}
                </span>
                <span style={{ color: c.textMuted, ...typeStyle(theme, theme.typography.caption) }}>{fmt(labels, labels.tournamentSeed, { n: p.seed })}</span>
              </div>
              {won ? <Icon name="trophy" size={18} /> : <span style={{ color: p.eliminatedRound ? c.textMuted : c.success, ...typeStyle(theme, theme.typography.caption) }}>{note}</span>}
            </li>
          );
        })}
      </ol>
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
  const cell: CSSProperties = { padding: '8px 6px', textAlign: 'center', ...typeStyle(theme, theme.typography.body) };
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', color: c.text }}>
        <thead>
          <tr style={{ color: c.textMuted }}>
            <th scope="col" style={{ ...cell, width: 32 }}>#</th>
            <th scope="col" style={{ ...cell, textAlign: 'start' }}>{labels.standings}</th>
            {cols.map(([short, full]) => (
              <th key={full} scope="col" style={{ ...cell, width: 40 }}>
                <abbr title={full} aria-label={full} style={{ textDecoration: 'none' }}>
                  {short}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.players.map((p) => {
            const me = you === p.externalUserId;
            const name = playerName(labels, p);
            return (
              <tr key={p.externalUserId} data-testid={`standing-${p.externalUserId}`} style={{ borderTop: `1px solid ${c.border}`, background: me ? alpha(c.primary, 0.12) : 'transparent' }}>
                <td style={{ ...cell, color: c.textMuted, fontWeight: 700 }}>{p.rank}</td>
                <th scope="row" style={{ ...cell, textAlign: 'start', fontWeight: view.winner === p.externalUserId ? 700 : 500 }}>
                  {name}
                  {me ? ` (${labels.you})` : ''}
                  {view.winner === p.externalUserId && <Icon name="trophy" size={14} style={{ marginInlineStart: 6 }} />}
                </th>
                {cols.map(([, full, value], i) => (
                  <td key={full} style={{ ...cell, fontWeight: i === cols.length - 1 ? 700 : 400 }}>
                    {value(p)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function LeagueGames({ view, you, onOpen }: { view: TournamentView; you: string | null; onOpen?: (game: TournamentGame) => void }) {
  const { theme, labels } = useSage();
  const rounds = useMemo(() => leagueRounds(view, labels, you), [view, labels, you]);
  const more = view.totalRounds ? view.totalRounds - (rounds[rounds.length - 1]?.round ?? 0) : 0;
  return (
    <div style={stack(theme.spacing.md)}>
      {[...rounds].reverse().map((r) => (
        <section key={r.round} aria-label={r.name} style={stack(theme.spacing.sm)}>
          <span style={{ color: r.current ? theme.colors.primary : theme.colors.textMuted, ...typeStyle(theme, theme.typography.caption), fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6 }}>{r.name}</span>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${BRACKET_LAYOUT.cardWidth}px, 1fr))`, gap: theme.spacing.md, paddingTop: 6 }}>
            {r.games.map((g) => (
              <GameCard key={g.key} game={g} onOpen={onOpen} />
            ))}
          </div>
        </section>
      ))}
      {more > 0 && <Body muted center>{fmt(labels, labels.tournamentMoreRounds, { n: more })}</Body>}
    </div>
  );
}
