/**
 * Line drawings for each game (the "Game Tiles" set), drawn in white inside a 0 0 64 64 box so they
 * sit on the game's colour: catalogue tiles, intro headers, the top bar, results and the API's
 * thumbnails. The developer portal has the same drawings (services/portal/src/games.ts); change
 * both together. The strings are fixed SVG markup, never built from data.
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
  // <modern-games:art> generated by tools/games/sync-meta.mjs from games/*/meta.json
  game_backgammon_001:
    '<path d="M8 10l5 20 5-20M23 10l5 20 5-20M8 54l5-20 5 20M23 54l5-20 5 20" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M38 8v48" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="50" cy="16" r="6" fill="#ffffff"/><circle cx="50" cy="32" r="6" stroke="#ffffff" stroke-width="3.5" fill="none"/><circle cx="50" cy="48" r="6" fill="#ffffff"/>',
  game_chess_001:
    '<path d="M12 12h6v5h5v-5h6v5h5v-5h6v9l-5 4v17l4 5H13l4-5V25l-5-4z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M10 54h34" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="51" cy="33" r="4.5" fill="#ffffff"/><path d="M45 54c0-7 2.2-11.5 6-14 3.8 2.5 6 7 6 14z" fill="#ffffff"/>',
  game_chinese_checkers_001:
    '<polygon points="46.0,32.0 39.0,44.1 25.0,44.1 18.0,32.0 25.0,19.9 39.0,19.9" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M25 19.9L32 7.8L39 19.9M25 44.1L32 56.2L39 44.1" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="15.5" r="3" fill="#ffffff"/><circle cx="32" cy="48.5" r="3" fill="#ffffff"/><circle cx="25" cy="32" r="3" fill="#ffffff"/><circle cx="39" cy="32" r="3" fill="#ffffff"/>',
  game_code_breaker_001:
    '<rect x="14" y="28" width="36" height="26" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M22 28v-7a10 10 0 0 1 20 0v7" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="41" r="3.5" fill="#ffffff"/><circle cx="32" cy="41" r="3.5" fill="#ffffff"/><circle cx="40" cy="41" r="3.5" stroke="#ffffff" stroke-width="2.5" fill="none"/><path d="M52 10l3 3-3 3-3-3z" fill="#ffffff"/>',
  game_crazy_eights_001:
    '<rect x="8" y="16" width="24" height="36" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="rotate(-14 20 34)"/><rect x="28" y="10" width="28" height="42" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="42" cy="24" r="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="42" cy="37" r="6.5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_crossword_001:
    '<rect x="10" y="10" width="44" height="44" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M24.7 10v44M39.3 10v44M10 24.7h44M10 39.3h44" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="10" y="10" width="14.7" height="14.7" fill="#ffffff"/><rect x="39.3" y="39.3" width="14.7" height="14.7" fill="#ffffff"/><path d="M28 33l3 3 5-6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_cryptogram_001:
    '<path d="M10 22h10M27 22h10M44 22h10M10 44h10M27 44h10M44 44h10" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M12 16l3-8 3 8M29 8v8h6M50 8l-4 8M46 8l4 8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M15 50v6M32 50v6M49 50v6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M15 26v14M32 26v14M49 26v14" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 4" fill="none"/>',
  game_dominoes_001:
    '<rect x="8" y="20" width="48" height="24" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="rotate(-14 32 32)"/><path d="M29 21.5l5.8 23.3" stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="17" cy="31" r="2.8" fill="#ffffff"/><circle cx="23" cy="37" r="2.8" fill="#ffffff"/><circle cx="40" cy="25" r="2.8" fill="#ffffff"/><circle cx="44" cy="30" r="2.8" fill="#ffffff"/><circle cx="48" cy="35" r="2.8" fill="#ffffff"/>',
  game_dots_boxes_001:
    '<path d="M14 14h18M14 14v18M32 14v18M14 32h18M32 32h18M50 32v18M32 50h18" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="18" y="18" width="10" height="10" rx="2" fill="#ffffff"/><circle cx="14" cy="14" r="3.5" fill="#ffffff"/><circle cx="32" cy="14" r="3.5" fill="#ffffff"/><circle cx="50" cy="14" r="3.5" fill="#ffffff"/><circle cx="14" cy="32" r="3.5" fill="#ffffff"/><circle cx="32" cy="32" r="3.5" fill="#ffffff"/><circle cx="50" cy="32" r="3.5" fill="#ffffff"/><circle cx="14" cy="50" r="3.5" fill="#ffffff"/><circle cx="32" cy="50" r="3.5" fill="#ffffff"/><circle cx="50" cy="50" r="3.5" fill="#ffffff"/>',
  game_drop_four_001:
    '<rect x="8" y="22" width="48" height="34" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="18" cy="46" r="4.5" fill="#ffffff"/><circle cx="28" cy="46" r="4.5" fill="#ffffff"/><circle cx="38" cy="46" r="4.5" stroke="#ffffff" stroke-width="3" fill="none"/><circle cx="46" cy="46" r="4.5" stroke="#ffffff" stroke-width="3" fill="none"/><circle cx="28" cy="33" r="4.5" stroke="#ffffff" stroke-width="3" fill="none"/><circle cx="38" cy="33" r="4.5" fill="#ffffff"/><circle cx="38" cy="10" r="4.5" fill="#ffffff"/>',
  game_five_dice_001:
    '<rect x="6" y="20" width="24" height="24" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="34" y="8" width="24" height="24" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="13" cy="27" r="2.5" fill="#ffffff"/><circle cx="23" cy="37" r="2.5" fill="#ffffff"/><circle cx="18" cy="32" r="2.5" fill="#ffffff"/><circle cx="41" cy="15" r="2.5" fill="#ffffff"/><circle cx="51" cy="15" r="2.5" fill="#ffffff"/><circle cx="41" cy="25" r="2.5" fill="#ffffff"/><circle cx="51" cy="25" r="2.5" fill="#ffffff"/><path d="M36 44h20M36 52h14" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_five_in_a_row_001:
    '<path d="M10 16h44M10 32h44M10 48h44M16 10v44M32 10v44M48 10v44" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" fill="none"/><circle cx="16" cy="48" r="5" fill="#ffffff"/><circle cx="32" cy="32" r="5" fill="#ffffff"/><circle cx="48" cy="16" r="5" fill="#ffffff"/><circle cx="16" cy="16" r="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_fleet_hunt_001:
    '<path d="M10 38h44l-7 10H17z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 38V12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 15l13 18H32z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8 56c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="15" cy="17" r="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="15" cy="17" r="1.8" fill="#ffffff"/>',
  game_freecell_001:
    '<rect x="6" y="8" width="11" height="15" rx="2.5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="20" y="8" width="11" height="15" rx="2.5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="34" y="8" width="11" height="15" rx="2.5" fill="#ffffff"/><rect x="48" y="8" width="11" height="15" rx="2.5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M14 32h20M14 39h20" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="14" y="46" width="20" height="12" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M44 36v20M38 50l6 6 6-6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_go_001:
    '<path d="M12 20h40M12 32h40M12 44h40M20 12v40M32 12v40M44 12v40" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="32" r="6" fill="#ffffff"/><circle cx="20" cy="20" r="6" fill="#ffffff"/><circle cx="44" cy="32" r="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="44" r="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_guess_five_001:
    '<rect x="4" y="14" width="9" height="10" rx="2" fill="#ffffff"/><rect x="16" y="14" width="9" height="10" rx="2" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="28" y="14" width="9" height="10" rx="2" fill="#ffffff"/><rect x="40" y="14" width="9" height="10" rx="2" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="52" y="14" width="9" height="10" rx="2" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="30" cy="42" r="9" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M37 49l8 8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_hangman_001:
    '<path d="M32 6v8M26 20c0-6 12-6 12 0" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="22" y="20" width="20" height="26" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 28c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z" fill="#ffffff"/><path d="M10 56h8M24 56h8M38 56h8M52 56h4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_hearts_001:
    '<rect x="10" y="8" width="30" height="44" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="rotate(-10 25 30)"/><path d="M38 54 C26 45 22 39 22 33 C22 28 26 25 30 25 C33 25 36 27 38 30 C40 27 43 25 46 25 C50 25 54 28 54 33 C54 39 50 45 38 54 Z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_hex_001:
    '<polygon points="12.5,13.2 19.0,17.0 19.0,24.5 12.5,28.2 6.0,24.5 6.0,17.0" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="25.5,13.2 32.0,17.0 32.0,24.5 25.5,28.2 19.0,24.5 19.0,17.0" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="38.5,13.2 45.0,17.0 45.0,24.5 38.5,28.2 32.0,24.5 32.0,17.0" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="19.0,24.5 25.5,28.2 25.5,35.8 19.0,39.5 12.5,35.8 12.5,28.2" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="32.0,24.5 38.5,28.2 38.5,35.8 32.0,39.5 25.5,35.8 25.5,28.2" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="45.0,24.5 51.5,28.2 51.5,35.8 45.0,39.5 38.5,35.8 38.5,28.2" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="25.5,35.8 32.0,39.5 32.0,47.0 25.5,50.8 19.0,47.0 19.0,39.5" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="38.5,35.8 45.0,39.5 45.0,47.0 38.5,50.8 32.0,47.0 32.0,39.5" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><polygon points="51.5,35.8 58.0,39.5 58.0,47.0 51.5,50.8 45.0,47.0 45.0,39.5" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" fill="none"/><circle cx="25.5" cy="20.8" r="3.8" fill="#ffffff"/><circle cx="32.0" cy="32.0" r="3.8" fill="#ffffff"/><circle cx="38.5" cy="43.2" r="3.8" fill="#ffffff"/><circle cx="19.0" cy="32.0" r="3.4" stroke="#ffffff" stroke-width="2.2" fill="none"/><circle cx="45.0" cy="32.0" r="3.4" stroke="#ffffff" stroke-width="2.2" fill="none"/>',
  game_kakuro_001:
    '<rect x="8" y="8" width="48" height="48" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8 26h48M26 8v48M10 10l16 16" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M41 33v16M33 41h16" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="17" cy="41" r="3" fill="#ffffff"/><circle cx="41" cy="17" r="3" fill="#ffffff"/>',
  game_letter_hive_001:
    '<path d="M50.2 21.5L59.3 26.8L59.3 37.2L50.2 42.5L41.1 37.2L41.1 26.8z M41.1 37.2L50.2 42.5L50.2 53.0L41.1 58.2L32.0 53.0L32.0 42.5z M22.9 37.2L32.0 42.5L32.0 53.0L22.9 58.2L13.8 53.0L13.8 42.5z M13.8 21.5L22.9 26.8L22.9 37.2L13.8 42.5L4.7 37.2L4.7 26.8z M22.9 5.8L32.0 11.0L32.0 21.5L22.9 26.8L13.8 21.5L13.8 11.0z M41.1 5.8L50.2 11.0L50.2 21.5L41.1 26.8L32.0 21.5L32.0 11.0z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32.0 21.5L41.1 26.8L41.1 37.2L32.0 42.5L22.9 37.2L22.9 26.8z" fill="#ffffff"/>',
  game_ludo_001:
    '<path d="M24 8h16v16h16v16H40v16H24V40H8V24h16z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M24 24l16 16M40 24L24 40" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="13" cy="13" r="5" fill="#ffffff"/><circle cx="51" cy="13" r="5" fill="#ffffff"/><circle cx="13" cy="51" r="5" fill="#ffffff"/><circle cx="51" cy="51" r="5" fill="#ffffff"/>',
  game_mahjong_solitaire_001:
    '<rect x="8" y="24" width="22" height="30" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="34" y="24" width="22" height="30" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="21" y="10" width="22" height="30" rx="4" fill="#ffffff"/><circle cx="19" cy="46" r="3" fill="#ffffff"/><circle cx="45" cy="46" r="3" fill="#ffffff"/>',
  game_math_cage_001:
    '<rect x="8" y="8" width="48" height="48" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8 32h24v24M32 8v24h24" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M20 14v10M15 19h10M39 15l8 8M47 15l-8 8M15 44h10" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="20" cy="39" r="1.8" fill="#ffffff"/><circle cx="20" cy="49" r="1.8" fill="#ffffff"/>',
  game_mine_field_001:
    '<circle cx="26" cy="38" r="12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M26 18v4M26 54v4M6 38h4M42 38h4M12 24l3 3M37 49l3 3M12 52l3-3M37 27l3-3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M46 8v22" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M47 8l11 5-11 5z" fill="#ffffff"/>',
  game_nine_mens_morris_001:
    '<rect x="8" y="8" width="48" height="48" rx="2" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="18" y="18" width="28" height="28" rx="2" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="27" y="27" width="10" height="10" rx="1" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8 32h19M37 32h19M32 37v19" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="8" cy="8" r="5" fill="#ffffff"/><circle cx="32" cy="8" r="5" fill="#ffffff"/><circle cx="56" cy="8" r="5" fill="#ffffff"/><path d="M32 13v14" stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none"/>',
  game_nonogram_001:
    '<rect x="20" y="20" width="36" height="36" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M26 8v6M38 8v6M50 8v6M8 26h6M8 38h6M8 50h6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="24" y="24" width="8" height="8" rx="1.5" fill="#ffffff"/><rect x="34" y="34" width="8" height="8" rx="1.5" fill="#ffffff"/><rect x="44" y="24" width="8" height="8" rx="1.5" fill="#ffffff"/><rect x="24" y="44" width="8" height="8" rx="1.5" fill="#ffffff"/><rect x="44" y="44" width="8" height="8" rx="1.5" fill="#ffffff"/>',
  game_number_merge_001:
    '<rect x="8" y="6" width="20" height="18" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="36" y="6" width="20" height="18" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M20 30l12 8 12-8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="16" y="42" width="32" height="16" rx="4" fill="#ffffff"/>',
  game_number_tiles_001:
    '<rect x="6" y="18" width="16" height="24" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="24" y="18" width="16" height="24" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="42" y="18" width="16" height="24" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M12 26l3-2v12" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M29 27a3.2 3.2 0 0 1 6.2 1c0 3-6.2 5-6.2 8h6.4" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M47 25h6l-3.5 4.2a3.4 3.4 0 1 1-2.8 5.8" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M14 52h36" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" fill="none"/>',
  game_peg_solitaire_001:
    '<path d="M24 8h16v16h16v16H40v16H24V40H8V24h16z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="16" r="3.5" fill="#ffffff"/><circle cx="16" cy="32" r="3.5" fill="#ffffff"/><circle cx="48" cy="32" r="3.5" fill="#ffffff"/><circle cx="32" cy="48" r="3.5" fill="#ffffff"/><circle cx="32" cy="32" r="3.5" stroke="#ffffff" stroke-width="2.5" fill="none"/>',
  game_property_trade_001:
    '<path d="M10 31L29 15l19 16" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M15 27v24h28V27" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="25" y="37" width="8" height="14" rx="1" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="49" cy="15" r="7" stroke="#ffffff" stroke-width="3.5" fill="none"/><path d="M49 11.5v7" stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M43 51h12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M49 51V40" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" fill="none"/>',
  game_reversi_001:
    '<rect x="8" y="8" width="48" height="48" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="23" cy="23" r="7" fill="#ffffff"/><circle cx="41" cy="23" r="7" stroke="#ffffff" stroke-width="3.5" fill="none"/><circle cx="23" cy="41" r="7" stroke="#ffffff" stroke-width="3.5" fill="none"/><circle cx="41" cy="41" r="7" fill="#ffffff"/>',
  game_rummy_001:
    '<rect x="8" y="14" width="22" height="32" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="21" y="10" width="22" height="32" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="34" y="6" width="22" height="32" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M14 56 L50 56" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_sliding_puzzle_001:
    '<rect x="8" y="8" width="48" height="48" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="14" y="14" width="16" height="16" rx="3" fill="#ffffff"/><rect x="34" y="14" width="16" height="16" rx="3" fill="#ffffff"/><rect x="14" y="34" width="16" height="16" rx="3" fill="#ffffff"/><path d="M38 42h10M44 37l5 5-5 5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_snakes_ladders_001:
    '<path d="M14 56L26 12M28 56L40 12M17 45h13M20 34h13M23 23h13" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M48 10c8 4 6 12-1 14s-9 10-2 14 6 12-3 16" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="48" cy="10" r="4" fill="#ffffff"/>',
  game_solitaire_001:
    '<rect x="7" y="9" width="22" height="30" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M18 17c-4 4-6 6-6 8.5a3 3 0 0 0 5 2l-1.5 4h5l-1.5-4a3 3 0 0 0 5-2c0-2.5-2-4.5-6-8.5z" fill="#ffffff"/><path d="M35 9h22M35 17h22" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="35" y="25" width="22" height="30" rx="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M7 47h22M7 55h22" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_spades_001:
    '<path d="M32 8 C26 18 14 24 14 34 C14 40 19 44 24 44 C27 44 30 42 31 40 L28 54 L36 54 L33 40 C34 42 37 44 40 44 C45 44 50 40 50 34 C50 24 38 18 32 8 Z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8 14 L8 50 M56 14 L56 50" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_spider_solitaire_001:
    '<rect x="8" y="8" width="20" height="26" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8 18h20M8 26h20" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="8" y="30" width="20" height="26" rx="3" fill="#ffffff"/><rect x="36" y="8" width="20" height="26" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="36" y="18" width="20" height="26" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M40 52h12M42 58h8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_tangram_001:
    '<polygon points="10 10 54 10 32 32" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><polygon points="10 10 32 32 10 54" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><polygon points="54 32 54 54 32 54" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><polygon points="32 32 43 21 54 32 43 43" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="#ffffff"/><polygon points="43 21 54 10 54 32" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><polygon points="21 43 32 32 43 43" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><polygon points="10 54 21 43 43 43 32 54" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_tic_tac_toe_001:
    '<path d="M25.3 10v44M38.6 10v44M10 25.3h44M10 38.6h44" stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M13.5 13.5l7 7M20.5 13.5l-7 7M43.5 43.5l7 7M50.5 43.5l-7 7" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="32" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_unscramble_001:
    '<rect x="6" y="10" width="14" height="14" rx="3" transform="rotate(-12 13 17)" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="25" y="8" width="14" height="14" rx="3" transform="rotate(10 32 15)" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="44" y="10" width="14" height="14" rx="3" transform="rotate(-6 51 17)" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 28v10M27 33l5 5 5-5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="6" y="44" width="14" height="14" rx="3" fill="#ffffff"/><rect x="25" y="44" width="14" height="14" rx="3" fill="#ffffff"/><rect x="44" y="44" width="14" height="14" rx="3" fill="#ffffff"/>',
  game_word_grid_001:
    '<rect x="8" y="8" width="48" height="48" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M24 8v48M40 8v48M8 24h48M8 40h48" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="27" y="27" width="10" height="10" rx="2" fill="#ffffff"/><path d="M12 13l4 6 4-6M44 45h8M48 45v7" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  game_word_ladder_001:
    '<path d="M20 8v48M44 8v48M20 18h24M20 30h24M20 42h24" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M50 12l6 6-6 6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="52" r="3" fill="#ffffff"/>',
  game_xiangqi_001:
    '<circle cx="32" cy="32" r="22" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="32" r="15" stroke="#ffffff" stroke-width="2.5" fill="none"/><path d="M26 26l12 12M38 26L26 38" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  // </modern-games:art>
};

