import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CropSyncGate, normalizeCropBundle } from '../worker/crop-sync.js';
import { normalizeSubmission } from '../worker/index.js';

const png = await readFile(new URL('../web/assets/crops/bok_choy.png', import.meta.url));
const otherPng = await readFile(new URL('../web/assets/crops/carrot.png', import.meta.url));

function crop(id) {
  return {
    id, name: '小白菜', description: '作物资料', image: `/farm/crops/${id}`,
    price: '438849', growthTime: 3600, harvestQuantity: 24, harvestValue: '89407',
    experienceValue: 5, isVipOnly: false, role: 'balanced', sortOrder: 102
  };
}

function bundle(now) {
  return {
    seeds: [crop('bok_choy'), crop('new_crop')],
    images: { bok_choy: png.toString('base64'), new_crop: png.toString('base64') },
    priceSnapshot: { capturedAt: now, sourceUpdatedAt: now - 1000, prices: { shop: { bok_choy: 2.5 } } }
  };
}

test('a full update requires complete, intact images and real quotes and versions image bytes', async () => {
  const now = Date.now();
  const input = bundle(now);
  const first = await normalizeCropBundle(input, now);
  const info = JSON.parse(first.catalogJson);
  assert.equal(info[0].growthTime, 3600);
  assert.equal(info[0].harvestQuantity, 24);
  assert.equal(info[0].experienceValue, 5);
  assert.equal(info[0].role, 'balanced');
  assert.deepEqual(first.priceSnapshot.prices.shop, { bok_choy: 2.5 });
  assert.deepEqual(first.ids, ['bok_choy', 'new_crop']);
  const hourly = normalizeSubmission({
    ...first.priceSnapshot, syncLeaseId: crypto.randomUUID(), prices: { shop: { bok_choy: 2.5, new_crop: 3 } }
  }, now, first.ids, '0.7.0');
  assert.deepEqual(hourly.prices, { bok_choy: 2.5, new_crop: 3 });
  input.seeds.reverse();
  assert.equal((await normalizeCropBundle(input, now)).version, first.version);
  input.images.bok_choy = otherPng.toString('base64');
  assert.notEqual((await normalizeCropBundle(input, now)).version, first.version);

  const corrupt = Buffer.from(png);
  corrupt[32] ^= 1;
  input.images.new_crop = corrupt.toString('base64');
  await assert.rejects(normalizeCropBundle(input, now), { code: 'invalid_image', cropId: 'new_crop' });
  delete input.images.new_crop;
  await assert.rejects(normalizeCropBundle(input, now), { code: 'invalid_catalog' });
  input.images.new_crop = png.toString('base64');
  input.priceSnapshot.prices.shop = {};
  await assert.rejects(normalizeCropBundle(input, now), { code: 'prices_unavailable' });
});

test('the initiator gets first claim and an incomplete upload immediately frees the job for a different device', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const values = new Map();
  const gate = new CropSyncGate({
    storage: {
      get: async (key) => values.get(key),
      put: async (key, value) => values.set(key, structuredClone(value))
    }
  }, {});
  const deviceId = crypto.randomUUID();
  const alternate = crypto.randomUUID();
  async function post(action, body) {
    return gate.fetch(new Request(`https://crop-sync/${action}`, { method: 'POST', body: JSON.stringify(body) }))
      .then(async (response) => ({ status: response.status, ...(await response.json()) }));
  }
  const start = await post('start', { deviceId });
  const jobId = start.job.id;
  assert.equal((await post('start', {})).job.id, jobId);
  assert.equal((await post('claim', { jobId, deviceId: alternate })).granted, false);
  const { leaseId } = await post('claim', { jobId, deviceId });
  assert.ok(leaseId);
  assert.equal((await post('claim', { jobId, deviceId: alternate })).granted, false);
  const progress = await post('progress', { jobId, leaseId, phase: 'images', completed: 1, total: 2 });
  assert.equal(progress.job.completed, 1);
  const rejected = await post('finish', { jobId, leaseId, seeds: [crop('new_crop')], images: {} });
  assert.equal(rejected.status, 422);
  assert.equal(rejected.job.state, 'waiting');
  assert.equal(rejected.job.error, 'invalid_catalog');
  assert.equal(rejected.job.leaseId, undefined);
  now += 2000;
  assert.equal((await post('claim', { jobId, deviceId })).granted, false);
  const takeover = await post('claim', { jobId, deviceId: alternate });
  assert.equal(takeover.granted, true);
  assert.notEqual(takeover.leaseId, leaseId);
  assert.equal((await post('finish', { jobId, leaseId, ...bundle(now) })).status, 409);
});
