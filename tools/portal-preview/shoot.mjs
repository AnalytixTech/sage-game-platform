// Screenshots the developer portal with a mocked API and a fake signed-in session (no database, no keys).
//   pnpm --filter @sagegames/portal run build && (cd services/portal && pnpm exec vite preview --port 4174 &)
//   node tools/portal-preview/shoot.mjs <outDir>
import { chromium } from 'playwright';
import fs from 'fs';
import { APP, BASE, errors, session } from './mock.mjs';

const out = process.argv[2] ?? 'portal-shots';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
async function shoot(name, path, { width = 1280, height = 860, signedIn = true, act } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await session(page, signedIn);
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('main, .auth-page, .docs-body').first().waitFor({ timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
  if (act) await act(page);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  console.log('shot', name);
  await page.close();
}

const views = process.argv.slice(3);
const all = {
  auth: () => shoot('auth', '/', { signedIn: false }),
  account: () => shoot('account', '/account', { height: 1000 }),
  apps: () => shoot('apps', '/'),
  overview: () => shoot('overview', `/apps/${APP.id}/overview`),
  keys: () => shoot('keys', `/apps/${APP.id}/keys`),
  settings: () =>
    shoot('settings', `/apps/${APP.id}/settings`, { height: 1300, act: (p) => p.getByLabel('Show casual scores on leaderboards').check() }),
  webhook: () => shoot('webhook', `/apps/${APP.id}/webhook`, { height: 1250 }),
  games: () => shoot('games', `/apps/${APP.id}/games`),
  team: () => shoot('team', `/apps/${APP.id}/team`),
  ...Object.fromEntries(
    ['Phone', 'Tablet', 'Web'].map((device) => [
      `full-${device.toLowerCase()}`,
      () =>
        shoot(`full_${device.toLowerCase()}`, `/apps/${APP.id}/design`, {
          act: async (p) => {
            await p.getByRole('radiogroup', { name: 'Screen' }).getByRole('radio', { name: device }).click();
            await p.getByRole('button', { name: 'Full screen' }).click();
            await p.waitForTimeout(1500);
          },
        }),
    ])
  ),
  studio: () => shoot('studio', `/apps/${APP.id}/design`, { height: 1000, act: (p) => p.waitForTimeout(1200) }),
  'studio-brand': () =>
    shoot('studio_brand', `/apps/${APP.id}/design`, {
      height: 1000,
      act: async (p) => {
        await p.getByRole('radio', { name: 'Your brand colour' }).click();
        await p.getByLabel('Brand colour hex').fill('#e11d48');
        await p.getByRole('radio', { name: 'Light' }).click();
        await p.getByRole('radio', { name: 'Game only' }).click();
        await p.waitForTimeout(800);
      },
    }),
  mobile: () => shoot('mobile_overview', `/apps/${APP.id}/overview`, { width: 390, height: 844 }),
  'mobile-studio': () => shoot('mobile_studio', `/apps/${APP.id}/design`, { width: 390, height: 844, act: (p) => p.locator('.preview').scrollIntoViewIfNeeded().then(() => p.waitForTimeout(1500)) }),
  'mobile-webhook': () => shoot('mobile_webhook', `/apps/${APP.id}/webhook`, { width: 390, height: 844 }),
  'docs-mobile-table': () => shoot('docs_mobile_table', '/docs/sdk#components', { signedIn: false, width: 390, height: 844, act: (p) => p.waitForTimeout(500) }),
  'mobile-menu': () => shoot('mobile_menu', `/apps/${APP.id}/overview`, { width: 390, height: 844, act: (p) => p.getByLabel('Menu').click().then(() => p.waitForTimeout(400)) }),
  light: () => shoot('light_overview', `/apps/${APP.id}/overview`, { act: (p) => p.evaluate(() => (document.documentElement.dataset.theme = 'light')).then(() => p.waitForTimeout(500)) }),
  'docs-home': () => shoot('docs_home', '/docs', { signedIn: false }),
  'docs-quickstart': () => shoot('docs_quickstart', '/docs/quickstart#show-the-game', { signedIn: true, height: 1000 }),
  'docs-games': () => shoot('docs_games', '/docs/games#memory-match', { signedIn: false, height: 1000, act: (p) => p.frameLocator('.preview iframe').last().locator('.sg-root').first().waitFor({ timeout: 20000 }).then(() => p.waitForTimeout(800)) }),
  'docs-api': () => shoot('docs_api', '/docs/api#battles', { signedIn: false, height: 1000 }),
  'docs-search': () =>
    shoot('docs_search', '/docs/webhooks', {
      signedIn: false,
      act: async (p) => {
        await p.keyboard.press('/');
        await p.keyboard.type('webhook signature');
        await p.waitForTimeout(300);
      },
    }),
  'docs-mobile': () => shoot('docs_mobile', '/docs/design', { signedIn: false, width: 390, height: 844 }),
};
const queue = Object.entries(all).filter(([k]) => !views.length || views.includes(k));
const worker = async () => {
  for (let next = queue.shift(); next; next = queue.shift()) await next[1]();
};
await Promise.all([worker(), worker(), worker(), worker()]);
console.log(errors.length ? `page errors:\n${[...new Set(errors)].join('\n')}` : 'no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
