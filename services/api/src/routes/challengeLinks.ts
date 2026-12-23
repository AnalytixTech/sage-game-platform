/**
 * Challenge a friend short links: GET /c/<challengeId>.
 *
 * Friends open this link from WhatsApp, a text or anywhere else. The page shows who set the
 * score, the score to beat and the game (also as Open Graph tags, so chat apps show a preview
 * card), then opens the app's own address with the challenge id filled in. Nothing private is
 * shown: no seed, no player id, only the display name the challenger already played under.
 */
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { CATALOG } from '../catalog';
import { getProfile } from '../services/profiles';
import { AppContext } from '../http/context';
import { asyncHandler } from '../http/errors';
import { challengeAppLink } from '../services/tenants';

/** Seconds the preview shows before the app opens. */
const REDIRECT_DELAY_SEC = 1;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

export function gameTitle(gameId: string): string {
  return CATALOG.find((entry) => entry.rules.gameId === gameId)?.game.name ?? gameId;
}

interface Page {
  title: string;
  description: string;
  siteName: string;
  url: string;
  /** Where to send the player, if anywhere. */
  target?: string;
  buttonLabel?: string;
}

export function renderChallengePage(p: Page): string {
  const e = escapeHtml;
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${e(p.title)}</title>`,
    `<meta name="description" content="${e(p.description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${e(p.siteName)}">`,
    `<meta property="og:title" content="${e(p.title)}">`,
    `<meta property="og:description" content="${e(p.description)}">`,
    `<meta property="og:url" content="${e(p.url)}">`,
    `<meta name="twitter:card" content="summary">`,
    p.target ? `<meta http-equiv="refresh" content="${REDIRECT_DELAY_SEC};url=${e(p.target)}">` : '',
    '<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f7f9;color:#1b1d21}' +
      'main{max-width:420px;margin:24px;padding:28px;background:#fff;border-radius:16px;box-shadow:0 2px 12px rgba(0,0,0,.08);text-align:center}' +
      'h1{font-size:1.4rem;margin:0 0 8px}p{margin:0 0 20px;color:#5b616b}' +
      'a.button{display:inline-block;padding:12px 22px;border-radius:10px;background:#1a7f5a;color:#fff;text-decoration:none;font-weight:600}' +
      '@media (prefers-color-scheme:dark){body{background:#111316;color:#eef0f3}main{background:#1b1e23}p{color:#a5abb5}}</style>',
  ].filter(Boolean);
  const button = p.target ? `<a class="button" href="${e(p.target)}">${e(p.buttonLabel ?? 'Play now')}</a>` : '';
  return `<!doctype html>\n<html lang="en">\n<head>\n${head.join('\n')}\n</head>\n<body>\n<main>\n<h1>${e(p.title)}</h1>\n<p>${e(p.description)}</p>\n${button}\n</main>\n</body>\n</html>\n`;
}

export function challengeLinkRoutes(ctx: AppContext): Router {
  const router = Router();
  const isTest = ctx.config.env === 'test';
  router.use(
    rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false, skip: () => isTest })
  );

  router.get(
    '/:challengeId',
    asyncHandler(async (req, res) => {
      const base = ctx.config.publicBaseUrl.replace(/\/+$/, '');
      const url = `${base}/c/${encodeURIComponent(req.params.challengeId)}`;
      const row = await ctx.db
        .selectFrom('sagegames_challenges as c')
        .innerJoin('sagegames_tenants as t', 't.id', 'c.tenant_id')
        .select(['c.id', 'c.kind', 'c.game_id', 'c.target_score', 'c.tenant_id', 'c.is_test', 'c.created_by', 'c.created_by_name', 'c.expires_at', 't.name as app_name', 't.status as app_status', 't.challenge_url'])
        .where('c.id', '=', req.params.challengeId)
        .executeTakeFirst();

      res.setHeader('Cache-Control', 'public, max-age=60');
      res.type('html');
      if (!row || row.kind !== 'friend' || row.app_status !== 'active' || !row.challenge_url) {
        res.status(404).send(
          renderChallengePage({
            title: 'Challenge not found',
            description: 'This challenge link is not valid. Ask your friend to send it again.',
            siteName: 'SageGames',
            url,
          })
        );
        return;
      }
      const game = gameTitle(row.game_id);
      if (row.expires_at && new Date(row.expires_at).getTime() <= ctx.now().getTime()) {
        res.status(410).send(
          renderChallengePage({
            title: 'This challenge has ended',
            description: `This ${game} challenge is over. Ask your friend for a new one.`,
            siteName: row.app_name,
            url,
          })
        );
        return;
      }
      const maker = row.created_by ? await getProfile(ctx.db, { tenantId: row.tenant_id, isTest: row.is_test }, row.created_by, row.created_by_name) : null;
      const who = maker?.displayName?.trim() || 'Your friend';
      const title = row.target_score !== null ? `Can you beat ${who}'s ${row.target_score} in ${game}?` : `${who} challenged you to ${game}`;
      res.send(
        renderChallengePage({
          title,
          description: `Play the same ${game} game in ${row.app_name} and try to beat the score.`,
          siteName: row.app_name,
          url,
          target: challengeAppLink(row.challenge_url, row.id),
          buttonLabel: `Play in ${row.app_name}`,
        })
      );
    })
  );
  return router;
}
