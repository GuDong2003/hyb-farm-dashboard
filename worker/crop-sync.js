export const CROP_SYNC_SCRIPT_VERSION = '0.7.0';
export const CROP_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const JOB_KEY = 'crop-sync-job';
const JOB_MS = 20 * 60 * 1000;
const LEASE_MS = 90 * 1000;
const DEVICE_RETRY_MS = 60 * 1000;
const MAX_CROPS = 160;
const MAX_IMAGE_BYTES = 64 * 1024;
const MAX_BUNDLE_BYTES = 1_500_000;
const PHASES = ['catalog', 'prices', 'images', 'publishing'];
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PNG_HEADER = '\x89PNG\r\n\x1a\n';
const IMAGE_VERSION = /^[a-f0-9]{64}$/;
const CRC32 = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc;
});
const CLIENT_ERRORS = new Set([
  'cdk_login_required', 'cdk_waiting', 'catalog_incomplete', 'image_unavailable',
  'prices_unavailable', 'connection_lost'
]);

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

function reject(code, cropId = '') {
  throw Object.assign(new Error(code), { code, cropId });
}

function integer(value, min, max, code) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) reject(code);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) reject(code);
  return number;
}

function text(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function normalizeCrop(row) {
  if (!row || !CROP_ID_PATTERN.test(row.id) || typeof row.id !== 'string') reject('invalid_catalog');
  const name = text(row.name, 64).trim();
  if (!name || typeof row.isVipOnly !== 'boolean') reject('invalid_catalog', row.id);
  return {
    id: row.id,
    name,
    description: text(row.description, 2000),
    image: text(row.image, 160),
    price: String(integer(row.price, 0, Number.MAX_SAFE_INTEGER, 'invalid_catalog')),
    growthTime: integer(row.growthTime, 1, 365 * 86400, 'invalid_catalog'),
    harvestQuantity: integer(row.harvestQuantity, 1, 1_000_000, 'invalid_catalog'),
    harvestValue: String(integer(row.harvestValue, 0, Number.MAX_SAFE_INTEGER, 'invalid_catalog')),
    experienceValue: integer(row.experienceValue, 0, 1_000_000, 'invalid_catalog'),
    weight: Number.isFinite(row.weight) && row.weight >= 0 ? row.weight : null,
    isVipOnly: row.isVipOnly,
    role: /^[a-z_]{1,24}$/.test(row.role || '') ? row.role : '',
    sortOrder: integer(row.sortOrder, 0, 1_000_000, 'invalid_catalog')
  };
}

function validatePng(value, id) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    reject('invalid_image', id);
  }
  let bytes;
  try {
    bytes = atob(value);
  } catch (_) {
    reject('invalid_image', id);
  }
  if (bytes.length < 57 || bytes.length > MAX_IMAGE_BYTES || !bytes.startsWith(PNG_HEADER) || btoa(bytes) !== value) {
    reject('invalid_image', id);
  }
  const uint32 = (offset) => bytes.charCodeAt(offset) * 16777216 + bytes.charCodeAt(offset + 1) * 65536
    + bytes.charCodeAt(offset + 2) * 256 + bytes.charCodeAt(offset + 3);
  const width = uint32(16);
  const height = uint32(20);
  if (uint32(8) !== 13 || bytes.slice(12, 16) !== 'IHDR' || width < 1 || width > 512 || height < 1 || height > 512) {
    reject('invalid_image', id);
  }
  let hasPixels = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const size = uint32(offset);
    const end = offset + 8 + size;
    const type = bytes.slice(offset + 4, offset + 8);
    if (end + 4 > bytes.length) break;
    let crc = 0xffffffff;
    for (let i = offset + 4; i < end; i += 1) crc = (crc >>> 8) ^ CRC32[(crc ^ bytes.charCodeAt(i)) & 255];
    if (((crc ^ 0xffffffff) >>> 0) !== uint32(end)) break;
    hasPixels ||= type === 'IDAT' && size > 0;
    if (type === 'IEND' && size === 0 && end + 4 === bytes.length && hasPixels) return value;
    offset = end + 4;
  }
  reject('invalid_image', id);
}

