const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const MAX_BUCKETS = 180;
export const HISTORY_PAGE_SIZE = 50;
export const SERIES_DETAIL_MS = 7 * DAY_MS;
const MAX_RECENT_POINTS = 384;

export function historyCursor(value) {
  const match = value?.match(/^(\d{13})\.(\d{1,15})$/);
  if (!match) return null;
  const capturedAt = Number(match[1]);
  const id = Number(match[2]);
  return capturedAt <= Date.now() + DAY_MS && Number.isSafeInteger(id) && id > 0 ? { capturedAt, id } : null;
}

export function seriesDetailBlock(value) {
  if (!/^[1-9]\d{12}$/.test(value || '')) return null;
  const start = Number(value);
  return start % SERIES_DETAIL_MS === 0 && start <= Date.now() ? start : null;
}

export async function queryHistoryPage(db, cursor) {
  const statement = db.prepare(`
    SELECT id, captured_at, prices_json
    FROM price_submissions
    WHERE accepted = 1 ${cursor ? 'AND (captured_at, id) < (?, ?)' : ''}
    ORDER BY captured_at DESC, id DESC
    LIMIT ${HISTORY_PAGE_SIZE + 1}
  `);
  const result = await (cursor ? statement.bind(cursor.capturedAt, cursor.id) : statement).all();
  const rows = (result.results || []).slice(0, HISTORY_PAGE_SIZE);
  const last = rows.at(-1);
  const nextCursor = last && result.results.length > HISTORY_PAGE_SIZE ? `${last.captured_at}.${last.id}` : '';
  return { rows, nextCursor, rowsRead: result.meta?.rows_read };
}

export function seriesUsesAggregate(windowMs, block) {
  return block == null && (windowMs === 0 || windowMs > SERIES_DETAIL_MS);
}

export async function queryHistorySeries(db, seedId, windowMs, block) {
  const pricePath = `$."${seedId}"`;
  if (seriesUsesAggregate(windowMs, block)) {
    const result = await db.prepare(`
      WITH RECURSIVE bounds AS (
        SELECT
          (SELECT captured_at FROM price_submissions WHERE accepted = 1 ORDER BY captured_at ASC LIMIT 1) AS first,
          (SELECT captured_at FROM price_submissions WHERE accepted = 1 ORDER BY captured_at DESC LIMIT 1) AS last
      ), range AS (
        SELECT CASE WHEN ? = 0 THEN first ELSE MAX(first, last - ?) END AS start, last
        FROM bounds
        WHERE first IS NOT NULL
      ), sizing AS (
        SELECT start, last,
          MAX(${DAY_MS}, ((last - start + ${MAX_BUCKETS * DAY_MS}) / ${MAX_BUCKETS * DAY_MS}) * ${DAY_MS}) AS stride
        FROM range
      ), buckets(lo, hi, last, stride) AS (
        SELECT start, start + stride, last, stride FROM sizing
        UNION ALL SELECT hi, hi + stride, last, stride FROM buckets WHERE hi <= last
        LIMIT ${MAX_BUCKETS + 1}
      ), points(id) AS (
        SELECT (
          SELECT id FROM price_submissions WHERE accepted = 1 AND captured_at >= lo AND captured_at < hi
          ORDER BY captured_at DESC, id DESC LIMIT 1
        ) FROM buckets
        UNION
        SELECT (
          SELECT id FROM price_submissions WHERE accepted = 1 AND captured_at >= start
          ORDER BY captured_at ASC, id ASC LIMIT 1
        ) FROM sizing
      )
      SELECT p.id, p.captured_at, p.accepted_at, p.source, json_extract(p.prices_json, ?) AS price
      FROM points JOIN price_submissions AS p ON p.id = points.id
      ORDER BY p.captured_at ASC, p.id ASC
    `).bind(windowMs, windowMs, pricePath).all();
    return { rows: result.results || [], rowsRead: result.meta?.rows_read };
  }

  const before = block == null
    ? 'captured_at >= (SELECT captured_at FROM price_submissions WHERE accepted = 1 ORDER BY captured_at DESC LIMIT 1) - ?'
    : 'captured_at >= ? AND captured_at < ?';
  const times = block == null ? [windowMs + HOUR_MS] : [Math.max(0, block - HOUR_MS), block + SERIES_DETAIL_MS];
  const result = await db.prepare(`
    SELECT id, captured_at, accepted_at, source, json_extract(prices_json, ?) AS price
    FROM price_submissions
    WHERE accepted = 1 AND ${before}
    ORDER BY captured_at DESC, id DESC
    LIMIT ${MAX_RECENT_POINTS}
  `).bind(pricePath, ...times).all();
  return { rows: result.results || [], rowsRead: result.meta?.rows_read };
}
