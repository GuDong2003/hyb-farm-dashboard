import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { normalizeSubmission } from '../worker/index.js';

const source = await readFile(new URL('../web/userscripts/hyb-farm-dashboard-capture.user.js', import.meta.url), 'utf8');

const SEED_IDS = [
  'carrot', 'tomato', 'bok_choy', 'cherry_radish', 'corn', 'lettuce', 'spinach',
  'pumpkin', 'cucumber', 'pea', 'onion', 'garlic', 'leek', 'blueberry', 'raspberry',
  'cherry', 'strawberry', 'peanut', 'edamame',
  'watermelon', 'mango', 'potato', 'eggplant', 'chili', 'sunflower',
  'honey_peach', 'golden_wheat', 'emerald_cabbage', 'agate_bean',
  'platinum_taro', 'dragon_fruit', 'starfruit', 'durian', 'golden_apple',
  'amber_pear', 'frost_plum', 'blue_rose', 'crystal_grape', 'stardust_berry',
  'rainbow_pineapple', 'moonflower', 'aurora_melon', 'sunfire_lotus',
  'weekly_lotus'
];

function currentPriceResponse() {
  return {
    success: true,
    data: SEED_IDS.map((seedId, index) => ({ seedId, recyclePrice: String((index + 1) * 500000) })),
    exchangeRecomputedAt: 1789224300000,
    exchangeCacheHit: true
  };
}

async function runDashboardBridge(fetchImpl, { kind = 'PRICE', request = {}, gmRequest } = {}) {
  const listeners = new Map();
  const messages = [];
  let resolveResponse;
  const responsePromise = new Promise((resolve) => { resolveResponse = resolve; });
  const window = {
    addEventListener(type, listener) {
      const group = listeners.get(type) || [];
      group.push(listener);
      listeners.set(type, group);
    },
    removeEventListener(type, listener) {
      listeners.set(type, (listeners.get(type) || []).filter((item) => item !== listener));
    },
    postMessage(message) {
      messages.push(message);
      if (message && message.type === `HYB_FARM_DASHBOARD_${kind}_RESPONSE`) resolveResponse(message);
    },
    setTimeout,
    clearTimeout
  };
  const context = {
    window,
    document: { readyState: 'complete' },
    location: { origin: 'https://hyb.gudong226.com' },
    fetch: fetchImpl,
    GM_xmlhttpRequest: gmRequest,
    Response,
    Request,
    URL,
    AbortController,
    TextEncoder,
    console,
    setTimeout,
    clearTimeout,
    alert() {},
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    unescape,
    encodeURIComponent
  };
  vm.runInNewContext(source.replace('const SCRIPT_DISABLED = true;', 'const SCRIPT_DISABLED = false;'), context);
  for (const listener of listeners.get('message') || []) {
    listener({
      origin: 'https://hyb.gudong226.com',
      data: {
        type: `HYB_FARM_DASHBOARD_${kind}_REQUEST`,
        requestId: 'request-1',
        observedCapturedAt: 1789220700000,
        ...request
      }
    });
  }
  return { response: await responsePromise, messages };
}

test('one granted refresh captures all 44 current prices and the Worker accepts them', async () => {
  const calls = [];
  const leaseId = '00000000-0000-4000-8000-000000000001';
  const result = await runDashboardBridge(async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET' });
    if (String(url).endsWith('/api/price-sync-gate')) {
      return Response.json({ ok: true, granted: true, leaseId, leaseExpiresAt: Date.now() + 180000 });
    }
    if (String(url) === 'https://cdk.hybgzs.com/api/farm/recycle/prices') {
      return Response.json(currentPriceResponse());
    }
    throw new Error(`unexpected request: ${url}`);
  });

  assert.deepEqual(calls, [
    { url: 'https://hyb.gudong226.com/api/price-sync-gate', method: 'POST' },
    { url: 'https://cdk.hybgzs.com/api/farm/recycle/prices', method: 'GET' }
  ]);
  assert.equal(result.response.ok, true);
  const { snapshot } = result.response;
  assert.equal(result.response.scriptVersion, '0.7.0');
  assert.equal(snapshot.scriptVersion, '0.7.0');
  assert.equal(snapshot.syncLeaseId, leaseId);
  assert.equal(snapshot.sourceUpdatedAt, 1789224300000);
  assert.equal(snapshot.matched, 44);
  assert.equal(snapshot.totalSeeds, 44);
  assert.deepEqual(Object.keys(snapshot.prices.shop), SEED_IDS);
  assert.equal(snapshot.prices.shop.carrot, 1);
  assert.equal('farmProfile' in snapshot, false);
  assert.equal('priceTrends' in snapshot, false);
  assert.equal('priceChangeRates' in snapshot, false);

  const submission = normalizeSubmission({ snapshot }, snapshot.capturedAt);
  assert.equal(submission.ok, true);
  assert.equal(submission.matchedCount, 44);
  assert.equal(submission.totalCount, 44);
  assert.deepEqual(submission.prices, { ...snapshot.prices.shop });
});