export async function normalizeCropBundle(body, now) {
  const seeds = body?.seeds;
  const assets = body?.images;
  if (!Array.isArray(seeds) || !seeds.length || seeds.length > MAX_CROPS || !assets || typeof assets !== 'object'
      || Array.isArray(assets) || Object.keys(assets).length !== seeds.length) reject('invalid_catalog');
  const crops = seeds.map(normalizeCrop).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const ids = crops.map(crop => crop.id);
  if (new Set(ids).size !== ids.length) reject('invalid_catalog');
  const images = Object.fromEntries(ids.map(id => [id, validatePng(assets[id], id)]));
  const catalogJson = JSON.stringify(crops);
  const imagesJson = JSON.stringify(images);
  const encoded = new TextEncoder().encode(catalogJson + imagesJson);
  if (encoded.byteLength > MAX_BUNDLE_BYTES) reject('catalog_too_large');
  const hash = await crypto.subtle.digest('SHA-256', encoded);
  const version = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');

  const data = body.priceSnapshot;
  if (!data?.prices || typeof data.prices.shop !== 'object' || !data.prices.shop || Array.isArray(data.prices.shop)) {
    reject('prices_unavailable');
  }
  const capturedAt = integer(data.capturedAt, now - JOB_MS, now + 60_000, 'prices_unavailable');
  const sourceUpdatedAt = integer(data.sourceUpdatedAt, 1, capturedAt + 60_000, 'prices_unavailable');
  const prices = {};
  for (const [id, value] of Object.entries(data.prices.shop)) {
    if (!CROP_ID_PATTERN.test(id) || !Object.hasOwn(images, id) || typeof value !== 'number'
        || !Number.isFinite(value) || value < 0 || value > 1_000_000) reject('invalid_price', id);
    prices[id] = Number(value.toFixed(5));
  }
  const matched = Object.keys(prices).length;
  if (!matched) reject('prices_unavailable');
  const priceSnapshot = {
    version: 1, source: 'cloud-default', scriptVersion: CROP_SYNC_SCRIPT_VERSION,
    capturedAt, sourceUpdatedAt, defaultUpdatedAt: now, prices: { shop: prices },
    matched, totalSeeds: ids.length
  };
  return { version, ids, catalogJson, imagesJson, priceSnapshot };
}

export async function readCropCatalog(env) {
  if (!env.CROP_SYNC_GATE || !env.PRICE_DB) return null;
  const row = await env.PRICE_DB.prepare(`
    SELECT current.job_id, current.version, current.completed_at, current.summary_json,
      current.price_snapshot_json, versions.catalog_json
    FROM crop_sync_current AS current
    JOIN crop_catalog_versions AS versions ON versions.version = current.version
    WHERE current.id = 1
  `).first();
  if (!row) return null;
  return {
    jobId: row.job_id, version: row.version, completedAt: Number(row.completed_at),
    summary: JSON.parse(row.summary_json), priceSnapshot: JSON.parse(row.price_snapshot_json),
    crops: JSON.parse(row.catalog_json)
  };
}

export async function isPublishedCropId(env, id) {
  if (!env.CROP_SYNC_GATE || !env.PRICE_DB || !CROP_ID_PATTERN.test(id)) return false;
  return Boolean(await env.PRICE_DB.prepare('SELECT id FROM crop_catalog_seed_ids WHERE id = ?').bind(id).first());
}

export async function readCropImage(env, version, id) {
  if (!env.CROP_SYNC_GATE || !env.PRICE_DB || !IMAGE_VERSION.test(version) || !CROP_ID_PATTERN.test(id)) {
    return reply({ ok: false, error: 'not_found' }, 404);
  }
  const row = await env.PRICE_DB.prepare('SELECT base64_png FROM crop_catalog_images WHERE version = ? AND crop_id = ?')
    .bind(version, id).first();
  if (!row?.base64_png) return reply({ ok: false, error: 'not_found' }, 404);
  const bytes = Uint8Array.from(atob(row.base64_png), character => character.charCodeAt(0));
  return new Response(bytes, { headers: {
    'content-type': 'image/png',
    'x-content-type-options': 'nosniff',
    'cache-control': 'public, max-age=31536000, immutable'
  } });
}

