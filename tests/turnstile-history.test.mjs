import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import worker from '../worker/index.js';
import { historyCacheKey, turnstileSiteKey, verifyTurnstile } from '../worker/history-access.js';

function accessGate(fetch) {
  return { idFromName: (id) => id, get: () => ({ fetch }) };
}

test('Siteverify tokens must match the hostname and use and are claimed only once', async (t) => {
  const origin = 'https://dashboard.test';
  const request = new Request(origin + '/api/admin/login');
  const spent = new Set();
  let checks = 0;
  const env = {
    TURNSTILE_SITE_KEY: 'test-public-value',
    TURNSTILE_SECRET_KEY: 'test-secret-value',
    HISTORY_ACCESS: accessGate(async (request) => {
      const { digest } = await request.json();
      const claimed = !spent.has(digest);
      spent.add(digest);
      return Response.json({ claimed });
    })
  };
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.match(url, /\/turnstile\/v0\/siteverify$/);
    checks++;
    const token = JSON.parse(options.body).response;
    return Response.json({
      success: true,
      hostname: token === 'bad-host' ? 'elsewhere.test' : 'dashboard.test',
      action: token === 'bad-action' ? 'history_access' : 'admin_login'
    });
  });
  assert.equal(await verifyTurnstile(request, env, 'valid', 'admin_login'), null);
  assert.equal((await verifyTurnstile(request, env, 'valid', 'admin_login')).status, 403);
  assert.equal((await verifyTurnstile(request, env, 'bad-host', 'admin_login')).status, 403);
  assert.equal((await verifyTurnstile(request, env, 'bad-action', 'admin_login')).status, 403);
  assert.equal(checks, 3);
  assert.equal(turnstileSiteKey(request, {
    TURNSTILE_SITE_KEY: '3x00000000000000000000FF',
    TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
    TURNSTILE_TEST_MODE: '1'
  }), '');
});

test('cached history stays readable when cold queries need verification or the budget is exhausted', async () => {
  const origin = 'https://history.test';
  const url = origin + '/api/price-history';
  const cursor = '1765000000000.20';
  const entries = new Map();
  const previous = globalThis.caches;
  globalThis.caches = { default: {
    async match(key) { return entries.get(key.url)?.clone(); },
    async put(key, value) { entries.set(key.url, value.clone()); }
  } };
  let deny = '';
  let reads = 0;
  let confirmed = false;
  const env = {
    TURNSTILE_SITE_KEY: 'test-public-value',
    TURNSTILE_SECRET_KEY: 'test-secret-value',
    HISTORY_RISK_MODE: 'enforce',
    HISTORY_ACCESS: accessGate(async request => {
      if (new URL(request.url).pathname === '/settle') {
        confirmed = true;
        return Response.json({ ok: true });
      }
      return Response.json(deny ? { allowed: false, reason: deny } : { allowed: true, reservation: 'sample-reservation' });
    }),
    PRICE_DB: { prepare() {
      reads++;
      return { all: async () => ({ results: [], meta: { rows_read: 5 } }) };
    } }
  };
  try {
    const first = await worker.fetch(new Request(url), env);
    const cookie = first.headers.get('set-cookie').split(';')[0];
    assert.equal(first.status, 200);
    assert.equal(confirmed, true);
    deny = 'verification';
    const hit = await worker.fetch(new Request(url + '?ignored=1', { headers: { cookie, 'cache-control': 'no-cache' } }), env);
    assert.equal(hit.status, 200);
    const cold = await worker.fetch(new Request(url + '?before=' + cursor, { headers: { cookie } }), env);
    assert.equal(cold.status, 403);
    assert.equal((await cold.json()).error, 'history_verification_required');
    assert.equal(reads, 1);
    entries.delete(historyCacheKey(url).url);
    deny = 'budget';
    const stale = await worker.fetch(new Request(url, { headers: { cookie } }), env);
    assert.equal(stale.status, 200);
    assert.ok(Number(stale.headers.get('x-hyb-history-cached-at')) > 0);
    const busy = await worker.fetch(new Request(url + '?before=' + cursor, { headers: { cookie } }), env);
    assert.equal(busy.status, 503);
    assert.equal(reads, 1);
  } finally {
    if (previous === undefined) delete globalThis.caches;
    else globalThis.caches = previous;
  }
});

test('the browser runs the managed widget only when requested and removes it after success', async () => {
  const script = await readFile(new URL('../web/turnstile.js', import.meta.url), 'utf8');
  const message = { textContent: '' };
  const container = { clientWidth: 360 };
  const host = {
    hidden: true,
    dataset: { verificationPrompt: '验证后加载更多历史' },
    querySelector: selector => selector === '[data-verification-message]' ? message : container
  };
  let options;
  let removed;
  const window = { setTimeout, clearTimeout, turnstile: {
    render(node, config) { assert.equal(node, container); options = config; return 'widget'; },
    execute() {
      options['before-interactive-callback']();
      assert.equal(message.textContent, host.dataset.verificationPrompt);
      options.callback('verified-token');
    },
    remove(id) { removed = id; }
  } };
  runInNewContext(script, { window, document: { documentElement: { dataset: { theme: 'light' } } }, DOMException });
  assert.equal(options, undefined);
  assert.equal(await window.HYBTurnstile.run(host, 'test-public-value', 'history_access', new AbortController().signal), 'verified-token');
  assert.equal(options.appearance, 'interaction-only');
  assert.equal(options.execution, 'execute');
  assert.equal(options.action, 'history_access');
  assert.equal(removed, 'widget');
  assert.equal(host.hidden, true);
});