test('a denied shared interval never contacts CDK', async () => {
  const calls = [];
  const nextAllowedAt = Date.now() + 30 * 60 * 1000;
  const result = await runDashboardBridge(async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET' });
    return Response.json({
      ok: true,
      granted: false,
      reason: 'fresh_snapshot',
      nextAllowedAt,
      capturedAt: 1789220700000
    });
  });

  assert.deepEqual(calls, [
    { url: 'https://hyb.gudong226.com/api/price-sync-gate', method: 'POST' }
  ]);
  assert.equal(result.response.ok, true);
  assert.equal(result.response.skipped, true);
  assert.equal(result.response.reason, 'fresh_snapshot');
  assert.equal(result.response.nextAllowedAt, nextAllowedAt);
  assert.equal('snapshot' in result.response, false);
});

test('a current-price failure releases the shared lease without making fallback requests', async () => {
  const calls = [];
  const leaseId = '00000000-0000-4000-8000-000000000001';
  const result = await runDashboardBridge(async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET', body: options.body || '' });
    if (String(url).endsWith('/api/price-sync-gate')) {
      const body = JSON.parse(options.body);
      if (body.action === 'acquire') {
        return Response.json({ ok: true, granted: true, leaseId, leaseExpiresAt: Date.now() + 180000 });
      }
      assert.equal(body.action, 'release');
      assert.equal(body.leaseId, leaseId);
      return Response.json({ ok: true, released: true, nextAllowedAt: Date.now() + 60000 });
    }
    return new Response('{}', { status: 500 });
  });

  assert.equal(calls.length, 3);
  assert.equal(calls[1].url, 'https://cdk.hybgzs.com/api/farm/recycle/prices');
  assert.equal(calls[2].url, 'https://hyb.gudong226.com/api/price-sync-gate');
  assert.equal(result.response.ok, false);
});

test('a full update reads every catalog page, downloads mature images, and uploads only public fields', { timeout: 5000 }, async () => {
  const png = await readFile(new URL('../web/assets/crops/bok_choy.png', import.meta.url));
  const sourceUpdatedAt = Date.now() - 1000;
  const seedIds = ['bok_choy', 'new_crop'];
  const stages = [];
  const sourcePaths = [];
  let submitted;
  const { response } = await runDashboardBridge(async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/crop-sync');
    const body = JSON.parse(options.body);
    if (body.action === 'claim') return Response.json({ ok: true, granted: true, leaseId: 'lease' });
    assert.equal(body.leaseId, 'lease');
    if (body.action === 'progress') {
      stages.push(body.phase);
      return Response.json({ ok: true });
    }
    assert.equal(body.action, 'finish');
    submitted = body;
    return Response.json({ ok: true, job: { state: 'succeeded' } });
  }, {
    kind: 'CROP_SYNC',
    request: { jobId: 'job', deviceId: 'device' },
    gmRequest(options) {
      const url = new URL(options.url);
      sourcePaths.push(url.pathname + url.search);
      const page = Number(url.searchParams.get('page'));
      let response;
      if (url.pathname === '/api/farm/codex/seeds') {
        response = {
          success: true,
          data: { seeds: [{
            id: seedIds[page - 1], name: '新作物', image: `/farm/crops/${seedIds[page - 1]}_s1.png`,
            growthTime: 7200, harvestQuantity: 24, experienceValue: 6, role: 'exp', accountId: 'private'
          }], pagination: { page, total: 2, totalPages: 2 } }
        };
      } else if (url.pathname === '/api/farm/recycle/prices') {
        response = { data: [{ seedId: 'new_crop', unitPrice: '750000' }], exchangeRecomputedAt: sourceUpdatedAt };
      } else {
        assert.equal(options.responseType, 'arraybuffer');
        response = png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength);
      }
      queueMicrotask(() => options.onload({ status: 200, response }));
      return { abort() {} };
    }
  });
  assert.equal(response.job.state, 'succeeded');
  assert.deepEqual(sourcePaths, [
    '/api/farm/codex/seeds?page=1', '/api/farm/codex/seeds?page=2', '/api/farm/recycle/prices',
    '/farm/crops/bok_choy_s4.png', '/farm/crops/new_crop_s4.png'
  ]);
  assert.deepEqual(stages, ['catalog', 'catalog', 'prices', 'images', 'images', 'publishing']);
  assert.deepEqual(submitted.seeds.map(seed => seed.id), seedIds);
  assert.ok(submitted.seeds.every(seed => !Object.hasOwn(seed, 'accountId')));
  assert.equal(submitted.images.new_crop, png.toString('base64'));
  assert.equal(submitted.priceSnapshot.sourceUpdatedAt, sourceUpdatedAt);
  assert.deepEqual(submitted.priceSnapshot.prices.shop, { new_crop: 1.5 });
});
