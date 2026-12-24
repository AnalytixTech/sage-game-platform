// A pretend portal API and a signed-in session, shared by the portal checks (no database, no keys).
export const BASE = process.env.PORTAL_URL ?? 'http://localhost:4174/portal';
export const errors = [];

const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
export const APP = { id: 'app_japabudz01', name: 'Japabudz', status: 'active', role: 'owner', gameIds: ['game_quiz_001', 'game_memory_001', 'game_sudoku_001', 'game_word_search_001', 'game_word_001'], webhookUrl: 'https://api.japabudz.com/webhooks/sagegames', webhookEvents: ['match.turn'], turnReminderMinutes: 30, timeZone: 'Africa/Lagos', challengeUrl: null, casualBoards: false, createdAt: iso(9e8) };
const KEYS = [
  { id: 'k1', mode: 'live', label: 'production server', preview: 'sk_live_k1…9f2a', createdAt: iso(8e8), lastUsedAt: iso(3.6e6), revokedAt: null },
  { id: 'k2', mode: 'test', label: 'staging', preview: 'sk_test_k2…77b0', createdAt: iso(7e8), lastUsedAt: null, revokedAt: null },
];
const DAYS = Array.from({ length: 30 }, (_, i) => {
  const day = new Date(now - (29 - i) * 864e5).toISOString().slice(0, 10);
  const sessions = Math.round(20 + 15 * Math.sin(i / 3) + i * 1.5);
  return { day, sessions, completed: Math.round(sessions * 0.8), verified: Math.round(sessions * 0.74) };
});
const RESULTS = [
  ['Ada', 'game_memory_001', 900, true],
  ['Bayo', 'game_word_001', 640, true],
  ['Chidi', 'game_quiz_001', 1180, true],
  ['Dayo', 'game_sudoku_001', 0, false],
].map(([n, g, s, v], i) => ({ sessionId: `s${i}`, gameId: g, externalUserId: n.toLowerCase(), displayName: n, status: v ? 'verified' : 'rejected', valid: v, isTest: false, score: s, completedAt: iso(i * 9e5 + 6e4) }));
const GAMES = [
  ['game_quiz_001', 'Quiz Master', 'Timed multiple-choice questions.'],
  ['game_memory_001', 'Memory Match', 'Flip cards and find the pairs.'],
  ['game_sudoku_001', 'Sudoku Arena', 'Classic and irregular Sudoku.'],
  ['game_word_search_001', 'Word Search', 'Find the hidden words.'],
  ['game_word_001', 'Word Rush', 'Make words from a letter grid against the clock.'],
].map(([id, name, description]) => ({ id, name, description, category: 'puzzle' }));

const DELIVERIES = [
  ['session.completed', 'delivered', 1, null],
  ['match.turn', 'delivered', 1, null],
  ['match.finished', 'pending', 3, 'The endpoint answered 503 Service Unavailable: upstream connect error or disconnect/reset before headers'],
  ['tournament.round_started', 'failed', 10, 'getaddrinfo ENOTFOUND api.japabudz.com'],
].map(([event, status, attempts, lastError], i) => ({ id: `d${i}`, event, status, attempts, lastError, createdAt: iso(i * 7e5 + 4e4), deliveredAt: status === 'delivered' ? iso(i * 7e5) : null }));

const USER = { id: 'u1', email: 'dev@japabudz.com' };

function mock(url) {
  const path = new URL(url).pathname.replace(/^\/portal\/api/, '');
  if (path === '/config') return { apiBaseUrl: 'https://api.sagegames.dev' };
  if (path === '/me') return { user: USER, apps: [APP, { ...APP, id: 'app_campus02', name: 'Campus Quiz Night', gameIds: ['game_quiz_001'] }] };
  if (/^\/apps\/[^/]+$/.test(path)) return { ...APP, keys: KEYS };
  if (path.endsWith('/usage')) return { days: 30, daily: DAYS };
  if (path.endsWith('/results')) return RESULTS;
  if (path.endsWith('/webhook')) return { url: APP.webhookUrl, secret: 'whsec_preview', recentDeliveries: DELIVERIES };
  if (path.endsWith('/team')) {
    return {
      members: [
        { userId: 'u1', email: USER.email, role: 'owner', joinedAt: iso(9e8) },
        { userId: 'u2', email: 'a.very.long.address.for.a.teammate@engineering.japabudz.com', role: 'admin', joinedAt: iso(5e8) },
      ],
      invites: [{ id: 'i1', email: 'new.person@japabudz.com', role: 'admin', createdAt: iso(8e7), expiresAt: iso(-5e8) }],
    };
  }
  if (path.endsWith('/quiz-banks')) return [{ bankId: 'japa', name: 'Japa basics', questionCount: 24, updatedAt: iso(2e8) }];
  if (path === '/v2/games') return GAMES;
  return {};
}

export async function session(page, signedIn = true) {
  await page.route('**/portal/api/**', (r) => {
    // The refresh cookie is "valid" when signed in: the portal restores the session from it.
    if (r.request().url().endsWith('/auth/refresh')) {
      return signedIn
        ? r.fulfill({ json: { accessToken: 'preview', expiresIn: 900, user: USER } })
        : r.fulfill({ status: 401, json: { error: 'Please sign in again', code: 'unauthorized' } });
    }
    return r.fulfill({ json: mock(r.request().url()) });
  });
  await page.route('**/v2/games', (r) => r.fulfill({ json: GAMES }));
  page.on('pageerror', (e) => errors.push(e.message));
}
