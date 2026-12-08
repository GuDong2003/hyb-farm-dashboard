const COOKIE_NAME = '__Host-hyb-history';
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const HISTORY_PROOF_MS = 30 * MINUTE_MS;
const DEFAULT_READ_BUDGET = 200_000;
const DEFAULT_RISK_THRESHOLD = 15;
const STALE_SECONDS = 86_400;
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const utf8 = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

function limited() {
  return json({ ok: false, error: 'history_rate_limited' }, 429, { 'retry-after': '60' });
}

function unavailable() {
  return json({ ok: false, error: 'history_busy' }, 503, { 'retry-after': '60' });
}

function networkKey(request) {
  return request.headers.get('CF-Connecting-IP') || 'local';
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function hash(value) {
  return hex(await crypto.subtle.digest('SHA-256', utf8.encode(value)));
}

async function verifyLimit(binding, key) {
  return !binding || (await binding.limit({ key })).success;
}

export function turnstileSiteKey(request, env) {
  if (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY) return '';
  const isDummy = /^[123]x0{20}[A-Z]{2}$/.test(env.TURNSTILE_SITE_KEY)
    || /^[123]x0{31}AA$/.test(env.TURNSTILE_SECRET_KEY);
  if (isDummy && !localTurnstileTest(request, env)) return '';
  return env.TURNSTILE_SITE_KEY;
}

function localTurnstileTest(request, env) {
  return env.TURNSTILE_TEST_MODE === '1'
    && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname)
    && /^[123]x0{31}AA$/.test(env.TURNSTILE_SECRET_KEY || '');
}

async function guardRequest(env, path, body) {
  const namespace = env.HISTORY_ACCESS;
  if (!namespace) return null;
  const stub = namespace.get(namespace.idFromName('history'));
  const response = await stub.fetch(new Request('https://history-access/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  }));
  if (!response.ok) throw new Error('history_access_unavailable');
  return response.json();
}

export async function verifyTurnstile(request, env, token, action) {
  const fail = () => json({ ok: false, error: 'turnstile_failed' }, 403);
  const serviceUnavailable = () => json({ ok: false, error: 'turnstile_unavailable' }, 503);
  if (!turnstileSiteKey(request, env)) return serviceUnavailable();
  if (typeof token !== 'string' || !token || token.length > 2048) return fail();
  try {
    if (!await verifyLimit(env.TURNSTILE_VERIFY_LIMIT, action + ':' + networkKey(request))) {
      return json({ ok: false, error: 'turnstile_rate_limited' }, 429, { 'retry-after': '60' });
    }
    const testing = localTurnstileTest(request, env);
    if (!testing) {
      const claim = await guardRequest(env, 'claim-token', { digest: await hash(token) });
      if (!claim) return serviceUnavailable();
      if (!claim.claimed) return fail();
    }
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token,
        remoteip: request.headers.get('CF-Connecting-IP') || undefined }),
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) return serviceUnavailable();
    const result = await response.json();
    if (result['error-codes']?.includes('internal-error')) return serviceUnavailable();
    if (!result.success) return fail();
    if (testing && result.metadata?.result_with_testing_key === true) return null;
    return result.hostname === new URL(request.url).hostname && result.action === action ? null : fail();
  } catch (_) {
    return serviceUnavailable();
  }
}