/** Each game's tile colour (the portal's and the API thumbnails'; the SDK themes have their own accents). */
export const GAME_TILE_COLORS: Record<string, string> = {
  game_quiz_001: '#8b5cf6',
  game_word_001: '#f97316',
  game_memory_001: '#ec4899',
  game_word_search_001: '#10b981',
  game_sudoku_001: '#3b82f6',
  game_ayo_001: '#c08a2e',
  game_draughts_001: '#94a3b8',
  game_whot_001: '#e11d48',
  game_tsoro_yematatu_001: '#06b6d4',
  game_dara_001: '#eab308',
  game_morabaraba_001: '#84cc16',
  game_tsoro_001: '#d9603b',
  game_fanorona_001: '#6366f1',
  // <modern-games:colors> generated by tools/games/sync-meta.mjs from games/*/meta.json
  game_backgammon_001: '#0f766e',
  game_chess_001: '#0f766e',
  game_chinese_checkers_001: '#e11d48',
  game_code_breaker_001: '#22c55e',
  game_crazy_eights_001: '#a855f7',
  game_crossword_001: '#22c55e',
  game_cryptogram_001: '#f59e0b',
  game_dominoes_001: '#0f766e',
  game_dots_boxes_001: '#0369a1',
  game_drop_four_001: '#0f766e',
  game_five_dice_001: '#dc2626',
  game_five_in_a_row_001: '#b45309',
  game_fleet_hunt_001: '#2563eb',
  game_freecell_001: '#f43f5e',
  game_go_001: '#b45309',
  game_guess_five_001: '#2f6fdf',
  game_hangman_001: '#f43f5e',
  game_hearts_001: '#f59e0b',
  game_hex_001: '#b45309',
  game_kakuro_001: '#10b981',
  game_letter_hive_001: '#f59e0b',
  game_ludo_001: '#2563eb',
  game_mahjong_solitaire_001: '#0f766e',
  game_math_cage_001: '#0ea5e9',
  game_mine_field_001: '#ef4444',
  game_nine_mens_morris_001: '#0ea5e9',
  game_nonogram_001: '#e11d48',
  game_number_merge_001: '#14b8a6',
  game_number_tiles_001: '#4338ca',
  game_peg_solitaire_001: '#b45309',
  game_property_trade_001: '#c2410c',
  game_reversi_001: '#6d28d9',
  game_rummy_001: '#ef4444',
  game_sliding_puzzle_001: '#7c3aed',
  game_snakes_ladders_001: '#16a34a',
  game_solitaire_001: '#0ea5e9',
  game_spades_001: '#14b8a6',
  game_spider_solitaire_001: '#22c55e',
  game_tangram_001: '#0f766e',
  game_tic_tac_toe_001: '#0ea5e9',
  game_unscramble_001: '#0ea5a4',
  game_word_grid_001: '#8b5cf6',
  game_word_ladder_001: '#a855f7',
  game_xiangqi_001: '#b91c1c',
  // </modern-games:colors>
};

/** The SVG markup for a game's drawing (inside a 0 0 64 64 box), or undefined for games without one. */
export const gameArt = (gameId: string): string | undefined => GAME_ART[gameId];

/**
 * A complete SVG tile for a game: its drawing in white on its colour, as a 400×400 picture with
 * rounded corners. Undefined for games without a drawing.
 */
export function gameTileSvg(gameId: string): string | undefined {
  const art = GAME_ART[gameId];
  if (!art) return undefined;
  const color = GAME_TILE_COLORS[gameId] ?? '#334155';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 64 64">' +
    `<rect width="64" height="64" rx="12" fill="${color}"/>` +
    `<g transform="translate(12 12) scale(0.625)">${art}</g>` +
    '</svg>'
  );
}
