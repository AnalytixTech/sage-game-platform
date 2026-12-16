import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, SageGameProvider, TournamentBracket } from '@sagegames/react';
import type { TournamentView } from '@sagegames/types';
import { knockoutFinished, knockoutSemis, league, openTournament } from '../../react-headless/test/tournamentFixtures';

const render = (tournament: TournamentView, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(h(SageGameProvider, { games: allGames } as never, h(TournamentBracket, { tournament, refreshMs: 0, ...props })));

describe('tournament bracket screen', () => {
  it('draws a knockout round by round with your game ready to play', () => {
    const html = render(knockoutSemis, { you: 'chidi', onPlay: () => undefined, onOpenGame: () => undefined });
    expect(html).toContain('Friday Ayo cup');
    expect(html).toContain('Quarter-finals');
    expect(html).toContain('Semi-finals');
    expect(html).toContain('Final');
    expect(html).toContain('To be decided');
    expect(html).toContain('Chidi (You)');
    expect(html).toContain('Your game is ready');
    expect(html).toContain('Play your game');
    // Games that have a board to open are buttons; games still to come are not.
    expect(html).toMatch(/<button[^>]*data-testid="bracket-game-2-1"/);
    expect(html).not.toMatch(/<button[^>]*data-testid="bracket-game-3-0"/);
    expect(html).toContain('aria-selected="true"');
  });

  it('leaves out the Play button when the host gives no way to open the game', () => {
    const html = render(knockoutSemis, { you: 'chidi' });
    expect(html).not.toContain('Play your game');
    expect(html).not.toMatch(/<button[^>]*data-testid="bracket-game-/);
  });

  it('opens a league on its table', () => {
    const html = render(league, { you: 'bayo' });
    expect(html).toContain('Office Whot league');
    expect(html).toContain('<table');
    expect(html).toContain('aria-label="Points"');
    expect(html).toContain('data-testid="standing-ada"');
    expect(html).toContain('Bayo (You)');
  });

  it('shows the winner of a finished tournament', () => {
    const html = render(knockoutFinished);
    expect(html).toContain('data-testid="tournament-winner"');
    expect(html).toContain('Chidi won the tournament');
  });

  it('lists the players while it is still open', () => {
    const html = render(openTournament);
    expect(html).toContain('3 players in');
    expect(html).toContain('3 of 8 players');
    expect(html).not.toContain('role="tablist"');
  });
});