async function publishCropBundle(env, job, candidate, now) {
  const db = env.PRICE_DB;
  const previous = await readCropCatalog(env);
  if (previous?.jobId === job.id) return { summary: previous.summary, priceSubmission: null };
  const { version, ids, catalogJson, imagesJson, priceSnapshot } = candidate;
  const { capturedAt, sourceUpdatedAt, matched } = priceSnapshot;
  const prices = priceSnapshot.prices.shop;
  const signature = Object.keys(prices).sort().map(id => `${id}:${prices[id].toFixed(5)}`).join('|');
  const source = `crop-sync:${job.id}`;
  const summary = {
    version, crops: ids.length, images: ids.length, quotes: matched,
    changed: previous?.version !== version, completedAt: now
  };
  const apply = [
    db.prepare('INSERT OR IGNORE INTO crop_catalog_versions VALUES (?, ?)').bind(version, catalogJson),
    db.prepare('INSERT OR IGNORE INTO crop_catalog_images SELECT ?, key, value FROM json_each(?)').bind(version, imagesJson),
    db.prepare('INSERT OR IGNORE INTO crop_catalog_seed_ids SELECT value FROM json_each(?)').bind(JSON.stringify(ids)),
    db.prepare(`
      INSERT INTO price_submissions (
        submitted_at, captured_at, captured_bucket, source, matched_count, total_count,
        price_signature, prices_json, submitter_hash, accepted, accepted_at
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'crop-sync', 1, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM default_prices WHERE id = 1 AND (
          captured_at >= ? OR source_updated_at > ?
          OR (COALESCE(source_updated_at, captured_at) = ? AND price_signature = ?)
        )
      )
    `).bind(now, capturedAt, Math.floor(capturedAt / 3_600_000), source, matched, ids.length,
      signature, JSON.stringify(prices), now, capturedAt, sourceUpdatedAt, sourceUpdatedAt, signature),
    db.prepare(`
      INSERT INTO default_prices (
        id, updated_at, captured_at, submission_id, matched_count, total_count,
        price_signature, prices_json, source_updated_at
      )
      SELECT 1, ?, captured_at, id, matched_count, total_count, price_signature, prices_json, ?
      FROM price_submissions WHERE source = ? AND submitter_hash = 'crop-sync' AND accepted = 1
      ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, captured_at = excluded.captured_at,
        submission_id = excluded.submission_id, matched_count = excluded.matched_count,
        total_count = excluded.total_count, price_signature = excluded.price_signature,
        prices_json = excluded.prices_json, source_updated_at = excluded.source_updated_at,
        price_change_rates_json = '{}', price_trends_json = '{}'
    `).bind(now, sourceUpdatedAt, source),
    db.prepare(`
      INSERT INTO crop_sync_current (id, job_id, version, completed_at, summary_json, price_snapshot_json)
      SELECT 1, ?, ?, ?, ?, CASE WHEN EXISTS (
        SELECT 1 FROM price_submissions WHERE source = ? AND submitter_hash = 'crop-sync' AND accepted = 1
      ) THEN ? ELSE 'null' END
      ON CONFLICT(id) DO UPDATE SET job_id = excluded.job_id, version = excluded.version,
        completed_at = excluded.completed_at, summary_json = excluded.summary_json,
        price_snapshot_json = excluded.price_snapshot_json
    `).bind(job.id, version, now, JSON.stringify(summary), source, JSON.stringify(priceSnapshot))
  ];
  const results = await db.batch(apply);
  const archived = results[3]?.meta;
  const priceSubmission = archived?.changes ? { ...priceSnapshot, submissionId: Number(archived.last_row_id) } : null;
  return { summary, priceSubmission };
}

function publicJob(job) {
  if (!job) return { state: 'idle', last: null };
  const { id, state, phase, completed, total, error, cropId, last, retryAt } = job;
  return { id, state, phase, completed, total, error, cropId, last, retryAt };
}

