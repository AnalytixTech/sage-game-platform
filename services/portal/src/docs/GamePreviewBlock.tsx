/** A playable game inside the docs, on a phone, tablet or web screen (local play, nothing is submitted). */
import { useState } from 'react';
import { GAME_META, gameName } from '../games';
import { DevicePreview } from '../preview/DevicePreview';
import { DEFAULT_STATE } from '../themeExport';

export default function GamePreviewBlock({ gameId }: { gameId: string }) {
  const [light, setLight] = useState(() => getComputedStyle(document.documentElement).colorScheme === 'light');
  const [run, setRun] = useState(1);
  if (!GAME_META[gameId]) return null;
  return (
    <figure className="doc-preview">
      <DevicePreview
        request={{ gameId, view: 'game', theme: { ...DEFAULT_STATE, preset: light ? 'light' : 'arcade' }, run: `docs-${run}` }}
        title={gameName(gameId)}
        onRestart={() => setRun((n) => n + 1)}
        inlineHeight={600}
        controls={<button type="button" className="ghost small" onClick={() => setLight((l) => !l)}>{light ? 'Dark' : 'Light'}</button>}
      />
      <figcaption>Play it here. Nothing is scored or sent.</figcaption>
    </figure>
  );
}
