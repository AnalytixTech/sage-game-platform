/** What the portal tells a preview frame, and how each side recognises the other. */
import { sanitize, StudioState } from '../themeExport';

export interface PreviewRequest {
  gameId: string;
  /** The whole launcher against a pretend server, or just the game. */
  view: 'flow' | 'game';
  theme: StudioState;
  /** Change it to start again. */
  run: string;
}

export const PREVIEW_PATH = '/preview';
const REQUEST = 'sg-preview';
const READY = 'sg-preview-ready';

export const isReady = (data: unknown): boolean => (data as { type?: unknown } | null)?.type === READY;
export const readyMessage = { type: READY };
export const requestMessage = (request: PreviewRequest) => ({ type: REQUEST, request });

/** A request worth acting on, with the theme checked, or null for anything else. */
export function readRequest(data: unknown): PreviewRequest | null {
  const message = data as { type?: unknown; request?: Partial<PreviewRequest> } | null;
  const r = message?.type === REQUEST ? message.request : undefined;
  if (!r || typeof r.gameId !== 'string' || typeof r.run !== 'string' || !r.theme || typeof r.theme !== 'object') return null;
  return { gameId: r.gameId, view: r.view === 'game' ? 'game' : 'flow', theme: sanitize(r.theme), run: r.run };
}
