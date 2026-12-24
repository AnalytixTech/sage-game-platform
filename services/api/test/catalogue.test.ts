/** What GET /v2/games says each game can do. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Game } from '@sagegames/types';
import { ALL_GAME_IDS, rulesFor } from '../src/catalog';
import { auth, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

describe('catalogue', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await createTestEnv();
  });
  afterEach(async () => {
    await env.close();
  });

  it('lists what every game supports', async () => {
    const games = (await env.api.get('/v2/games')).body as Game[];
    expect(games.map((g) => g.id).sort()).toEqual([...ALL_GAME_IDS].sort());
    for (const g of games) {
      const rules = rulesFor(g.id)!;
      expect(g, g.id).toMatchObject({ friendPlay: !!rules.versus, battles: true, soloRanking: rules.soloRanked === false ? 'no' : 'yes' });
      // A new game must be added to the first-release list in catalog.ts.
      expect(g.minSdkVersion, g.id).toMatch(/^\d+\.\d+\.\d+$/);
      expect((g.options ?? []).map((o) => o.key), g.id).toEqual((rules.options ?? []).map((o) => o.key));
    }
    expect(games.find((g) => g.id === 'game_memory_001')).toMatchObject({ friendPlay: false, minSdkVersion: '2.1.0' });
    expect(games.find((g) => g.id === 'game_whot_001')).toMatchObject({ friendPlay: true, minSdkVersion: '2.3.0' });
  });

  it("follows the app's settings when its key is sent", async () => {
    const { key, appId, dev } = await setupApp(env);
    const read = async (id: string) => (await env.api.get(`/v2/games/${id}`).set(auth(key))).body as Game;
    expect((await read('game_hangman_001')).soloRanking).toBe('no');
    await env.api.patch(`/portal/api/apps/${appId}`).set(auth(dev.token)).send({ casualBoards: true });
    expect((await read('game_hangman_001')).soloRanking).toBe('casual');
    expect((await env.api.get('/v2/games/game_hangman_001')).body.soloRanking).toBe('no');

    const level = (await read('game_sudoku_001')).options!.find((o) => o.key === 'difficulty' || o.key === 'level')!;
    const only = level.choices[0].value;
    await env.db
      .updateTable('sagegames_tenant_game_access')
      .set({ allowed_configurations: JSON.stringify({ $playerOptions: { [level.key]: [only] } }) })
      .where('tenant_id', '=', appId)
      .where('game_id', '=', 'game_sudoku_001')
      .execute();
    const narrowed = ((await env.api.get('/v2/games').set(auth(key))).body as Game[]).find((g) => g.id === 'game_sudoku_001')!;
    expect(narrowed.options!.find((o) => o.key === level.key)!.choices.map((c) => c.value)).toEqual([only]);
    expect(((await env.api.get('/v2/games/game_sudoku_001')).body as Game).options!.find((o) => o.key === level.key)!.choices.length).toBeGreaterThan(1);
  });
});
