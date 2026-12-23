/**
 * Which results reach a leaderboard, and what the player is told when one doesn't: every game,
 * with "Show casual scores on leaderboards" off and on.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameRuntime } from '@sagegames/core';
import { ALL_GAME_IDS, rulesFor } from '../src/catalog';
import * as casualMigration from '../src/db/migrations/0004_casual_boards';
import { isPractice } from '../src/services/progress';
import { autoplay } from '../../../test/support/autoplay';
import { auth, createSession, playAndComplete, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

const HANGMAN = 'game_hangman_001';
const casualGames = ALL_GAME_IDS.filter((id) => rulesFor(id)!.soloRanked === false);

describe('casual leaderboards', () => {
  let env: TestEnv;
  let key: string;
  let appId: string;
  let owner: string;
  beforeEach(async () => {
    env = await createTestEnv();
    const app = await setupApp(env);
    key = app.key;
    appId = app.appId;
    owner = app.dev.token;
  });
  afterEach(async () => {
    await env.close();
  });

  const setCasual = async (casualBoards: boolean) => {
    const res = await env.api.patch(`/portal/api/apps/${appId}`).set(auth(owner)).send({ casualBoards });
    expect(res.status).toBe(200);
    expect(res.body.casualBoards).toBe(casualBoards);
  };
  const board = async (gameId: string) => (await env.api.get(`/v2/leaderboards/${gameId}`).set(auth(key))).body;

  /** Play the first moves of any game as the SDK does, then end it and send the log `lateMs` after that. */
  async function finish(gameId: string, body: Record<string, unknown> = {}, opts: { lateMs?: number; breakLog?: boolean; apiKey?: string } = {}) {
    const s = await createSession(env, opts.apiKey ?? key, { gameId, externalUserId: 'ada', ...body });
    const as = auth(s.sessionToken);
    const play = (await env.api.get(`/v2/sessions/${s.sessionId}/play`).set(as)).body;
    expect((await env.api.post(`/v2/sessions/${s.sessionId}/start`).set(as).send({})).status).toBe(200);
    const runtime = new GameRuntime({ rules: rulesFor(play.gameId)!, seed: play.seed, config: play.config, now: env.clock.ms });
    runtime.start();
    autoplay(runtime as never, env.clock.advance, { maxMoves: 5, seed: play.seed });
    env.clock.advance(opts.lateMs ?? 0);
    const log = runtime.getLog();
    const res = await env.api
      .post(`/v2/sessions/${s.sessionId}/complete`)
      .set(as)
      .send({ log: opts.breakLog ? { ...log, actions: [[10, 'NOT_A_MOVE', {}]] } : log });
    const seen = await env.api.get(`/v2/sessions/${s.sessionId}/leaderboard`).set(as);
    return { sessionId: s.sessionId, play, result: res.body, board: seen.body };
  }

  it('finishes a game of every kind, and shows the casual ones only when the app asks for them', async () => {
    expect(casualGames).toHaveLength(34);
    expect(ALL_GAME_IDS).toHaveLength(57);

    const off = new Map<string, Awaited<ReturnType<typeof finish>>>();
    for (const gameId of ALL_GAME_IDS) off.set(gameId, await finish(gameId));
    for (const [gameId, game] of off) {
      const casual = casualGames.includes(gameId);
      expect(game.result, gameId).toMatchObject({ status: 'verified', valid: true, flags: [] });
      const ranking = casual ? { ranked: false, casual: false, unrankedReason: 'hidden_information' } : { ranked: true, casual: false, unrankedReason: null };
      expect(game.play, gameId).toMatchObject({ ...ranking, practice: false });
      expect(game.result, gameId).toMatchObject({ ...ranking, rank: casual ? null : 1 });
      expect(game.board, gameId).toMatchObject({ soloRanking: casual ? 'no' : 'yes', casual: false, totalPlayers: casual ? 0 : 1 });
      if (casual) expect(game.board.you, gameId).toBeNull();
      else expect(game.board.you, gameId).toMatchObject({ externalUserId: 'ada', username: 'Ada', rank: 1 });
    }

    // Turned on: the games already played appear, with a rank and a mark.
    await setCasual(true);
    for (const gameId of ALL_GAME_IDS) {
      const casual = casualGames.includes(gameId);
      const shown = await board(gameId);
      expect(shown, gameId).toMatchObject({ soloRanking: casual ? 'casual' : 'yes', casual, totalPlayers: 1 });
      expect(shown.entries, gameId).toEqual([expect.objectContaining({ externalUserId: 'ada', rank: 1, score: off.get(gameId)!.result.score })]);
      const stored = (await env.api.get(`/v2/sessions/${off.get(gameId)!.sessionId}`).set(auth(key))).body.result;
      expect(stored, gameId).toMatchObject({ ranked: true, casual, unrankedReason: null, rank: 1 });
    }

    // Turned off again: gone at once.
    await setCasual(false);
    for (const gameId of casualGames) expect((await board(gameId)).entries, gameId).toEqual([]);
  }, 600_000);

  it('keeps practice, challenge, flagged, rejected and test games off a casual board, and says why', async () => {
    await setCasual(true);
    await env.db.updateTable('sagegames_tenants').set({ webhook_url: 'https://example.test/hooks' }).where('id', '=', appId).execute();
    const casual = await finish(HANGMAN, { externalUserId: 'casual' });
    expect(casual.result).toMatchObject({ ranked: true, casual: true, unrankedReason: null, rank: 1 });

    const practice = await finish(HANGMAN, { externalUserId: 'practice', ranked: false });
    expect(practice.play).toMatchObject({ practice: true, ranked: false, unrankedReason: 'practice' });
    expect(practice.result).toMatchObject({ valid: true, ranked: false, casual: false, unrankedReason: 'practice', rank: null });

    const flagged = await finish(HANGMAN, { externalUserId: 'flagged' }, { lateMs: 10 * 60_000 });
    expect(flagged.result).toMatchObject({ valid: false, ranked: false, casual: false, unrankedReason: 'flagged' });

    const rejected = await finish(HANGMAN, { externalUserId: 'rejected' }, { breakLog: true });
    expect(rejected.result).toMatchObject({ status: 'rejected', ranked: false, casual: false, unrankedReason: 'rejected' });

    const challenge = await finish(HANGMAN, { externalUserId: 'challenge', challenge: 'daily' });
    expect(challenge.play).toMatchObject({ practice: false, ranked: false, unrankedReason: 'challenge' });
    expect(challenge.result).toMatchObject({ valid: true, ranked: false, casual: false, unrankedReason: 'challenge', rank: null });

    const testKey = await env.api.post(`/portal/api/apps/${appId}/keys`).set(auth(owner)).send({ label: 'staging', mode: 'test' });
    const test = await finish(HANGMAN, { externalUserId: 'test' }, { apiKey: testKey.body.key });
    expect(test.result).toMatchObject({ valid: false, ranked: false, casual: false, unrankedReason: 'test' });

    expect((await board(HANGMAN)).entries.map((e: { externalUserId: string }) => e.externalUserId)).toEqual(['casual']);

    // session.completed says the same (test games send none).
    const sent = await env.db.selectFrom('sagegames_webhook_deliveries').select('payload').where('event_type', '=', 'session.completed').execute();
    const said = Object.fromEntries(
      sent.map((d) => {
        const data = d.payload as { externalUserId: string; ranked: boolean; casual: boolean; unrankedReason: string | null };
        return [data.externalUserId, [data.ranked, data.casual, data.unrankedReason]];
      })
    );
    expect(said).toEqual({
      casual: [true, true, null],
      practice: [false, false, 'practice'],
      flagged: [false, false, 'flagged'],
      rejected: [false, false, 'rejected'],
      challenge: [false, false, 'challenge'],
    });
  });

  it('gives no progress for practice in a game with hidden information', async () => {
    expect((await finish(HANGMAN, { ranked: false })).result.progress).toBeNull();
    expect((await env.api.get('/v2/users/ada/progress').set(auth(key))).body).toMatchObject({ xp: 0, streak: 0 });
    // An ordinary game still earns it, on a board or not.
    expect((await finish(HANGMAN)).result.progress).toMatchObject({ streak: 1 });
  });

  it("only changes the app's own boards", async () => {
    const other = await setupApp(env, { name: 'Other' });
    await finish(HANGMAN, {}, { apiKey: other.key });
    await setCasual(true);
    expect((await env.api.get(`/v2/leaderboards/${HANGMAN}`).set(auth(other.key))).body).toMatchObject({ soloRanking: 'no', entries: [] });
  });

  it('labels the results stored before the setting existed', async () => {
    const plain = await playAndComplete(env, key, { externalUserId: 'ada' });
    const practice = await playAndComplete(env, key, { externalUserId: 'ada', ranked: false });
    const challenge = await playAndComplete(env, key, { externalUserId: 'ada', challenge: 'daily' });
    const hidden = await finish(HANGMAN);
    const hiddenPractice = await finish(HANGMAN, { ranked: false });
    const hiddenChallenge = await finish(HANGMAN, { challenge: 'daily' });

    // Back to the schema before this migration, then forward over the same rows.
    await casualMigration.down(env.db);
    await casualMigration.up(env.db);

    const reason = async (sessionId: string) =>
      (await env.db.selectFrom('sagegames_game_results').select('unranked_reason').where('session_id', '=', sessionId).executeTakeFirstOrThrow()).unranked_reason;
    expect(await reason(plain.sessionId)).toBeNull();
    expect(await reason(practice.sessionId)).toBe('practice');
    expect(await reason(challenge.sessionId)).toBe('challenge');
    expect(await reason(hidden.sessionId)).toBe('hidden_information');
    expect(await reason(hiddenChallenge.sessionId)).toBe('challenge');
    // Nothing recorded that this one was practice, so it counts as an ordinary casual game.
    expect(await reason(hiddenPractice.sessionId)).toBe('hidden_information');

    const sessions = await env.db.selectFrom('sagegames_game_sessions').selectAll().execute();
    expect(sessions.filter((s) => isPractice(s)).map((s) => s.id)).toEqual([practice.sessionId]);
    expect(sessions.filter((s) => s.practice).map((s) => s.id)).toEqual([practice.sessionId]);

    await setCasual(true);
    expect((await board(HANGMAN)).totalPlayers).toBe(1);
  });
});
