import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { allGames, LeaderboardList, SageGameProvider, ui } from '@sagegames/react-native';
import { ADA, boardOf, drawIn, named, plain, zainab } from '../../../test/support/boardCases';

const list = (props: Record<string, unknown>, provider: Record<string, unknown> = {}) => drawIn(SageGameProvider, allGames, h(LeaderboardList, props as never), provider);
const avatar = (props: Record<string, unknown>) => drawIn(SageGameProvider, allGames, h(ui.Avatar, props as never));
/** react-native-web adds a picture's address once it has loaded, which robust.mjs checks; here, its box. */
const PICTURE = 'r-backgroundSize';
const TABS = ['Today', 'This week', 'All time'];

describe('a leaderboard outside a game', () => {
  it('draws a board the host fetched, with no tabs', () => {
    const html = list({ board: boardOf(named) });
    expect(html).toContain('Ada');
    expect(html).toContain('999');
    for (const tab of TABS) expect(html).not.toContain(tab);
  });

  it('has tabs for today, this week and all time when it can load each one', () => {
    const html = list({ loadBoard: async () => boardOf(plain), board: boardOf(plain) });
    for (const tab of TABS) expect(html).toContain(tab);
    // The board already at hand shows while a fresh one loads.
    expect(html).toContain('Bayo');
    expect(list({ loadBoard: async () => boardOf(plain), periods: ['this_month', 'all_time'] })).toContain('This month');
    expect(list({ loadBoard: async () => boardOf(plain), periods: [] })).not.toContain('All time');
  });

  it("does not show one period's scores under another period's tab", () => {
    const html = list({ loadBoard: async () => boardOf(plain), board: boardOf(plain), period: 'today' });
    expect(html).not.toContain('Bayo');
    expect(html).toContain('Loading');
  });

  it('marks the player, from the board or from `you`', () => {
    expect(list({ board: boardOf(plain) })).not.toContain('sage-board-you');
    expect(list({ board: boardOf(plain), you: 'u_bayo' })).toContain('sage-board-you');
    const far = list({ board: boardOf(plain, { you: zainab }) });
    expect(far).toContain('Zainab');
    expect(far).toContain('47');
    expect(far.match(/sage-board-you/g)).toHaveLength(1);
  });

  it('can be reworded', () => {
    expect(list({ loadBoard: async () => boardOf(plain) }, { labels: { boardToday: 'Loni' } })).toContain('Loni');
  });
});

describe('names and pictures', () => {
  it('shows pictures on a board once somebody has one, and never an id', () => {
    const html = list({ board: boardOf(named) });
    expect(html).toContain(PICTURE);
    expect(html).toContain('Player');
    expect(html).not.toContain('u_7f3a9c');
    expect(list({ board: boardOf(plain) })).not.toContain(PICTURE);
  });

  it('gives a replaced row the picture too', () => {
    const Row = ({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) => h('i', null, `${name}|${avatarUrl}`);
    expect(list({ board: boardOf(named) }, { components: { LeaderboardRow: Row } })).toContain(`Ada|${ADA}`);
  });

  it('draws initials with no picture, or one that is not a web address', () => {
    expect(avatar({ name: 'Ada Obi' })).toContain('AO');
    const withPicture = avatar({ name: 'Ada Obi', url: ADA });
    expect(withPicture).toContain(PICTURE);
    expect(withPicture).not.toContain('AO');
    const odd = avatar({ name: 'Ada Obi', url: 'javascript:alert(1)' });
    expect(odd).toContain('AO');
    expect(odd).not.toContain(PICTURE);
  });
});
