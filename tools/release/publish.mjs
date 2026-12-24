/**
 * Publish the SDK to npm from this computer, for accounts that need a second step to publish:
 * a one-time password from an authenticator app, or a passkey used in the browser.
 *
 *   node tools/release/publish.mjs v2.7.0             build the tag, then publish it
 *   node tools/release/publish.mjs v2.7.0 --prepare   only build and pack
 *
 * It works from a clean copy of the tag, so unfinished work in this folder never gets published.
 * A one-time password lasts about 30 seconds, so everything is packed first and then uploaded
 * several at a time from one process. If the code runs out it asks for another and carries on;
 * versions already on npm are skipped, so it is safe to run again.
 *
 * Sign in first with `npm login`.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';

const REGISTRY = (process.env.SAGE_NPM_REGISTRY ?? 'https://registry.npmjs.org').replace(/\/$/, '');
const AT_ONCE = 8;
/** The packages apps install go last, so everything they need is there first. */
const LAST = ['@sagegames/react-headless', '@sagegames/art', '@sagegames/react', '@sagegames/react-native'];

const args = process.argv.slice(2);
const tag = args.find((a) => !a.startsWith('--'));
if (!tag || !/^v\d+\.\d+\.\d+$/.test(tag)) fail('Say which tag to publish, for example: node tools/release/publish.mjs v2.7.0');
const version = tag.slice(1);
const root = path.resolve(import.meta.dirname, '../..');
const work = process.env.SAGE_RELEASE_DIR ?? path.join(os.tmpdir(), `sagegames-npm-${version}`);
const source = path.join(work, 'source');
const packed = path.join(work, 'packed');
const ready = path.join(work, 'ready.json');

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function run(command, cwd) {
  console.log(`  ${command}`);
  const r = spawnSync(command, { cwd, stdio: 'inherit', shell: true });
  if (r.status !== 0) fail(`This step failed: ${command}`);
}

