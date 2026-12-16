/**
 * The player's filter on the game catalog: African board games, other board games, cards, word,
 * puzzle and quiz.
 * Groups are worked out from each game's id and category, so new games land in the right one.
 */
import { useMemo, useState } from 'react';
import { Game } from '@sagegames/types';
import { SageLabels } from './labels';

export type CatalogGroup = 'all' | 'african' | 'board' | 'cards' | 'word' | 'puzzle' | 'quiz';

/** The board games played across Africa. Naija Whot is a card game, so it sits under cards. */
const AFRICAN_BOARD_GAMES = new Set([
  'game_ayo_001',
  'game_draughts_001',
  'game_tsoro_yematatu_001',
  'game_dara_001',
  'game_morabaraba_001',
  'game_tsoro_001',
  'game_fanorona_001',
]);

/** The group a game belongs to. */
export function catalogGroupOf(game: Pick<Game, 'id' | 'category'>): Exclude<CatalogGroup, 'all'> {
  if (AFRICAN_BOARD_GAMES.has(game.id)) return 'african';
  switch (game.category) {
    case 'card':
      return 'cards';
    case 'word':
      return 'word';
    case 'quiz':
    case 'trivia':
      return 'quiz';
    case 'strategy':
      return 'board';
    default:
      return 'puzzle';
  }
}

const ORDER: Exclude<CatalogGroup, 'all'>[] = ['african', 'board', 'cards', 'word', 'puzzle', 'quiz'];

export function catalogGroupLabel(labels: SageLabels, group: CatalogGroup): string {
  const map: Record<CatalogGroup, string> = {
    all: labels.catalogAll,
    african: labels.catalogAfrican,
    board: labels.catalogBoard,
    cards: labels.catalogCards,
    word: labels.catalogWord,
    puzzle: labels.catalogPuzzle,
    quiz: labels.catalogQuiz,
  };
  return map[group];
}

/**
 * The groups that have games (with "All" first), the chosen one and the games in it. With fewer
 * than two groups there is nothing to filter, so `groups` is empty and every game shows.
 */
export function useCatalogFilter(games: ReadonlyArray<Game>, initial: CatalogGroup = 'all') {
  const [group, setGroup] = useState<CatalogGroup>(initial);
  const groups = useMemo(() => {
    const present = new Set(games.map(catalogGroupOf));
    const list = ORDER.filter((g) => present.has(g));
    return list.length > 1 ? (['all', ...list] as CatalogGroup[]) : [];
  }, [games]);
  const active: CatalogGroup = groups.includes(group) ? group : 'all';
  const shown = useMemo(() => (active === 'all' ? games : games.filter((g) => catalogGroupOf(g) === active)), [games, active]);
  return { groups, group: active, setGroup, games: shown };
}
