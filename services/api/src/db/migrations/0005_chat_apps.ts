/**
 * What a chat app needs (Dec 2026):
 *
 * - sagegames_player_profiles: each player's current name and picture. Boards and lobbies read it,
 *   so a new name or picture shows everywhere at once. Filled here with the last name each player
 *   was given.
 * - sagegames_tenants.webhook_events: the newer webhook events an app turned on (none by default);
 * - sagegames_tenants.turn_reminder_min: minutes before a turn runs out to send a reminder;
 * - sagegames_matches.turn_due_at and turn_reminded: when the player to move loses on time.
 */
import { ColumnDataType, Expression, Kysely, sql } from 'kysely';
import { dialectOf } from '../db';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = Kysely<any>;

export async function up(db: AnyDb): Promise<void> {
  const dialect = dialectOf(db);
  const ID = 'varchar(191)' as const;
  const TS: ColumnDataType | Expression<unknown> = dialect === 'postgres' ? 'timestamptz' : dialect === 'mysql' ? 'datetime(3)' : 'text';
  const JSON_T: ColumnDataType | Expression<unknown> = dialect === 'postgres' ? 'jsonb' : dialect === 'mysql' ? sql`longtext` : 'text';

  await db.schema
    .createTable('sagegames_player_profiles')
    .addColumn('tenant_id', ID, (c) => c.notNull())
    .addColumn('external_user_id', ID, (c) => c.notNull())
    .addColumn('is_test', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('display_name', 'text')
    .addColumn('avatar_url', 'text')
    .addColumn('updated_at', TS, (c) => c.notNull())
    .addPrimaryKeyConstraint('sagegames_player_profiles_pk', ['tenant_id', 'external_user_id', 'is_test'])
    .addForeignKeyConstraint('sagegames_player_profiles_tenant_id_fk', ['tenant_id'], 'sagegames_tenants', ['id'], (c) => c.onDelete('cascade'))
    .execute();
  await sql`
    insert into sagegames_player_profiles (tenant_id, external_user_id, is_test, display_name, updated_at)
    select tenant_id, external_user_id, is_test, display_name, created_at
      from (
        select tenant_id, external_user_id, is_test, display_name, created_at,
               row_number() over (partition by tenant_id, external_user_id, is_test order by created_at desc, id desc) as recency
          from sagegames_game_sessions
         where display_name is not null and display_name <> ''
      ) named
     where recency = 1`.execute(db);

  // One column per statement: SQLite can't add several at once.
  await db.schema.alterTable('sagegames_tenants').addColumn('webhook_events', JSON_T).execute();
  await db.schema.alterTable('sagegames_tenants').addColumn('turn_reminder_min', 'integer').execute();
  await db.schema.alterTable('sagegames_matches').addColumn('turn_due_at', TS).execute();
  await db.schema.alterTable('sagegames_matches').addColumn('turn_reminded', 'boolean', (c) => c.notNull().defaultTo(false)).execute();
  await db.schema.createIndex('sagegames_matches_turn_due').on('sagegames_matches').column('turn_due_at').execute();
}

export async function down(db: AnyDb): Promise<void> {
  // Index names belong to their table on MySQL only; the others don't accept "on".
  const index = db.schema.dropIndex('sagegames_matches_turn_due');
  await (dialectOf(db) === 'mysql' ? index.on('sagegames_matches') : index).execute();
  await db.schema.alterTable('sagegames_matches').dropColumn('turn_reminded').execute();
  await db.schema.alterTable('sagegames_matches').dropColumn('turn_due_at').execute();
  await db.schema.alterTable('sagegames_tenants').dropColumn('turn_reminder_min').execute();
  await db.schema.alterTable('sagegames_tenants').dropColumn('webhook_events').execute();
  await db.schema.dropTable('sagegames_player_profiles').execute();
}
