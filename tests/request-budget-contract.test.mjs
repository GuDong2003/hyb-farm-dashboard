import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../worker/index.js';

const [app, workerSource] = await Promise.all([
  readFile(new URL('../web/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/index.js', import.meta.url), 'utf8')
]);

const initSource = app.match(/async function init\(\)[\s\S]*?(?=\n  init\(\))/)?.[0] || '';

test('dashboard defers cloud history reads until history features are opened', () => {
  assert.match(initSource, /await loadCloudDefaultPrices\(false\)/);
  assert.doesNotMatch(initSource, /loadHistoryAlerts\(false\)/);
  assert.match(app, /const historyPromise = loadHistoryAlerts\(false\)/);
  assert.match(app, /cache: force \? 'reload' : 'default'/);
  assert.match(app, /fetch\(CLOUD_DEFAULT_ENDPOINT, \{[\s\S]*?cache: force \? 'no-cache' : 'default'/);
});

test('public cloud reads use edge caching and accepted uploads invalidate cached responses', () => {
  assert.match(workerSource, /caches\.default/);
  assert.match(workerSource, /cache\.match\(/);
  assert.match(workerSource, /cache\.put\(/);
  assert.match(workerSource, /cache\.delete\(/);
  assert.match(workerSource, /PUBLIC_DEFAULT_CACHE_CONTROL[\s\S]*s-maxage=600/);
  assert.match(workerSource, /PUBLIC_HISTORY_CACHE_CONTROL[\s\S]*s-maxage=3600/);
  assert.match(workerSource, /await purgePriceResponseCaches\(request, Object\.keys\(normalized\.prices\)\)/);
});

function createMemoryCache() {
  const entries = new Map();
  return {
    entries,
    async match(request) {
      const response = entries.get(new URL(request.url).href);
      return response ? response.clone() : undefined;
    },
    async put(request, response) {
      entries.set(new URL(request.url).href, response.clone());
    },
    async delete(request) {
      return entries.delete(new URL(request.url).href);
    }
  };
}

async function withMemoryCache(cache, callback) {
  const previousCaches = globalThis.caches;
  globalThis.caches = { default: cache };
  try {
    return await callback();
  } finally {
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
  }
}

test('refresh reads the latest published price while public price and history cache keys stay canonical', async () => {
  const cache = createMemoryCache();
  await withMemoryCache(cache, async () => {
    let defaultReads = 0;
    let publishedPrice = 10;
    let kvReads = 0;
    const defaultEnv = {
      LATEST_KV: {
        async get(key) {
          assert.equal(key, 'latest-snapshot-v1');
          kvReads += 1;
          return {
            capturedAt: Date.now(), historySnapshotCount: 1,
            prices: { shop: { carrot: publishedPrice } }
          };
        }
      },
      PRICE_DB: {
        prepare() {
          defaultReads += 1;
          throw new Error('a published price can be refreshed without D1');
        }
      }
    };
    const defaultUrl = 'https://cache.test/api/default-prices';
    const first = await worker.fetch(new Request(defaultUrl), defaultEnv);
    assert.equal((await first.json()).snapshot.prices.shop.carrot, 10);
    publishedPrice = 12;
    const cached = await worker.fetch(new Request(defaultUrl + '?unused=1'), defaultEnv);
    assert.equal((await cached.json()).snapshot.prices.shop.carrot, 10);
    assert.equal(kvReads, 1);
    assert.match(cache.entries.get(defaultUrl).headers.get('cache-control'), /s-maxage=600/);

    const refreshed = await worker.fetch(new Request(defaultUrl, { headers: { 'cache-control': 'no-cache' } }), defaultEnv);
    assert.equal((await refreshed.json()).snapshot.prices.shop.carrot, 12);
    assert.equal(kvReads, 2);
    assert.equal(defaultReads, 0);

    let historyReads = 0;
    const historyEnv = {
      PRICE_DB: {
        prepare() {
          historyReads += 1;
          return { all: async () => ({ results: [] }) };
        }
      }
    };
    const historyUrl = 'https://cache.test/api/price-history';
    await worker.fetch(new Request(historyUrl), historyEnv);
    await worker.fetch(new Request(historyUrl + '?threshold=20&unused=1', {
      headers: { 'cache-control': 'no-cache' }
    }), historyEnv);
    assert.equal(historyReads, 1, 'cached history response avoids a second D1 read');
    assert.equal(cache.entries.get(historyUrl + '?_hyb_history=v2').headers.get('cache-control'), 'public, max-age=600');
  });
});