/** Build the tag in its own folder and pack every public package. */
function prepare() {
  const commit = execFileSync('git', ['rev-parse', `${tag}^{commit}`], { cwd: root, encoding: 'utf8' }).trim();
  if (fs.existsSync(ready) && JSON.parse(fs.readFileSync(ready, 'utf8')).commit === commit) return JSON.parse(fs.readFileSync(ready, 'utf8')).packages;
  console.log(`Building ${tag} (${commit.slice(0, 7)}) in ${work}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(source, { recursive: true });
  fs.mkdirSync(packed);
  execFileSync('git', ['archive', '--format=tar', '-o', path.join(work, 'source.tar'), commit], { cwd: root });
  // Relative names: some versions of tar read "C:" as another computer.
  execFileSync('tar', ['-xf', '../source.tar'], { cwd: source });
  run('pnpm install --frozen-lockfile --prefer-offline', source);
  run('pnpm run build:packages', source);

  const dirs = ['packages', 'games'].flatMap((d) => fs.readdirSync(path.join(source, d)).map((n) => `${d}/${n}`)).filter((d) => fs.existsSync(path.join(source, d, 'package.json')));
  const packages = [];
  for (const dir of dirs) {
    const pkg = JSON.parse(fs.readFileSync(path.join(source, dir, 'package.json'), 'utf8'));
    if (pkg.private) continue;
    if (pkg.version !== version) fail(`${pkg.name} is ${pkg.version} in ${tag}, not ${version}`);
    if (!fs.existsSync(path.join(source, dir, pkg.main))) fail(`${pkg.name} was not built (${pkg.main} is missing)`);
    packages.push({ name: pkg.name, dir, file: `${pkg.name.replace('@', '').replace('/', '-')}-${version}.tgz` });
  }
  run(`npm pack --silent --pack-destination "${packed}" ${packages.map((p) => `./${p.dir}`).join(' ')}`, source);
  for (const p of packages) if (!fs.existsSync(path.join(packed, p.file))) fail(`${p.name} was not packed`);
  fs.writeFileSync(ready, JSON.stringify({ commit, packages }));
  return packages;
}

/** The libraries npm itself publishes with, from the npm on this computer. */
function npmLibraries() {
  const places = [path.join(path.dirname(process.execPath), 'node_modules', 'npm')];
  try {
    places.push(path.join(execFileSync('npm root -g', { encoding: 'utf8', shell: true }).trim(), 'npm'));
  } catch {
    // The first place is enough on most computers.
  }
  const home = places.find((p) => fs.existsSync(path.join(p, 'node_modules', 'libnpmpublish')));
  if (!home) fail('Could not find npm on this computer');
  const require = createRequire(path.join(home, 'package.json'));
  return { publish: require('libnpmpublish').publish, manifest: require('pacote').manifest, version: require('./package.json').version, webAuth: require('npm-profile').webAuthOpener };
}

/** The sign-in `npm login` saved. Never printed. */
function savedToken() {
  const key = `${REGISTRY.replace(/^https?:/, '')}/:_authToken=`;
  const file = process.env.NPM_CONFIG_USERCONFIG ?? path.join(os.homedir(), '.npmrc');
  const line = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.trim().startsWith(key)) : undefined;
  return line?.trim().slice(key.length).replace(/^"|"$/g, '');
}

/** Show npm's approval page. The address is printed too, in case no browser opens. */
async function openPage(url) {
  const page = new URL(url);
  if (page.protocol !== 'https:' && REGISTRY.startsWith('https:')) throw new Error('npm sent an approval page that is not https');
  console.log(`\nApprove in your browser. If the page offers to stop asking for a few minutes, tick that, so one approval covers every package:\n  ${page.href}\n`);
  if (process.env.SAGE_NO_BROWSER) return;
  const [command, ...rest] = process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler'] : [process.platform === 'darwin' ? 'open' : 'xdg-open'];
  spawn(command, [...rest, page.href], { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
}

/** Run `job` over a list, a few at a time. */
async function pool(list, job) {
  const queue = [...list];
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
    while (queue.length) await job(queue.shift());
  }));
}

async function onNpm(name) {
  const res = await fetch(`${REGISTRY}/${name.replace('/', '%2f')}/${version}`, { method: 'GET', cache: 'no-store' });
  if (res.status === 200) return true;
  if (res.status === 404) return false;
  throw new Error(`npm answered ${res.status} for ${name}`);
}

const packages = prepare();
if (args.includes('--prepare')) {
  console.log(`\n${packages.length} packages are ready. Publish them with: node tools/release/publish.mjs ${tag}`);
  process.exit(0);
}

const token = savedToken();
if (!token) fail('You are not signed in to npm on this computer. Run: npm login');
const who = await fetch(`${REGISTRY}/-/whoami`, { headers: { authorization: `Bearer ${token}` } });
if (!who.ok) fail('Your npm sign-in has expired. Run: npm login');
console.log(`Signed in to npm as ${(await who.json()).username}`);

const lib = npmLibraries();
let left = [];
await pool(packages, async (p) => {
  if (!(await onNpm(p.name))) left.push(p);
});
console.log(`${packages.length - left.length} of ${packages.length} packages are already on npm at ${version}.`);

// Everything slow is done before asking for the code.
const loaded = new Map();
await pool(left, async (p) => {
  const file = path.join(packed, p.file);
  loaded.set(p.name, { data: fs.readFileSync(file), manifest: await lib.manifest(`file:${file}`, { fullMetadata: true, fullReadJson: true }) });
});

const options = { registry: REGISTRY, access: 'public', defaultTag: 'latest', [`${REGISTRY.replace(/^https?:/, '')}/:_authToken`]: token, fetchRetries: 1,
  // What `npm publish` itself sends. Without these npm asks for a code and offers no approval page.
  npmCommand: 'publish', userAgent: `npm/${lib.version} node/${process.version} ${process.platform} ${process.arch} workspaces/false` };
const needsStep = (err) => err.code === 'EOTP' || /one-time pass/i.test(err.message);
/** Uploaded by an earlier try whose answer got lost. */
const alreadyThere = (err) => err.code === 'EPUBLISHCONFLICT' || /previously published|cannot publish over/i.test(err.message);

async function upload(p, extra) {
  const { manifest, data } = loaded.get(p.name);
  try {
    await lib.publish(manifest, data, { ...options, ...extra });
    console.log(`  published ${p.name}`);
  } catch (err) {
    if (!alreadyThere(err)) throw err;
    console.log(`  already there: ${p.name}`);
  }
  left = left.filter((x) => x !== p);
}

/** Upload one package, approving it in the browser if npm asks. The approval then covers the rest. */
async function approveInBrowser() {
  const first = left.find((p) => !LAST.includes(p.name)) ?? left[0];
  try {
    await upload(first, { authType: 'web' });
  } catch (err) {
    if (!needsStep(err)) throw err;
    if (!err.body?.authUrl || !err.body?.doneUrl) throw new Error(`npm sent no approval page. It said: ${err.body?.error ?? err.body?.message ?? err.message}`);
    const { token: approval } = await lib.webAuth(openPage, err.body.authUrl, err.body.doneUrl, options);
    await upload(first, { authType: 'web', otp: approval });
  }
}

const ask = readline.createInterface({ input: process.stdin, output: process.stdout });
while (left.length) {
  const answer = (await ask.question(`\n${left.length} to publish.\n  Authenticator app: wait for a fresh 6-digit code and type it.\n  Passkey or security key: press Enter to approve in the browser.\n  To stop: type q.\n> `)).trim().replace(/\s/g, '');
  if (/^q/i.test(answer)) break;
  if (!answer) {
    try {
      await approveInBrowser();
    } catch (err) {
      console.log(`\nThat didn't work: ${err.message}`);
      continue;
    }
  }
  const step = answer ? { otp: answer } : { authType: 'web' };
  let codeRefused = false;
  const problems = [];
  for (const wave of [left.filter((p) => !LAST.includes(p.name)), ...LAST.map((n) => left.filter((p) => p.name === n))]) {
    if (codeRefused || problems.length) break;
    await pool(wave, async (p) => {
      if (codeRefused) return;
      try {
        await upload(p, step);
      } catch (err) {
        if (needsStep(err)) codeRefused = true;
        else problems.push(`${p.name}: ${err.message}`);
      }
    });
  }
  if (codeRefused) console.log(`\n${answer ? 'That code was refused or ran out.' : 'npm wants another approval.'} What was uploaded so far is kept.`);
  for (const p of problems.slice(0, 5)) console.log(`  failed: ${p}`);
  if (problems.length > 5) console.log(`  and ${problems.length - 5} more`);
}
ask.close();
if (left.length) fail(`${left.length} packages are not published yet. Run the same command to carry on.`);
console.log(`\nAll ${packages.length} packages are on npm at ${version}.`);
