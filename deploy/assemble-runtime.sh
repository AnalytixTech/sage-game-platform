#!/bin/sh
# Copies what the runtime needs into $1: production node_modules, and for each workspace the API
# uses, its package.json, dist and own node_modules (links to the other
# workspaces, and any version that differs from the root one).
set -eu
out="$1"
mkdir -p "$out"
cp package.json "$out/"
cp -R node_modules "$out/"
for ws in packages/types packages/engine games/ayo games/fanorona games/tsoro games/morabaraba games/dara games/tsoro-yematatu games/whot games/draughts games/memory-match games/quiz-master games/sudoku games/word-rush games/word-search games/tic-tac-toe games/five-in-a-row games/drop-four games/reversi games/dots-boxes games/hex games/chess games/xiangqi games/go games/chinese-checkers games/nine-mens-morris games/fleet-hunt games/code-breaker games/ludo games/snakes-ladders games/backgammon games/five-dice games/property-trade games/dominoes games/number-tiles games/solitaire games/freecell games/spider-solitaire games/crazy-eights games/hearts games/spades games/rummy games/word-grid games/guess-five games/letter-hive games/unscramble games/hangman games/crossword games/word-ladder games/cryptogram games/number-merge games/mine-field games/math-cage games/kakuro games/nonogram games/mahjong-solitaire games/sliding-puzzle games/peg-solitaire games/tangram services/api; do
  mkdir -p "$out/$ws"
  cp "$ws/package.json" "$out/$ws/"
  cp -R "$ws/dist" "$out/$ws/"
  if [ -d "$ws/node_modules" ]; then cp -R "$ws/node_modules" "$out/$ws/"; fi
done
mkdir -p "$out/services/portal"
cp -R services/portal/dist "$out/services/portal/"