export class CropSyncGate {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
    this.operation = Promise.resolve();
  }

  fetch(request) {
    const operation = this.operation.then(() => this.handle(request));
    this.operation = operation.catch(() => {});
    return operation;
  }

  async save(job) {
    await this.storage.put(JOB_KEY, job);
    return job;
  }

  async current(now) {
    const job = await this.storage.get(JOB_KEY);
    if (!job || job.state === 'succeeded' || job.state === 'failed') return job;
    if (job.state === 'running' && now >= job.leaseExpiresAt) {
      const published = await readCropCatalog(this.env);
      if (published?.jobId === job.id) return this.save({ ...job, state: 'succeeded', last: published.summary });
      return this.retry(job, now, 'connection_lost', '');
    }
    if (now >= job.expiresAt) return this.save({ ...job, state: 'failed', error: job.error || 'no_device' });
    return job;
  }

  retry(job, now, error, cropId) {
    const failedDevices = { ...(job.failedDevices || {}), [job.deviceId]: now + DEVICE_RETRY_MS };
    return this.save({
      ...job, state: now < job.expiresAt ? 'waiting' : 'failed', leaseId: null, deviceId: null,
      failedDevices: Object.fromEntries(Object.entries(failedDevices).filter(([, deadline]) => deadline > now)),
      preferredUntil: 0, retryAt: now + 1500, error, cropId
    });
  }

  async handle(request) {
    const path = new URL(request.url).pathname;
    const now = Date.now();
    const job = await this.current(now);
    if (path === '/status' && request.method === 'GET') return reply({ ok: true, job: publicJob(job) });
    if (request.method !== 'POST') return reply({ ok: false, error: 'not_found' }, 404);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return reply({ ok: false, error: 'invalid_json' }, 400);

    if (path === '/start') {
      if (job?.state === 'waiting' || job?.state === 'running') return reply({ ok: true, job: publicJob(job) });
      const preferredDevice = UUID.test(body.deviceId || '') ? body.deviceId : '';
      const next = await this.save({
        id: crypto.randomUUID(), state: 'waiting', expiresAt: now + JOB_MS, phase: 'catalog',
        preferredDevice, preferredUntil: preferredDevice ? now + 6000 : 0, last: job?.last || null
      });
      return reply({ ok: true, job: publicJob(next) });
    }

    if (path === '/claim') {
      const deviceId = body.deviceId;
      if (!job || job.id !== body.jobId || job.state !== 'waiting' || !UUID.test(deviceId || '')
          || (job.retryAt || 0) > now || (job.failedDevices?.[deviceId] || 0) > now
          || (job.preferredUntil > now && job.preferredDevice !== deviceId)) {
        return reply({ ok: true, granted: false, job: publicJob(job) });
      }
      const leaseId = crypto.randomUUID();
      const active = await this.save({
        ...job, state: 'running', leaseId, deviceId, leaseExpiresAt: now + LEASE_MS,
        phase: 'catalog', completed: 0, total: 0, error: '', cropId: ''
      });
      return reply({ ok: true, granted: true, leaseId, job: publicJob(active) });
    }

    if (!job || job.state !== 'running' || job.id !== body.jobId || job.leaseId !== body.leaseId) {
      return reply({ ok: false, error: 'invalid_crop_lease', job: publicJob(job) }, 409);
    }

    if (path === '/progress') {
      const total = Math.min(MAX_CROPS, Math.max(0, Math.floor(Number(body.total) || 0)));
      const completed = Math.min(total, Math.max(0, Math.floor(Number(body.completed) || 0)));
      const next = await this.save({
        ...job, leaseExpiresAt: now + LEASE_MS, completed, total,
        phase: PHASES.includes(body.phase) ? body.phase : job.phase
      });
      return reply({ ok: true, job: publicJob(next) });
    }

    if (path === '/fail') {
      const reason = CLIENT_ERRORS.has(body.error) ? body.error : 'connection_lost';
      const next = await this.retry(job, now, reason, CROP_ID_PATTERN.test(body.cropId || '') ? body.cropId : '');
      return reply({ ok: true, job: publicJob(next) });
    }

    if (path !== '/finish') return reply({ ok: false, error: 'not_found' }, 404);
    let publication;
    try {
      const candidate = await normalizeCropBundle(body, now);
      if (job.phase !== 'publishing' || job.completed !== job.total || job.total !== candidate.ids.length) {
        reject('catalog_incomplete');
      }
      publication = await publishCropBundle(this.env, job, candidate, now);
    } catch (error) {
      const reason = typeof error.code === 'string' ? error.code : 'publication_failed';
      const next = await this.retry(job, Date.now(), reason, error.cropId || '');
      return reply({ ok: false, error: reason, job: publicJob(next) }, 422);
    }
    const succeeded = await this.save({
      ...job, state: 'succeeded', phase: 'publishing', completed: publication.summary.crops,
      total: publication.summary.crops, error: '', last: publication.summary
    });
    return reply({ ok: true, job: publicJob(succeeded), priceSubmission: publication.priceSubmission });
  }
}
