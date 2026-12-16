/**
 * Challenge a friend links (Dec 2026): each app's own web address for "beat my score" links.
 * Shared links point at the platform (/c/<challengeId>), which shows a preview and then opens
 * this address with the challenge id filled in.
 */
import { Kysely } from 'kysely';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = Kysely<any>;

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable('sagegames_tenants').addColumn('challenge_url', 'varchar(2048)').execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable('sagegames_tenants').dropColumn('challenge_url').execute();
}
