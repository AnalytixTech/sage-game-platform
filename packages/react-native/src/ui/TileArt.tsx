import React from 'react';
import { Text } from 'react-native';
import { gameArt, gameGlyph } from '@sagegames/react-headless';

/**
 * react-native-svg, when the app has it (Expo apps do), draws the Game Tiles pictures. Without it
 * the tile shows the game's emoji. Metro treats a require inside try as optional.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SvgXml: React.ComponentType<any> | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  SvgXml = require('react-native-svg').SvgXml ?? null;
} catch {
  SvgXml = null;
}

/** A game's picture (its Game Tiles drawing, or its emoji when react-native-svg isn't installed). */
export function TileArt({ gameId, size }: { gameId: string; size: number }) {
  const art = gameArt(gameId);
  if (art && SvgXml) return <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${art}</svg>`} width={size} height={size} />;
  return <Text style={{ fontSize: Math.round(size * 0.77) }}>{gameGlyph(gameId)}</Text>;
}
