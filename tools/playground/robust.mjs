// What a player sees when something goes wrong, in a real browser (needs `pnpm run playground`).
//   node tools/playground/robust.mjs <outDir> [sdk=web]
import { chromium } from 'playwright';
import fs from 'fs';

const out = process.argv[2] ?? 'shots';
fs.mkdirSync(out, { recursive: true });
const EXTRA = process.argv[3] ? `&${process.argv[3]}` : '';
const url = (query) => `http://localhost:5199/?${query}${EXTRA}`;
const failures = [];
const check = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) failures.push(msg);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
const text = () => page.locator('body').innerText();

// ---- Every game plays its first moves with see-through text and borders
{
  await page.goto(url('view=auto&colors=rgba&motion=off'), { waitUntil: 'networkidle' });
  await page.getByTestId('auto-done').waitFor({ timeout: 420000 });
  const crashes = await page.evaluate(() => window.crashes ?? []);
  check(crashes.length === 0, `rgba() colours: no game crashes${crashes.length ? ` (${crashes.join('; ')})` : ''}`);
  check((await text()).includes('57 games played'), 'rgba() colours: all 57 games were played');
}

await browser.close();
process.exit(failures.length ? 1 : 0);
