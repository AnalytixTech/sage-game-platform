import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { challengeAppLink, validateChallengeUrl } from '../src/services/tenants';
import { renderChallengePage } from '../src/routes/challengeLinks';
import { createTestEnv, TestEnv } from './support/setup';
import { auth, createSession, playMemory, setupApp } from './support/play';

const DAY = 86_400_000;

describe('Challenge a friend links', () => {
  let env: TestEnv;
  let app: Awaited<ReturnType<typeof setupApp>>;
  beforeEach(async () => {
    env = await createTestEnv({ publicBaseUrl: 'https://games.example.com' });
    app = await setupApp(env, { name: 'Japabudz' });
  });
  afterEach(async () => {
    await env.close();
  });

  const setAddress = (challengeUrl: string | null) =>
    env.api.patch(`/portal/api/apps/${app.appId}`).set(auth(app.dev.token)).send({ challengeUrl });

  async function finishedGame(body: Record<string, unknown> = {}) {
    const s = await createSession(env, app.key, { externalUserId: 'ada', displayName: 'Ada', ...body });
    const { log, play } = await playMemory(env, s, 2);
    const done = await env.api.post(`/v2/sessions/${s.sessionId}/complete`).set(auth(s.sessionToken)).send({ log });
    expect(done.status).toBe(200);
    return { ...s, play, score: done.body.score as number };
  }

  it('saves, shows and clears the app address in the portal', async () => {
    const saved = await setAddress('https://japabudz.ng/play?challenge={challengeId}');
    expect(saved.status).toBe(200);
    expect(saved.body.challengeUrl).toBe('https://japabudz.ng/play?challenge={challengeId}');
    const read = await env.api.get(`/portal/api/apps/${app.appId}`).set(auth(app.dev.token));
    expect(read.body.challengeUrl).toBe('https://japabudz.ng/play?challenge={challengeId}');

    const cleared = await setAddress('  ');
    expect(cleared.status).toBe(200);
    expect(cleared.body.challengeUrl).toBeNull();
  });

  it('refuses addresses that are not web addresses', async () => {
    for (const bad of ['japabudz.ng/play', 'javascript:alert(1)', 'ftp://japabudz.ng/{challengeId}', 'https://me:secret@japabudz.ng/']) {
      const res = await setAddress(bad);
      expect(res.status, bad).toBe(400);
      expect(res.body.code).toBe('invalid_challenge_url');
    }
  });

  it('only shows Challenge a friend by itself once the address is set', async () => {
    const before = await finishedGame();
    const made = await env.api.post(`/v2/sessions/${before.sessionId}/challenge`).set(auth(before.sessionToken));
    expect(made.status).toBe(201);
    expect(made.body.shareUrl).toBeNull();
    expect(before.play.challengeLinks).toBe(false);

    await setAddress('https://japabudz.ng/play?challenge={challengeId}');
    const after = await finishedGame();
    expect(after.play.challengeLinks).toBe(true);
    const shared = await env.api.post(`/v2/sessions/${after.sessionId}/challenge`).set(auth(after.sessionToken));
    expect(shared.body.shareUrl).toBe(`https://games.example.com/c/${shared.body.challengeId}`);
  });

  it('shows a preview, then opens the app on the challenge', async () => {
    await setAddress('https://japabudz.ng/play?challenge={challengeId}');
    const ada = await finishedGame({ displayName: 'Ada <b>' });
    const made = await env.api.post(`/v2/sessions/${ada.sessionId}/challenge`).set(auth(ada.sessionToken));
    const id = made.body.challengeId as string;

    const page = await env.api.get(`/c/${id}`);
    expect(page.status).toBe(200);
    expect(page.headers['content-type']).toMatch(/text\/html/);
    const target = `https://japabudz.ng/play?challenge=${id}`;
    expect(page.text).toContain(`<meta http-equiv="refresh" content="1;url=${target}">`);
    expect(page.text).toContain(`href="${target}"`);
    expect(page.text).toContain(`<meta property="og:title" content="Can you beat Ada &lt;b&gt;&#39;s ${ada.score} in Memory Match?">`);
    expect(page.text).toContain('<meta property="og:site_name" content="Japabudz">');
    expect(page.text).toContain('Play in Japabudz');
    // The display name is escaped, and nothing secret is on the page.
    expect(page.text).not.toContain('<b>');
    expect(page.text).not.toContain(ada.play.seed);
    expect(page.text).not.toContain('externalUserId');

    // The friend's app starts their game on the challenge.
    const ben = await createSession(env, app.key, { challengeId: id, externalUserId: 'ben' });
    expect(ben.sessionId).toBeTruthy();
  });

  it('says when a challenge has ended or cannot be found', async () => {
    await setAddress('https://japabudz.ng/play/{challengeId}');
    const ada = await finishedGame();
    const made = await env.api.post(`/v2/sessions/${ada.sessionId}/challenge`).set(auth(ada.sessionToken));

    expect((await env.api.get('/c/chal_nothing_here')).status).toBe(404);

    // Daily challenges have no share link.
    const daily = await env.api.get('/v2/challenges/daily/game_memory_001').set(auth(app.key));
    expect((await env.api.get(`/c/${daily.body.challengeId}`)).status).toBe(404);

    env.clock.advance(15 * DAY);
    const ended = await env.api.get(`/c/${made.body.challengeId}`);
    expect(ended.status).toBe(410);
    expect(ended.text).toContain('This challenge has ended');
    expect(ended.text).not.toContain('http-equiv="refresh"');
  });

  it('stops forwarding once the app clears its address', async () => {
    await setAddress('https://japabudz.ng/play?challenge={challengeId}');
    const ada = await finishedGame();
    const made = await env.api.post(`/v2/sessions/${ada.sessionId}/challenge`).set(auth(ada.sessionToken));
    await setAddress(null);
    expect((await env.api.get(`/c/${made.body.challengeId}`)).status).toBe(404);
  });
});

describe('challenge link helpers', () => {
  it('fills in the challenge id, or adds it as ?challenge=', () => {
    expect(challengeAppLink('https://a.ng/play/{challengeId}', 'chal_1')).toBe('https://a.ng/play/chal_1');
    expect(challengeAppLink('https://a.ng/play', 'chal_1')).toBe('https://a.ng/play?challenge=chal_1');
    expect(challengeAppLink('https://a.ng/play?tab=games#top', 'chal_1')).toBe('https://a.ng/play?tab=games&challenge=chal_1#top');
  });

  it('allows http only outside production', () => {
    expect(validateChallengeUrl('http://localhost:5173/?c={challengeId}', false)).toBe('http://localhost:5173/?c={challengeId}');
    expect(() => validateChallengeUrl('http://myapp.ng/{challengeId}', true)).toThrow(/https/);
    expect(validateChallengeUrl(' https://myapp.ng/{challengeId} ', true)).toBe('https://myapp.ng/{challengeId}');
  });

  it('escapes everything it puts on the page', () => {
    const html = renderChallengePage({ title: '"><script>', description: 'x', siteName: 'a&b', url: 'https://g/c/1', target: 'https://a.ng/?a=1&b="2"' });
    expect(html).not.toContain('<script>');
    expect(html).toContain('a&amp;b');
    expect(html).toContain('url=https://a.ng/?a=1&amp;b=&quot;2&quot;');
  });
});
