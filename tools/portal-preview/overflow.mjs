// Checks that no portal page scrolls sideways, at phone, tablet and desktop widths, and lists what sticks out.
//   PORTAL_URL=http://localhost:4174/portal node tools/portal-preview/overflow.mjs
import { chromium } from 'playwright';
import { BASE, session, APP } from './mock.mjs';

const PAGES = [
  ['/', false], ['/', true], ['/account', true],
  ...['overview', 'keys', 'games', 'design', 'quiz', 'webhook', 'usage', 'team', 'settings'].map((s) => [`/apps/${APP.id}/${s}`, true]),
  ...['', '/quickstart', '/developer-guide', '/sdk', '/design', '/games', '/battles', '/webhooks', '/quiz-banks', '/api', '/troubleshooting'].map((s) => [`/docs${s}`, false]),
];
const WIDTHS = [320, 390, 820, 1280];
const browser = await chromium.launch();
let bad = 0;
await Promise.all(
  WIDTHS.map(async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    for (const [path, signedIn] of PAGES) {
      const page = await context.newPage();
      await session(page, signedIn);
      await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
      await page.locator('main, .auth-page, .docs-body').first().waitFor({ timeout: 30000 });
      await page.waitForTimeout(700);
      const found = await page.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const name = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
        const scrolls = [...document.querySelectorAll('body *')].filter((el) => el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX) && el.clientWidth > 0 && !el.closest('.sg-root, .device'));
        return { page: document.documentElement.scrollWidth - w, inner: [...new Set(scrolls.map((el) => `${name(el)} +${el.scrollWidth - el.clientWidth}`))] };
      });
      if (found.page > 0) bad++;
      if (found.page > 0 || found.inner.length) console.log(`${found.page > 0 ? 'FAIL' : 'note'} ${width}px ${path}${found.page > 0 ? ` page +${found.page}px` : ''} ${found.inner.slice(0, 6).join(', ')}${found.inner.length > 6 ? ` (+${found.inner.length - 6})` : ''}`);
      await page.close();
    }
    await context.close();
  })
);
await browser.close();
console.log(bad ? `${bad} pages scroll sideways` : 'no page scrolls sideways');
process.exit(bad ? 1 : 0);