async function sessionKey(env) {
  const secret = env.HISTORY_SESSION_SECRET || env.TURNSTILE_SECRET_KEY;
  if (!secret) return null;
  return crypto.subtle.importKey('raw', utf8.encode('hyb-history-session:' + secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function getSession(request, env, now) {
  const key = await sessionKey(env);
  const cookie = (request.headers.get('cookie') || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(COOKIE_NAME + '='));
  const match = cookie?.slice(COOKIE_NAME.length + 1)
    .match(/^([a-f0-9-]{36})\.(\d{13})\.(0|\d{13})\.([a-f0-9]{64})$/);
  if (key && match) {
    const [, id, expiresAt, verifiedUntil, signature] = match;
    const bytes = Uint8Array.from(signature.match(/../g), pair => Number.parseInt(pair, 16));
    if (Number(expiresAt) > now && await crypto.subtle.verify('HMAC', key, bytes,
      utf8.encode(`${id}.${expiresAt}.${verifiedUntil}`))) {
      return { id, key, expiresAt: Number(expiresAt), verifiedUntil: Number(verifiedUntil), created: false };
    }
  }
  const id = key ? crypto.randomUUID() : await hash(networkKey(request) + '\n' + (request.headers.get('user-agent') || '').slice(0, 256));
  return { id, key, expiresAt: now + DAY_MS, verifiedUntil: 0, created: Boolean(key) };
}

async function sessionCookie(session, now) {
  const payload = `${session.id}.${session.expiresAt}.${session.verifiedUntil}`;
  const signature = hex(await crypto.subtle.sign('HMAC', session.key, utf8.encode(payload)));
  return `${COOKIE_NAME}=${payload}.${signature}; Path=/; Max-Age=${Math.ceil((session.expiresAt - now) / 1000)}; HttpOnly; Secure; SameSite=Lax`;
}

export async function verifyHistoryAccess(request, env) {
  const url = new URL(request.url);
  if (url.protocol !== 'https:' || request.headers.get('origin') !== url.origin) {
    return json({ ok: false, error: 'history_origin_invalid' }, 403);
  }
  let body;
  try { body = await request.json(); } catch (_) {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }
  const now = Date.now();
  const session = await getSession(request, env, now);
  if (!session.key || session.created) return json({ ok: false, error: 'history_session_required' }, 403);
  const failure = await verifyTurnstile(request, env, body?.turnstileToken, 'history_access');
  if (failure) return failure;
  session.verifiedUntil = now + HISTORY_PROOF_MS;
  session.expiresAt = Math.max(session.expiresAt, session.verifiedUntil);
  return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(session, now) });
}

export function historyCacheKey(url, stale = false) {
  const key = new URL(url);
  key.searchParams.set('_hyb_history', stale ? 'v2-stale' : 'v2');
  return new Request(key);
}

export async function withPublicPriceReadBudget(env, cost, load) {
  const permit = await guardRequest(env, 'reserve-price-read', { cost }).catch(() => null);
  if (!permit?.allowed || !permit.reservation) return undefined;

  let rowsRead;
  try {
    return await load(rows => {
      if (Number.isSafeInteger(rows) && rows >= 0) rowsRead = rows;
    });
  } catch (_) {
    return undefined;
  } finally {
    if (rowsRead != null) {
      await guardRequest(env, 'settle', { id: permit.reservation, rows: rowsRead }).catch(() => {});
    }
  }
}

function forBrowser(response, cookie, stale = false) {
  const headers = new Headers(response.headers);
  const cachedAt = headers.get('x-hyb-history-stored-at');
  headers.delete('x-hyb-history-stored-at');
  if (stale && cachedAt) headers.set('x-hyb-history-cached-at', cachedAt);
  headers.set('cache-control', 'no-store');
  if (cookie) headers.set('set-cookie', cookie);
  return new Response(response.body, { status: response.status, headers });
}

export async function withHistoryRead(request, env, { url, cost, lifetime, load, ctx }) {
  const now = Date.now();
  const session = await getSession(request, env, now);
  const cookie = session.created ? await sessionCookie(session, now) : '';
  const finish = (response, stale) => forBrowser(response, cookie, stale);
  if (!await verifyLimit(env.HISTORY_SESSION_LIMIT, session.id)
      || !await verifyLimit(env.HISTORY_NETWORK_LIMIT, networkKey(request))) return finish(limited());

  const cache = globalThis.caches?.default;
  const key = historyCacheKey(url);
  const staleKey = historyCacheKey(url, true);
  const fresh = await cache?.match(key).catch(() => null);
  if (fresh) return finish(fresh);
  const stale = () => cache?.match(staleKey).catch(() => null);
  const mode = env.HISTORY_RISK_MODE === 'enforce' ? 'enforce' : 'observe';
  try {
    const permit = await guardRequest(env, 'admit', {
      session: session.id, query: await hash(key.url), cost, mode, verified: session.verifiedUntil > now
    });
    if (permit && !permit.allowed) {
      const previous = await stale();
      if (previous) return finish(previous, true);
      if (permit.reason === 'verification') {
        const siteKey = turnstileSiteKey(request, env);
        return finish(siteKey
          ? json({ ok: false, error: 'history_verification_required', siteKey }, 403)
          : unavailable());
      }
      return finish(unavailable());
    }
    let actualRows;
    const response = await load(rows => {
      if (Number.isSafeInteger(rows) && rows >= 0) actualRows = rows;
    });
    const updates = [];
    if (permit?.reservation && actualRows != null) {
      updates.push(guardRequest(env, 'settle', { id: permit.reservation, rows: actualRows }));
    }
    if (cache && response.ok) {
      const headers = new Headers(response.headers);
      headers.set('cache-control', `public, max-age=${lifetime}`);
      headers.set('x-hyb-history-stored-at', String(now));
      const freshCopy = new Response(response.clone().body, { headers });
      headers.set('cache-control', `public, max-age=${STALE_SECONDS}`);
      const staleCopy = new Response(response.clone().body, { headers });
      updates.push(cache.put(key, freshCopy), cache.put(staleKey, staleCopy));
    }
    const completed = Promise.allSettled(updates);
    if (ctx) ctx.waitUntil(completed);
    else await completed;
    return finish(response);
  } catch (_) {
    const previous = await stale();
    return finish(previous || unavailable(), Boolean(previous));
  }
}

export class HistoryAccessGuard {
  constructor(state, env) {
    this.storage = state.storage;
    this.sql = state.storage.sql;
    this.budget = Number.isSafeInteger(Number(env.HISTORY_DAILY_READ_BUDGET)) && Number(env.HISTORY_DAILY_READ_BUDGET) > 0
      ? Number(env.HISTORY_DAILY_READ_BUDGET) : DEFAULT_READ_BUDGET;
    this.riskThreshold = Number.isSafeInteger(Number(env.HISTORY_RISK_THRESHOLD)) && Number(env.HISTORY_RISK_THRESHOLD) > 0
      ? Number(env.HISTORY_RISK_THRESHOLD) : DEFAULT_RISK_THRESHOLD;
    this.sql.exec('CREATE TABLE IF NOT EXISTS history_budget (day INTEGER PRIMARY KEY, spent INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS history_reservations (id TEXT PRIMARY KEY, day INTEGER NOT NULL, cost INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS history_reservations_day ON history_reservations (day)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS cold_history (session TEXT, query TEXT, expires INTEGER NOT NULL, PRIMARY KEY (session, query))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS cold_history_expiry ON cold_history (expires)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS used_turnstile (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS used_turnstile_expiry ON used_turnstile (expires)');
  }

  async fetch(request) {
    const body = await request.json().catch(() => null);
    const path = new URL(request.url).pathname;
    if (!body || request.method !== 'POST') return json({ ok: false }, 400);
    const now = Date.now();
    if (path === '/claim-token' && /^[a-f0-9]{64}$/.test(body.digest || '')) {
      return json(this.storage.transactionSync(() => {
        this.sql.exec('DELETE FROM used_turnstile WHERE expires <= ?', now);
        const insert = this.sql.exec('INSERT OR IGNORE INTO used_turnstile VALUES (?, ?)', body.digest, now + 5 * MINUTE_MS);
        return { claimed: insert.rowsWritten > 0 };
      }));
    }
    if (path === '/settle' && /^[a-f0-9-]{36}$/.test(body.id || '') && Number.isSafeInteger(body.rows) && body.rows >= 0) {
      this.storage.transactionSync(() => {
        const entry = this.sql.exec('SELECT day, cost FROM history_reservations WHERE id = ?', body.id).toArray()[0];
        if (!entry) return;
        this.sql.exec('UPDATE history_budget SET spent = spent + ? WHERE day = ?', body.rows - entry.cost, entry.day);
        this.sql.exec('DELETE FROM history_reservations WHERE id = ?', body.id);
      });
      return json({ ok: true });
    }
    const priceRead = path === '/reserve-price-read';
    if (!Number.isSafeInteger(body.cost) || body.cost < 1 || body.cost > 10_000) {
      return json({ ok: false }, 400);
    }
    if (!priceRead && (path !== '/admit' || typeof body.session !== 'string' || body.session.length > 64
        || !/^[a-f0-9]{64}$/.test(body.query || ''))) return json({ ok: false }, 400);

    const result = this.storage.transactionSync(() => {
      const day = Math.floor(now / DAY_MS);
      this.sql.exec('DELETE FROM history_budget WHERE day < ?', day);
      this.sql.exec('DELETE FROM history_reservations WHERE day < ?', day);
      const current = this.sql.exec('SELECT spent FROM history_budget WHERE day = ?', day).toArray()[0]?.spent || 0;
      if (current + body.cost > this.budget) return { allowed: false, reason: 'budget' };
      if (!priceRead) {
        this.sql.exec('DELETE FROM cold_history WHERE expires <= ?', now);
        const insert = this.sql.exec('INSERT OR IGNORE INTO cold_history VALUES (?, ?, ?)', body.session, body.query, now + MINUTE_MS);
        const count = this.sql.exec('SELECT COUNT(*) AS hits FROM cold_history WHERE session = ?', body.session).one().hits;
        if (count > this.riskThreshold && !body.verified) {
          if (body.mode === 'enforce') return { allowed: false, reason: 'verification' };
          if (count === this.riskThreshold + 1 && insert.rowsWritten) console.info('history_risk_observed', { distinctQueries: count });
        }
      }
      this.sql.exec('INSERT INTO history_budget VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET spent = excluded.spent', day, current + body.cost);
      const reservation = crypto.randomUUID();
      this.sql.exec('INSERT INTO history_reservations VALUES (?, ?, ?)', reservation, day, body.cost);
      return { allowed: true, reservation };
    });
    return json(result);
  }
}
