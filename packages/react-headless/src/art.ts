/**
 * Line drawings for each game (the "Game Tiles" set), drawn in white inside a 0 0 64 64 box so they
 * sit on the game's accent colour: catalogue tiles, intro headers, the top bar and results. The same
 * drawings are in the developer portal (services/portal/src/games.ts); change both together.
 * The strings are fixed SVG markup, never built from data.
 */
const GAME_ART: Record<string, string> = {
  game_quiz_001:
    '<path d="M12 14h40v26H28l-12 10V40h-4z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M27 23a5 5 0 1 1 7 4.5c-1.5.8-2 1.7-2 3.5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="35.5" r="2" fill="#ffffff"/>',
  game_word_001:
    '<rect x="10" y="10" width="20" height="20" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="34" y="34" width="20" height="20" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M38 10l-6 12h8l-6 12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_memory_001:
    '<rect x="12" y="16" width="22" height="32" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="rotate(-10 23 32)"/><rect x="30" y="14" width="22" height="32" rx="5" fill="#ffffff" transform="rotate(8 41 30)" opacity="0.92"/>',
  game_word_search_001:
    '<circle cx="28" cy="28" r="14" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M38 38l14 14" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M22 28h12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_sudoku_001:
    '<rect x="12" y="12" width="40" height="40" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M25.3 12v40M38.6 12v40M12 25.3h40M12 38.6h40" stroke="#ffffff" stroke-width="2.5"/><rect x="27" y="27" width="10" height="10" rx="2" fill="#ffffff"/>',
  game_ayo_001:
    '<rect x="6" y="18" width="52" height="28" rx="12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="18" cy="27" r="4" fill="#ffffff"/><circle cx="18" cy="38" r="4" fill="#ffffff"/><circle cx="32" cy="27" r="4" fill="#ffffff"/><circle cx="32" cy="38" r="4" fill="#ffffff"/><circle cx="46" cy="27" r="4" fill="#ffffff"/><circle cx="46" cy="38" r="4" fill="#ffffff"/>',
  game_draughts_001:
    '<ellipse cx="32" cy="38" rx="18" ry="8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M14 30v8M50 30v8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="32" cy="30" rx="18" ry="8" fill="#ffffff"/>',
  game_whot_001:
    '<rect x="16" y="8" width="32" height="48" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="26" r="7" fill="#ffffff"/><rect x="26" y="38" width="12" height="10" rx="1.5" fill="#ffffff"/>',
  game_tsoro_yematatu_001:
    '<path d="M32 8L56 52H8z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 8v44M20 30h24" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="30" r="4" fill="#ffffff"/><circle cx="8" cy="52" r="4" fill="#ffffff"/>',
  game_dara_001:
    '<circle cx="16" cy="16" r="4.5" fill="#ffffff"/><circle cx="16" cy="32" r="4.5" fill="#ffffff"/><circle cx="16" cy="48" r="4.5" fill="#ffffff"/><circle cx="32" cy="16" r="4.5" fill="#ffffff"/><circle cx="32" cy="32" r="4.5" fill="#ffffff"/><circle cx="32" cy="48" r="4.5" fill="#ffffff"/><circle cx="48" cy="16" r="4.5" fill="#ffffff"/><circle cx="48" cy="32" r="4.5" fill="#ffffff"/><circle cx="48" cy="48" r="4.5" fill="#ffffff"/><path d="M12 32h40" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_morabaraba_001:
    '<rect x="8" y="8" width="48" height="48" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="20" y="20" width="24" height="24" rx="2" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 8v12M32 44v12M8 32h12M44 32h12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_tsoro_001:
    '<circle cx="14" cy="14" r="4" fill="#ffffff"/><circle cx="26" cy="14" r="4" fill="#ffffff"/><circle cx="38" cy="14" r="4" fill="#ffffff"/><circle cx="50" cy="14" r="4" fill="#ffffff"/><circle cx="14" cy="26" r="4" fill="#ffffff"/><circle cx="26" cy="26" r="4" fill="#ffffff"/><circle cx="38" cy="26" r="4" fill="#ffffff"/><circle cx="50" cy="26" r="4" fill="#ffffff"/><circle cx="14" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="26" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="38" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="50" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="14" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="26" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="38" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="50" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_fanorona_001:
    '<rect x="8" y="14" width="48" height="36" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 14v36M8 32h48M8 14l24 18 24-18M8 50l24-18 24 18" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
};

/** The SVG markup for a game's drawing (inside a 0 0 64 64 box), or undefined for games without one. */
export const gameArt = (gameId: string): string | undefined => GAME_ART[gameId];
