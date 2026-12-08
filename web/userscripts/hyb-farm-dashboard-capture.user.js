// ==UserScript==
// @name         HYB Farm Dashboard 价格同步
// @namespace    https://hyb.gudong226.com/
// @version      0.7.0
// @description  为 HYB Farm Dashboard 协作采集报价、作物图鉴和成熟图。
// @updateURL    https://hyb.gudong226.com/userscripts/hyb-farm-dashboard-capture.user.js
// @downloadURL  https://hyb.gudong226.com/userscripts/hyb-farm-dashboard-capture.user.js
// @match        https://hyb.gudong.ccwu.cc/*
// @match        https://hyb.gudong226.com/*
// @match        https://cdk.hybgzs.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      cdk.hybgzs.com
// @connect      hyb.gudong226.com
// ==/UserScript==

(function () {
  'use strict';

  const SCRIPT_VERSION = '0.7.0';
  const DASHBOARD_URL = 'https://hyb.gudong226.com/';
  const DASHBOARD_ORIGINS = new Set([
    'https://hyb.gudong.ccwu.cc',
    'https://hyb.gudong226.com'
  ]);
  const CDK_ORIGIN = 'https://cdk.hybgzs.com';
  const UNIT_PER_USD = 500000;
  const CURRENT_PRICE_URL = '/api/farm/recycle/prices';
  const CROP_CATALOG_URL = '/api/farm/codex/seeds';
  const CROP_SYNC_REQUEST = 'HYB_FARM_DASHBOARD_CROP_SYNC_REQUEST';
  const CROP_SYNC_RESPONSE = 'HYB_FARM_DASHBOARD_CROP_SYNC_RESPONSE';
  const CROP_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  const CROP_FIELDS = [
    'id', 'name', 'description', 'image', 'price', 'growthTime', 'harvestQuantity',
    'harvestValue', 'experienceValue', 'weight', 'isVipOnly', 'sortOrder', 'role'
  ];
  const PRICE_SYNC_GATE_URL = new URL('/api/price-sync-gate', DASHBOARD_URL).href;
  const BRIDGE_READY = 'HYB_FARM_DASHBOARD_PRICE_BRIDGE_READY';
  const BRIDGE_REQUEST = 'HYB_FARM_DASHBOARD_PRICE_REQUEST';
  const BRIDGE_RESPONSE = 'HYB_FARM_DASHBOARD_PRICE_RESPONSE';
  const SEED_IDS = new Set([
    'carrot',
    'tomato',
    'bok_choy',
    'cherry_radish',
    'corn',
    'lettuce',
    'spinach',
    'pumpkin',
    'cucumber',
    'pea',
    'onion',
    'garlic',
    'leek',
    'blueberry',
    'raspberry',
    'cherry',
    'strawberry',
    'peanut',
    'edamame',
    'watermelon',
    'mango',
    'potato',
    'eggplant',
    'chili',
    'sunflower',
    'honey_peach',
    'golden_wheat',
    'emerald_cabbage',
    'agate_bean',
    'platinum_taro',
    'dragon_fruit',
    'starfruit',
    'durian',
    'golden_apple',
    'amber_pear',
    'frost_plum',
    'blue_rose',
    'crystal_grape',
    'stardust_berry',
    'rainbow_pineapple',
    'moonflower',
    'aurora_melon',
    'sunfire_lotus',
    'weekly_lotus'
  ]);

  let toast = null;
  let cropSyncRunning = false;

  function showToast(message, isError) {
    if (!toast) {
      toast = document.createElement('div');
      toast.style.cssText = [
        'position:fixed',
        'right:16px',
        'bottom:72px',
        'z-index:2147483647',
        'max-width:360px',
        'padding:10px 12px',
        'border-radius:8px',
        'background:#111827',
        'color:#fff',
        'font:13px/1.5 system-ui,-apple-system,Segoe UI,sans-serif',
        'box-shadow:0 8px 24px rgba(0,0,0,.32)',
        'white-space:pre-wrap'
      ].join(';');
      document.body.appendChild(toast);
    }
    toast.style.background = isError ? '#b91c1c' : '#111827';
    toast.textContent = `[HYB Farm Dashboard] ${message}`;
  }

  function gmRequest() {
    if (typeof GM_xmlhttpRequest === 'function') return GM_xmlhttpRequest;
    return null;
  }

  async function fetchJson(path, timeoutMs) {
    const url = new URL(path, CDK_ORIGIN).href;
    return requestResource(url, { timeoutMs });
  }

  async function postGateJson(payload, timeoutMs) {
    return requestResource(PRICE_SYNC_GATE_URL, {
      method: 'POST',
      body: JSON.stringify({ scriptVersion: SCRIPT_VERSION, ...payload }),
      timeoutMs
    });
  }

  async function requestResource(url, options = {}) {
    const sameOrigin = new URL(url).origin === location.origin;
    if (sameOrigin || !gmRequest()) return fetchResourceWithFetch(url, options);
    return fetchResourceWithGm(url, options);
  }

  async function fetchResourceWithFetch(url, options = {}) {
    const timeoutMs = Number(options.timeoutMs) || 15000;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: options.method || 'GET',
        credentials: new URL(url).origin === location.origin ? 'same-origin' : 'include',
        cache: 'no-store',
        headers: {
          accept: options.binary ? 'image/png' : 'application/json',
          ...(options.body ? { 'content-type': 'application/json' } : {})
        },
        body: options.body,
        signal: controller.signal
      });
      if (options.binary && response.ok) return response.arrayBuffer();
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw requestError(response.status, data);
      return data;
    } finally {
      window.clearTimeout(timer);
    }
  }

  function fetchResourceWithGm(url, options = {}) {
    const request = gmRequest();
    if (!request) return fetchResourceWithFetch(url, options);
    const timeoutMs = Number(options.timeoutMs) || 15000;
    return new Promise((resolve, reject) => {
      let settled = false;
      let handle = null;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      const done = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const timer = window.setTimeout(() => {
        if (handle && typeof handle.abort === 'function') handle.abort();
        const error = new Error('请求超时');
        error.name = 'AbortError';
        fail(error);
      }, timeoutMs);
      handle = request({
        method: options.method || 'GET',
        url,
        headers: {
          accept: options.binary ? 'image/png' : 'application/json',
          ...(options.body ? { 'content-type': 'application/json' } : {})
        },
        data: options.body,
        responseType: options.binary ? 'arraybuffer' : 'json',
        nocache: Boolean(options.binary),
        anonymous: false,
        withCredentials: true,
        timeout: timeoutMs,
        onload: (response) => {
          window.clearTimeout(timer);
          try {
            const data = response.response || (options.binary ? null : JSON.parse(response.responseText || '{}'));
            if (response.status < 200 || response.status >= 300) {
              fail(requestError(response.status, data));
              return;
            }
            done(data);
          } catch (error) {
            fail(error);
          }
        },
        onerror: () => {
          window.clearTimeout(timer);
          fail(new Error('网络请求失败'));
        },
        ontimeout: () => {
          window.clearTimeout(timer);
          const error = new Error('请求超时');
          error.name = 'AbortError';
          fail(error);
        }
      });
    });
  }

  function requestError(status, data) {
    const code = String(data && (data.error || data.reason) || '').trim();
    const error = new Error(code || `HTTP ${status}`);
    error.status = Number(status) || 0;
    error.code = code;
    error.requiredScriptVersion = String(data && data.requiredScriptVersion || '');
    return error;
  }

  function encodeSnapshot(data) {
    return btoa(unescape(encodeURIComponent(JSON.stringify(data))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function mergeCurrentPriceResponse(json, shop, seedIds = SEED_IDS) {
    if (json && json.success === false) throw new Error('价格接口返回失败');
    const list = Array.isArray(json && json.data) ? json.data : [];
    const items = Array.isArray(json && json.market && json.market.items) ? json.market.items : [];
    [...list, ...items].forEach((item) => {
      if (!item || !seedIds.has(item.seedId)) return;
      const rawValue = item.unitPrice ?? item.recyclePrice;
      if (rawValue == null || rawValue === '') return;
      const raw = Number(rawValue);
      if (Number.isFinite(raw) && raw >= 0) shop[item.seedId] = raw / UNIT_PER_USD;
    });
  }

  async function captureShopSnapshot(syncLeaseId, seedIds = SEED_IDS) {
    const json = await fetchJson(CURRENT_PRICE_URL, 15000);
    const capturedAt = Date.now();
    const shop = {};
    mergeCurrentPriceResponse(json, shop, seedIds);

    const matched = Object.keys(shop).length;
    if (!matched) throw new Error('没有匹配到作物价格');

    const payload = {
      version: 1,
      source: 'userscript',
      scriptVersion: SCRIPT_VERSION,
      syncLeaseId,
      sourceUpdatedAt: Number(json && json.exchangeRecomputedAt) || capturedAt,
      capturedAt,
      prices: { shop },
      matched,
      totalSeeds: seedIds.size
    };
    return payload;
  }

  async function acquirePriceSyncLease(observedCapturedAt) {
    return postGateJson({
      action: 'acquire',
      observedCapturedAt: Number(observedCapturedAt) || 0
    }, 10000);
  }

  async function releasePriceSyncLease(leaseId) {
    if (!leaseId) return;
    try {
      await postGateJson({ action: 'release', leaseId }, 10000);
    } catch (_) {
      // The three-minute lease expires automatically if this best-effort release fails.
    }
  }

  async function captureSharedShopSnapshot(observedCapturedAt) {
    const lease = await acquirePriceSyncLease(observedCapturedAt);
    if (!lease || !lease.granted) {
      return {
        skipped: true,
        reason: String(lease && lease.reason || 'fresh_snapshot'),
        nextAllowedAt: Number(lease && lease.nextAllowedAt) || 0,
        capturedAt: Number(lease && lease.capturedAt) || 0
      };
    }
    try {
      const ids = Array.isArray(lease.seedIds) ? new Set(lease.seedIds.filter(id => CROP_ID_PATTERN.test(id))) : SEED_IDS;
      return { snapshot: await captureShopSnapshot(lease.leaseId, ids) };
    } catch (error) {
      await releasePriceSyncLease(lease.leaseId);
      throw error;
    }
  }

  async function syncShopPrices() {
    try {
      showToast('正在获取实时价格...');
      const result = await captureSharedShopSnapshot(0);
      if (result.skipped) {
        const clock = formatCaptureClock(result.nextAllowedAt);
        showToast(clock ? `本轮已由其他用户处理，下次可刷新：${clock}` : '本轮已由其他用户处理，请稍后再试');
        return;
      }
      const payload = result.snapshot;
      showToast(`已抓取 ${payload.matched}/${payload.totalSeeds} 个作物，正在打开 Dashboard...`);
      window.setTimeout(() => {
        location.href = `${DASHBOARD_URL}#snapshot=${encodeSnapshot(payload)}`;
      }, 500);
    } catch (error) {
      const message = friendlyError(error);
      showToast(`导入失败：${message}`, true);
      alert(`[HYB Farm Dashboard] 导入失败：${message}`);
    }
  }

  function friendlyError(error) {
    const message = error && error.name === 'AbortError' ? '请求超时' : String(error && error.message || error);
    if (error && error.code === 'sync_disabled') return '实时抓取功能当前暂未开放';
    if (error && error.code === 'script_update_required') {
      return `同步脚本需要更新到 v${error.requiredScriptVersion || SCRIPT_VERSION}`;
    }
    if (Number(error && error.status) === 401 || /HTTP 401/.test(message)) return '请先登录 cdk.hybgzs.com 后再获取价格';
    return message;
  }

  function formatCaptureClock(value) {
    const date = new Date(Number(value));
    if (!Number.isFinite(date.getTime())) return '';
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function installButton() {
    if (document.getElementById('hyb-dashboard-sync-button')) return;
    const button = document.createElement('button');
    button.id = 'hyb-dashboard-sync-button';
    button.type = 'button';
    button.textContent = '导入实时价格';
    button.title = '获取当前交易所价格并导入 HYB Farm Dashboard';
    button.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:18px',
      'z-index:2147483647',
      'height:38px',
      'padding:0 14px',
      'border:1px solid #1d4ed8',
      'border-radius:8px',
      'background:#2563eb',
      'color:#fff',
      'font:600 14px/1 system-ui,-apple-system,Segoe UI,sans-serif',
      'box-shadow:0 8px 22px rgba(37,99,235,.35)',
      'cursor:pointer'
    ].join(';');
    button.addEventListener('click', syncShopPrices);
    document.body.appendChild(button);
  }

  function postCropSync(action, body, timeoutMs = 15000) {
    return requestResource(new URL('/api/crop-sync', location.origin).href, {
      method: 'POST', timeoutMs,
      body: JSON.stringify({ ...body, action, scriptVersion: SCRIPT_VERSION })
    });
  }

  async function captureCropCatalog(progress) {
    const seeds = [];
    let pages = 1;
    let total;
    for (let page = 1; page <= pages; page++) {
      const response = await fetchJson(`${CROP_CATALOG_URL}?page=${page}`, 15000);
      const data = response?.data ?? response;
      const pagination = data?.pagination;
      const pageCount = Number(pagination?.totalPages);
      const count = Number(pagination?.total);
      if (response?.success === false || !Array.isArray(data?.seeds) || !data.seeds.length
          || Number(pagination?.page) !== page || !Number.isInteger(pageCount) || pageCount < page || pageCount > 160
          || !Number.isInteger(count) || count < 1 || count > 160) throw new Error('catalog_incomplete');
      if (page === 1) {
        pages = pageCount;
        total = count;
      }
      if (pages !== pageCount || total !== count) throw new Error('catalog_incomplete');
      seeds.push(...data.seeds);
      await progress('catalog', page, pages);
    }
    if (seeds.length !== total || seeds.some(seed => !seed || typeof seed.id !== 'string' || !CROP_ID_PATTERN.test(seed.id))
        || new Set(seeds.map(seed => seed.id)).size !== total) throw new Error('catalog_incomplete');
    return seeds.filter(seed => seed.isEnabled !== false)
      .map(seed => Object.fromEntries(CROP_FIELDS.map(field => [field, seed[field]])));
  }

  function cropImageUrl(seed) {
    const url = new URL(seed.image || `/farm/crops/${seed.id}`, CDK_ORIGIN);
    if (url.origin !== CDK_ORIGIN || !/^\/farm\/crops\/[a-z0-9_-]+(?:\.png)?$/i.test(url.pathname)) {
      throw new Error('image_unavailable');
    }
    if (/_s[1-4](?:\.png)?$/i.test(url.pathname)) url.pathname = url.pathname.replace(/_s[1-4](?:\.png)?$/i, '_s4.png');
    else if (!/\.png$/i.test(url.pathname)) url.pathname += '_s4.png';
    return url.href;
  }

  async function captureCropImage(seed) {
    try {
      const data = await requestResource(cropImageUrl(seed), { binary: true, timeoutMs: 15000 });
      const bytes = new Uint8Array(data);
      const signature = [137, 80, 78, 71, 13, 10, 26, 10];
      if (bytes.length < 24 || bytes.length > 64 * 1024 || !signature.every((byte, index) => bytes[index] === byte)) {
        throw new Error('image_unavailable');
      }
      let image = '';
      for (const byte of bytes) image += String.fromCharCode(byte);
      return [seed.id, btoa(image)];
    } catch (error) {
      error.cropId = seed.id;
      throw error;
    }
  }

  async function captureCropBundle(jobId, deviceId) {
    const claim = await postCropSync('claim', { jobId, deviceId });
    if (!claim.granted) return claim;
    const lease = { jobId, leaseId: claim.leaseId };
    let phase = 'catalog';
    const progress = (next, completed, total) => {
      phase = next;
      return postCropSync('progress', { ...lease, phase, completed, total });
    };
    try {
      const seeds = await captureCropCatalog(progress);
      if (!seeds.length) throw new Error('catalog_incomplete');
      // Probe the public quote batch before downloading images while the job is still recoverable.
      await progress('prices', 0, seeds.length);
      const market = await fetchJson(CURRENT_PRICE_URL, 15000);
      if (!Array.isArray(market?.data) && !Array.isArray(market?.market?.items)) throw new Error('prices_unavailable');
      const capturedAt = Date.now();
      const shop = {};
      mergeCurrentPriceResponse(market, shop, new Set(seeds.map(seed => seed.id)));
      if (!Object.keys(shop).length) throw new Error('prices_unavailable');
      const images = {};
      await progress('images', 0, seeds.length);
      for (let offset = 0; offset < seeds.length; offset += 4) {
        const entries = await Promise.all(seeds.slice(offset, offset + 4).map(captureCropImage));
        Object.assign(images, Object.fromEntries(entries));
        await progress('images', Math.min(offset + 4, seeds.length), seeds.length);
      }
      await progress('publishing', seeds.length, seeds.length);
      return await postCropSync('finish', {
        ...lease, seeds, images,
        priceSnapshot: { capturedAt, sourceUpdatedAt: Number(market.exchangeRecomputedAt) || capturedAt, prices: { shop } }
      }, 45000);
    } catch (error) {
      const reason = error.status === 401 ? 'cdk_login_required' : error.status === 429 ? 'cdk_waiting'
        : phase === 'images' ? 'image_unavailable' : phase === 'prices' ? 'prices_unavailable'
          : phase === 'catalog' ? 'catalog_incomplete' : 'connection_lost';
      await postCropSync('fail', { ...lease, error: reason, cropId: error.cropId || '' }).catch(() => {});
      throw error;
    }
  }

  function installDashboardBridge() {
    if (!DASHBOARD_ORIGINS.has(location.origin)) return;
    window.addEventListener('message', async (event) => {
      const data = event && event.data;
      if (event.origin !== location.origin || !data || !data.requestId) return;
      if (data.type === CROP_SYNC_REQUEST) {
        if (cropSyncRunning) return;
        cropSyncRunning = true;
        try {
          const result = await captureCropBundle(data.jobId, data.deviceId);
          window.postMessage({ type: CROP_SYNC_RESPONSE, requestId: data.requestId, ok: true, job: result.job }, location.origin);
        } catch (error) {
          window.postMessage({ type: CROP_SYNC_RESPONSE, requestId: data.requestId, ok: false, error: friendlyError(error) }, location.origin);
        } finally {
          cropSyncRunning = false;
        }
        return;
      }
      if (data.type !== BRIDGE_REQUEST) return;
      try {
        const result = await captureSharedShopSnapshot(data.observedCapturedAt);
        if (result.skipped) {
          window.postMessage({
            type: BRIDGE_RESPONSE,
            requestId: data.requestId,
            ok: true,
            skipped: true,
            scriptVersion: SCRIPT_VERSION,
            reason: result.reason,
            nextAllowedAt: result.nextAllowedAt,
            capturedAt: result.capturedAt
          }, location.origin);
          return;
        }
        window.postMessage({ type: BRIDGE_RESPONSE, requestId: data.requestId, ok: true, scriptVersion: SCRIPT_VERSION, snapshot: result.snapshot }, location.origin);
      } catch (error) {
        window.postMessage({
          type: BRIDGE_RESPONSE,
          requestId: data.requestId,
          ok: false,
          scriptVersion: SCRIPT_VERSION,
          errorCode: String(error && error.code || ''),
          error: friendlyError(error)
        }, location.origin);
      }
    });
    window.postMessage({ type: BRIDGE_READY, scriptVersion: SCRIPT_VERSION }, location.origin);
  }

  function boot() {
    installDashboardBridge();
    if (location.origin === CDK_ORIGIN) installButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
