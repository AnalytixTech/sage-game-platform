/**
 * Casual leaderboards (Dec 2026).
 *
 * Results with `ranked = false` used to mean three things at once: practice, a challenge game, or a
 * solo game that leaves hidden information on the device. Each result now says which, so an app can
 * choose to show the last kind on its boards:
 *
 * - sagegames_tenants.casual_boards: "Show casual scores on leaderboards", off by default;
 * - sagegames_game_sessions.practice: the player chose practice;
 * - sagegames_game_results.unranked_reason: 'practice', 'challenge' or 'hidden_information'.
 *
 * Results already stored are labelled here. In a game with hidden information, an old practice
 * game can't be told from an ordinary one (nothing recorded it), so both become
 * 'hidden_information' and both appear if the app turns casual scores on.
 */
import { Kysely } from 'kysely';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = Kysely<any>;

/** The games with soloRanked: false when this migration was written. Fixed: old rows were stored under these rules. */
export const HIDDEN_INFORMATION_GAMES = [
  'backgammon', 'code_breaker', 'crazy_eights', 'crossword', 'cryptogram', 'dominoes', 'five_dice', 'fleet_hunt', 'freecell', 'guess_five', 'hangman', 'hearts',
  'kakuro', 'letter_hive', 'ludo', 'mahjong_solitaire', 'math_cage', 'mine_field', 'whot', 'nonogram', 'number_merge', 'number_tiles', 'peg_solitaire',
  'property_trade', 'rummy', 'sliding_puzzle', 'snakes_ladders', 'solitaire', 'spades', 'spider_solitaire', 'tangram', 'unscramble', 'word_grid', 'word_ladder',
].map((slug) => `game_${slug}_001`);

export async function up(db: AnyDb): Promise<void> {
  // One column per statement: SQLite can't add several at once.
  await db.schema.alterTable('sagegames_tenants').addColumn('casual_boards', 'boolean', (c) => c.notNull().defaultTo(false)).execute();
  await db.schema.alterTable('sagegames_game_sessions').addColumn('practice', 'boolean', (c) => c.notNull().defaultTo(false)).execute();
  await db.schema.alterTable('sagegames_game_results').addColumn('unranked_reason', 'varchar(32)').execute();

  await db
    .updateTable('sagegames_game_sessions')
    .set({ practice: true })
    .where('ranked', '=', false)
    .where('challenge_id', 'is', null)
    .where('mode', '=', 'solo')
    .where('game_id', 'not in', HIDDEN_INFORMATION_GAMES)
    .execute();

  const unlabelled = () => db.updateTable('sagegames_game_results').where('ranked', '=', false).where('unranked_reason', 'is', null);
  await unlabelled()
    .set({ unranked_reason: 'challenge' })
    .where('session_id', 'in', db.selectFrom('sagegames_game_sessions').select('id').where('challenge_id', 'is not', null))
    .execute();
  await unlabelled().set({ unranked_reason: 'hidden_information' }).where('game_id', 'in', HIDDEN_INFORMATION_GAMES).execute();
  await unlabelled().set({ unranked_reason: 'practice' }).execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable('sagegames_game_results').dropColumn('unranked_reason').execute();
  await db.schema.alterTable('sagegames_game_sessions').dropColumn('practice').execute();
  await db.schema.alterTable('sagegames_tenants').dropColumn('casual_boards').execute();
}
