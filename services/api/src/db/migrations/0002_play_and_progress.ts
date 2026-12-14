/**
 * Round of platform fixes and new features (Dec 2026):
 *
 * - each app's time zone, for calendar leaderboard periods (today, this week, this month);
 * - a leaderboard index that includes the chat or group id, and a "ranked" flag on results
 *   (solo Naija Whot and practice results are kept, but never reach a public board);
 * - what each session played (rule set and level), for portal usage;
 * - portal team invites and v1 API usage counts;
 * - Play a friend: turn-based matches, their moves (so a game can go one move at a time over
 *   hours), rematches;
 * - daily challenges and "beat my score" challenges, streaks and progress, achievements;
 * - tournaments (knockout and league).
 *
 * Same portable rules as 0001: ids are VARCHAR(191), timestamps are written by the app in UTC,
 * JSON is jsonb on Postgres and text elsewhere, partial indexes are plain indexes on MySQL.
 */
import { ColumnDataType, CreateTableBuilder, Expression, Kysely, sql } from 'kysely';
import { dialectOf } from '../db';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = Kysely<any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Table = CreateTableBuilder<any, any>;

export async function up(db: AnyDb): Promise<void> {
  const dialect = dialectOf(db);
  const ID = 'varchar(191)' as const;
  const TS: ColumnDataType | Expression<unknown> = dialect === 'postgres' ? 'timestamptz' : dialect === 'mysql' ? 'datetime(3)' : 'text';
  const JSON_T: ColumnDataType | Expression<unknown> = dialect === 'postgres' ? 'jsonb' : dialect === 'mysql' ? sql`longtext` : 'text';
  const oneOf = (column: string, values: string[]) => sql`${sql.ref(column)} in (${sql.join(values.map((v) => sql.lit(v)))})`;
  const fk = (t: Table, column: string, ref: string, onDelete: 'cascade' | 'set null' | 'restrict', table: string) =>
    t.addForeignKeyConstraint(`${table}_${column}_fk`, [column], ref.split('.')[0], [ref.split('.')[1]], (c) => c.onDelete(onDelete));
  const index = async (name: string, table: string, columns: string[], where?: string, unique = false) => {
    let b = db.schema.createIndex(name).on(table).columns(columns);
    if (unique) b = b.unique();
    if (where && dialect !== 'mysql') b = b.where(sql.raw<boolean>(where));
    await b.execute();
  };
  // SQLite can only add one column per ALTER TABLE statement.
  const addColumns = async (table: string, columns: [string, ColumnDataType | Expression<unknown>, ((c: any) => any)?][]) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const [name, type, build] of columns) {
      await db.schema.alterTable(table).addColumn(name, type, build ?? ((c) => c)).execute();
    }
  };

  // ---- App settings
  await addColumns('sagegames_tenants', [['time_zone', 'varchar(64)', (c) => c.notNull().defaultTo('UTC')]]);

  // ---- Sessions: what was played, and which challenge or tournament game it belongs to
  await addColumns('sagegames_game_sessions', [
    ['variant', 'varchar(128)'],
    ['challenge_id', ID],
    ['ranked', 'boolean', (c) => c.notNull().defaultTo(true)],
  ]);
  await index('sagegames_game_sessions_challenge', 'sagegames_game_sessions', ['challenge_id']);
  await index('sagegames_game_sessions_tenant_game_created', 'sagegames_game_sessions', ['tenant_id', 'game_id', 'created_at']);

  // ---- Results: ranked flag and per-chat boards
  await addColumns('sagegames_game_results', [
    ['ranked', 'boolean', (c) => c.notNull().defaultTo(true)],
    ['variant', 'varchar(128)'],
    // Streak, XP and badges this game brought, for the result screen.
    ['progress', JSON_T],
  ]);
  await index(
    'sagegames_game_results_context_board',
    'sagegames_game_results',
    ['tenant_id', 'game_id', 'context_id', 'score'],
    `is_valid and status = 'verified'`
  );

  // ---- Battles: turn-based matches (Play a friend), rematches and their moves
  await addColumns('sagegames_matches', [
    ['kind', 'varchar(16)', (c) => c.notNull().defaultTo('race').check(oneOf('kind', ['race', 'turns']))],
    ['turn_timeout_sec', 'integer'],
    ['rematch_of', ID],
    ['tournament_id', ID],
    ['winner_session_id', ID],
    ['allow_spectators', 'boolean', (c) => c.notNull().defaultTo(false)],
  ]);
  await index('sagegames_matches_rematch_of', 'sagegames_matches', ['rematch_of']);
  await index('sagegames_matches_tournament', 'sagegames_matches', ['tournament_id']);

  await db.schema
    .createTable('sagegames_match_moves')
    .addColumn('match_id', ID, (c) => c.notNull())
    .addColumn('seq', 'integer', (c) => c.notNull())
    .addColumn('seat', 'integer', (c) => c.notNull())
    .addColumn('session_id', ID, (c) => c.notNull())
    .addColumn('action', JSON_T, (c) => c.notNull())
    .addColumn('played_at', TS, (c) => c.notNull())
    .addPrimaryKeyConstraint('sagegames_match_moves_pk', ['match_id', 'seq'])
    .$call((t) => fk(t, 'match_id', 'sagegames_matches.id', 'cascade', 'sagegames_match_moves'))
    .execute();

  // ---- Challenges: one daily challenge per app, game and day; "beat my score" from a session
  await db.schema
    .createTable('sagegames_challenges')
    .addColumn('id', ID, (c) => c.primaryKey())
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('game_id', ID, (c) => c.notNull())
    .addColumn('kind', 'varchar(16)', (c) => c.notNull().check(oneOf('kind', ['daily', 'friend'])))
    .addColumn('day', 'varchar(10)')
    .addColumn('seed', 'varchar(255)', (c) => c.notNull())
    .addColumn('rules_version', 'integer', (c) => c.notNull())
    .addColumn('resolved_config', JSON_T, (c) => c.notNull())
    .addColumn('source_session_id', ID)
    .addColumn('created_by', ID)
    .addColumn('created_by_name', 'text')
    .addColumn('target_score', 'integer')
    .addColumn('context_id', ID)
    .addColumn('is_test', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('expires_at', TS)
    .addColumn('created_at', TS, (c) => c.notNull())
    .$call((t) => fk(t, 'tenant_id', 'sagegames_tenants.id', 'cascade', 'sagegames_challenges'))
    .$call((t) => fk(t, 'game_id', 'sagegames_games.id', 'restrict', 'sagegames_challenges'))
    .execute();
  // NULL days (friend challenges) never collide in a unique index on every dialect.
  await index('sagegames_challenges_daily', 'sagegames_challenges', ['tenant_id', 'game_id', 'day', 'is_test'], undefined, true);
  await index('sagegames_challenges_source', 'sagegames_challenges', ['source_session_id']);

  // ---- Streaks and progress (one row per player per app)
  await db.schema
    .createTable('sagegames_player_progress')
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('external_user_id', ID, (c) => c.notNull())
    .addColumn('current_streak', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('best_streak', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('last_play_day', 'varchar(10)')
    .addColumn('xp', 'bigint', (c) => c.notNull().defaultTo(0))
    .addColumn('updated_at', TS, (c) => c.notNull())
    .addPrimaryKeyConstraint('sagegames_player_progress_pk', ['tenant_id', 'external_user_id'])
    .$call((t) => fk(t, 'tenant_id', 'sagegames_tenants.id', 'cascade', 'sagegames_player_progress'))
    .execute();

  await db.schema
    .createTable('sagegames_player_achievements')
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('external_user_id', ID, (c) => c.notNull())
    .addColumn('achievement_id', 'varchar(96)', (c) => c.notNull())
    .addColumn('game_id', ID)
    .addColumn('session_id', ID)
    .addColumn('earned_at', TS, (c) => c.notNull())
    .addPrimaryKeyConstraint('sagegames_player_achievements_pk', ['tenant_id', 'external_user_id', 'achievement_id'])
    .$call((t) => fk(t, 'tenant_id', 'sagegames_tenants.id', 'cascade', 'sagegames_player_achievements'))
    .execute();

  // ---- Tournaments: knockout brackets and round-robin leagues, played as Play a friend matches
  await db.schema
    .createTable('sagegames_tournaments')
    .addColumn('id', ID, (c) => c.primaryKey())
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('game_id', ID, (c) => c.notNull())
    .addColumn('name', 'varchar(255)', (c) => c.notNull())
    .addColumn('format', 'varchar(16)', (c) => c.notNull().check(oneOf('format', ['knockout', 'league'])))
    .addColumn('status', 'varchar(16)', (c) =>
      c.notNull().defaultTo('open').check(oneOf('status', ['open', 'running', 'finished', 'cancelled']))
    )
    .addColumn('resolved_config', JSON_T, (c) => c.notNull())
    .addColumn('context_id', ID)
    .addColumn('is_test', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('current_round', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('round_hours', 'integer', (c) => c.notNull().defaultTo(24))
    .addColumn('max_players', 'integer', (c) => c.notNull().defaultTo(16))
    .addColumn('winner', ID)
    .addColumn('starts_at', TS)
    .addColumn('finished_at', TS)
    .addColumn('created_at', TS, (c) => c.notNull())
    .$call((t) => fk(t, 'tenant_id', 'sagegames_tenants.id', 'cascade', 'sagegames_tournaments'))
    .$call((t) => fk(t, 'game_id', 'sagegames_games.id', 'restrict', 'sagegames_tournaments'))
    .execute();
  await index('sagegames_tournaments_tenant', 'sagegames_tournaments', ['tenant_id', 'created_at']);

  await db.schema
    .createTable('sagegames_tournament_players')
    .addColumn('tournament_id', ID, (c) => c.notNull())
    .addColumn('external_user_id', ID, (c) => c.notNull())
    .addColumn('display_name', 'text')
    .addColumn('seed_no', 'integer', (c) => c.notNull())
    .addColumn('points', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('wins', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('draws', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('losses', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('eliminated_round', 'integer')
    .addColumn('joined_at', TS, (c) => c.notNull())
    .addPrimaryKeyConstraint('sagegames_tournament_players_pk', ['tournament_id', 'external_user_id'])
    .$call((t) => fk(t, 'tournament_id', 'sagegames_tournaments.id', 'cascade', 'sagegames_tournament_players'))
    .execute();

  await db.schema
    .createTable('sagegames_tournament_games')
    .addColumn('id', ID, (c) => c.primaryKey())
    .addColumn('tournament_id', ID, (c) => c.notNull())
    .addColumn('round', 'integer', (c) => c.notNull())
    .addColumn('slot', 'integer', (c) => c.notNull())
    .addColumn('player_a', ID)
    .addColumn('player_b', ID)
    .addColumn('match_id', ID)
    .addColumn('winner', ID)
    .addColumn('status', 'varchar(16)', (c) =>
      c.notNull().defaultTo('pending').check(oneOf('status', ['pending', 'playing', 'finished', 'bye', 'forfeit']))
    )
    .addColumn('due_at', TS)
    .addColumn('finished_at', TS)
    .$call((t) => fk(t, 'tournament_id', 'sagegames_tournaments.id', 'cascade', 'sagegames_tournament_games'))
    .execute();
  await index('sagegames_tournament_games_round', 'sagegames_tournament_games', ['tournament_id', 'round', 'slot'], undefined, true);
  await index('sagegames_tournament_games_match', 'sagegames_tournament_games', ['match_id']);

  // ---- Portal team invites (an admin invites a teammate by email)
  await db.schema
    .createTable('sagegames_tenant_invites')
    .addColumn('id', ID, (c) => c.primaryKey())
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('email', 'varchar(320)', (c) => c.notNull())
    .addColumn('role', 'varchar(16)', (c) => c.notNull().check(oneOf('role', ['admin'])))
    .addColumn('token_hash', ID, (c) => c.notNull())
    .addColumn('invited_by', ID)
    .addColumn('expires_at', TS, (c) => c.notNull())
    .addColumn('accepted_at', TS)
    .addColumn('revoked_at', TS)
    .addColumn('created_at', TS, (c) => c.notNull())
    .$call((t) => fk(t, 'tenant_id', 'sagegames_tenants.id', 'cascade', 'sagegames_tenant_invites'))
    .$call((t) => fk(t, 'invited_by', 'sagegames_users.id', 'set null', 'sagegames_tenant_invites'))
    .execute();
  await index('sagegames_tenant_invites_token', 'sagegames_tenant_invites', ['token_hash'], undefined, true);
  await index('sagegames_tenant_invites_tenant', 'sagegames_tenant_invites', ['tenant_id']);

  // ---- Who still calls the v1 API (one row per app, day and route)
  await db.schema
    .createTable('sagegames_v1_usage')
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('day', 'varchar(10)', (c) => c.notNull())
    .addColumn('route', 'varchar(128)', (c) => c.notNull())
    .addColumn('calls', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('last_called_at', TS, (c) => c.notNull())
    .addPrimaryKeyConstraint('sagegames_v1_usage_pk', ['tenant_id', 'day', 'route'])
    .$call((t) => fk(t, 'tenant_id', 'sagegames_tenants.id', 'cascade', 'sagegames_v1_usage'))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of [
    'sagegames_v1_usage',
    'sagegames_tenant_invites',
    'sagegames_tournament_games',
    'sagegames_tournament_players',
    'sagegames_tournaments',
    'sagegames_player_achievements',
    'sagegames_player_progress',
    'sagegames_challenges',
    'sagegames_match_moves',
  ]) {
    await db.schema.dropTable(table).ifExists().execute();
  }
  for (const name of [
    'sagegames_matches_tournament',
    'sagegames_matches_rematch_of',
    'sagegames_game_results_context_board',
    'sagegames_game_sessions_tenant_game_created',
    'sagegames_game_sessions_challenge',
  ]) {
    const table = name.startsWith('sagegames_matches')
      ? 'sagegames_matches'
      : name.startsWith('sagegames_game_results')
        ? 'sagegames_game_results'
        : 'sagegames_game_sessions';
    await db.schema.dropIndex(name).on(table).ifExists().execute();
  }
  const drop = async (table: string, columns: string[]) => {
    for (const c of columns) await db.schema.alterTable(table).dropColumn(c).execute();
  };
  await drop('sagegames_matches', ['allow_spectators', 'winner_session_id', 'tournament_id', 'rematch_of', 'turn_timeout_sec', 'kind']);
  await drop('sagegames_game_results', ['variant', 'ranked']);
  await drop('sagegames_game_sessions', ['ranked', 'challenge_id', 'variant']);
  await drop('sagegames_tenants', ['time_zone']);
}
