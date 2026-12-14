import { AnyGameRules, Game } from '@sagegames/types';
import { ayoRules } from '@sagegames/game-ayo';
import { draughtsRules } from '@sagegames/game-draughts';
import { whotRules } from '@sagegames/game-whot';
import { tsoroYematatuRules } from '@sagegames/game-tsoro-yematatu';
import { daraRules } from '@sagegames/game-dara';
import { memoryMatchRules } from '@sagegames/game-memory-match';
import { quizMasterRules } from '@sagegames/game-quiz-master';
import { sudokuRules } from '@sagegames/game-sudoku';
import { wordRushRules } from '@sagegames/game-word-rush';
import { wordSearchRules } from '@sagegames/game-word-search';
import { morabarabaRules } from '@sagegames/game-morabaraba';
import { tsoroRules } from '@sagegames/game-tsoro';
import { fanoronaRules } from '@sagegames/game-fanorona';
import { Db, json, onConflictUpdate } from './db/db';

export interface CatalogEntry {
  game: Omit<Game, 'id'>;
  rules: AnyGameRules;
}

const platforms: Game['supportedPlatforms'] = ['web', 'ios', 'android'];

/** Every game the server can verify. The catalog table is synced from this at startup. */
export const CATALOG: CatalogEntry[] = [
  {
    rules: quizMasterRules,
    game: {
      slug: 'quiz-master',
      name: 'Quiz Master',
      description: 'Timed trivia across general knowledge, science, geography and more. Hosts can bring their own questions.',
      version: '2.0.0',
      category: 'quiz',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
      thumbnail: 'https://images.unsplash.com/photo-1606326608606-aa0b62935f2b?auto=format&w=400',
    },
  },
  {
    rules: wordRushRules,
    game: {
      slug: 'word-rush',
      name: 'Word Rush',
      description: 'Chain adjacent letter tiles into as many words as you can before the timer runs out.',
      version: '2.0.0',
      category: 'word',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
      thumbnail: 'https://images.unsplash.com/photo-1546776310-eef45dd6d63c?auto=format&w=400',
    },
  },
  {
    rules: memoryMatchRules,
    game: {
      slug: 'memory-match',
      name: 'Memory Match',
      description: 'Flip cards and find every matching pair in as few moves as possible.',
      version: '2.0.0',
      category: 'memory',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
      thumbnail: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&w=400',
    },
  },
  {
    rules: wordSearchRules,
    game: {
      slug: 'word-search',
      name: 'Word Search',
      description: 'Find hidden words in a letter grid. Hosts can supply their own word lists and categories.',
      version: '2.0.0',
      category: 'word',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
      thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&w=400',
    },
  },
  {
    rules: sudokuRules,
    game: {
      slug: 'sudoku-arena',
      name: 'Sudoku Arena',
      description: 'Sudoku from 4x4 to 9x9, including irregular regions, with notes and hints.',
      version: '2.0.0',
      category: 'puzzle',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
      thumbnail: 'https://images.unsplash.com/photo-1580541832626-2a7131ee809f?auto=format&w=400',
    },
  },
  {
    rules: ayoRules,
    game: {
      slug: 'ayo-olopon',
      name: 'Ayo Olopon',
      description: 'The Yoruba seed-sowing game (and its Oware rules) against a computer opponent at three levels.',
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: draughtsRules,
    game: {
      slug: 'draughts',
      name: 'Draughts',
      description: 'Draughts with the rule sets played across Africa (African 10x10, Ghanaian, Tanzanian, Kenyan, Mozambican and International) against a computer opponent at three levels.',
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: whotRules,
    game: {
      slug: 'whot',
      name: 'Naija Whot',
      description: 'The Nigerian shedding card game with Hold On, Pick Two, Pick Three, Suspension, General Market and the Whot card, against one to three computer players at three levels.',
      version: '2.0.0',
      category: 'card',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: tsoroYematatuRules,
    game: {
      slug: 'tsoro-yematatu',
      name: 'Tsoro Yematatu',
      description: 'The Zimbabwean three-in-a-row game on a triangle: place three pieces, then step or jump to make a line before the computer does.',
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: daraRules,
    game: {
      slug: 'dara',
      name: 'Dara',
      description: 'The three-in-a-row capture game of north-west Nigeria and Niger: place twelve pieces, then step them into rows of three to take the computer\'s pieces.',
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: morabarabaRules,
    game: {
      slug: 'morabaraba',
      name: "Morabaraba",
      description: "The South African mill game on three squares: place twelve cows, make mills of three to shoot the computer's pieces, and fly when you are down to three.",
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: tsoroRules,
    game: {
      slug: 'tsoro',
      name: "Tsoro",
      description: "Zimbabwe's four-row sowing game. Sow, relay and capture across the middle until the computer runs out of seeds.",
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
  {
    rules: fanoronaRules,
    game: {
      slug: 'fanorona',
      name: "Fanorona",
      description: "Madagascar's capturing game. Take whole lines by approach or withdrawal and chain captures across the board.",
      version: '2.0.0',
      category: 'strategy',
      status: 'published',
      deliveryModel: 'sdk_rendered',
      supportedPlatforms: platforms,
    },
  },
];

const byId = new Map(CATALOG.map((entry) => [entry.rules.gameId, entry]));

export function rulesFor(gameId: string): AnyGameRules | null {
  return byId.get(gameId)?.rules ?? null;
}

export const ALL_GAME_IDS = CATALOG.map((entry) => entry.rules.gameId);

/** Upsert the code-defined catalog into the games table. */
export async function syncCatalog(q: Db, now: Date = new Date()): Promise<void> {
  for (const { rules, game } of CATALOG) {
    const values = {
      slug: game.slug,
      name: game.name,
      description: game.description ?? null,
      version: game.version,
      category: game.category,
      status: game.status,
      delivery_model: game.deliveryModel,
      thumbnail: game.thumbnail ?? null,
      supported_platforms: json(game.supportedPlatforms),
      rules_version: rules.rulesVersion,
      updated_at: now,
    };
    await onConflictUpdate(q, q.insertInto('sagegames_games').values({ id: rules.gameId, ...values }), ['id'], values).execute();
  }
}

export interface GameRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  version: string;
  category: Game['category'];
  status: Game['status'];
  delivery_model: Game['deliveryModel'];
  thumbnail: string | null;
  supported_platforms: Game['supportedPlatforms'];
  rules_version: number;
}

export function toGame(row: GameRow): Game & { rulesVersion: number } {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? undefined,
    version: row.version,
    category: row.category,
    status: row.status,
    deliveryModel: row.delivery_model,
    thumbnail: row.thumbnail ?? undefined,
    supportedPlatforms: row.supported_platforms,
    rulesVersion: row.rules_version,
  };
}
