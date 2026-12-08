(function () {
  'use strict';

  const UNIT_PER_USD = 500000;
  const MAX_LANDS = 20;
  const MAX_FARM_LEVEL = 100;
  const FIRST_LEVEL_EXP = 100;
  const LEVEL_EXP_GROWTH = 1.5;
  const DEFAULT_ACTIVE_HOURS = 16;
  const STORE_KEY = 'hybFarmDashboard.v1';
  const DB_NAME = 'hybFarmDashboardDB';
  const DB_VERSION = 1;
  const SNAPSHOT_STORE = 'snapshots';
  const PRICE_REFRESH_MS = 60 * 60 * 1000;
  const MINUTE_MS = 60 * 1000;
  const BEIJING_OFFSET_MS = 8 * 60 * MINUTE_MS;
  const PRICE_REFRESH_RETRY_MS = 5 * 60 * 1000;
  const PRICE_REFRESH_MIN_TIMER_MS = 1000;
  const PRICE_SYNC_DISABLED_MESSAGE = '实时抓取功能当前暂未开放';
  const USERSCRIPT_DISABLED_MESSAGE = '同步脚本安装暂时停用';
  const HISTORY_PAGE_SIZE = 50;
  const BRIDGE_READY = 'HYB_FARM_DASHBOARD_PRICE_BRIDGE_READY';
  const BRIDGE_REQUEST = 'HYB_FARM_DASHBOARD_PRICE_REQUEST';
  const BRIDGE_RESPONSE = 'HYB_FARM_DASHBOARD_PRICE_RESPONSE';
  const REQUIRED_USERSCRIPT_VERSION = '0.6.2';
  const CROP_SYNC_BRIDGE_REQUEST = 'HYB_FARM_DASHBOARD_CROP_SYNC_REQUEST';
  const CROP_SYNC_BRIDGE_RESPONSE = 'HYB_FARM_DASHBOARD_CROP_SYNC_RESPONSE';
  const CROP_SYNC_SCRIPT_VERSION = '0.7.0';
  const CROP_CATALOG_ENDPOINT = '/api/crop-catalog';
  const CROP_SYNC_ENDPOINT = '/api/crop-sync';
  const ADMIN_CROP_SYNC_ENDPOINT = '/api/admin/crop-sync';
  const CROP_CATALOG_STORE_KEY = 'hybFarmDashboard.cropCatalog.v1';
  const CROP_SYNC_TAB_KEY = 'hybFarmDashboard.cropSyncTab.v1';
  const CROP_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  const CATALOG_VERSION_PATTERN = /^[a-f0-9]{64}$/;
  const USERSCRIPT_URL = '/userscripts/hyb-farm-dashboard-capture.user.js';
  const CLOUD_DEFAULT_ENDPOINT = '/api/default-prices';
  const PRICE_TREND_ENDPOINT = '/api/price-trends?window=';
  const CLOUD_SUBMIT_ENDPOINT = '/api/price-submissions';
  const CLOUD_HISTORY_ENDPOINT = '/api/price-history';
  const CLOUD_PRICE_SERIES_ENDPOINT = '/api/price-series';
  const HISTORY_VERIFY_ENDPOINT = '/api/history/verify';
  const SERIES_DETAIL_MS = 7 * 24 * 60 * MINUTE_MS;
  const SITE_CONFIG_ENDPOINT = '/api/site-config';
  const ADMIN_LOGIN_ENDPOINT = '/api/admin/login';
  const ADMIN_SESSION_ENDPOINT = '/api/admin/session';
  const ADMIN_CONFIG_ENDPOINT = '/api/admin/config';
  const ADMIN_LOGOUT_ENDPOINT = '/api/admin/logout';
  const ADMIN_CSRF_HEADER = 'X-HYB-Admin-CSRF';
  const DEFAULT_SITE_CONFIG = Object.freeze({
    siteEnabled: true,
    priceCaptureEnabled: false,
    cloudUploadEnabled: false,
    priceCaptureMinute: 1,
    maintenanceMessage: '',
    updatedAt: 0
  });
  const VISITOR_USAGE_ENDPOINT = '/api/visitor-usage';
  const VISITOR_USAGE_REFRESH_INTERVAL_MS = 10 * 60 * 1000;
  const PRICE_TREND_RETRY_MS = 60 * 1000;
  const VISITOR_ID_STORAGE_KEY = 'hyb-farm-dashboard-visitor-id-v1';
  const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
  const HISTORY_ANOMALY_THRESHOLD = 20;
  const TREND_CHART_AXIS_TRANSITION_MS = 220;
  const TREND_CHART_VIEWPORT_TRANSITION_MS = 180;
  const TREND_CHART_FIXED_AXIS_WIDTH = 86;
  const TREND_CHART_Y_TICK_COUNT = 6;
  const TREND_SCALE_OPTIONS = [
    { value: '6h', label: '6h' },
    { value: '12h', label: '12h' },
    { value: '1d', label: '1日' },
    { value: '3d', label: '3日' },
    { value: '7d', label: '7日' },
    { value: '30d', label: '1个月' },
    { value: '90d', label: '3个月' },
    { value: 'all', label: '所有' }
  ];
  const PRICE_ALERT = window.HYBPriceAlert;
  const PRICE_CHANGE_ALERT_WINDOW = PRICE_ALERT.WINDOW;
  const CHART_TIME = window.HYBChartTime;

  const SEED_ROLES = new Map([
    ['gold', { label: '金', title: '收益型' }],
    ['balanced', { label: '衡', title: '均衡型' }],
    ['exp', { label: '经', title: '经验型' }]
  ]);

  let SEEDS = [
    { id: 'carrot', name: '胡萝卜', price: '477010', growthTime: 3600, harvestQuantity: 18, harvestValue: '129575', experienceValue: 3, isVipOnly: false, sortOrder: 100, role: 'gold' },
    { id: 'tomato', name: '番茄', price: '477010', growthTime: 3600, harvestQuantity: 32, harvestValue: '72886', experienceValue: 2, isVipOnly: false, sortOrder: 101, role: 'gold' },
    { id: 'bok_choy', name: '小白菜', price: '438849', growthTime: 3600, harvestQuantity: 24, harvestValue: '89407', experienceValue: 5, isVipOnly: false, sortOrder: 102, role: 'balanced' },
    { id: 'cherry_radish', name: '樱桃萝卜', price: '381608', growthTime: 3600, harvestQuantity: 25, harvestValue: '74635', experienceValue: 8, isVipOnly: false, sortOrder: 103, role: 'exp' },
    { id: 'corn', name: '玉米', price: '745123', growthTime: 5400, harvestQuantity: 28, harvestValue: '130118', experienceValue: 3, isVipOnly: false, sortOrder: 150, role: 'gold' },
    { id: 'lettuce', name: '生菜', price: '685513', growthTime: 5400, harvestQuantity: 30, harvestValue: '111728', experienceValue: 6, isVipOnly: false, sortOrder: 152, role: 'balanced' },
    { id: 'spinach', name: '菠菜', price: '596099', growthTime: 5400, harvestQuantity: 30, harvestValue: '97155', experienceValue: 10, isVipOnly: false, sortOrder: 153, role: 'exp' },
    { id: 'pumpkin', name: '南瓜', price: '1022494', growthTime: 7200, harvestQuantity: 30, harvestValue: '166651', experienceValue: 3, isVipOnly: false, sortOrder: 200, role: 'gold' },
    { id: 'cucumber', name: '黄瓜', price: '940694', growthTime: 7200, harvestQuantity: 30, harvestValue: '153319', experienceValue: 8, isVipOnly: false, sortOrder: 202, role: 'balanced' },
    { id: 'pea', name: '豌豆', price: '817995', growthTime: 7200, harvestQuantity: 25, harvestValue: '159985', experienceValue: 16, isVipOnly: false, sortOrder: 203, role: 'exp' },
    { id: 'onion', name: '洋葱', price: '1306958', growthTime: 9000, harvestQuantity: 25, harvestValue: '255617', experienceValue: 5, isVipOnly: false, sortOrder: 250, role: 'gold' },
    { id: 'garlic', name: '大蒜', price: '1202402', growthTime: 9000, harvestQuantity: 30, harvestValue: '195973', experienceValue: 10, isVipOnly: false, sortOrder: 252, role: 'balanced' },
    { id: 'leek', name: '韭菜', price: '1045567', growthTime: 9000, harvestQuantity: 25, harvestValue: '204493', experienceValue: 20, isVipOnly: false, sortOrder: 253, role: 'exp' },
    { id: 'blueberry', name: '蓝莓', price: '1597207', growthTime: 10800, harvestQuantity: 32, harvestValue: '244050', experienceValue: 5, isVipOnly: false, sortOrder: 300, role: 'gold' },
    { id: 'raspberry', name: '树莓', price: '1469430', growthTime: 10800, harvestQuantity: 30, harvestValue: '239494', experienceValue: 12, isVipOnly: false, sortOrder: 302, role: 'balanced' },
    { id: 'cherry', name: '樱桃', price: '1277765', growthTime: 10800, harvestQuantity: 30, harvestValue: '208256', experienceValue: 20, isVipOnly: false, sortOrder: 303, role: 'exp' },
    { id: 'strawberry', name: '草莓', price: '2191764', growthTime: 14400, harvestQuantity: 35, harvestValue: '306192', experienceValue: 6, isVipOnly: false, sortOrder: 400, role: 'gold' },
    { id: 'peanut', name: '花生', price: '2016423', growthTime: 14400, harvestQuantity: 32, harvestValue: '308105', experienceValue: 15, isVipOnly: false, sortOrder: 402, role: 'balanced' },
    { id: 'edamame', name: '毛豆', price: '1753411', growthTime: 14400, harvestQuantity: 32, harvestValue: '267918', experienceValue: 25, isVipOnly: false, sortOrder: 403, role: 'exp' },
    { id: 'watermelon', name: '西瓜', price: '3423687', growthTime: 21600, harvestQuantity: 38, harvestValue: '440533', experienceValue: 6, isVipOnly: false, sortOrder: 600, role: 'gold' },
    { id: 'mango', name: '芒果', price: '4056351', growthTime: 25200, harvestQuantity: 40, harvestValue: '495842', experienceValue: 29, isVipOnly: false, sortOrder: 700, role: 'gold' },
    { id: 'potato', name: '土豆', price: '4698148', growthTime: 28800, harvestQuantity: 40, harvestValue: '574294', experienceValue: 8, isVipOnly: false, sortOrder: 800, role: 'gold' },
    { id: 'eggplant', name: '茄子', price: '6668984', growthTime: 39600, harvestQuantity: 42, harvestValue: '776386', experienceValue: 11, isVipOnly: false, sortOrder: 1100, role: 'gold' },
    { id: 'chili', name: '辣椒', price: '8694980', growthTime: 50400, harvestQuantity: 46, harvestValue: '924226', experienceValue: 14, isVipOnly: false, sortOrder: 1400, role: 'gold' },
    { id: 'sunflower', name: '向日葵', price: '10765186', growthTime: 61200, harvestQuantity: 50, harvestValue: '1052735', experienceValue: 16, isVipOnly: false, sortOrder: 1700, role: 'gold' },
    { id: 'honey_peach', name: '蜜桃', price: '12166249', growthTime: 68400, harvestQuantity: 52, harvestValue: '1143986', experienceValue: 19, isVipOnly: false, sortOrder: 1900, role: 'gold' },
    { id: 'golden_wheat', name: '黄金麦穗', price: '12872435', growthTime: 72000, harvestQuantity: 52, harvestValue: '1210389', experienceValue: 29, isVipOnly: false, sortOrder: 2000, role: 'gold' },
    { id: 'emerald_cabbage', name: '翡翠卷心菜', price: '15731136', growthTime: 86400, harvestQuantity: 55, harvestValue: '1398508', experienceValue: 27, isVipOnly: false, sortOrder: 2400, role: 'gold' },
    { id: 'agate_bean', name: '玛瑙豆', price: '20107640', growthTime: 108000, harvestQuantity: 60, harvestValue: '1638617', experienceValue: 25, isVipOnly: false, sortOrder: 3000, role: 'gold' },
    { id: 'platinum_taro', name: '白金芋', price: '24573130', growthTime: 129600, harvestQuantity: 62, harvestValue: '1937922', experienceValue: 31, isVipOnly: false, sortOrder: 3600, role: 'gold' },
    { id: 'dragon_fruit', name: '火龙果', price: '6342500', growthTime: 28800, harvestQuantity: 40, harvestValue: '775297', experienceValue: 4, isVipOnly: true, sortOrder: 100800, role: 'gold' },
    { id: 'starfruit', name: '杨桃', price: '8107025', growthTime: 36000, harvestQuantity: 42, harvestValue: '943800', experienceValue: 13, isVipOnly: true, sortOrder: 101000, role: 'gold' },
    { id: 'durian', name: '榴莲', price: '9907427', growthTime: 43200, harvestQuantity: 60, harvestValue: '807378', experienceValue: 19, isVipOnly: true, sortOrder: 101200, role: 'gold' },
    { id: 'golden_apple', name: '金苹果', price: '9907427', growthTime: 43200, harvestQuantity: 30, harvestValue: '1614757', experienceValue: 15, isVipOnly: true, sortOrder: 101201, role: 'gold' },
    { id: 'amber_pear', name: '琥珀梨', price: '12663737', growthTime: 54000, harvestQuantity: 48, harvestValue: '1289995', experienceValue: 15, isVipOnly: true, sortOrder: 101500, role: 'gold' },
    { id: 'frost_plum', name: '霜华梅', price: '15476090', growthTime: 64800, harvestQuantity: 50, harvestValue: '1513418', experienceValue: 18, isVipOnly: true, sortOrder: 101800, role: 'gold' },
    { id: 'blue_rose', name: '玉露蓝玫瑰', price: '21237034', growthTime: 86400, harvestQuantity: 55, harvestValue: '1887986', experienceValue: 9, isVipOnly: true, sortOrder: 102400, role: 'gold' },
    { id: 'crystal_grape', name: '水晶葡萄', price: '27145314', growthTime: 108000, harvestQuantity: 60, harvestValue: '2212133', experienceValue: 8, isVipOnly: true, sortOrder: 103000, role: 'gold' },
    { id: 'stardust_berry', name: '星尘莓', price: '33173725', growthTime: 129600, harvestQuantity: 62, harvestValue: '2616195', experienceValue: 26, isVipOnly: true, sortOrder: 103600, role: 'gold' },
    { id: 'moonflower', name: '月光花', price: '45522579', growthTime: 172800, harvestQuantity: 65, harvestValue: '3424373', experienceValue: 9, isVipOnly: true, sortOrder: 104800, role: 'gold' },
    { id: 'aurora_melon', name: '极光蜜瓜', price: '58187255', growthTime: 216000, harvestQuantity: 70, harvestValue: '4064409', experienceValue: 34, isVipOnly: true, sortOrder: 106000, role: 'gold' },
    { id: 'rainbow_pineapple', name: '彩虹凤梨', price: '71109437', growthTime: 259200, harvestQuantity: 75, harvestValue: '4635894', experienceValue: 16, isVipOnly: true, sortOrder: 107200, role: 'gold' },
    { id: 'sunfire_lotus', name: '赤阳莲', price: '111077891', growthTime: 388800, harvestQuantity: 85, harvestValue: '6389638', experienceValue: 40, isVipOnly: true, sortOrder: 110800, role: 'gold' },
    { id: 'weekly_lotus', name: '七日彩莲', price: '180593330', growthTime: 604800, harvestQuantity: 100, harvestValue: '8830174', experienceValue: 40, isVipOnly: true, sortOrder: 116800, role: 'gold' }
  ].map(normalizeSeed);

  const SEED_BY_ID = Object.assign(Object.create(null), Object.fromEntries(SEEDS.map((seed) => [seed.id, seed])));

  const state = loadState();
  applyTheme();
  let dbPromise = null;
  let appReady = false;
  let priceBridgeRequest = null;
  let turnstileSiteKey = '';
  let activeVerification = null;
  let historyVerification = null;
  let trendDetailTimer = null;
  let lastFailedTrendQuery = null;
  let priceBridgeListenerInstalled = false;
  let cropCatalog = null;
  let cropCatalogRequest = null;
  let cropCatalogCheckedAt = 0;
  let cropSyncJob = null;
  let cropSyncOwnJobId = '';
  let cropSyncDeviceId = '';
  let cropSyncBridgeRequest = null;
  let cropSyncLastOffer = null;
  let cropSyncStarting = false;
  let cropSyncStatusRequest = null;
  let cropSyncTimer = null;
  let cropSyncError = '';
  let autoRefreshTimer = null;
  let visitorUsageTimer = null;
  let visitorUsageLoading = false;
  let memoryVisitorId = '';
  let trendChartUpdateFrame = 0;
  let trendChartAxisAnimationFrame = 0;
  let trendChartViewportAnimationFrame = 0;
  let trendChartDrag = null;
  let trendChartAxisCurrent = null;
  let trendChartAxisTransition = null;
  let trendChartViewportCurrent = null;
  let trendChartViewportTransition = null;
  let trendChartWheelDelta = 0;
  let trendChartWheelResetTimer = null;
  let suppressTrendPointClick = false;
  let priceWindowRequests = {};
  let priceWindowRetryTimers = {};
  let trendHistoryRequests = {};
  let pendingTrendWheelRequest = null;

  function normalizeSeed(seed) {
    return {
      id: seed.id,
      name: seed.name,
      iconUrl: seed.iconUrl || `./assets/crops/${seed.id}.png`,
      growthHours: Number(seed.growthTime) / 3600,
      harvestQuantity: Number(seed.harvestQuantity) || 0,
      harvestValueUsd: toUsd(seed.harvestValue),
      seedPriceUsd: toUsd(seed.price),
      experienceValue: Number(seed.experienceValue) || 0,
      isVipOnly: Boolean(seed.isVipOnly),
      role: seed.role,
      sortOrder: Number.isFinite(Number(seed.sortOrder)) ? Number(seed.sortOrder) : 999
    };
  }

  function defaultPrices() {
    return {};
  }

  function loadState() {
    const base = {
      view: 'table',
      status: '等待价格数据；点击“立即刷新”获取实时价格。',
      config: {
        source: 'shop',
        viewLevel: 1,
        cycleMode: 'full24',
        activeHours: DEFAULT_ACTIVE_HOURS,
        autoRefreshPrices: true,
        autoUploadPrices: false,
        allowSyncNode: false,
        priceAlertNormalThreshold: PRICE_ALERT.DEFAULT_NORMAL_THRESHOLD,
        priceAlertAnomalyThreshold: PRICE_ALERT.DEFAULT_ANOMALY_THRESHOLD,
        browserPriceAlerts: false,
        inAppPriceAlerts: false,
        notifiedPriceAlertKey: '',
        inAppPriceAlertKey: '',
        suppressedPriceAlerts: { date: '', seedIds: [] },
        theme: 'system',
        landCounts: [13, 0, 0, 0, 0, 0, 0],
        currentTotalExp: 0,
        trendWindow: '24h',
        sortKey: 'totalDaily',
        sortDir: 'desc'
      },
      prices: { shop: defaultPrices() },
      previousPrices: { shop: {} },
      priceChangeRates: { shop: {} },
      priceTrends: { shop: {} },
      priceWindowCache: {},
      lastImportedAt: 0,
      priceSyncObservedAt: 0,
      priceSyncNextAllowedAt: 0,
      cloudDefaultAt: 0,
      cloudHistoryCount: null,
      visitorCount: null,
      cloudUploadState: 'idle',
      cloudUploadMessage: '尚未上传',
      pendingUploadSnapshot: null,
      priceOrigin: '',
      historyCount: 0,
      historyAlerts: null,
      historyLoading: false,
      historyLoadedAt: 0,
      historyError: '',
      historyVisibleCount: HISTORY_PAGE_SIZE,
      historyExpandedKey: '',
      trendHistoryCache: {},
      trendHistoryLoading: false,
      trendHistoryError: '',
      priceAlertModalSeedIds: [],
      priceAlertModalManual: false,
      priceAlertMuteOnClose: false,
      priceAlertModalOpener: '',
      trendModalSeedId: '',
      trendHideAnomalies: false,
      trendModalVisibleEnd: null,
      trendModalVisibleWindowMs: null,
      trendModalCenterAt: null,
      userscriptVersion: '',
      scriptUpdateRequired: false,
      scriptMissing: false,
      scriptBridgeReady: false,
      syncStatusState: 'idle',
      syncStatusMessage: '等待价格数据',
      error: '',
      siteConfig: { ...DEFAULT_SITE_CONFIG },
      admin: { authenticated: false, csrfToken: '', expiresAt: 0, loginOpen: false, busy: false, error: '' }
    };

    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
      const merged = Object.assign({}, base, stored);
    merged.config = Object.assign({}, base.config, stored.config || {});
    merged.config = normalizePriceAlertConfig(merged.config);
    merged.config.allowSyncNode = Boolean(merged.config.allowSyncNode);
      merged.config.landCounts = normalizeLandCounts(merged.config.landCounts);
      merged.config.currentTotalExp = normalizeTotalExperience(merged.config.currentTotalExp);
      merged.config.source = 'shop';
      if (!['1h', '6h', '12h', '24h', '7d', '30d'].includes(merged.config.trendWindow)) merged.config.trendWindow = base.config.trendWindow;
      delete merged.config.seedMode;
      if (merged.config.sortKey === 'expPerCrop') merged.config.sortKey = 'expPerHarvest';
      if (merged.config.sortKey === 'priceDelta') merged.config.sortKey = 'priceChangeRate';
      merged.prices = { shop: cleanPriceMap((stored.prices && stored.prices.shop) || {}) };
      merged.previousPrices = { shop: cleanPriceMap((stored.previousPrices && stored.previousPrices.shop) || {}) };
      merged.priceChangeRates = { shop: cleanSignedNumberMap((stored.priceChangeRates && stored.priceChangeRates.shop) || {}) };
      merged.priceTrends = { shop: cleanTrendMap((stored.priceTrends && stored.priceTrends.shop) || {}) };
      merged.priceWindowCache = cleanPriceWindowCache(stored.priceWindowCache || {});
      merged.trendHistoryCache = {};
      merged.priceOrigin = typeof stored.priceOrigin === 'string' ? stored.priceOrigin : '';
      merged.siteConfig = { ...base.siteConfig };
      merged.admin = { ...base.admin };
      merged.priceSyncObservedAt = Number(merged.priceSyncObservedAt) > 0 ? Math.floor(Number(merged.priceSyncObservedAt)) : 0;
      merged.priceSyncNextAllowedAt = Number(merged.priceSyncNextAllowedAt) > 0 ? Math.floor(Number(merged.priceSyncNextAllowedAt)) : 0;
      return merged;
    } catch (_) {
      return base;
    }
  }

  function normalizePriceAlertConfig(config) {
    const normalized = config && typeof config === 'object' ? config : {};
    const thresholds = PRICE_ALERT.validateThresholds(
      normalized.priceAlertNormalThreshold,
      normalized.priceAlertAnomalyThreshold
    );
    normalized.priceAlertNormalThreshold = thresholds.ok
      ? thresholds.normalThreshold
      : PRICE_ALERT.DEFAULT_NORMAL_THRESHOLD;
    normalized.priceAlertAnomalyThreshold = thresholds.ok
      ? thresholds.anomalyThreshold
      : PRICE_ALERT.DEFAULT_ANOMALY_THRESHOLD;
    normalized.browserPriceAlerts = Boolean(normalized.browserPriceAlerts);
    normalized.inAppPriceAlerts = Boolean(normalized.inAppPriceAlerts);
    normalized.notifiedPriceAlertKey = typeof normalized.notifiedPriceAlertKey === 'string'
      ? normalized.notifiedPriceAlertKey
      : '';
    normalized.inAppPriceAlertKey = typeof normalized.inAppPriceAlertKey === 'string'
      ? normalized.inAppPriceAlertKey
      : '';
    normalized.suppressedPriceAlerts = PRICE_ALERT.normalizeSuppression(
      normalized.suppressedPriceAlerts,
      Date.now()
    );
    return normalized;
  }

  function themeMode() {
    return state.config.theme === 'dark' || state.config.theme === 'light' ? state.config.theme : 'system';
  }

  function resolvedTheme() {
    if (themeMode() === 'dark' || themeMode() === 'light') return themeMode();
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme() {
    document.documentElement.dataset.theme = resolvedTheme();
  }

  function themeIcon() {
    if (themeMode() === 'system') return '◐';
    return themeMode() === 'dark' ? '☾' : '☀';
  }

  function themeLabel() {
    if (themeMode() === 'system') return '主题：跟随系统';
    return themeMode() === 'dark' ? '主题：暗色' : '主题：亮色';
  }

  function cycleThemeMode() {
    const current = themeMode();
    if (current === 'system') return 'dark';
    if (current === 'dark') return 'light';
    return 'system';
  }

  function installThemeListener() {
    if (!window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (themeMode() !== 'system') return;
      applyTheme();
      render();
    };
    if (media.addEventListener) media.addEventListener('change', onChange);
    else if (media.addListener) media.addListener(onChange);
  }

  function saveState() {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      config: state.config,
      prices: state.prices,
      previousPrices: state.previousPrices,
      priceChangeRates: state.priceChangeRates,
      priceTrends: state.priceTrends,
      priceWindowCache: state.priceWindowCache,
      lastImportedAt: state.lastImportedAt,
      priceSyncObservedAt: state.priceSyncObservedAt,
      priceSyncNextAllowedAt: state.priceSyncNextAllowedAt,
      priceOrigin: state.priceOrigin
    }));
  }

  function normalizeSiteConfig(value) {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    return {
      siteEnabled: typeof source.siteEnabled === 'boolean' ? source.siteEnabled : DEFAULT_SITE_CONFIG.siteEnabled,
      priceCaptureEnabled: typeof source.priceCaptureEnabled === 'boolean' ? source.priceCaptureEnabled : DEFAULT_SITE_CONFIG.priceCaptureEnabled,
      cloudUploadEnabled: typeof source.cloudUploadEnabled === 'boolean' ? source.cloudUploadEnabled : DEFAULT_SITE_CONFIG.cloudUploadEnabled,
      priceCaptureMinute: Number.isInteger(Number(source.priceCaptureMinute)) && Number(source.priceCaptureMinute) >= 0 && Number(source.priceCaptureMinute) <= 59
        ? Number(source.priceCaptureMinute)
        : DEFAULT_SITE_CONFIG.priceCaptureMinute,
      maintenanceMessage: typeof source.maintenanceMessage === 'string' ? source.maintenanceMessage.slice(0, 240) : DEFAULT_SITE_CONFIG.maintenanceMessage,
      updatedAt: Number.isFinite(Number(source.updatedAt)) && Number(source.updatedAt) > 0 ? Math.floor(Number(source.updatedAt)) : DEFAULT_SITE_CONFIG.updatedAt
    };
  }

  function priceCaptureIsEnabled() {
    return Boolean(state.siteConfig && state.siteConfig.siteEnabled && state.siteConfig.priceCaptureEnabled);
  }

  function cloudUploadIsEnabled() {
    return Boolean(state.siteConfig && state.siteConfig.siteEnabled && state.siteConfig.cloudUploadEnabled);
  }

  function syncDisabledMessage() {
    return state.siteConfig && state.siteConfig.maintenanceMessage
      ? state.siteConfig.maintenanceMessage
      : PRICE_SYNC_DISABLED_MESSAGE;
  }

  async function loadSiteConfig(renderAfter = false) {
    try {
      const response = await fetch(SITE_CONFIG_ENDPOINT, {
        headers: { accept: 'application/json' },
        cache: 'no-store'
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.siteConfig = normalizeSiteConfig(data && data.config);
      turnstileSiteKey = String(data?.turnstile?.siteKey || '');
    } catch (_) {
      state.siteConfig = { ...DEFAULT_SITE_CONFIG };
      turnstileSiteKey = '';
    }
    if (renderAfter) render();
    return state.siteConfig;
  }

  function clearAdminSession(message = '') {
    state.admin.authenticated = false;
    state.admin.csrfToken = '';
    state.admin.expiresAt = 0;
    state.admin.busy = false;
    state.admin.error = message;
  }

  async function restoreAdminSession() {
    try {
      const response = await fetch(ADMIN_SESSION_ENDPOINT, { headers: { accept: 'application/json' }, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        clearAdminSession();
        return false;
      }
      state.admin.authenticated = true;
      state.admin.csrfToken = String(data.csrfToken || '');
      state.admin.expiresAt = Number(data.expiresAt) || 0;
      state.admin.error = '';
      if (data.config) state.siteConfig = normalizeSiteConfig(data.config);
      return true;
    } catch (_) {
      clearAdminSession();
      return false;
    }
  }

  async function loginAdmin(password) {
    state.admin.busy = true;
    state.admin.error = '';
    render();
    try {
      const turnstileToken = turnstileSiteKey
        ? await runVerification('admin', turnstileSiteKey, 'admin_login') : undefined;
      const response = await fetch(ADMIN_LOGIN_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ password: String(password || ''), turnstileToken })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        const retryAfter = Number(response.headers.get('retry-after'));
        state.admin.busy = false;
        state.admin.error = String(data.error || '').startsWith('turnstile_')
          ? verificationError(data.error, retryAfter)
          : response.status === 429 && retryAfter > 0
          ? `登录暂时锁定，请约 ${Math.ceil(retryAfter / 60)} 分钟后重试。`
          : response.status === 503 ? '管理员服务暂时不可用，请稍后重试。' : '管理员密码错误或登录失败。';
        render();
        return false;
      }
      state.admin.authenticated = true;
      state.admin.csrfToken = String(data.csrfToken || '');
      state.admin.expiresAt = Number(data.expiresAt) || 0;
      state.admin.loginOpen = false;
      state.admin.busy = false;
      state.admin.error = '';
      await loadSiteConfig(false);
      state.status = '管理员模式已开启。';
      render();
      void refreshCropSyncPage();
      return true;
    } catch (error) {
      state.admin.busy = false;
      if (error?.name === 'AbortError') return false;
      state.admin.error = error?.message?.startsWith('安全验证')
        ? error.message : '管理员服务暂时不可用，请稍后重试。';
      render();
      return false;
    }
  }

  async function saveAdminConfig() {
    if (!state.admin.authenticated || !state.admin.csrfToken) return false;
    const payload = {
      siteEnabled: Boolean(document.getElementById('adminSiteEnabled') && document.getElementById('adminSiteEnabled').checked),
      priceCaptureEnabled: Boolean(document.getElementById('adminPriceCaptureEnabled') && document.getElementById('adminPriceCaptureEnabled').checked),
      cloudUploadEnabled: Boolean(document.getElementById('adminCloudUploadEnabled') && document.getElementById('adminCloudUploadEnabled').checked),
      priceCaptureMinute: Number((document.getElementById('adminPriceCaptureMinute') || {}).value),
      maintenanceMessage: String((document.getElementById('adminMaintenanceMessage') || {}).value || '').slice(0, 240)
    };
    state.admin.busy = true;
    state.admin.error = '';
    render();
    try {
      const response = await fetch(ADMIN_CONFIG_ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          [ADMIN_CSRF_HEADER]: state.admin.csrfToken
        },
        cache: 'no-store',
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 403) {
        clearAdminSession('管理员会话已失效，请重新登录。');
        render();
        return false;
      }
      if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
      state.siteConfig = normalizeSiteConfig(data.config);
      state.admin.busy = false;
      state.status = '管理员配置已保存。';
      await loadSiteConfig(false);
      state.priceSyncNextAllowedAt = nextFixedPriceCaptureAt(Date.now(), state.siteConfig.priceCaptureMinute);
      installPriceBridgeListener();
      if (priceCaptureIsEnabled()) {
        runAutoRefresh();
        scheduleAutoRefresh();
      }
      render();
      return true;
    } catch (error) {
      state.admin.busy = false;
      state.admin.error = String(error && error.message || error) === 'site_config_unavailable'
        ? '配置暂时无法保存，请稍后重试。'
        : '管理员配置保存失败，请稍后重试。';
      render();
      return false;
    }
  }

  async function logoutAdmin() {
    if (!state.admin.csrfToken) {
      clearAdminSession();
      render();
      return;
    }
    try {
      await fetch(ADMIN_LOGOUT_ENDPOINT, {
        method: 'POST',
        headers: { accept: 'application/json', [ADMIN_CSRF_HEADER]: state.admin.csrfToken },
        cache: 'no-store'
      });
    } finally {
      clearAdminSession();
      state.status = '已退出管理员模式。';
      render();
    }
  }

  function normalizeLandCounts(value) {
    const input = Array.isArray(value) ? value : [13, 0, 0, 0, 0, 0, 0];
    let remaining = MAX_LANDS;
    return Array.from({ length: 7 }, (_, index) => {
      const count = Math.max(0, Math.floor(Number(input[index]) || 0));
      const limited = Math.min(count, remaining);
      remaining -= limited;
      return limited;
    });
  }

  function normalizeTotalExperience(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  }

  function normalizeFarmProfile(profile) {
    if (!profile || typeof profile !== 'object') return null;
    const normalized = {};
    if (Object.prototype.hasOwnProperty.call(profile, 'currentTotalExp')) {
      const totalExperience = Number(profile.currentTotalExp);
      if (Number.isFinite(totalExperience) && totalExperience >= 0) normalized.currentTotalExp = Math.floor(totalExperience);
    }
    if (Array.isArray(profile.landCounts)) normalized.landCounts = normalizeLandCounts(profile.landCounts);
    return Object.keys(normalized).length ? normalized : null;
  }

  function applyFarmProfile(profile) {
    const normalized = normalizeFarmProfile(profile);
    if (!normalized) return false;
    let changed = false;
    if (Object.prototype.hasOwnProperty.call(normalized, 'currentTotalExp')
      && state.config.currentTotalExp !== normalized.currentTotalExp) {
      state.config.currentTotalExp = normalized.currentTotalExp;
      changed = true;
    }
    if (Array.isArray(normalized.landCounts)
      && normalized.landCounts.some((count, index) => count !== state.config.landCounts[index])) {
      state.config.landCounts = normalized.landCounts;
      changed = true;
    }
    return changed;
  }

  function farmProfileStatusSuffix(profile) {
    const fields = [];
    if (profile && Object.prototype.hasOwnProperty.call(profile, 'currentTotalExp')) fields.push('经验');
    if (profile && Array.isArray(profile.landCounts)) fields.push('土地');
    return fields.length ? `，${fields.join('和')}已同步` : '';
  }

  function toUsd(raw) {
    const value = Number(raw);
    return Number.isFinite(value) ? value / UNIT_PER_USD : 0;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
          const store = db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'id' });
          store.createIndex('capturedAt', 'capturedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB 打开失败'));
    });
    return dbPromise;
  }

  async function putSnapshot(snapshot) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('历史保存失败'));
    });
    await refreshHistoryCount();
  }

  async function allSnapshots() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
      const request = tx.objectStore(SNAPSHOT_STORE).getAll();
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error || new Error('历史读取失败'));
    });
  }

  function currentVerificationScope() {
    if (state.view === 'settings' && state.admin.loginOpen) return 'admin';
    if (state.view === 'history') return 'history';
    return state.view === 'table' && state.trendModalSeedId ? 'trend:' + state.trendModalSeedId : '';
  }

  function verificationSlot(name, prompt = '') {
    return `<div class="verification-slot" data-verification-slot="${name}" data-verification-prompt="${escapeHtml(prompt)}" hidden>
      <p data-verification-message role="status"></p><div data-verification-widget></div>
    </div>`;
  }

  function runVerification(scope, siteKey, action) {
    if (scope !== currentVerificationScope()) return Promise.reject(new DOMException('已取消验证', 'AbortError'));
    if (activeVerification?.scope === scope) return activeVerification.promise;
    const name = scope.startsWith('trend:') ? 'trend' : scope;
    const host = document.querySelector(`[data-verification-slot="${name}"]`);
    if (!host || !window.HYBTurnstile || !siteKey) return Promise.reject(new Error('安全验证暂时不可用，请重试。'));
    activeVerification?.controller.abort();
    const controller = new AbortController();
    const attempt = { scope, controller };
    activeVerification = attempt;
    attempt.promise = window.HYBTurnstile.run(host, siteKey, action, controller.signal).finally(() => {
      if (activeVerification === attempt) activeVerification = null;
    });
    return attempt.promise;
  }

  function verificationError(code, retryAfter) {
    if (code === 'turnstile_rate_limited') return `安全验证请求过多，请 ${retryAfter || 60} 秒后重试。`;
    if (code === 'turnstile_unavailable') return '安全验证暂时不可用，请重试。';
    return '安全验证未完成，请重试。';
  }

  function updateTrendHistoryProgress(scope) {
    if (!scope.startsWith('trend:') || scope !== currentVerificationScope()) return;
    const progress = document.querySelector('[data-trend-history-progress]');
    if (!progress) return;
    progress.hidden = !state.trendHistoryLoading;
    progress.textContent = historyVerification?.scope === scope ? '等待验证' : progress.dataset.trendHistoryProgress;
  }

  function verifyHistory(scope, siteKey) {
    if (historyVerification?.scope === scope) return historyVerification.promise;
    const attempt = { scope };
    historyVerification = attempt;
    updateTrendHistoryProgress(scope);
    attempt.promise = runVerification(scope, siteKey, 'history_access').then(async (turnstileToken) => {
      const response = await fetch(HISTORY_VERIFY_ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
        cache: 'no-store', body: JSON.stringify({ turnstileToken })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        throw new Error(verificationError(data.error, Number(response.headers.get('retry-after'))));
      }
    }).finally(() => {
      if (historyVerification !== attempt) return;
      historyVerification = null;
      updateTrendHistoryProgress(scope);
    });
    return attempt.promise;
  }

  async function fetchHistoryData(endpoint, scope, readyForVerification) {
    const request = async () => {
      const response = await fetch(endpoint, { headers: { accept: 'application/json' }, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    };
    let { response, data } = await request();
    if (response.status === 403 && data.error === 'history_verification_required') {
      if (readyForVerification) await readyForVerification.catch(() => {});
      await verifyHistory(scope, data.siteKey || turnstileSiteKey);
      if (scope !== currentVerificationScope()) throw new DOMException('已取消查询', 'AbortError');
      ({ response, data } = await request());
    }
    if (!response.ok || data.ok === false) {
      const retryAfter = Number(response.headers.get('retry-after')) || 60;
      if (response.status === 429) throw new Error(`查询太频繁，请 ${retryAfter} 秒后重试。`);
      if (data.error === 'history_busy') throw new Error('云端历史暂时繁忙，请稍后重试。');
      if (data.error === 'history_verification_required') throw new Error('安全验证未完成，请重试。');
      throw new Error('云端历史暂时无法读取，请重试。');
    }
    return { ...data, cachedAt: Number(response.headers.get('x-hyb-history-cached-at')) || 0 };
  }

  async function loadHistoryAlerts(force) {
    if (state.historyLoading) return;
    if (!force && state.historyAlerts && Date.now() - state.historyLoadedAt < 60 * 1000) return;
    state.historyLoading = true;
    state.historyError = '';
    try {
      const localHistory = allSnapshots().then((snapshots) => {
        const local = buildSnapshotChangeHistory(snapshots, HISTORY_ANOMALY_THRESHOLD);
        state.historyAlerts = { cloud: state.historyAlerts?.cloud || emptyHistoryResult(), local };
        if (state.view === 'history') render();
      });
      const [cloudResult, localSnapshots] = await Promise.allSettled([
        fetchCloudHistoryAlerts('', localHistory),
        localHistory
      ]);
      const cloud = cloudResult.status === 'fulfilled'
        ? cloudResult.value
        : state.historyAlerts?.cloud || emptyHistoryResult();
      state.historyAlerts = { cloud, local: state.historyAlerts?.local || emptyHistoryResult() };
      if (cloudResult.status === 'fulfilled') state.historyLoadedAt = Date.now();
      const errors = [];
      if (cloudResult.status === 'rejected' && cloudResult.reason?.name !== 'AbortError') {
        errors.push(String(cloudResult.reason?.message || '云端历史暂时无法读取，请重试。'));
      }
      if (localSnapshots.status === 'rejected') errors.push('本地历史暂时无法读取。');
      state.historyError = errors.join(' ');
    } finally {
      state.historyLoading = false;
    }
  }

  async function refreshCachedLocalHistory() {
    if (!state.historyAlerts) return;
    const localSnapshots = await allSnapshots();
    state.historyAlerts = {
      cloud: state.historyAlerts.cloud || emptyHistoryResult(),
      local: buildSnapshotChangeHistory(localSnapshots, HISTORY_ANOMALY_THRESHOLD)
    };
    state.historyLoadedAt = Date.now();
  }

  async function fetchCloudHistoryAlerts(before = '', readyForVerification) {
    const endpoint = CLOUD_HISTORY_ENDPOINT + (before ? '?before=' + encodeURIComponent(before) : '');
    const data = await fetchHistoryData(endpoint, 'history', readyForVerification);
    if (!Array.isArray(data.snapshots)) return normalizeHistoryResult(data);
    return {
      snapshots: data.snapshots.map(snapshotHistoryRow).filter(Boolean),
      nextCursor: String(data.nextCursor || ''),
      cachedAt: data.cachedAt
    };
  }

  async function loadNextHistoryPage() {
    if (state.historyLoading) return;
    const cloud = state.historyAlerts?.cloud;
    if (cloud?.nextCursor) {
      state.historyLoading = true;
      state.historyError = '';
      render();
      try {
        const page = await fetchCloudHistoryAlerts(cloud.nextCursor);
        state.historyAlerts.cloud = {
          ...page, snapshots: [...cloud.snapshots, ...page.snapshots], cachedAt: page.cachedAt || cloud.cachedAt
        };
      } catch (error) {
        if (error?.name !== 'AbortError') state.historyError = error.message;
        return;
      } finally {
        state.historyLoading = false;
        if (state.historyError && state.view === 'history') render();
      }
    }
    state.historyVisibleCount += HISTORY_PAGE_SIZE;
    if (state.view === 'history') render();
  }

  function normalizeTrendHistoryWindow(value) {
    const normalized = String(value || '').trim().toLowerCase();
    if (normalized === '1d') return '24h';
    return ['1h', '6h', '12h', '24h', '3d', '7d', '30d', '90d', 'all'].includes(normalized)
      ? normalized
      : '';
  }

  function trendHistoryWindowMilliseconds(value) {
    const normalized = normalizeTrendHistoryWindow(value);
    if (normalized === 'all') return Number.POSITIVE_INFINITY;
    const hours = {
      '1h': 1,
      '6h': 6,
      '12h': 12,
      '24h': 24,
      '3d': 72,
      '7d': 168,
      '30d': 720,
      '90d': 2160
    }[normalized];
    return Number.isFinite(hours) ? hours * CHART_TIME.HOUR_MS : 0;
  }

  function trendHistoryWindowForMilliseconds(value) {
    const requestedMs = Number(value);
    if (!Number.isFinite(requestedMs)) return 'all';
    const minimumMs = Math.max(CHART_TIME.HOUR_MS, requestedMs);
    return ['1h', '6h', '12h', '24h', '3d', '7d', '30d', '90d']
      .find((windowValue) => trendHistoryWindowMilliseconds(windowValue) >= minimumMs) || 'all';
  }

  function trendHistoryWindowForScale(value) {
    const normalized = normalizeTrendHistoryWindow(value);
    return normalized === '24h' ? '24h' : normalized || '24h';
  }

  function initialTrendHistoryWindow() {
    const configured = trendHistoryWindowForScale(trendWindowLabel());
    return configured === '1h' ? '6h' : configured;
  }

  function trendHistoryCacheKey(seedId, windowValue, block = null) {
    return `${seedId}:${normalizeTrendHistoryWindow(windowValue)}${block == null ? '' : ':' + block}`;
  }

  function cachedTrendHistoryForSeed(seedId, requestedWindow) {
    const requestedMs = trendHistoryWindowMilliseconds(requestedWindow);
    const entries = Object.values(state.trendHistoryCache || {})
      .filter((entry) => entry && entry.seedId === seedId && entry.result && entry.block == null)
      .filter((entry) => requestedMs > SERIES_DETAIL_MS || !entry.aggregate)
      .filter((entry) => Number(entry.windowMs) >= requestedMs || requestedMs === Number.POSITIVE_INFINITY && entry.window === 'all')
      .sort((left, right) => Number(left.windowMs) - Number(right.windowMs));
    return entries[0] || null;
  }

  function widestCachedTrendHistoryForSeed(seedId) {
    return Object.values(state.trendHistoryCache || {})
      .filter((entry) => entry && entry.seedId === seedId && entry.result && entry.block == null)
      .sort((left, right) => Number(right.windowMs) - Number(left.windowMs))[0] || null;
  }

  async function loadCropTrendHistory(seedId, windowValue, force, block = null) {
    if (!SEED_BY_ID[seedId]) return false;
    const normalizedWindow = normalizeTrendHistoryWindow(windowValue) || initialTrendHistoryWindow();
    const cacheKey = trendHistoryCacheKey(seedId, normalizedWindow, block);
    if (!force && (block == null ? cachedTrendHistoryForSeed(seedId, normalizedWindow) : state.trendHistoryCache[cacheKey])) return false;
    if (trendHistoryRequests[cacheKey]) return trendHistoryRequests[cacheKey];

    state.trendHistoryLoading = true;
    state.trendHistoryError = '';
    const request = (async () => {
      try {
        const endpoint = `${CLOUD_PRICE_SERIES_ENDPOINT}?seedId=${encodeURIComponent(seedId)}&window=${encodeURIComponent(normalizedWindow)}${block == null ? '' : '&block=' + block}`;
        const data = await fetchHistoryData(endpoint, 'trend:' + seedId);
        state.trendHistoryCache[cacheKey] = {
          seedId,
          window: normalizedWindow,
          windowMs: trendHistoryWindowMilliseconds(normalizedWindow),
          block,
          aggregate: Boolean(data.aggregate),
          cachedAt: data.cachedAt,
          result: normalizeHistoryResult(data)
        };
        const detailKeys = Object.keys(state.trendHistoryCache).filter(key => state.trendHistoryCache[key].block != null);
        detailKeys.slice(0, Math.max(0, detailKeys.length - 36)).forEach(key => delete state.trendHistoryCache[key]);
        if (lastFailedTrendQuery?.cacheKey === cacheKey) lastFailedTrendQuery = null;
        return true;
      } catch (error) {
        if (error?.name !== 'AbortError' && state.trendModalSeedId === seedId) {
          state.trendHistoryError = String(error?.message || '云端曲线暂时无法读取。');
          lastFailedTrendQuery = { cacheKey, seedId, window: normalizedWindow, block };
        }
        return false;
      } finally {
        delete trendHistoryRequests[cacheKey];
        state.trendHistoryLoading = Object.keys(trendHistoryRequests).length > 0;
      }
    })();
    trendHistoryRequests[cacheKey] = request;
    return request;
  }

  function buildSnapshotChangeHistory(snapshots, threshold) {
    const rows = (Array.isArray(snapshots) ? snapshots : [])
      .map(snapshotHistoryRow)
      .filter(Boolean)
      .sort((a, b) => a.capturedAt - b.capturedAt);
    const previousBySeed = {};
    const groupsBySeed = {};
    const seriesBySeed = {};
    rows.forEach((row) => {
      Object.keys(row.prices).forEach((seedId) => {
        const currentPrice = Number(row.prices[seedId]);
        if (!Number.isFinite(currentPrice) || currentPrice < 0) return;
        const points = seriesBySeed[seedId] || (seriesBySeed[seedId] = []);
        points.push({ capturedAt: row.capturedAt, price: currentPrice, source: row.source, submissionId: 0 });
        const previous = previousBySeed[seedId];
        if (previous && previous.price > 0) {
          const changeRate = ((currentPrice - previous.price) / previous.price) * 100;
          if (Number.isFinite(changeRate) && Math.abs(changeRate) >= threshold) {
            const events = groupsBySeed[seedId] || (groupsBySeed[seedId] = []);
            events.push({
              capturedAt: row.capturedAt,
              previousCapturedAt: previous.capturedAt,
              previousPrice: previous.price,
              currentPrice,
              changeRate,
              source: row.source,
              submissionId: 0
            });
          }
        }
        previousBySeed[seedId] = { price: currentPrice, capturedAt: row.capturedAt };
      });
    });
    return normalizeHistoryResult({
      threshold,
      totalSnapshots: rows.length,
      groups: Object.keys(groupsBySeed).map((seedId) => ({ seedId, events: groupsBySeed[seedId] })),
      series: Object.keys(seriesBySeed).map((seedId) => ({ seedId, points: seriesBySeed[seedId] }))
    });
  }

  function snapshotHistoryRow(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return null;
    const capturedAt = Number(snapshot.capturedAt);
    const prices = snapshot.prices && snapshot.prices.shop ? snapshot.prices.shop : snapshot.prices;
    if (!Number.isFinite(capturedAt) || capturedAt <= 0 || !prices || typeof prices !== 'object') return null;
    return {
      capturedAt,
      source: String(snapshot.source || 'local'),
      prices: cleanPriceMap(prices)
    };
  }

  function normalizeHistoryResult(data) {
    const threshold = Number(data && data.threshold) || HISTORY_ANOMALY_THRESHOLD;
    const totalSnapshots = Number(data && data.totalSnapshots) || 0;
    const groups = Array.isArray(data && data.groups) ? data.groups : [];
    let eventCount = 0;
    const normalizedGroups = groups.map((group) => {
      const seedId = String(group && group.seedId || '');
      const events = (Array.isArray(group && group.events) ? group.events : [])
        .map(normalizeHistoryEvent)
        .filter(Boolean)
        .sort((a, b) => b.capturedAt - a.capturedAt);
      eventCount += events.length;
      return { seedId, events };
    }).filter((group) => group.seedId && group.events.length)
      .sort((a, b) => seedSortOrder(a.seedId) - seedSortOrder(b.seedId));
    const series = normalizeHistorySeries(data && data.series);
    return { threshold, totalSnapshots, eventCount, groups: normalizedGroups, series };
  }

  function normalizeHistorySeries(series) {
    return (Array.isArray(series) ? series : []).map((item) => {
      const seedId = String(item && item.seedId || '');
      const points = (Array.isArray(item && item.points) ? item.points : [])
        .map(normalizeHistoryPoint)
        .filter(Boolean)
        .sort((a, b) => a.capturedAt - b.capturedAt);
      return { seedId, points };
    }).filter((item) => item.seedId && item.points.length)
      .sort((a, b) => seedSortOrder(a.seedId) - seedSortOrder(b.seedId));
  }

  function normalizeHistoryPoint(point) {
    const capturedAt = Number(point && point.capturedAt);
    const price = Number(point && point.price);
    if (!Number.isFinite(capturedAt) || !Number.isFinite(price)) return null;
    return {
      capturedAt,
      price,
      source: String(point && point.source || ''),
      submissionId: Number(point && point.submissionId) || 0
    };
  }

  function emptyHistoryResult() {
    return { threshold: HISTORY_ANOMALY_THRESHOLD, totalSnapshots: 0, eventCount: 0, groups: [], series: [] };
  }

  function normalizeHistoryEvent(event) {
    const capturedAt = Number(event && event.capturedAt);
    const previousCapturedAt = Number(event && event.previousCapturedAt);
    const previousPrice = Number(event && event.previousPrice);
    const currentPrice = Number(event && event.currentPrice);
    const changeRate = Number(event && event.changeRate);
    if (!Number.isFinite(capturedAt) || !Number.isFinite(previousPrice) || !Number.isFinite(currentPrice) || !Number.isFinite(changeRate)) return null;
    return {
      capturedAt,
      acceptedAt: Number(event && event.acceptedAt) || 0,
      previousCapturedAt: Number.isFinite(previousCapturedAt) ? previousCapturedAt : 0,
      previousPrice,
      currentPrice,
      changeRate,
      source: String(event && event.source || ''),
      submissionId: Number(event && event.submissionId) || 0
    };
  }

  function seedSortOrder(seedId) {
    const seed = SEED_BY_ID[seedId];
    return seed ? seed.sortOrder : 9999;
  }

  async function refreshHistoryCount() {
    try {
      const db = await openDb();
      state.historyCount = await new Promise((resolve, reject) => {
        const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
        const request = tx.objectStore(SNAPSHOT_STORE).count();
        request.onsuccess = () => resolve(Number(request.result) || 0);
        request.onerror = () => reject(request.error || new Error('历史数量读取失败'));
      });
    } catch (error) {
      state.error = String(error && error.message || error);
    }
  }

  function isValidVisitorId(value) {
    return VISITOR_ID_PATTERN.test(String(value || '').trim());
  }

  function createVisitorId() {
    const cryptoApi = window.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
    if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      cryptoApi.getRandomValues(bytes);
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
    return `visitor-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function readStoredVisitorId() {
    if (isValidVisitorId(memoryVisitorId)) return memoryVisitorId;
    try {
      const value = String(window.localStorage.getItem(VISITOR_ID_STORAGE_KEY) || '').trim();
      if (isValidVisitorId(value)) {
        memoryVisitorId = value;
        return value;
      }
    } catch (_) {
      // Private browsing or storage restrictions use the page-lifetime fallback below.
    }
    return memoryVisitorId;
  }

  function rememberVisitorId(visitorId) {
    if (!isValidVisitorId(visitorId)) return;
    memoryVisitorId = visitorId;
    try {
      window.localStorage.setItem(VISITOR_ID_STORAGE_KEY, visitorId);
    } catch (_) {
      // Private browsing or storage restrictions must not block the dashboard.
    }
  }

  function normalizeVisitorCount(value) {
    const count = Number(value);
    return Number.isFinite(count) && count >= 0 ? Math.floor(count) : null;
  }

  function formatVisitorCount(value) {
    const count = normalizeVisitorCount(value);
    return count === null ? '累计访客：—' : `累计访客：${count.toLocaleString('zh-CN')}`;
  }

  function setVisitorCount(value) {
    state.visitorCount = normalizeVisitorCount(value);
    const element = document.querySelector('[data-visitor-count]');
    if (element) element.textContent = formatVisitorCount(state.visitorCount);
  }

  async function loadVisitorUsage() {
    if (visitorUsageLoading) return;
    visitorUsageLoading = true;
    try {
      const storedVisitorId = readStoredVisitorId();
      if (!storedVisitorId) {
        const visitorId = createVisitorId();
        try {
          const response = await fetch(VISITOR_USAGE_ENDPOINT, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ visitorId })
          });
          const data = await response.json().catch(() => ({}));
          const count = normalizeVisitorCount(data && data.visitors);
          if (response.ok && data && data.ok !== false && count !== null) {
            rememberVisitorId(visitorId);
            setVisitorCount(count);
            return;
          }
        } catch (_) {
          // Fall through to a fresh read so a usage outage never affects the dashboard.
        }
      }

      const response = await fetch(VISITOR_USAGE_ENDPOINT, {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setVisitorCount(data && data.visitors);
    } catch (_) {
      // Visitor statistics are optional and must not affect the dashboard.
    } finally {
      visitorUsageLoading = false;
    }
  }

  function clearVisitorUsageRefreshTimer() {
    if (visitorUsageTimer) window.clearTimeout(visitorUsageTimer);
    visitorUsageTimer = null;
  }

  function scheduleVisitorUsageRefresh() {
    clearVisitorUsageRefreshTimer();
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    visitorUsageTimer = window.setTimeout(() => {
      visitorUsageTimer = null;
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      void loadVisitorUsage();
      scheduleVisitorUsageRefresh();
    }, VISITOR_USAGE_REFRESH_INTERVAL_MS);
  }

  function handleVisitorUsageWake() {
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    void loadVisitorUsage();
    scheduleVisitorUsageRefresh();
  }

  function schedulePriceTrendRetry(windowValue) {
    const normalizedWindow = ['1h', '6h', '12h', '24h', '7d', '30d'].includes(windowValue) ? windowValue : '';
    if (!normalizedWindow || priceWindowRetryTimers[normalizedWindow]) return;
    priceWindowRetryTimers[normalizedWindow] = window.setTimeout(() => {
      delete priceWindowRetryTimers[normalizedWindow];
      if (document.visibilityState && document.visibilityState !== 'visible') {
        schedulePriceTrendRetry(normalizedWindow);
        return;
      }
      loadCloudPriceTrend(normalizedWindow, true).then((changed) => {
        if (changed) render();
      });
    }, PRICE_TREND_RETRY_MS);
  }

  function clearPriceTrendRetry(windowValue) {
    const timer = priceWindowRetryTimers[windowValue];
    if (!timer) return;
    window.clearTimeout(timer);
    delete priceWindowRetryTimers[windowValue];
  }

  function installVisitorUsageLifecycleListeners() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') handleVisitorUsageWake();
      else clearVisitorUsageRefreshTimer();
    });
    window.addEventListener('focus', handleVisitorUsageWake);
    window.addEventListener('pageshow', handleVisitorUsageWake);
    window.addEventListener('online', handleVisitorUsageWake);
    scheduleVisitorUsageRefresh();
  }

  async function clearHistory() {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('历史清空失败'));
    });
    state.historyCount = 0;
    state.historyAlerts = null;
    state.historyVisibleCount = HISTORY_PAGE_SIZE;
    state.historyExpandedKey = '';
  }

  async function importSnapshotFromHash() {
    if (!location.hash.startsWith('#snapshot=')) return;
    if (!priceCaptureIsEnabled()) {
      history.replaceState(null, '', location.pathname + location.search);
      state.status = syncDisabledMessage();
      setSyncStatus('warning', syncDisabledMessage());
      return;
    }
    try {
      const encoded = location.hash.slice('#snapshot='.length);
      const snapshot = JSON.parse(decodeBase64Url(encoded));
      if (!userscriptVersionSupported(snapshot.scriptVersion, requiredUserscriptVersion())) {
        markUserscriptVersion(snapshot.scriptVersion);
        const message = userscriptUpdateMessage(snapshot.scriptVersion, requiredUserscriptVersion());
        setSyncStatus('error', message);
        state.status = message;
        history.replaceState(null, '', location.pathname + location.search);
        renderUserscriptLink();
        render();
        return;
      }
      await applySnapshot(snapshot);
      history.replaceState(null, '', location.pathname + location.search);
      state.status = `已导入 ${formatTime(state.lastImportedAt)} 的抓取快照${farmProfileStatusSuffix(snapshot.farmProfile)}。`;
    } catch (error) {
      state.error = `导入失败：${String(error && error.message || error)}`;
    }
  }

  async function applySnapshot(snapshot) {
    const capturedAt = Number(snapshot.capturedAt) || Date.now();
    const prices = snapshot.prices || {};
    const priceChangeRates = snapshot.priceChangeRates || snapshot.changeRates || snapshot.priceRates || {};
    const priceTrends = snapshot.priceTrends || snapshot.trends || {};
    const priceChangeWindows = snapshot.priceChangeWindows || {};
    applyFarmProfile(snapshot.farmProfile);
    if (prices.shop) {
      state.previousPrices.shop = Object.assign({}, state.prices.shop || {});
      state.prices.shop = cleanPriceMap(prices.shop);
      state.priceChangeRates.shop = cleanSignedNumberMap(priceChangeRates.shop || {});
      state.priceTrends.shop = cleanTrendMap(priceTrends.shop || {});
      state.priceWindowCache = mergePriceWindowCache(state.priceWindowCache, priceChangeWindows);
    }
    state.lastImportedAt = capturedAt;
    const sourceUpdatedAt = Number(snapshot.sourceUpdatedAt) || capturedAt;
    state.priceSyncObservedAt = Math.max(Number(state.priceSyncObservedAt) || 0, sourceUpdatedAt);
    state.priceSyncNextAllowedAt = nextFixedPriceCaptureAt(capturedAt, state.siteConfig && state.siteConfig.priceCaptureMinute);
    state.priceOrigin = 'local';
    state.config.source = 'shop';
    state.pendingUploadSnapshot = snapshot;
    state.scriptMissing = false;
    setSyncStatus('success', `已同步 · ${formatTime(capturedAt)}`);
    snapshot.id = snapshot.id || `snapshot:${capturedAt}`;
    snapshot.capturedAt = capturedAt;
    await putSnapshot(snapshot);
    await refreshCachedLocalHistory();
    saveState();
    handlePriceAlertsForNewData();
    if (state.config.autoUploadPrices) queueCloudSubmission(snapshot);
  }

  async function loadCloudDefaultPrices(renderAfter, force = false) {
    let changed = false;
    let published = null;
    try {
      const response = await fetch(CLOUD_DEFAULT_ENDPOINT, {
        headers: { accept: 'application/json', ...(force ? { 'cache-control': 'no-cache' } : {}) },
        cache: force ? 'no-cache' : 'default',
        signal: AbortSignal.timeout(8000)
      });
      if (response.ok) published = (await response.json())?.snapshot;
    } catch (_) {}

    try {
      const catalogPrices = cropCatalog?.priceSnapshot;
      const sourceTime = (snapshot) => Number(snapshot?.sourceUpdatedAt || snapshot?.capturedAt) || 0;
      const snapshot = catalogPrices?.matched > 0
        && (!published || (sourceTime(catalogPrices) >= sourceTime(published)
          && Number(catalogPrices.capturedAt) > Number(published.capturedAt))) ? catalogPrices : published;
      if (!snapshot) return false;
      const prices = snapshot && snapshot.prices && snapshot.prices.shop;
      const priceChangeRates = snapshot && (snapshot.priceChangeRates || snapshot.changeRates || snapshot.priceRates);
      const priceTrends = snapshot && (snapshot.priceTrends || snapshot.trends);
      const priceChangeWindows = snapshot && snapshot.priceChangeWindows;
      const cloudHistoryCount = Number(published?.historySnapshotCount ?? snapshot.historySnapshotCount);
      const cleanCloudTrends = cleanTrendMap((priceTrends && priceTrends.shop) || {});
      const cleanCloudWindows = cleanPriceWindowCache(priceChangeWindows || {});
      const cloudCapturedAt = Number(snapshot && snapshot.capturedAt) || 0;
      const cloudSourceUpdatedAt = Number(snapshot && snapshot.sourceUpdatedAt) || cloudCapturedAt;
      const previousObservedAt = Number(state.priceSyncObservedAt) || 0;
      if (cloudSourceUpdatedAt) {
        const previousNextAllowedAt = Number(state.priceSyncNextAllowedAt) || 0;
        state.priceSyncObservedAt = Math.max(previousObservedAt, cloudSourceUpdatedAt);
        if (cloudSourceUpdatedAt >= previousObservedAt) {
          state.priceSyncNextAllowedAt = nextFixedPriceCaptureAt(
            cloudCapturedAt || cloudSourceUpdatedAt,
            state.siteConfig && state.siteConfig.priceCaptureMinute
          );
        }
        changed = changed
          || state.priceSyncObservedAt !== previousObservedAt
          || state.priceSyncNextAllowedAt !== previousNextAllowedAt;
      }
      if (Number.isFinite(cloudHistoryCount) && cloudHistoryCount >= 0) {
        const normalizedCloudHistoryCount = Math.floor(cloudHistoryCount);
        if (state.cloudHistoryCount !== normalizedCloudHistoryCount) {
          state.cloudHistoryCount = normalizedCloudHistoryCount;
          changed = true;
        }
      }
      if (cloudCapturedAt && state.cloudDefaultAt !== cloudCapturedAt) {
        state.cloudDefaultAt = cloudCapturedAt;
        changed = true;
      }
      const isNewerCloud = cloudCapturedAt > (Number(state.lastImportedAt) || 0)
        && cloudSourceUpdatedAt >= previousObservedAt;
      const sameCaptureHasImprovedTrends = cloudCapturedAt === (Number(state.lastImportedAt) || 0)
        && PRICE_ALERT.shouldUseCloudTrendMap(state.priceTrends.shop, cleanCloudTrends, Object.keys(prices || {}));
      if (prices && sameCaptureHasImprovedTrends) {
        state.priceTrends.shop = cleanCloudTrends;
        state.priceWindowCache = mergePriceWindowCache(state.priceWindowCache, cleanCloudWindows);
        state.status = `已补全云端 24h 价格趋势：${formatTime(cloudCapturedAt)}。`;
        saveState();
        handlePriceAlertsForNewData();
        changed = true;
      } else if (prices && (!hasShopPrices() || isNewerCloud)) {
        state.previousPrices.shop = Object.assign({}, state.prices.shop || {});
        state.prices.shop = cleanPriceMap(prices);
        state.priceChangeRates.shop = cleanSignedNumberMap((priceChangeRates && priceChangeRates.shop) || {});
        state.priceTrends.shop = cleanCloudTrends;
        state.priceWindowCache = mergePriceWindowCache(state.priceWindowCache, cleanCloudWindows);
        state.lastImportedAt = cloudCapturedAt;
        state.priceOrigin = 'cloud';
        state.config.source = 'shop';
        setSyncStatus('success', `已同步 · ${formatTime(cloudCapturedAt)}`);
        state.status = `使用云端默认价格：${formatTime(state.lastImportedAt)}。`;
        saveState();
        handlePriceAlertsForNewData();
        changed = true;
      }
      const shouldUseCloudWindows = Object.keys(cleanCloudWindows).length
        && (!hasShopPrices() || isNewerCloud || cloudCapturedAt === (Number(state.lastImportedAt) || 0));
      if (shouldUseCloudWindows) {
        Object.keys(cleanCloudWindows).forEach((windowValue) => {
          replacePriceWindowCache(windowValue, cleanCloudWindows[windowValue]);
        });
      }
    } catch (_) {
      // Cloud defaults are only a fallback; local use should keep working offline.
    }
    if (changed && renderAfter) render();
    return changed;
  }

  function applyCropCatalog(catalog) {
    const completedAt = Number(catalog?.completedAt);
    const crops = catalog?.crops;
    if (!CATALOG_VERSION_PATTERN.test(catalog?.version || '') || !Array.isArray(crops) || !crops.length
        || !Number.isSafeInteger(completedAt) || completedAt <= (cropCatalog?.completedAt || 0)
        || crops.some((crop) => typeof crop?.id !== 'string' || !CROP_ID_PATTERN.test(crop.id)
          || typeof crop.name !== 'string' || !Number.isFinite(Number(crop.growthTime)))
        || new Set(crops.map((crop) => crop.id)).size !== crops.length) return false;
    if (catalog.version !== cropCatalog?.version) {
      SEEDS = crops.map((crop) => normalizeSeed({
        ...crop, iconUrl: `/api/crop-image/${catalog.version}/${crop.id}.png`
      }));
      for (const seed of SEEDS) SEED_BY_ID[seed.id] = seed;
    }
    cropCatalog = { ...catalog, completedAt };
    if (state.userscriptVersion) markUserscriptVersion(state.userscriptVersion);
    return true;
  }

  function loadCropCatalog(force = false) {
    if (cropCatalogRequest) return cropCatalogRequest;
    cropCatalogRequest = (async () => {
      try {
        const response = await fetch(CROP_CATALOG_ENDPOINT, {
          headers: { accept: 'application/json', ...(force ? { 'cache-control': 'no-cache' } : {}) },
          cache: force ? 'no-cache' : 'default',
          signal: AbortSignal.timeout(6000)
        });
        if (!response.ok) return false;
        const data = await response.json();
        if (!applyCropCatalog(data.catalog)) return false;
        try { localStorage.setItem(CROP_CATALOG_STORE_KEY, JSON.stringify(cropCatalog)); } catch (_) {}
        return true;
      } catch (_) {
        return false;
      } finally {
        cropCatalogCheckedAt = Date.now();
        cropCatalogRequest = null;
      }
    })();
    return cropCatalogRequest;
  }

  function requiredUserscriptVersion() {
    return cropCatalog ? CROP_SYNC_SCRIPT_VERSION : REQUIRED_USERSCRIPT_VERSION;
  }

  function cropSyncEnabled() {
    return priceCaptureIsEnabled() && cloudUploadIsEnabled();
  }

  function cropSyncScriptReady() {
    return state.scriptBridgeReady && userscriptVersionSupported(state.userscriptVersion, CROP_SYNC_SCRIPT_VERSION);
  }

  function cropSyncActive() {
    return cropSyncJob?.state === 'waiting' || cropSyncJob?.state === 'running';
  }

  function cropSyncFailureMessage(code, cropId) {
    const crop = SEED_BY_ID[cropId]?.name || cropId;
    const messages = {
      no_device: '暂时没有可用设备。请登录农场并启用新版脚本后重试。',
      cdk_login_required: '请登录农场后再试。',
      cdk_waiting: '农场访问受限，请打开农场完成排队。',
      catalog_incomplete: '农场返回的图鉴不完整。',
      invalid_catalog: '农场返回的图鉴不完整。',
      image_unavailable: crop ? `无法读取「${crop}」的作物图片。` : '无法读取作物图片。',
      invalid_image: crop ? `「${crop}」的作物图片校验失败。` : '作物图片校验失败。',
      prices_unavailable: '暂时读取不到交易所报价。',
      invalid_price: '交易所报价校验失败。',
      catalog_too_large: '作物资料超出单次更新容量。',
      crop_sync_disabled: '请在管理员控制中开启价格抓取和云端上传。',
      publication_failed: '发布失败，请稍后重试。',
      connection_lost: '采集设备已断开。'
    };
    return messages[code] || '作物同步服务暂时不可用，请稍后重试。';
  }

  function cropSyncStatusView() {
    const job = cropSyncJob;
    const last = job?.last || cropCatalog?.summary;
    const enabled = cropSyncEnabled();
    const busy = cropSyncStarting || cropSyncActive();
    const summary = last?.completedAt
      ? `上次更新 ${formatTime(last.completedAt)} · ${last.crops} 种作物 · ${last.images} 张图片 · ${last.quotes} 项报价`
      : '尚无全量更新记录';
    let status = '';
    if (cropSyncError) status = cropSyncError;
    else if (cropSyncStarting) status = '正在创建更新任务…';
    else if (job?.state === 'waiting') status = job.error
      ? `${cropSyncFailureMessage(job.error, job.cropId)} 等待可用设备接手。`
      : '等待可用设备开始采集…';
    else if (job?.state === 'running') {
      const labels = { catalog: '正在读取作物图鉴', prices: '正在读取交易所报价', images: '正在下载作物图片', publishing: '正在校验并发布新版作物资料' };
      const progress = job.total && ['catalog', 'images'].includes(job.phase) ? ` · ${job.completed} / ${job.total}` : '…';
      status = (labels[job.phase] || '正在更新作物资料') + progress;
    } else if (job?.state === 'failed') status = cropSyncFailureMessage(job.error, job.cropId);
    else if (!enabled) status = cropSyncFailureMessage('crop_sync_disabled');
    else if (job?.state === 'succeeded') status = '作物资料已更新。';
    return {
      status,
      summary,
      disabled: busy || !enabled,
      buttonText: busy ? '更新中…' : '一键更新作物'
    };
  }

  function updateCropSyncUi() {
    const status = document.getElementById('cropSyncStatus');
    if (!status) return;
    const view = cropSyncStatusView();
    if (status.textContent !== view.status) status.textContent = view.status;
    const summary = document.getElementById('cropSyncSummary');
    if (summary.textContent !== view.summary) summary.textContent = view.summary;
    const button = document.querySelector('[data-action="start-crop-sync"]');
    if (button) {
      button.disabled = view.disabled;
      button.textContent = view.buttonText;
    }
  }

  function offerCropSync() {
    const job = cropSyncJob;
    if (job?.state !== 'waiting' || !cropSyncEnabled() || !cropSyncScriptReady()
        || !(state.config.allowSyncNode || job.id === cropSyncOwnJobId)
        || Number(job.retryAt || 0) > Date.now() || (cropSyncBridgeRequest?.expiresAt || 0) > Date.now()
        || (cropSyncLastOffer?.jobId === job.id && Date.now() - cropSyncLastOffer.at < 4000)
        || (document.visibilityState && document.visibilityState !== 'visible')) return;
    cropSyncDeviceId ||= crypto.randomUUID();
    const id = crypto.randomUUID();
    cropSyncBridgeRequest = { id, expiresAt: Date.now() + 95_000 };
    cropSyncLastOffer = { jobId: job.id, at: Date.now() };
    window.postMessage({
      type: CROP_SYNC_BRIDGE_REQUEST, requestId: id, jobId: job.id, deviceId: cropSyncDeviceId
    }, location.origin);
  }

  function pollCropSync() {
    if (cropSyncStatusRequest) return cropSyncStatusRequest;
    cropSyncStatusRequest = (async () => {
      try {
        const response = await fetch(CROP_SYNC_ENDPOINT, {
          headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(6000)
        });
        if (response.ok) {
          const data = await response.json();
          cropSyncJob = data.job;
          offerCropSync();
        }
      } catch (_) {
        // A temporary disconnection leaves the last known status in view.
      } finally {
        cropSyncStatusRequest = null;
        updateCropSyncUi();
      }
    })();
    return cropSyncStatusRequest;
  }

  async function refreshCropSyncPage(forceCatalog = false) {
    window.clearTimeout(cropSyncTimer);
    if (!appReady || (document.visibilityState && document.visibilityState !== 'visible')) return;
    const watch = (state.view === 'settings' && state.admin.authenticated) || state.config.allowSyncNode
      || (cropSyncOwnJobId && (!cropSyncJob || (cropSyncActive() && cropSyncJob.id === cropSyncOwnJobId)));
    if (watch && !cropSyncStarting) await pollCropSync();
    const publishedAt = Number(cropSyncJob?.last?.completedAt) || 0;
    const pendingCatalog = publishedAt > (cropCatalog?.completedAt || 0);
    if (forceCatalog || pendingCatalog || Date.now() - cropCatalogCheckedAt > 60_000) {
      const changed = await loadCropCatalog(forceCatalog || pendingCatalog);
      if (changed) {
        state.historyLoadedAt = 0;
        await loadCloudDefaultPrices(false, true);
        scheduleAutoRefresh();
        if (state.view === 'history') await loadHistoryAlerts(true);
        if (state.view !== 'settings') render();
      }
    }
    updateCropSyncUi();
    window.clearTimeout(cropSyncTimer);
    cropSyncTimer = window.setTimeout(refreshCropSyncPage, watch ? (cropSyncActive() ? 4000 : 12_000) : 60_000);
  }

  async function startCropSync() {
    if (!state.admin.authenticated || !cropSyncEnabled() || cropSyncStarting || cropSyncActive()) return;
    cropSyncStarting = true;
    cropSyncError = '';
    updateCropSyncUi();
    try {
      if (cropSyncStatusRequest) await cropSyncStatusRequest;
      cropSyncDeviceId ||= crypto.randomUUID();
      const response = await fetch(ADMIN_CROP_SYNC_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [ADMIN_CSRF_HEADER]: state.admin.csrfToken },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ deviceId: cropSyncScriptReady() ? cropSyncDeviceId : '' })
      });
      const data = await response.json();
      if (response.status === 401 || (response.status === 403 && data.error !== 'crop_sync_disabled')) {
        clearAdminSession('管理员会话已失效，请重新登录后更新作物。');
        render();
      } else if (!response.ok || !data.job) {
        cropSyncError = cropSyncFailureMessage(data.error);
      } else {
        cropSyncJob = data.job;
        cropSyncOwnJobId = data.job.id;
        try {
          sessionStorage.setItem(CROP_SYNC_TAB_KEY, JSON.stringify({ jobId: cropSyncOwnJobId, deviceId: cropSyncDeviceId }));
        } catch (_) {}
        offerCropSync();
      }
    } catch (_) {
      cropSyncError = cropSyncFailureMessage('crop_sync_unavailable');
    } finally {
      cropSyncStarting = false;
      updateCropSyncUi();
      void refreshCropSyncPage();
    }
  }

  function installCropSyncLifecycleListeners() {
    const wake = () => { void refreshCropSyncPage(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    window.addEventListener('pageshow', wake);
    wake();
  }

  async function loadCloudPriceTrend(windowValue, force) {
    const normalizedWindow = ['1h', '6h', '12h', '24h', '7d', '30d'].includes(windowValue) ? windowValue : '24h';
    if (!force && state.priceWindowCache && Object.prototype.hasOwnProperty.call(state.priceWindowCache, normalizedWindow)) {
      return false;
    }
    if (priceWindowRequests[normalizedWindow]) return priceWindowRequests[normalizedWindow];

    const request = (async () => {
      try {
        const endpoint = `${PRICE_TREND_ENDPOINT}${encodeURIComponent(normalizedWindow)}`;
        const response = await fetch(endpoint, {
          headers: { accept: 'application/json' },
          cache: force ? 'reload' : 'default'
        });
        if (!response.ok) {
          schedulePriceTrendRetry(normalizedWindow);
          return false;
        }
        const data = await response.json().catch(() => ({}));
        if (!data || data.ok === false) {
          schedulePriceTrendRetry(normalizedWindow);
          return false;
        }
        const incomingTrends = data.trends && typeof data.trends === 'object'
          ? data.trends
          : {};
        const cleanIncomingTrends = cleanPriceWindowCache({
          [normalizedWindow]: incomingTrends
        })[normalizedWindow] || {};
        if (!Object.keys(incomingTrends).length || !Object.keys(cleanIncomingTrends).length) {
          schedulePriceTrendRetry(normalizedWindow);
          return false;
        }
        clearPriceTrendRetry(normalizedWindow);
        const changed = replacePriceWindowCache(normalizedWindow, cleanIncomingTrends);
        if (changed) saveState();
        return changed;
      } catch (_) {
        schedulePriceTrendRetry(normalizedWindow);
        return false;
      } finally {
        delete priceWindowRequests[normalizedWindow];
      }
    })();
    priceWindowRequests[normalizedWindow] = request;
    return request;
  }

  function hasShopPrices() {
    return Object.keys(state.prices.shop || {}).length > 0;
  }

  function queueCloudSubmission(snapshot) {
    if (!cloudUploadIsEnabled()) {
      setCloudUploadStatus('warning', '云端上传暂时停用');
      return;
    }
    setCloudUploadStatus('busy', '自动上传中…');
    render();
    submitSnapshotToCloud(snapshot).then((result) => {
      rememberCloudDefault(result);
      const text = cloudSubmissionStatusText(result) || '云端已收到价格数据。';
      const accepted = result && result.status === 'accepted';
      const settled = accepted || (result && result.status === 'rejected');
      if (settled && state.pendingUploadSnapshot === snapshot) state.pendingUploadSnapshot = null;
      setCloudUploadStatus(accepted ? 'success' : 'warning', text.replace(/。$/, ''));
      state.status = `${state.status.replace(/。$/, '')}；${text}`;
      render();
    }).catch((error) => {
      const message = `自动上传失败：${String(error && error.message || error)}`;
      setCloudUploadStatus('error', message);
      state.status = `${state.status.replace(/。$/, '')}；${message}`;
      render();
    });
  }

  function setCloudUploadStatus(status, message) {
    state.cloudUploadState = status;
    state.cloudUploadMessage = message;
  }

  async function submitSnapshotToCloud(snapshot) {
    const response = await fetch(CLOUD_SUBMIT_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ snapshot: snapshotForCloud(snapshot) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.reason || data.error || `HTTP ${response.status}`);
    return data;
  }

  function snapshotForCloud(snapshot) {
    const out = Object.assign({}, snapshot || {});
    delete out.farmProfile;
    // 云端默认价格需要同时携带涨跌幅/趋势数据；否则新用户首次打开只能看到价格，涨跌幅会退化成 0/-。
    return out;
  }

  function cloudSubmissionStatusText(result) {
    if (!result || !result.ok) return '';
    if (result.status === 'accepted') {
      const capturedAt = Number(result.snapshot && result.snapshot.capturedAt) || 0;
      return capturedAt ? `云端默认价格已更新：${formatTime(capturedAt)}。` : '云端默认价格已更新。';
    }
    if (result.status === 'rejected') return `云端未采用：${cloudReasonText(result.reason)}。`;
    return '';
  }

  function rememberCloudDefault(result) {
    const capturedAt = Number(result && result.snapshot && result.snapshot.capturedAt) || 0;
    if (capturedAt) state.cloudDefaultAt = capturedAt;
  }

  function cloudReasonText(reason) {
    if (reason === 'stale_or_existing_data') return '不是更新的数据';
    if (reason === 'same_refresh_interval') return '当前刷新周期内且价格未变化';
    if (reason === 'too_few_prices') return '价格数量不足';
    if (reason === 'price_out_of_range') return '存在异常价格';
    if (reason === 'future_captured_at') return '时间异常';
    return reason || '校验未通过';
  }

  function formatCaptureClock(value) {
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
    const beijingDate = new Date(timestamp + BEIJING_OFFSET_MS);
    if (!Number.isFinite(beijingDate.getTime())) return '';
    return `${String(beijingDate.getUTCHours()).padStart(2, '0')}:${String(beijingDate.getUTCMinutes()).padStart(2, '0')}`;
  }

  function sharedCaptureSkippedMessage(nextAllowedAt) {
    const clock = formatCaptureClock(nextAllowedAt);
    return clock
      ? `本轮已由其他用户处理，下次可刷新：${clock}`
      : '本轮已由其他用户处理，请稍后再试';
  }

  function nextFixedPriceCaptureAt(now, minute) {
    const timestamp = Math.floor(Number(now));
    const safeNow = Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Date.now();
    const numericMinute = Number(minute);
    const captureMinute = Number.isInteger(numericMinute) && numericMinute >= 0 && numericMinute <= 59 ? numericMinute : DEFAULT_SITE_CONFIG.priceCaptureMinute;
    const beijingNow = safeNow + BEIJING_OFFSET_MS;
    const beijingHourStart = Math.floor(beijingNow / PRICE_REFRESH_MS) * PRICE_REFRESH_MS;
    let target = beijingHourStart + captureMinute * MINUTE_MS - BEIJING_OFFSET_MS;
    if (target <= safeNow) target += PRICE_REFRESH_MS;
    return target;
  }

  function autoRefreshDue(now) {
    if (!priceCaptureIsEnabled()) return false;
    if (!state.config.autoRefreshPrices) return false;
    const nextAllowedAt = Number(state.priceSyncNextAllowedAt) || 0;
    if (nextAllowedAt > Number(now)) return false;
    const importedAt = Number(state.lastImportedAt) || 0;
    return !importedAt || Number(now) - importedAt >= PRICE_REFRESH_MS;
  }

  function autoRefreshDelay(now) {
    const nextAllowedAt = Number(state.priceSyncNextAllowedAt) || 0;
    if (nextAllowedAt > Number(now)) {
      return Math.max(PRICE_REFRESH_MIN_TIMER_MS, nextAllowedAt - Number(now));
    }
    const importedAt = Number(state.lastImportedAt) || 0;
    if (!importedAt) return PRICE_REFRESH_RETRY_MS;
    const elapsed = Math.max(0, Number(now) - importedAt);
    if (elapsed >= PRICE_REFRESH_MS) return PRICE_REFRESH_RETRY_MS;
    return Math.max(PRICE_REFRESH_MIN_TIMER_MS, PRICE_REFRESH_MS - elapsed);
  }

  function shouldAutoRequestPrices(force) {
    if (!priceCaptureIsEnabled()) return false;
    if (force) return true;
    if (!state.config.autoRefreshPrices) return false;
    if (!hasShopPrices()) return true;
    return autoRefreshDue(Date.now());
  }

  function installPriceBridgeListener() {
    if (priceBridgeListenerInstalled) return;
    priceBridgeListenerInstalled = true;
    window.addEventListener('message', (event) => {
      const data = event && event.data;
      if (event.origin !== location.origin || !data) return;
      if (data.type === CROP_SYNC_BRIDGE_RESPONSE && data.requestId === cropSyncBridgeRequest?.id) {
        cropSyncBridgeRequest = null;
        void refreshCropSyncPage();
        return;
      }
      if (data.type !== BRIDGE_READY) return;
      const wasMissing = state.scriptMissing;
      state.scriptBridgeReady = true;
      markUserscriptVersion(data.scriptVersion);
      state.scriptMissing = false;
      renderUserscriptLink();
      if (state.scriptUpdateRequired) {
        const message = userscriptUpdateMessage(data.scriptVersion, requiredUserscriptVersion());
        setSyncStatus('error', message);
        state.status = message;
        render();
        return;
      }
      if (wasMissing) {
        setSyncStatus('idle', state.lastImportedAt ? `已同步 · ${formatTime(state.lastImportedAt)}` : '用户脚本已连接，点击“立即刷新”获取价格');
        state.status = '用户脚本已连接，点击“立即刷新”获取价格。';
      }
      if (appReady) {
        updateCropSyncUi();
        offerCropSync();
        runAutoRefresh();
        scheduleAutoRefresh();
      }
    });
  }

  function compareVersions(left, right) {
    const parse = (value) => String(value || '').split('.').map((part) => Number(part));
    const a = parse(left);
    const b = parse(right);
    if (!a.length || a.some((part) => !Number.isInteger(part) || part < 0)) return -1;
    if (!b.length || b.some((part) => !Number.isInteger(part) || part < 0)) return 1;
    const length = Math.max(a.length, b.length);
    for (let index = 0; index < length; index += 1) {
      const difference = (a[index] || 0) - (b[index] || 0);
      if (difference) return difference > 0 ? 1 : -1;
    }
    return 0;
  }

  function userscriptVersionSupported(version, minimum = REQUIRED_USERSCRIPT_VERSION) {
    return Boolean(String(version || '').trim()) && compareVersions(version, minimum) >= 0;
  }

  function userscriptUpdateError(version = '') {
    const error = new Error(`同步脚本需要更新到 v${REQUIRED_USERSCRIPT_VERSION}`);
    error.name = 'ScriptUpdateRequired';
    error.code = 'script_update_required';
    error.scriptUpdateRequired = true;
    error.retryable = false;
    error.scriptVersion = String(version || '');
    return error;
  }

  function userscriptMissingMessage(unresponsive = false, minimum = REQUIRED_USERSCRIPT_VERSION) {
    return unresponsive
      ? '同步脚本未响应，请刷新 CDK 页面后重试'
      : `未检测到可用的同步脚本，请安装并启用 v${minimum} 后重试`;
  }

  function userscriptUpdateMessage(version = '', minimum = REQUIRED_USERSCRIPT_VERSION) {
    const normalized = String(version || '').trim();
    return normalized
      ? `检测到旧版同步脚本 v${normalized}，请更新到 v${minimum}`
      : `同步脚本需要更新到 v${minimum}`;
  }

  function syncBridgeErrorMessage(data) {
    const code = String(data && (data.errorCode || data.code) || '').trim();
    if (code === 'sync_disabled') return syncDisabledMessage();
    if (code === 'script_update_required') return userscriptUpdateMessage(data?.scriptVersion, data?.requiredScriptVersion || undefined);
    if (code === 'price_sync_gate_unavailable') return '价格同步服务暂时不可用，请稍后重试';
    return String(data && data.error || '脚本未返回价格');
  }

  function renderUserscriptLink() {
    const link = document.getElementById('userscriptInstallLink');
    if (!link) return;
    if (!priceCaptureIsEnabled()) {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
      link.textContent = USERSCRIPT_DISABLED_MESSAGE;
      link.classList.add('is-disabled');
      return;
    }
    link.href = USERSCRIPT_URL;
    link.removeAttribute('aria-disabled');
    link.classList.remove('is-disabled');
    link.textContent = state.scriptUpdateRequired ? '更新用户脚本' : '安装用户脚本';
    link.classList.toggle('is-update-required', state.scriptUpdateRequired || state.scriptMissing);
  }

  function markUserscriptVersion(version) {
    state.userscriptVersion = String(version || '').trim();
    state.scriptUpdateRequired = !userscriptVersionSupported(state.userscriptVersion, requiredUserscriptVersion());
    state.scriptMissing = false;
    renderUserscriptLink();
    return !state.scriptUpdateRequired;
  }

  function requestScriptPrices(force) {
    if (!priceCaptureIsEnabled()) {
      state.status = syncDisabledMessage();
      setSyncStatus('warning', syncDisabledMessage());
      render();
      return false;
    }
    if (!shouldAutoRequestPrices(force) || priceBridgeRequest) return false;

    const manual = Boolean(force);
    const requestId = `price:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    state.error = '';
    state.scriptMissing = false;
    state.status = manual ? '正在通过脚本获取实时价格...' : '正在自动获取实时价格...';
    setSyncStatus('busy', '正在同步…');
    let timer = null;

    function cleanup() {
      if (!priceBridgeRequest || priceBridgeRequest.id !== requestId) return;
      window.clearTimeout(priceBridgeRequest.timer);
      window.removeEventListener('message', priceBridgeRequest.onMessage);
      priceBridgeRequest = null;
    }

    const onMessage = (event) => {
      const data = event && event.data;
      if (event.origin !== location.origin || !data || data.type !== BRIDGE_RESPONSE || data.requestId !== requestId) return;
      cleanup();
      state.scriptBridgeReady = true;
      markUserscriptVersion(data.scriptVersion);
      if (state.scriptUpdateRequired) {
        const message = userscriptUpdateMessage(data.scriptVersion, requiredUserscriptVersion());
        setSyncStatus('error', message);
        state.status = message;
        render();
        return;
      }
      if (data.ok && data.skipped) {
        const nextAllowedAt = Number(data.nextAllowedAt) || 0;
        const capturedAt = Number(data.capturedAt) || 0;
        if (capturedAt) state.priceSyncObservedAt = Math.max(Number(state.priceSyncObservedAt) || 0, capturedAt);
        if (nextAllowedAt) state.priceSyncNextAllowedAt = nextAllowedAt;
        const message = sharedCaptureSkippedMessage(nextAllowedAt);
        setSyncStatus('idle', message);
        state.status = message;
        saveState();
        scheduleAutoRefresh();
        render();
        return;
      }
      if (!data.ok || !data.snapshot) {
        const detail = syncBridgeErrorMessage(data);
        const message = manual ? `刷新失败：${detail}` : `自动获取失败：${detail}`;
        const statusState = String(data.errorCode || data.code || '') === 'sync_disabled' ? 'warning' : 'error';
        setSyncStatus(statusState, detail);
        state.status = manual ? message : `${message}；5分钟后自动重试。`;
        if (!manual) scheduleAutoRefresh();
        render();
        return;
      }
      applySnapshot(data.snapshot).then(() => {
        if (manual) {
          state.status = `已刷新 ${formatTime(state.lastImportedAt)} 的实时价格${farmProfileStatusSuffix(data.snapshot.farmProfile)}。`;
        } else {
          state.status = `已自动导入 ${formatTime(state.lastImportedAt)} 的实时价格${farmProfileStatusSuffix(data.snapshot.farmProfile)}。`;
        }
        scheduleAutoRefresh();
        render();
      }).catch((error) => {
        const message = manual
          ? `刷新失败：${String(error && error.message || error)}`
          : `自动导入失败：${String(error && error.message || error)}`;
        setSyncStatus('error', message);
        state.status = message;
        scheduleAutoRefresh();
        render();
      });
    };

    timer = window.setTimeout(() => {
      cleanup();
      state.scriptMissing = true;
      const message = userscriptMissingMessage(state.scriptBridgeReady, requiredUserscriptVersion());
      setSyncStatus('error', message);
      state.status = message;
      renderUserscriptLink();
      scheduleAutoRefresh();
      render();
    }, 18000);

    priceBridgeRequest = { id: requestId, timer, onMessage };
    window.addEventListener('message', onMessage);
    render();
    window.postMessage({
      type: BRIDGE_REQUEST,
      requestId,
      force: Boolean(force),
      observedCapturedAt: Number(state.priceSyncObservedAt) || Number(state.cloudDefaultAt) || Number(state.lastImportedAt) || 0
    }, location.origin);
    return true;
  }

  function runAutoRefresh() {
    if (!priceCaptureIsEnabled()) return false;
    if (!appReady || !state.config.autoRefreshPrices) return false;
    if (state.scriptMissing || state.scriptUpdateRequired) return false;
    if (priceBridgeRequest || !shouldAutoRequestPrices(false)) return false;
    return requestScriptPrices(false);
  }

  function handleAutoRefreshWake() {
    if (!priceCaptureIsEnabled()) return;
    if (!appReady || !state.config.autoRefreshPrices) return;
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    runAutoRefresh();
    scheduleAutoRefresh();
  }

  function installAutoRefreshLifecycleListeners() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') handleAutoRefreshWake();
    });
    window.addEventListener('focus', handleAutoRefreshWake);
    window.addEventListener('pageshow', handleAutoRefreshWake);
    window.addEventListener('online', handleAutoRefreshWake);
  }

  function scheduleAutoRefresh() {
    if (autoRefreshTimer) window.clearTimeout(autoRefreshTimer);
    autoRefreshTimer = null;
    if (!priceCaptureIsEnabled()) return;
    if (!state.config.autoRefreshPrices || state.scriptMissing || state.scriptUpdateRequired) return;
    const delay = autoRefreshDelay(Date.now());
    autoRefreshTimer = window.setTimeout(() => {
      autoRefreshTimer = null;
      runAutoRefresh();
      scheduleAutoRefresh();
    }, delay);
  }

  function cleanPriceMap(map) {
    const out = {};
    Object.keys(map || {}).forEach((key) => {
      if (map[key] == null || map[key] === '') return;
      const value = Number(map[key]);
      if (Number.isFinite(value) && value >= 0) out[key] = value;
    });
    return out;
  }

  function cleanSignedNumberMap(map) {
    const out = {};
    Object.keys(map || {}).forEach((key) => {
      const value = Number(map[key]);
      if (Number.isFinite(value)) out[key] = value;
    });
    return out;
  }

  function cleanTrendMap(map) {
    const out = {};
    Object.keys(map || {}).forEach((key) => {
      const item = map[key] || {};
      const hourly = cleanTrendSeries(item.hourly || item.hour || []);
      const daily = cleanTrendSeries(item.daily || item.day || []);
      const unitPrice = Number(item.unitPrice);
      const lastRefreshedAt = typeof item.lastRefreshedAt === 'string' ? item.lastRefreshedAt : '';
      if (hourly.length || daily.length || Number.isFinite(unitPrice) || lastRefreshedAt) {
        out[key] = { hourly, daily };
        if (Number.isFinite(unitPrice)) out[key].unitPrice = unitPrice;
        if (lastRefreshedAt) out[key].lastRefreshedAt = lastRefreshedAt;
      }
    });
    return out;
  }

  function cleanTrendSeries(series) {
    if (!Array.isArray(series)) return [];
    return series.map((point) => {
      const avgUnitPrice = Number(point && point.avgUnitPrice);
      const bucketStartedAt = typeof (point && point.bucketStartedAt) === 'string' ? point.bucketStartedAt : '';
      if (!bucketStartedAt || !Number.isFinite(avgUnitPrice)) return null;
      return { bucketStartedAt, avgUnitPrice };
    }).filter(Boolean).sort((a, b) => Date.parse(a.bucketStartedAt) - Date.parse(b.bucketStartedAt));
  }

  function cleanPriceWindowCache(cache) {
    const out = {};
    Object.keys(cache || {}).forEach((windowValue) => {
      if (!['1h', '6h', '12h', '24h', '7d', '30d'].includes(windowValue)) return;
      const source = cache[windowValue];
      if (!source || typeof source !== 'object' || Array.isArray(source)) return;
      const trends = {};
      Object.keys(source).forEach((seedId) => {
        const item = source[seedId];
        if (!item || typeof item !== 'object') return;
        if (item.rate === null || item.rate === undefined || String(item.rate).trim() === '') return;
        const rate = Number(item.rate);
        if (!Number.isFinite(rate)) return;
        const baseAt = Number(item.baseAt);
        const endAt = Number(item.endAt);
        const basePrice = Number(item.basePrice);
        const endPrice = Number(item.endPrice);
        trends[seedId] = { rate };
        if (Number.isFinite(baseAt) && baseAt > 0) trends[seedId].baseAt = baseAt;
        if (Number.isFinite(endAt) && endAt > 0) trends[seedId].endAt = endAt;
        if (Number.isFinite(basePrice) && basePrice > 0) trends[seedId].basePrice = basePrice;
        if (Number.isFinite(endPrice) && endPrice >= 0) trends[seedId].endPrice = endPrice;
      });
      if (Object.keys(trends).length) out[windowValue] = trends;
    });
    return out;
  }

  function mergePriceWindowCache(existing, incoming) {
    return Object.assign(
      cleanPriceWindowCache(existing || {}),
      cleanPriceWindowCache(incoming || {})
    );
  }

  function priceWindowChangeForSeed(seedId, windowValue) {
    const windowCache = state.priceWindowCache && state.priceWindowCache[windowValue];
    const item = windowCache && windowCache[seedId];
    if (!item || !hasFiniteNumber(item.rate)) return {};
    return {
      rate: Number(item.rate),
      baseAt: Number(item.baseAt) || 0,
      endAt: Number(item.endAt) || 0,
      basePrice: Number.isFinite(Number(item.basePrice)) ? Number(item.basePrice) : undefined,
      endPrice: Number.isFinite(Number(item.endPrice)) ? Number(item.endPrice) : undefined,
      source: `price-window-${windowValue}`
    };
  }

  function replacePriceWindowCache(windowValue, trends) {
    const normalizedWindow = ['1h', '6h', '12h', '24h', '7d', '30d'].includes(windowValue) ? windowValue : '';
    if (!normalizedWindow) return false;
    const next = cleanPriceWindowCache({ [normalizedWindow]: trends || {} })[normalizedWindow] || {};
    if (!Object.keys(next).length) return false;
    const previous = state.priceWindowCache && state.priceWindowCache[normalizedWindow];
    const changed = JSON.stringify(previous || {}) !== JSON.stringify(next);
    state.priceWindowCache[normalizedWindow] = next;
    return changed;
  }

  function decodeBase64Url(value) {
    const padded = String(value).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
    return decodeURIComponent(escape(atob(padded)));
  }

  function encodeBase64Url(value) {
    return btoa(unescape(encodeURIComponent(value))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function priceMap() {
    return state.prices.shop || {};
  }

  function levelStats(seed, level) {
    const lv = clampInt(level, 1, 7, 1);
    const grossYield = Math.max(0, Math.round(seed.harvestQuantity * (1 + (lv - 1) / 3)));
    const netYield = Math.max(0, grossYield - 1);
    const growthHours = Math.max(0.01, seed.growthHours * Math.max(0.05, 1 - (lv - 1) / 15));
    const dailyCycles = dailyCycleCount(growthHours);
    const saleYield = netYield;
    return { grossYield, netYield, saleYield, growthHours, dailyCycles };
  }

  function dailyCycleCount(growthHours) {
    const windowHours = state.config.cycleMode === 'full24'
      ? 24
      : Math.max(1, Number(state.config.activeHours) || DEFAULT_ACTIVE_HOURS);
    return windowHours / growthHours;
  }

  function computeRows() {
    const prices = priceMap();
    const rows = SEEDS.map((seed) => {
      const price = Number(prices[seed.id]);
      const priceWindowChange = priceWindowChangeForSeed(seed.id, trendWindowLabel());
      const historyChange = hasFiniteNumber(priceWindowChange.rate)
        ? priceWindowChange
        : historyWindowChangeForSeed(seed.id, trendWindowLabel());
      const alertTrendChange = trendChangeForSeed(seed.id, PRICE_CHANGE_ALERT_WINDOW, true);
      const hasPrice = Number.isFinite(price);
      const priceChangeRate = hasFiniteNumber(historyChange.rate) ? historyChange.rate : null;
      const stats = levelStats(seed, state.config.viewLevel);
      const singleNet = hasPrice ? stats.saleYield * price : null;
      const hourly = hasPrice ? singleNet / stats.growthHours : null;
      const singleDaily = hasPrice ? singleNet * stats.dailyCycles : null;
      const totalDaily = hasPrice ? totalDailyForSeed(seed, price) : null;
      const expPerCrop = seed.experienceValue;
      const expPerHarvest = expPerCrop * stats.grossYield;
      const expHourly = expPerHarvest / stats.growthHours;
      const expSingleDaily = expPerHarvest * stats.dailyCycles;
      const expTotalDaily = totalDailyExpForSeed(seed);
      const priceAlertRate = Number.isFinite(Number(alertTrendChange.rate)) ? alertTrendChange.rate : null;
      return { seed, price: hasPrice ? price : null, priceChangeRate, priceChangeBaseAt: historyChange.baseAt || 0, priceChangeEndAt: historyChange.endAt || 0, priceChangeBasePrice: historyChange.basePrice, priceChangeEndPrice: historyChange.endPrice, priceAlertRate, priceAlertBaseAt: alertTrendChange.baseAt || '', priceAlertUpdatedAt: alertTrendChange.updatedAt || '', stats, singleNet, hourly, singleDaily, totalDaily, expPerHarvest, expHourly, expSingleDaily, expTotalDaily };
    });
    const dir = state.config.sortDir === 'asc' ? 1 : -1;
    return rows.sort((a, b) => compareRows(a, b, state.config.sortKey) * dir || a.seed.sortOrder - b.seed.sortOrder);
  }

  function totalDailyForSeed(seed, price) {
    return state.config.landCounts.reduce((sum, count, index) => {
      if (!count) return sum;
      const stats = levelStats(seed, index + 1);
      return sum + count * stats.saleYield * price * stats.dailyCycles;
    }, 0);
  }

  function totalDailyExpForSeed(seed) {
    return state.config.landCounts.reduce((sum, count, index) => {
      if (!count) return sum;
      const stats = levelStats(seed, index + 1);
      return sum + count * seed.experienceValue * stats.grossYield * stats.dailyCycles;
    }, 0);
  }

  function theoreticalDailyExpForSeed(seed) {
    return state.config.landCounts.reduce((sum, count, index) => {
      if (!count) return sum;
      const stats = levelStats(seed, index + 1);
      return sum + count * seed.experienceValue * stats.grossYield * (24 / stats.growthHours);
    }, 0);
  }

  function bestTheoreticalDailyExperience() {
    if (!totalLands()) return null;
    return SEEDS.reduce((best, seed) => {
      const value = theoreticalDailyExpForSeed(seed);
      if (!best || value > best.value) return { seed, value };
      return best;
    }, null);
  }

  function farmLevelRequirement(level) {
    const currentLevel = clampInt(level, 1, MAX_FARM_LEVEL, 1);
    if (currentLevel >= MAX_FARM_LEVEL) return 0;
    return FIRST_LEVEL_EXP * Math.pow(LEVEL_EXP_GROWTH, currentLevel - 1);
  }

  function farmLevelProgress(totalExperience) {
    const totalExp = normalizeTotalExperience(totalExperience);
    let level = 1;
    let levelStartExp = 0;

    while (level < MAX_FARM_LEVEL) {
      const required = farmLevelRequirement(level);
      if (totalExp < levelStartExp + required) {
        return {
          level,
          nextLevel: level + 1,
          remainingExp: levelStartExp + required - totalExp,
          isMaxLevel: false
        };
      }
      levelStartExp += required;
      level += 1;
    }

    return { level: MAX_FARM_LEVEL, nextLevel: null, remainingExp: 0, isMaxLevel: true };
  }

  function formatUpgradeDuration(days) {
    const value = Number(days);
    if (!Number.isFinite(value) || value < 0) return '暂无';
    const totalMinutes = Math.ceil(value * 24 * 60);
    if (totalMinutes <= 1) return '< 1 分钟';
    if (totalMinutes < 60) return `${totalMinutes} 分钟`;
    const totalHours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (totalHours < 24) return `${totalHours} 小时${minutes ? ` ${minutes} 分钟` : ''}`;
    const daysPart = Math.floor(totalHours / 24);
    const hoursPart = totalHours % 24;
    return `${daysPart} 天${hoursPart ? ` ${hoursPart} 小时` : ''}`;
  }

  function dailyCycleLabel() {
    return state.config.cycleMode === 'full24' ? '24h' : `${state.config.activeHours}h`;
  }

  function trendWindowLabel() {
    return ['1h', '6h', '12h', '24h', '7d', '30d'].includes(state.config.trendWindow) ? state.config.trendWindow : '24h';
  }

  function normalizeChartWindow(value) {
    return CHART_TIME.normalizeWindow(value, trendWindowLabel());
  }

  function chartWindowMilliseconds(value) {
    return CHART_TIME.windowMilliseconds(value, trendWindowLabel());
  }

  function defaultTrendVisibleWindowMs() {
    const configured = chartWindowMilliseconds(trendWindowLabel());
    const minimumScale = 6 * CHART_TIME.HOUR_MS;
    return configured > 0 ? Math.max(minimumScale, configured) : 24 * CHART_TIME.HOUR_MS;
  }

  function isAdaptiveTrendWindow(value) {
    return ['24h', '1d', '3d', '7d', '30d', '90d', 'all'].includes(normalizeChartWindow(value));
  }

  function chartVisibleWindowMilliseconds(chartWindow, requestedWindowMs, historySpanMs) {
    const normalizedWindow = normalizeChartWindow(chartWindow);
    const historySpan = Number(historySpanMs);
    const selectedWindowMs = chartWindowMilliseconds(normalizedWindow);
    const maximumWindowMs = Number.isFinite(historySpan) && historySpan > 0
      ? selectedWindowMs > 0 ? Math.min(selectedWindowMs, historySpan) : historySpan
      : selectedWindowMs;
    if (!isAdaptiveTrendWindow(normalizedWindow) || !Number.isFinite(maximumWindowMs) || maximumWindowMs <= 0) {
      return maximumWindowMs;
    }
    const requested = Number(requestedWindowMs);
    if (!Number.isFinite(requested) || requested <= 0) {
      const defaultWindow = normalizedWindow === 'all' ? defaultTrendVisibleWindowMs() : maximumWindowMs;
      return Math.min(maximumWindowMs, Math.max(CHART_TIME.HOUR_MS, defaultWindow));
    }
    return Math.min(maximumWindowMs, Math.max(CHART_TIME.HOUR_MS, requested));
  }

  function pointsInChartWindow(points, value) {
    const sortedPoints = Array.isArray(points) ? points : [];
    const windowMs = chartWindowMilliseconds(value);
    if (!windowMs || sortedPoints.length < 2) return sortedPoints;
    const latestTime = Number(sortedPoints[sortedPoints.length - 1].capturedAt);
    const cutoffTime = latestTime - windowMs;
    return sortedPoints.filter((point) => Number(point.capturedAt) >= cutoffTime);
  }

  function historyWindowChange(points, value) {
    const rangedPoints = pointsInChartWindow(points, value);
    if (rangedPoints.length < 2) return { points: rangedPoints };
    const first = rangedPoints[0];
    const last = rangedPoints[rangedPoints.length - 1];
    const baseAt = Number(first.capturedAt);
    const endAt = Number(last.capturedAt);
    const basePrice = Number(first.price);
    const endPrice = Number(last.price);
    if (!Number.isFinite(baseAt) || !Number.isFinite(endAt) || endAt <= baseAt || !Number.isFinite(basePrice) || basePrice <= 0 || !Number.isFinite(endPrice)) {
      return { points: rangedPoints };
    }
    return {
      points: rangedPoints,
      rate: ((endPrice - basePrice) / basePrice) * 100,
      baseAt,
      endAt,
      basePrice,
      endPrice
    };
  }

  function historyWindowChangeForSeed(seedId, value) {
    const cached = priceWindowChangeForSeed(seedId, value);
    if (hasFiniteNumber(cached.rate)) return cached;
    const trend = cropTrendData(seedId);
    const points = trend.points.length >= 2 ? trend.points : anomalyChartPoints(trend.group.events);
    return historyWindowChange(points, value);
  }

  function trendScaleMilliseconds(value) {
    return CHART_TIME.windowMilliseconds(value, '1d');
  }

  function trendScaleIsActive(model, value) {
    const historySpan = Math.max(0, Number(model.maxTime) - Number(model.minTime));
    const currentWindow = Number(model.visibleWindowMs);
    if (!Number.isFinite(currentWindow)) return false;
    if (value === 'all') return historySpan > 0 && currentWindow >= historySpan - 1;
    const requestedWindow = trendScaleMilliseconds(value);
    const effectiveWindow = Math.min(historySpan || requestedWindow, requestedWindow);
    return Math.abs(currentWindow - effectiveWindow) <= Math.max(CHART_TIME.HOUR_MS / 10, effectiveWindow * 1e-6);
  }

  function renderChartScalePicker(model) {
    const buttons = TREND_SCALE_OPTIONS.map((option) => {
      const active = trendScaleIsActive(model, option.value);
      return `<button class="history-chart-scale ${active ? 'active' : ''}" type="button" data-trend-scale="${option.value}" aria-pressed="${active ? 'true' : 'false'}">${option.label}</button>`;
    }).join('');
    return `<div class="history-chart-scale-picker" data-trend-scale-picker role="group" aria-label="趋势时间尺度">${buttons}</div>`;
  }

  function trendWindowConfig(value) {
    const normalized = ['1h', '6h', '12h', '24h', '7d', '30d'].includes(value) ? value : trendWindowLabel();
    if (normalized === '7d' || normalized === '30d') return { value: normalized, source: 'daily', ms: chartWindowMilliseconds(normalized) };
    return { value: normalized, source: 'hourly', ms: Number(normalized.replace('h', '')) * 60 * 60 * 1000 };
  }

  function trendChangeForSeed(seedId, windowValue, requireFullWindow) {
    const cached = priceWindowChangeForSeed(seedId, windowValue);
    if (hasFiniteNumber(cached.rate)) return cached;
    const trend = state.priceTrends && state.priceTrends.shop && state.priceTrends.shop[seedId];
    if (!trend) return {};
    const config = trendWindowConfig(windowValue);
    const series = Array.isArray(trend[config.source]) ? trend[config.source] : [];
    const anchor = trendAnchor(series, config.ms, trend.lastRefreshedAt, requireFullWindow);
    const current = Number(trend.unitPrice);
    const base = Number(anchor && anchor.avgUnitPrice);
    if (!Number.isFinite(current) || !Number.isFinite(base) || base <= 0) return {};
    return {
      rate: ((current - base) / base) * 100,
      source: `trend-${config.source}`,
      baseAt: anchor.bucketStartedAt,
      updatedAt: trend.lastRefreshedAt || ''
    };
  }

  function trendAnchor(series, windowMs, referenceAt, requireFullWindow) {
    const points = Array.isArray(series) ? series.filter((point) => Number.isFinite(Date.parse(point.bucketStartedAt)) && Number.isFinite(Number(point.avgUnitPrice))) : [];
    if (!points.length) return null;
    const reference = Date.parse(referenceAt) || Date.now();
    const target = reference - windowMs;
    let anchor = null;
    for (const point of points) {
      const time = Date.parse(point.bucketStartedAt);
      if (time <= target) anchor = point;
      else break;
    }
    return anchor || (requireFullWindow ? null : points[0]);
  }

  function compareRows(a, b, key) {
    if (key === 'name') return a.seed.name.localeCompare(b.seed.name, 'zh-CN');
    if (key === 'price') return nullableCompare(a.price, b.price);
    if (key === 'priceChangeRate') return nullableCompare(a.priceChangeRate, b.priceChangeRate);
    if (key === 'growth') return nullableCompare(a.stats.growthHours, b.stats.growthHours);
    if (key === 'dailyCycles') return nullableCompare(a.stats.dailyCycles, b.stats.dailyCycles);
    if (key === 'singleNet') return nullableCompare(a.singleNet, b.singleNet);
    if (key === 'hourly') return nullableCompare(a.hourly, b.hourly);
    if (key === 'singleDaily') return nullableCompare(a.singleDaily, b.singleDaily);
    if (key === 'expPerHarvest') return nullableCompare(a.expPerHarvest, b.expPerHarvest);
    if (key === 'expHourly') return nullableCompare(a.expHourly, b.expHourly);
    if (key === 'expTotalDaily') return nullableCompare(a.expTotalDaily, b.expTotalDaily);
    return nullableCompare(a.totalDaily, b.totalDaily);
  }

  function nullableCompare(a, b) {
    const av = Number(a);
    const bv = Number(b);
    const aOk = hasFiniteNumber(a);
    const bOk = hasFiniteNumber(b);
    if (aOk && bOk) return av - bv;
    if (aOk) return 1;
    if (bOk) return -1;
    return 0;
  }

  function hasFiniteNumber(value) {
    return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  }

  function bestBy(rows, key) {
    return rows.reduce((best, row) => {
      const value = Number(row[key]);
      if (!Number.isFinite(value)) return best;
      if (!best || value > best.value) return { row, value };
      return best;
    }, null);
  }

  function priceAlertSummary(rows) {
    return PRICE_ALERT.evaluate(
      rows || computeRows(),
      state.config.priceAlertNormalThreshold,
      state.config.priceAlertAnomalyThreshold
    );
  }

  function topPriceRiseAlert(summary) {
    if (!summary || !summary.items.length) return '';
    const highest = summary.highest;
    const severityLabel = highest.severity === 'anomaly' ? '异常' : '普通';
    return `<button type="button" class="top-alert ${highest.severity}" data-price-alert-open title="查看全部 ${summary.total} 种 24h 价格上涨提醒"><span class="top-alert-label">24h ${severityLabel}</span><strong>${escapeHtml(highest.name)}</strong><span>${formatSignedPercent(highest.rate)}</span><span>共 ${summary.total} 种达标</span></button>`;
  }

  function priceAlertModalItems(summary) {
    const selectedIds = new Set((state.priceAlertModalSeedIds || []).map(String));
    return summary && Array.isArray(summary.items)
      ? summary.items.filter((item) => selectedIds.has(String(item.seedId)))
      : [];
  }

  function clearPriceAlertModalState() {
    state.priceAlertModalSeedIds = [];
    state.priceAlertModalManual = false;
    state.priceAlertMuteOnClose = false;
    state.priceAlertModalOpener = '';
  }

  function openPriceAlertModal(items, manual) {
    const selectedIds = [...new Set((Array.isArray(items) ? items : [])
      .filter((item) => item && item.seedId !== null && item.seedId !== undefined && String(item.seedId) !== '')
      .map((item) => String(item.seedId)))];
    if (!selectedIds.length) return false;
    clearCropTrendModalState();
    state.priceAlertModalSeedIds = selectedIds;
    state.priceAlertModalManual = Boolean(manual);
    state.priceAlertMuteOnClose = false;
    state.priceAlertModalOpener = manual ? 'announcement' : '';
    return true;
  }

  function maybeOpenPriceAlertModal(summary) {
    const items = summary && Array.isArray(summary.items) ? summary.items : [];
    if (!items.length) {
      if (!state.config.inAppPriceAlerts) {
        clearPriceAlertModalState();
        return false;
      }
      const batchKey = PRICE_ALERT.batchKey(state.lastImportedAt, items);
      if (state.config.inAppPriceAlertKey === batchKey) return false;
      state.config.inAppPriceAlertKey = batchKey;
      clearPriceAlertModalState();
      saveState();
      return false;
    }
    if (!state.config.inAppPriceAlerts) return false;
    const batchKey = PRICE_ALERT.batchKey(state.lastImportedAt, items);
    if (state.config.inAppPriceAlertKey === batchKey) return false;
    state.config.inAppPriceAlertKey = batchKey;
    const unsuppressedItems = PRICE_ALERT.unsuppressedItems(
      items,
      state.config.suppressedPriceAlerts,
      Date.now()
    );
    if (!unsuppressedItems.length) {
      clearPriceAlertModalState();
      saveState();
      return false;
    }
    saveState();
    return openPriceAlertModal(unsuppressedItems, false);
  }

  function closePriceAlertModal() {
    if (!(state.priceAlertModalSeedIds || []).length) return;
    const restoreFocus = state.priceAlertModalOpener === 'announcement';
    const displayedIds = priceAlertModalItems(priceAlertSummary()).map((item) => item.seedId);
    if (state.priceAlertMuteOnClose && displayedIds.length) {
      state.config.suppressedPriceAlerts = PRICE_ALERT.addSuppressedCrops(
        state.config.suppressedPriceAlerts,
        displayedIds,
        Date.now()
      );
      saveState();
    }
    clearPriceAlertModalState();
    render();
    restorePriceAlertModalFocus(restoreFocus);
  }

  function restorePriceAlertModalFocus(restoreFocus) {
    if (!restoreFocus) return;
    const opener = document.querySelector('[data-price-alert-open]');
    if (opener) opener.focus();
  }

  function schedulePriceAlertModalFocus() {
    window.requestAnimationFrame(() => {
      const dialog = document.querySelector('[data-price-alert-dialog]');
      if (!dialog) return;
      const focusTarget = dialog.querySelector('[data-price-alert-close]') || dialog;
      focusTarget.focus();
    });
  }

  function trapPriceAlertModalFocus(event) {
    if (event.key !== 'Tab') return;
    const dialog = event.currentTarget;
    const controls = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
    if (!controls.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = controls[0];
    const last = controls[controls.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  function renderPriceAlertModal(summary) {
    const items = priceAlertModalItems(summary);
    if (!items.length) return '';
    const anomalyCount = items.filter((item) => item.severity === 'anomaly').length;
    const normalCount = items.length - anomalyCount;
    const description = state.priceAlertModalManual
      ? '当前展示全部达到阈值的作物。'
      : '以下作物在最新一批价格中达到提醒阈值。';
    return `
      <div class="price-alert-backdrop" data-price-alert-backdrop>
        <section class="price-alert-modal" data-price-alert-dialog role="dialog" aria-modal="true" aria-labelledby="priceAlertTitle" aria-describedby="priceAlertDescription" tabindex="-1">
          <header class="price-alert-modal-head">
            <div>
              <h2 id="priceAlertTitle">24h 价格上涨提醒</h2>
              <p id="priceAlertDescription">异常 ${anomalyCount} 种 · 普通 ${normalCount} 种。${description}</p>
            </div>
            <button class="price-alert-close" type="button" data-price-alert-close aria-label="关闭价格上涨提醒" title="关闭">×</button>
          </header>
          <div class="price-alert-list" role="list">
            ${items.map((item) => {
              const anomaly = item.severity === 'anomaly';
              return `
                <div class="price-alert-item ${item.severity}" role="listitem">
                  ${SEED_BY_ID[item.seedId]
                    ? `<img class="price-alert-item-image" src="${escapeHtml(SEED_BY_ID[item.seedId].iconUrl)}" alt="" onerror="this.style.visibility='hidden'" />`
                    : '<span class="price-alert-item-image" aria-hidden="true"></span>'}
                  <strong class="price-alert-item-name">${escapeHtml(item.name)}</strong>
                  <span class="price-alert-severity ${item.severity}">${anomaly ? '异常' : '普通'}</span>
                  <span class="price-alert-item-rate">${formatSignedPercent(item.rate)}</span>
                  <span class="price-alert-item-price">${formatUsd(item.price)}</span>
                </div>
              `;
            }).join('')}
          </div>
          <footer class="price-alert-modal-footer">
            <label class="price-alert-mute"><input type="checkbox" data-price-alert-mute ${state.priceAlertMuteOnClose ? 'checked' : ''} />今日不再提醒上述作物</label>
            <button class="btn primary" type="button" data-price-alert-close>知道了</button>
          </footer>
        </section>
      </div>
    `;
  }

  function handlePriceAlertsForNewData() {
    const summary = priceAlertSummary();
    maybeNotifyPriceRise(summary, false);
    maybeOpenPriceAlertModal(summary);
  }

  function totalLands() {
    return state.config.landCounts.reduce((sum, count) => sum + count, 0);
  }

  function render() {
    if (activeVerification) {
      if (activeVerification.scope === currentVerificationScope()) return;
      activeVerification.controller.abort();
      activeVerification = null;
    }
    if (trendChartUpdateFrame) {
      window.cancelAnimationFrame(trendChartUpdateFrame);
      trendChartUpdateFrame = 0;
    }
    cancelTrendChartViewportTransition();
    trendChartDrag = null;
    suppressTrendPointClick = false;
    const app = document.getElementById('app');
    const rows = computeRows();
    const alertSummary = priceAlertSummary(rows);
    const bestRevenue = bestBy(rows, 'totalDaily');
    const bestExpDay = bestBy(rows, 'expTotalDaily');
    const bestExpHour = bestBy(rows, 'expHourly');
    const priceAlertModal = renderPriceAlertModal(alertSummary);
    const cropTrendModalVisible = state.view === 'table' && Boolean(SEED_BY_ID[state.trendModalSeedId]);
    app.innerHTML = `
      <div class="app" data-app-shell ${priceAlertModal ? 'inert' : ''}>
        <header class="topbar">
          <div class="brand">HYB Farm Dashboard</div>
          <nav class="nav">
            <button data-view="table" class="${state.view === 'table' ? 'active' : ''}">收益表</button>
            <button data-view="settings" class="${state.view === 'settings' ? 'active' : ''}">设置</button>
          </nav>
          ${topPriceRiseAlert(alertSummary)}
          <nav class="topbar-actions" aria-label="项目链接与主题">
            <span class="visitor-count" data-visitor-count aria-live="polite" title="匿名浏览器或设备的累计近似数">${formatVisitorCount(state.visitorCount)}</span>
            <button class="topbar-link history-link ${state.view === 'history' ? 'active' : ''}" data-view="history" title="查看价格快照历史">历史 ${historyNavigationCount()} 条</button>
            <button class="theme-toggle" data-action="theme" aria-label="${themeLabel()}" title="${themeLabel()}">${themeIcon()}</button>
            <a class="github-link" href="https://github.com/GuDong2003/hyb-farm-dashboard" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub">
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.59 7.59 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
              </svg>
            </a>
          </nav>
        </header>
        <main class="main">
          ${state.siteConfig && !state.siteConfig.siteEnabled ? `<section class="site-maintenance" role="status"><strong>站点维护中</strong><span>${escapeHtml(state.siteConfig.maintenanceMessage || '当前仅保留已有数据展示，新的同步与上传暂时关闭。')}</span></section>` : ''}
          ${state.view === 'settings' ? renderSettings() : state.view === 'history' ? renderHistoryView() : renderTableView(rows, bestRevenue, bestExpDay, bestExpHour)}
        </main>
      </div>
      ${priceAlertModal}
    `;
    document.body.classList.toggle('modal-open', cropTrendModalVisible || Boolean(priceAlertModal));
    bindEvents();
    if (cropTrendModalVisible) scheduleTrendDetails();
    if (priceAlertModal) schedulePriceAlertModalFocus();
  }

  function renderHistoryView() {
    const alerts = state.historyAlerts || {};
    const cloud = alerts.cloud || emptyHistoryResult();
    const local = alerts.local || Object.assign(emptyHistoryResult(), { totalSnapshots: state.historyCount });
    const records = historySnapshotRecords(cloud, local);
    const visibleCount = Math.min(records.length, Math.max(HISTORY_PAGE_SIZE, Number(state.historyVisibleCount) || HISTORY_PAGE_SIZE));
    const visibleRecords = records.slice(0, visibleCount);
    const historyContent = state.historyLoading && !records.length
      ? '<div class="history-empty">正在读取历史记录...</div>'
      : `
        <section class="history-section">
          <div class="history-section-head">
            <div class="history-section-title">
              <h2>价格快照</h2>
              <p class="history-section-note">相同采集时间的本地与云端快照会合并显示，不会重复计数。</p>
            </div>
            <span class="history-showing">已显示 ${visibleRecords.length}/${records.length} 条</span>
          </div>
          ${visibleRecords.length
            ? `<div class="history-snapshot-list">${visibleRecords.map(renderHistorySnapshot).join('')}</div>`
            : '<div class="history-empty">暂无价格快照。</div>'}
          ${cloud.nextCursor || visibleCount < records.length
            ? `<div class="history-load-more"><button class="btn" data-action="load-more-history" ${state.historyLoading ? 'disabled' : ''}>${state.historyLoading ? '正在加载…' : '继续加载'}</button></div>`
            : ''}
        </section>
      `;
    return `
      <div class="history-view">
        <section class="history-head">
          <div class="history-title">
            <h2>历史记录</h2>
            <p>按采集时间倒序显示完整价格快照，点击记录可查看当次全部作物价格。</p>
          </div>
          <div class="history-stats">
            <span class="history-stat-chip"><span>本地历史</span><strong>${state.historyCount}</strong><span>条</span></span>
            <span class="history-stat-chip"><span>云端快照</span><strong>${state.cloudHistoryCount ?? cloud.totalSnapshots ?? cloud.snapshots?.length ?? 0}</strong><span>条</span></span>
            <span class="history-stat-chip"><span>合并记录</span><strong>${records.length}</strong><span>条</span></span>
            <button class="btn" data-action="refresh-history" ${state.historyLoading ? 'disabled' : ''}>刷新历史</button>
          </div>
        </section>
        ${verificationSlot('history')}
        ${state.historyError ? `<div class="history-error" role="status">${escapeHtml(state.historyError)}</div>` : ''}
        ${cloud.cachedAt ? `<div class="history-cache-note">云端历史缓存 · ${escapeHtml(formatTime(cloud.cachedAt))}</div>` : ''}
        ${historyContent}
      </div>
    `;
  }

  function historySnapshotRecords(cloud, local) {
    const recordMap = new Map();
    const recordAt = (capturedAt, origin) => {
      const key = String(capturedAt);
      if (!recordMap.has(key)) recordMap.set(key, { key, capturedAt, prices: {}, sources: new Set() });
      const record = recordMap.get(key);
      record.sources.add(origin);
      return record;
    };
    [
      { result: local, origin: 'local' },
      { result: cloud, origin: 'cloud' }
    ].forEach(({ result, origin }) => {
      (Array.isArray(result && result.series) ? result.series : []).forEach((seriesItem) => {
        const seedId = String(seriesItem && seriesItem.seedId || '');
        if (!seedId) return;
        (Array.isArray(seriesItem.points) ? seriesItem.points : []).forEach((point) => {
          const capturedAt = Number(point && point.capturedAt);
          const price = Number(point && point.price);
          if (!Number.isFinite(capturedAt) || capturedAt <= 0 || !Number.isFinite(price) || price < 0) return;
          recordAt(capturedAt, origin).prices[seedId] = price;
        });
      });
    });
    for (const snapshot of cloud?.snapshots || []) {
      Object.assign(recordAt(snapshot.capturedAt, 'cloud').prices, snapshot.prices);
    }
    return Array.from(recordMap.values())
      .map((record) => ({
        key: record.key,
        capturedAt: record.capturedAt,
        prices: record.prices,
        sources: Array.from(record.sources).sort()
      }))
      .sort((a, b) => b.capturedAt - a.capturedAt);
  }

  function historyNavigationCount() {
    if (Number.isFinite(state.cloudHistoryCount)) return state.cloudHistoryCount;
    if (!state.historyAlerts) return state.historyCount;
    const cloud = state.historyAlerts.cloud || emptyHistoryResult();
    const local = state.historyAlerts.local || emptyHistoryResult();
    return historySnapshotRecords(cloud, local).length;
  }

  function renderHistorySnapshot(record) {
    const expanded = state.historyExpandedKey === record.key;
    const priceItems = Object.entries(record.prices)
      .filter(([id, price]) => CROP_ID_PATTERN.test(id) && Number.isFinite(price))
      .map(([id, price]) => ({ seed: SEED_BY_ID[id] || { name: id, sortOrder: Infinity }, price }))
      .sort((a, b) => (a.seed.sortOrder - b.seed.sortOrder) || a.seed.name.localeCompare(b.seed.name));
    const sourceLabel = record.sources.length > 1
      ? '本地 + 云端'
      : record.sources[0] === 'cloud' ? '云端' : '本地';
    const sourceClass = record.sources.length > 1
      ? 'mixed'
      : record.sources[0] === 'cloud' ? 'cloud' : 'local';
    return `
      <article class="history-snapshot ${expanded ? 'expanded' : ''}">
        <button class="history-snapshot-summary" type="button" data-history-record="${escapeHtml(record.key)}" aria-expanded="${expanded ? 'true' : 'false'}">
          <span class="history-snapshot-time">${formatTime(record.capturedAt)}</span>
          <span class="history-source-badge ${sourceClass}">${sourceLabel}</span>
          <span class="history-snapshot-count">${priceItems.length} 种作物</span>
          <span class="history-snapshot-chevron" aria-hidden="true">⌄</span>
        </button>
        ${expanded ? `
          <div class="history-snapshot-prices">
            ${priceItems.map(({ seed, price }) => `
              <div class="history-snapshot-price">
                ${seed.iconUrl ? `<img src="${escapeHtml(seed.iconUrl)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />` : '<span aria-hidden="true"></span>'}
                <span>${escapeHtml(seed.name)}</span>
                <strong>$${formatNumber(price, 5)}</strong>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </article>
    `;
  }

  function validChartPriceDomain(value) {
    if (!value || !Number.isFinite(Number(value.min)) || !Number.isFinite(Number(value.max))) return null;
    const min = Number(value.min);
    const max = Number(value.max);
    if (max <= min) return null;
    return { min, max };
  }

  function niceChartStep(rawStep) {
    const value = Number(rawStep);
    if (!Number.isFinite(value) || value <= 0) return 1;
    const exponent = Math.floor(Math.log10(value));
    const magnitude = 10 ** exponent;
    const fraction = value / magnitude;
    const niceFraction = [1, 1.2, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
      .find((candidate) => fraction <= candidate) || 10;
    return niceFraction * magnitude;
  }

  function nextNiceChartStep(step) {
    const value = Number(step);
    if (!Number.isFinite(value) || value <= 0) return 1;
    const exponent = Math.floor(Math.log10(value));
    const magnitude = 10 ** exponent;
    const fraction = value / magnitude;
    const niceFractions = [1, 1.2, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const nextFraction = niceFractions.find((candidate) => candidate > fraction + 1e-10);
    return nextFraction ? nextFraction * magnitude : 20 * magnitude;
  }

  function niceChartAxis(minValue, maxValue, tickCount) {
    const count = Math.max(2, Math.floor(Number(tickCount)) || TREND_CHART_Y_TICK_COUNT);
    const intervals = count - 1;
    const minimum = Number(minValue);
    const maximum = Number(maxValue);
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) {
      return { min: 0, max: intervals, step: 1, values: Array.from({ length: count }, (_, index) => intervals - index) };
    }
    const range = Math.max(Number.EPSILON, maximum - minimum);
    let step = Math.max(0.00000001, niceChartStep(range / intervals));
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const axisMin = Math.floor((minimum + step * 1e-9) / step) * step;
      const axisMax = axisMin + intervals * step;
      if (axisMax + step * 1e-9 >= maximum) {
        const values = Array.from({ length: count }, (_, index) => axisMax - index * step)
          .map((value) => Math.abs(value) < step * 1e-9 ? 0 : value);
        return { min: axisMin, max: axisMax, step, values };
      }
      step = nextNiceChartStep(step);
    }
    const axisMin = Math.floor(minimum / step) * step;
    const axisMax = axisMin + intervals * step;
    return {
      min: axisMin,
      max: axisMax,
      step,
      values: Array.from({ length: count }, (_, index) => axisMax - index * step)
    };
  }

  function chartAxisFromPriceDomain(domainValue, tickCount) {
    const domain = validChartPriceDomain(domainValue);
    if (!domain) return null;
    const count = Math.max(2, Math.floor(Number(tickCount)) || TREND_CHART_Y_TICK_COUNT);
    const step = (domain.max - domain.min) / (count - 1);
    return {
      min: domain.min,
      max: domain.max,
      step,
      values: Array.from({ length: count }, (_, index) => domain.max - index * step)
    };
  }

  function chartPriceDomainsMatch(leftValue, rightValue) {
    const left = validChartPriceDomain(leftValue);
    const right = validChartPriceDomain(rightValue);
    if (!left || !right) return left === right;
    const tolerance = Math.max(Number.EPSILON, Math.max(Math.abs(left.max - left.min), Math.abs(right.max - right.min)) * 1e-7);
    return Math.abs(left.min - right.min) <= tolerance && Math.abs(left.max - right.max) <= tolerance;
  }

  function resetTrendChartAxisTransition() {
    if (trendChartAxisAnimationFrame) window.cancelAnimationFrame(trendChartAxisAnimationFrame);
    trendChartAxisAnimationFrame = 0;
    trendChartAxisCurrent = null;
    trendChartAxisTransition = null;
  }

  function sampleTrendChartViewportTransition(nowValue) {
    const transition = trendChartViewportTransition;
    if (!transition) return null;
    const now = Number.isFinite(Number(nowValue)) ? Number(nowValue) : performance.now();
    const progress = Math.min(1, Math.max(0, (now - transition.startedAt) / TREND_CHART_VIEWPORT_TRANSITION_MS));
    const eased = CHART_TIME.easeOutCubic(progress);
    const current = {
      visibleWindowMs: transition.from.visibleWindowMs
        + (transition.to.visibleWindowMs - transition.from.visibleWindowMs) * eased,
      visibleEnd: transition.from.visibleEnd
        + (transition.to.visibleEnd - transition.from.visibleEnd) * eased
    };
    trendChartViewportCurrent = current;
    if (progress >= 1) {
      state.trendModalVisibleWindowMs = transition.to.visibleWindowMs;
      state.trendModalVisibleEnd = transition.to.visibleEnd;
      state.trendModalCenterAt = transition.to.visibleEnd - transition.to.visibleWindowMs / 2;
      trendChartViewportCurrent = null;
      trendChartViewportTransition = null;
      return transition.to;
    }
    return current;
  }

  function cancelTrendChartViewportTransition() {
    const current = sampleTrendChartViewportTransition(performance.now());
    if (current) {
      state.trendModalVisibleWindowMs = current.visibleWindowMs;
      state.trendModalVisibleEnd = current.visibleEnd;
      state.trendModalCenterAt = current.visibleEnd - current.visibleWindowMs / 2;
    }
    if (trendChartViewportAnimationFrame) window.cancelAnimationFrame(trendChartViewportAnimationFrame);
    trendChartViewportAnimationFrame = 0;
    trendChartViewportCurrent = null;
    trendChartViewportTransition = null;
  }

  function scheduleTrendChartViewportAnimation() {
    if (!trendChartViewportTransition || trendChartViewportAnimationFrame) return;
    trendChartViewportAnimationFrame = window.requestAnimationFrame(() => {
      trendChartViewportAnimationFrame = 0;
      const chartWrap = document.querySelector('[data-history-chart-wrap]');
      if (chartWrap) updateTrendChartViewport(chartWrap);
      if (trendChartViewportTransition) scheduleTrendChartViewportAnimation();
    });
  }

  function startTrendChartViewportTransition(model, visibleWindowMs, visibleEnd) {
    const current = trendChartViewportCurrent || (() => {
      const range = historyChartRange(model, state.trendModalVisibleEnd);
      return {
        visibleWindowMs: model.visibleWindowMs,
        visibleEnd: range.end
      };
    })();
    const target = {
      visibleWindowMs,
      visibleEnd
    };
    if (Math.abs(current.visibleWindowMs - target.visibleWindowMs) < 1
      && Math.abs(current.visibleEnd - target.visibleEnd) < 1) {
      state.trendModalVisibleWindowMs = target.visibleWindowMs;
      state.trendModalVisibleEnd = target.visibleEnd;
      state.trendModalCenterAt = target.visibleEnd - target.visibleWindowMs / 2;
      return;
    }
    trendChartViewportCurrent = current;
    trendChartViewportTransition = {
      from: current,
      to: target,
      startedAt: performance.now()
    };
    state.trendModalVisibleWindowMs = target.visibleWindowMs;
    state.trendModalVisibleEnd = target.visibleEnd;
    state.trendModalCenterAt = target.visibleEnd - target.visibleWindowMs / 2;
    scheduleTrendChartViewportAnimation();
  }

  function sampleTrendChartAxisTransition(nowValue) {
    const transition = trendChartAxisTransition;
    if (!transition) return trendChartAxisCurrent;
    const now = Number.isFinite(Number(nowValue)) ? Number(nowValue) : performance.now();
    const progress = Math.min(1, Math.max(0, (now - transition.startedAt) / TREND_CHART_AXIS_TRANSITION_MS));
    const eased = CHART_TIME.easeOutCubic(progress);
    trendChartAxisCurrent = CHART_TIME.interpolatePriceDomain(transition.from, transition.to, eased);
    if (progress >= 1) trendChartAxisTransition = null;
    return trendChartAxisCurrent;
  }

  function scheduleTrendChartAxisAnimation() {
    if (!trendChartAxisTransition || trendChartAxisAnimationFrame) return;
    trendChartAxisAnimationFrame = window.requestAnimationFrame(() => {
      trendChartAxisAnimationFrame = 0;
      const chartWrap = document.querySelector('[data-history-chart-wrap]');
      if (chartWrap) updateTrendChartViewport(chartWrap);
    });
  }

  function transitionTrendChartAxis(targetValue) {
    const target = validChartPriceDomain(targetValue);
    if (!target) return trendChartAxisCurrent;
    const now = performance.now();
    let current = sampleTrendChartAxisTransition(now);
    if (!current) {
      trendChartAxisCurrent = target;
      trendChartAxisTransition = null;
      return target;
    }
    if (chartPriceDomainsMatch(current, target)) {
      trendChartAxisCurrent = target;
      trendChartAxisTransition = null;
      return target;
    }
    if (!trendChartAxisTransition || !chartPriceDomainsMatch(trendChartAxisTransition.to, target)) {
      trendChartAxisTransition = {
        from: current,
        to: target,
        startedAt: now
      };
    }
    current = sampleTrendChartAxisTransition(now);
    scheduleTrendChartAxisAnimation();
    return current;
  }

  function chartAxisPrecision(values, step) {
    const numericStep = Math.abs(Number(step));
    const maxDigits = Number.isFinite(numericStep) && numericStep > 0
      ? Math.min(12, Math.max(2, Math.ceil(-Math.log10(numericStep)) + 2))
      : 2;
    for (let digits = 2; digits <= maxDigits; digits += 1) {
      const labels = values.map((value) => Number(value).toFixed(digits));
      if (new Set(labels).size === labels.length) return digits;
    }
    return maxDigits;
  }

  function formatChartAxisUsd(value, digits) {
    const number = Number(value);
    return Number.isFinite(number) ? `$${number.toFixed(digits)}` : '-';
  }

  function chartDisplayPoints(points, chartWindow, visibleWindowMs) {
    const bucketMs = CHART_TIME.adaptiveBucketMilliseconds(visibleWindowMs);
    const bucketOffset = bucketMs >= 6 * CHART_TIME.HOUR_MS ? 8 * CHART_TIME.HOUR_MS : 0;
    return CHART_TIME.aggregatePricePoints(points, bucketMs, bucketOffset);
  }

  function historyLineChartModel(group, result, options) {
    const chartOptions = options || {};
    const events = (Array.isArray(group && group.events) ? group.events : [])
      .slice()
      .sort((a, b) => Number(a.previousCapturedAt || a.capturedAt) - Number(b.previousCapturedAt || b.capturedAt));
    const seriesItem = (Array.isArray(result && result.series) ? result.series : [])
      .find((item) => item.seedId === group.seedId);
    const seriesPoints = seriesItem && Array.isArray(seriesItem.points)
      ? seriesItem.points.filter((point) => Number.isFinite(Number(point.capturedAt)) && Number.isFinite(Number(point.price)))
        .map((point) => ({ capturedAt: Number(point.capturedAt), price: Number(point.price) }))
        .sort((a, b) => a.capturedAt - b.capturedAt)
      : [];
    const allPoints = seriesPoints.length >= 2 ? seriesPoints : anomalyChartPoints(events);
    const chartWindow = normalizeChartWindow(chartOptions.windowValue);
    const minTime = allPoints.length ? Number(allPoints[0].capturedAt) : 0;
    const maxTime = allPoints.length ? Number(allPoints[allPoints.length - 1].capturedAt) : 0;
    const visibleWindowMs = chartVisibleWindowMilliseconds(
      chartWindow,
      chartOptions.visibleWindowMs,
      maxTime - minTime
    );
    const anomalyTimes = thresholdAnomalyTimestamps(allPoints, events, Number(result && result.threshold) || HISTORY_ANOMALY_THRESHOLD);
    const hideAnomalies = Boolean(chartOptions.allowAnomalyToggle && chartOptions.hideAnomalies && anomalyTimes.size);
    const displayPoints = chartDisplayPoints(allPoints, chartWindow, visibleWindowMs);
    const displayPointsWithoutAnomalies = hideAnomalies
      ? chartDisplayPoints(allPoints.filter((point) => !anomalyTimes.has(Number(point.capturedAt))), chartWindow, visibleWindowMs)
      : displayPoints;
    return {
      chartWindow,
      visibleWindowMs,
      displayBucketMs: CHART_TIME.adaptiveBucketMilliseconds(visibleWindowMs),
      events,
      rawTimelinePoints: allPoints,
      timelinePoints: displayPoints,
      timelinePointsWithoutAnomalies: displayPointsWithoutAnomalies,
      anomalyTimes,
      hideAnomalies,
      showAnomalyDetails: visibleWindowMs <= CHART_TIME.DAY_MS,
      minTime,
      maxTime
    };
  }

  function historyChartRange(model, visibleEndHint) {
    return CHART_TIME.visibleRange(
      model.minTime,
      model.maxTime,
      model.visibleWindowMs,
      visibleEndHint
    );
  }

  function historyPointsInRange(points, range) {
    return (Array.isArray(points) ? points : []).reduce((visible, point) => {
      if (!CHART_TIME.pointIntersectsRange(point, range.start, range.end)) return visible;
      const capturedAt = Number(point.capturedAt);
      const sourceTimes = Array.isArray(point.sourceCapturedAt) ? point.sourceCapturedAt.map(Number) : [];
      const hasSourceBeforeRange = sourceTimes.some((value) => Number.isFinite(value) && value >= range.start && value <= range.end);
      const hasSourceAtRangeStart = sourceTimes.some((value) => Number.isFinite(value) && Math.abs(value - range.start) <= 1);
      const hasSourceAtRangeEnd = sourceTimes.some((value) => Number.isFinite(value) && Math.abs(value - range.end) <= 1);
      const boundaryCapturedAt = hasSourceAtRangeEnd && !hasSourceAtRangeStart
        ? range.end
        : hasSourceAtRangeStart && !hasSourceAtRangeEnd
          ? range.start
          : null;
      const clampedCapturedAt = boundaryCapturedAt != null
        ? boundaryCapturedAt
        : capturedAt < range.start && hasSourceBeforeRange
          ? range.start
          : capturedAt > range.end && hasSourceBeforeRange
            ? range.end
            : capturedAt;
      visible.push(clampedCapturedAt === capturedAt ? point : Object.assign({}, point, { capturedAt: clampedCapturedAt }));
      return visible;
    }, []);
  }

  function historyPointsWithContext(points, range) {
    const sortedPoints = (Array.isArray(points) ? points : [])
      .slice()
      .sort((left, right) => Number(left.capturedAt) - Number(right.capturedAt));
    const visibleIndexes = sortedPoints.reduce((indexes, point, index) => {
      if (CHART_TIME.pointIntersectsRange(point, range.start, range.end)) indexes.push(index);
      return indexes;
    }, []);
    if (!visibleIndexes.length) return { points: [], visiblePoints: [] };
    const visiblePoints = historyPointsInRange(sortedPoints, range);
    const firstVisibleIndex = visibleIndexes[0];
    const lastVisibleIndex = visibleIndexes[visibleIndexes.length - 1];
    const contextPoints = [];
    if (firstVisibleIndex > 0) contextPoints.push(sortedPoints[firstVisibleIndex - 1]);
    contextPoints.push(...visiblePoints);
    if (lastVisibleIndex < sortedPoints.length - 1) contextPoints.push(sortedPoints[lastVisibleIndex + 1]);
    return { points: contextPoints, visiblePoints };
  }

  function renderHistoryLineChartFrame(model, options, range, width, height) {
    const chartOptions = options || {};
    const visibleTimelineContext = historyPointsWithContext(model.timelinePoints, range);
    const visibleTimelinePoints = visibleTimelineContext.visiblePoints;
    const filteredTimelineContext = model.hideAnomalies
      ? historyPointsWithContext(model.timelinePointsWithoutAnomalies, range)
      : visibleTimelineContext;
    const filteredTimelinePoints = filteredTimelineContext.visiblePoints;
    const filteredPoints = filteredTimelineContext.points;
    const points = filteredPoints.length >= 2 ? filteredPoints : visibleTimelineContext.points;
    const statsPoints = filteredTimelinePoints.length >= 2 ? filteredTimelinePoints : visibleTimelinePoints;
    const hiddenVisibleCount = visibleTimelinePoints.length - filteredTimelinePoints.length;
    const windowEvents = model.events.filter((event) => Number(event.capturedAt) >= range.start && Number(event.previousCapturedAt) <= range.end);
    const visibleEvents = model.showAnomalyDetails && !model.hideAnomalies
      ? windowEvents
      : [];
    const visibleEventPrices = [];
    visibleEvents.forEach((event) => {
      const previousCapturedAt = Number(event.previousCapturedAt);
      const capturedAt = Number(event.capturedAt);
      const previousPrice = Number(event.previousPrice);
      const currentPrice = Number(event.currentPrice);
      if (Number.isFinite(previousCapturedAt) && previousCapturedAt >= range.start && previousCapturedAt <= range.end && Number.isFinite(previousPrice)) {
        visibleEventPrices.push(previousPrice);
      }
      if (Number.isFinite(capturedAt) && capturedAt >= range.start && capturedAt <= range.end && Number.isFinite(currentPrice)) {
        visibleEventPrices.push(currentPrice);
      }
    });
    const prices = points.map((point) => point.price).concat(visibleEventPrices);
    let minPrice = prices.length ? Math.min(...prices) : 0;
    let maxPrice = prices.length ? Math.max(...prices) : 1;
    if (minPrice === maxPrice) {
      minPrice = Math.max(0, minPrice - 1);
      maxPrice += 1;
    }
    const naturalAxis = niceChartAxis(minPrice, maxPrice, TREND_CHART_Y_TICK_COUNT);
    const naturalPriceDomain = { min: naturalAxis.min, max: naturalAxis.max };
    const yAxis = validChartPriceDomain(chartOptions.priceDomain)
      ? chartAxisFromPriceDomain(chartOptions.priceDomain, TREND_CHART_Y_TICK_COUNT)
      : naturalAxis;
    minPrice = yAxis.min;
    maxPrice = yAxis.max;
    const priceRange = Math.max(Number.EPSILON, maxPrice - minPrice);
    const yTickValues = yAxis.values;
    const yTickRatios = yTickValues.map((_, index) => index / Math.max(1, yTickValues.length - 1));
    const yTickDigits = chartAxisPrecision(yTickValues, yAxis.step);
    const yTickLabels = yTickValues.map((value) => formatChartAxisUsd(value, yTickDigits));
    // Keep the axis column fixed while labels animate between domains. A
    // changing label width would otherwise move the plot and resize the
    // apparent chart frame by a few pixels on every transition frame.
    const axisWidth = TREND_CHART_FIXED_AXIS_WIDTH;
    const showDailySlots = ['7d', '30d', 'all'].includes(model.chartWindow)
      && range.end - range.start >= CHART_TIME.DAY_MS;
    const dailySlots = showDailySlots ? CHART_TIME.beijingDaySlots(range.start, range.end) : [];
    const visibleDailySlots = model.chartWindow === 'all'
      ? CHART_TIME.sampleSlots(dailySlots, 8)
      : dailySlots;
    const dailySlotWidth = visibleDailySlots.length > 1
      ? width / (visibleDailySlots.length - 1)
      : width;
    const denseDailyLabels = dailySlotWidth < 42;
    const pad = {
      left: 10,
      right: 14,
      top: 14,
      bottom: denseDailyLabels ? 52 : 36
    };
    const plotHeight = height - pad.top - pad.bottom;
    const x = (time) => pad.left
      + ((time - range.start) / Math.max(1, range.end - range.start))
      * (width - pad.left - pad.right);
    const y = (price) => pad.top + (1 - ((price - minPrice) / priceRange)) * plotHeight;
    const first = statsPoints[0] || points[0] || null;
    const last = statsPoints[statsPoints.length - 1] || points[points.length - 1] || null;
    const hasEnoughPoints = points.length >= 2;
    const hasChange = hasEnoughPoints && first.price > 0;
    const totalChange = hasChange ? ((last.price - first.price) / first.price) * 100 : null;
    const trendDirection = !hasChange ? 'flat' : last.price > first.price ? 'up' : last.price < first.price ? 'down' : 'flat';
    const trendPathParts = { solid: '', gaps: '' };
    if (hasEnoughPoints) {
      points.forEach((point, index) => {
        const pointCommand = `${formatNumber(x(point.capturedAt), 2)} ${formatNumber(y(point.price), 2)}`;
        if (index === 0) {
          trendPathParts.solid = `M ${pointCommand}`;
          return;
        }
        const previous = points[index - 1];
        const gapThreshold = model.displayBucketMs > 0 ? model.displayBucketMs * 1.5 : 0;
        const hasGap = gapThreshold > 0 && Number(point.capturedAt) - Number(previous.capturedAt) > gapThreshold;
        const previousCommand = `${formatNumber(x(previous.capturedAt), 2)} ${formatNumber(y(previous.price), 2)}`;
        if (hasGap) {
          trendPathParts.gaps += `M ${previousCommand} L ${pointCommand} `;
          trendPathParts.solid += ` M ${pointCommand}`;
        } else {
          trendPathParts.solid += ` L ${pointCommand}`;
        }
      });
    }
    const trendLine = hasEnoughPoints
      ? `${trendPathParts.solid ? `<path class="history-line-path ${trendDirection}" d="${trendPathParts.solid}"></path>` : ''}${trendPathParts.gaps ? `<path class="history-line-gap-path ${trendDirection}" d="${trendPathParts.gaps}"></path>` : ''}`
      : `<text class="history-line-label" x="${formatNumber(width / 2, 2)}" y="${formatNumber(height / 2, 2)}" text-anchor="middle">当前区间数据不足</text>`;
    const highlights = visibleEvents.map((event) => {
      const previousCapturedAt = Number(event.previousCapturedAt);
      const capturedAt = Number(event.capturedAt);
      const previousPrice = Number(event.previousPrice);
      const currentPrice = Number(event.currentPrice);
      if (![previousCapturedAt, capturedAt, previousPrice, currentPrice].every(Number.isFinite)) return '';
      if (capturedAt < range.start || previousCapturedAt > range.end) return '';
      const direction = Number(event.changeRate) > 0 ? 'up' : 'down';
      const startX = x(previousCapturedAt);
      const endX = x(capturedAt);
      const title = `${formatTime(previousCapturedAt)} → ${formatTime(capturedAt)}，${formatUsd(previousPrice)} → ${formatUsd(currentPrice)}（${formatSignedPercent(event.changeRate)}）`;
      const anomalyTimeText = formatTime(capturedAt);
      const anomalyPriceText = `$${currentPrice.toFixed(5)}`;
      return `<g class="history-line-anomaly ${direction}"><title>${escapeHtml(title)}</title><rect class="history-line-anomaly-band" x="${formatNumber(Math.min(startX, endX), 2)}" y="${pad.top}" width="${formatNumber(Math.max(2, Math.abs(endX - startX)), 2)}" height="${plotHeight}"></rect><circle class="history-line-marker ${direction}" data-history-point data-history-point-at="${formatNumber(capturedAt, 0)}" data-history-point-time="${escapeHtml(anomalyTimeText)}" data-history-point-price="${escapeHtml(anomalyPriceText)}" cx="${formatNumber(endX, 2)}" cy="${formatNumber(y(currentPrice), 2)}" r="4" tabindex="0" role="img" aria-label="${escapeHtml(`${anomalyTimeText}，异常价格 ${anomalyPriceText}`)}"></circle></g>`;
    }).join('');
    const yGridLines = yTickRatios.map((ratio) => {
      const tickY = pad.top + ratio * plotHeight;
      return `<line class="history-line-grid" x1="${pad.left}" y1="${formatNumber(tickY, 2)}" x2="${width - pad.right}" y2="${formatNumber(tickY, 2)}"></line>`;
    }).join('');
    const yAxisTicks = yTickRatios.map((ratio, index) => {
      const tickY = pad.top + ratio * plotHeight;
      const tickTop = (tickY / height) * 100;
      return `<span class="history-line-y-label" style="top:${formatNumber(tickTop, 4)}%">${escapeHtml(yTickLabels[index])}</span>`;
    }).join('');
    const xTicks = visibleDailySlots.length
      ? visibleDailySlots.map((slot) => {
        const boundary = slot.boundaryAt == null ? null : Number(slot.boundaryAt);
        const labelX = x(slot.labelAt);
        const labelY = height - 8;
        const boundaryLine = boundary != null && Number.isFinite(boundary)
          ? `<line class="history-line-grid history-line-grid-vertical" x1="${formatNumber(x(boundary), 2)}" y1="${pad.top}" x2="${formatNumber(x(boundary), 2)}" y2="${height - pad.bottom}"></line>`
          : '';
        const labelAttributes = denseDailyLabels
          ? `class="history-line-label history-line-day-label dense" x="${formatNumber(labelX, 2)}" y="${labelY}" text-anchor="end" transform="rotate(55 ${formatNumber(labelX, 2)} ${labelY})"`
          : `class="history-line-label history-line-day-label" x="${formatNumber(labelX, 2)}" y="${height - 9}" text-anchor="middle"`;
        return `<g>${boundaryLine}<text ${labelAttributes}>${escapeHtml(slot.label)}</text></g>`;
      }).join('')
      : first && last
        ? `
          <text class="history-line-label" x="${formatNumber(x(first.capturedAt), 2)}" y="${height - 8}" text-anchor="start">${escapeHtml(formatChartDate(first.capturedAt, range.end - range.start))}</text>
          <text class="history-line-label" x="${formatNumber(x(last.capturedAt), 2)}" y="${height - 8}" text-anchor="end">${escapeHtml(formatChartDate(last.capturedAt, range.end - range.start))}</text>
        `
        : '';
    const pointMarkers = statsPoints.map((point) => {
      const pointX = x(point.capturedAt);
      const pointY = y(point.price);
      const timeText = formatTime(point.capturedAt);
      const priceText = `$${Number(point.price).toFixed(5)}`;
      const pointLabel = `${timeText}，价格 ${priceText}`;
      return `
        <g class="history-line-point-wrap">
          <circle class="history-line-point-hit" data-history-point data-history-point-at="${formatNumber(point.capturedAt, 0)}" data-history-point-time="${escapeHtml(timeText)}" data-history-point-price="${escapeHtml(priceText)}" cx="${formatNumber(pointX, 2)}" cy="${formatNumber(pointY, 2)}" r="8" tabindex="0" role="img" aria-label="${escapeHtml(pointLabel)}"></circle>
          <circle class="history-line-point" cx="${formatNumber(pointX, 2)}" cy="${formatNumber(pointY, 2)}" r="2.5" aria-hidden="true"></circle>
        </g>
      `;
    }).join('');
    const crosshair = `<g class="history-line-crosshair" data-history-crosshair aria-hidden="true"><line data-history-crosshair-x x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}"></line><line data-history-crosshair-y x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}"></line><g data-history-crosshair-point transform="translate(${pad.left} ${height - pad.bottom})"><line x1="-5" y1="0" x2="5" y2="0"></line><line x1="0" y1="-5" x2="0" y2="5"></line></g></g>`;
    const chartStats = hiddenVisibleCount
      ? `${windowEvents.length} 处异常 · 已隐藏 ${hiddenVisibleCount} 个区间点`
      : `${statsPoints.length} 点 · ${windowEvents.length} 处异常`;
    const firstPrice = first ? formatUsd(first.price) : '-';
    const lastPrice = last ? formatUsd(last.price) : '-';
    return {
      axisWidth,
      axisContent: yAxisTicks,
      plotContent: `<rect class="history-line-bg" x="0" y="0" width="${width}" height="${height}"></rect>${yGridLines}${xTicks}${trendLine}${highlights}${pointMarkers}${crosshair}`,
      chartStats,
      metaContent: `<span>${firstPrice}</span><span class="${Number(totalChange) > 0 ? 'up' : Number(totalChange) < 0 ? 'down' : ''}">${hasChange ? formatSignedPercent(totalChange) : '-'}</span><span>${lastPrice}</span>`,
      hasEnoughPoints,
      priceDomain: { min: minPrice, max: maxPrice }
    };
  }

  function renderAnimatedHistoryLineChartFrame(model, options, range, width, height) {
    const chartOptions = options || {};
    const naturalFrame = renderHistoryLineChartFrame(
      model,
      Object.assign({}, chartOptions, { priceDomain: null }),
      range,
      width,
      height
    );
    const displayedDomain = transitionTrendChartAxis(naturalFrame.priceDomain);
    if (!displayedDomain || chartPriceDomainsMatch(displayedDomain, naturalFrame.priceDomain)) return naturalFrame;
    return renderHistoryLineChartFrame(
      model,
      Object.assign({}, chartOptions, { priceDomain: displayedDomain }),
      range,
      width,
      height
    );
  }

  function renderHistoryLineChart(group, result, options, statusMarkup) {
    const chartOptions = options || {};
    const model = historyLineChartModel(group, result, chartOptions);
    const scalePicker = renderChartScalePicker(model);
    const renderHeading = (actions) => `
      <div class="history-line-head">
        <div class="history-line-title"><strong>价格趋势</strong>${scalePicker}<span class="history-chart-help">滚轮：放大/缩小 · 左键：拖动</span></div>
        ${actions}
      </div>
    `;
    if (model.timelinePoints.length < 2) {
      return `
        <aside class="history-line-panel">
          ${renderHeading('<span>暂无</span>')}
          ${state.trendHistoryLoading
            ? `<div class="crop-trend-loading">${statusMarkup}</div>`
            : '<div class="history-line-empty">趋势数据不足</div>'}
        </aside>
      `;
    }

    const width = 420;
    const height = 250;
    const range = historyChartRange(model, chartOptions.visibleEnd);
    if (state.trendModalSeedId && chartOptions.allowAnomalyToggle) {
      state.trendModalCenterAt = (range.start + range.end) / 2;
    }
    const frame = renderAnimatedHistoryLineChartFrame(model, chartOptions, range, width, height);
    const windowMs = model.visibleWindowMs;
    const draggable = Boolean(windowMs && model.maxTime - model.minTime > windowMs);
    const interactive = Boolean(model.maxTime > model.minTime && (draggable || isAdaptiveTrendWindow(model.chartWindow)));
    const anomalyToggle = chartOptions.allowAnomalyToggle && model.anomalyTimes.size
      ? `<button class="history-chart-toggle ${model.hideAnomalies ? 'active' : ''}" type="button" data-trend-anomaly-toggle aria-pressed="${model.hideAnomalies ? 'true' : 'false'}">${model.hideAnomalies ? '显示异常值' : '隐藏异常值'}</button>`
      : '';
    return `
      <aside class="history-line-panel" data-history-line-panel>
        ${renderHeading(`<div class="history-line-head-actions"><span data-history-chart-stats>${frame.chartStats}</span>${anomalyToggle}</div>`)}
        <div class="history-line-chart-layout" data-history-chart-layout style="--history-axis-width:${frame.axisWidth}px">
          <div class="history-line-y-axis" data-history-y-axis aria-hidden="true">
            ${frame.axisContent}
          </div>
          <div class="history-line-chart-wrap ${draggable ? 'draggable' : ''}" data-history-chart-wrap ${interactive ? 'data-history-chart-drag' : ''}>
            <svg class="history-line-chart" data-history-plot viewBox="0 0 420 250" role="img" aria-label="${escapeHtml(`${group.seedId} ${model.chartWindow} 价格趋势`)}" preserveAspectRatio="none">
              ${frame.plotContent}
            </svg>
            <div class="history-line-point-tooltip" data-history-point-tooltip role="tooltip" aria-hidden="true">
              <strong data-history-point-tooltip-time></strong>
              <span data-history-point-tooltip-price></span>
            </div>
          </div>
          <div class="crop-trend-chart-overlay">${statusMarkup}</div>
        </div>
        <div class="history-line-meta" data-history-chart-meta>${frame.metaContent}</div>
      </aside>
    `;
  }

  function activeTrendChartOptions() {
    const animatedViewport = sampleTrendChartViewportTransition(performance.now());
    const viewport = animatedViewport || trendChartViewportCurrent;
    return {
      allowAnomalyToggle: true,
      hideAnomalies: state.trendHideAnomalies,
      windowValue: 'all',
      visibleEnd: viewport ? viewport.visibleEnd : state.trendModalVisibleEnd,
      visibleWindowMs: viewport ? viewport.visibleWindowMs : state.trendModalVisibleWindowMs
    };
  }

  function activeTrendChartBounds() {
    const trend = cropTrendData(state.trendModalSeedId);
    const model = historyLineChartModel(trend.group, trend.result, activeTrendChartOptions());
    return { model, minTime: model.minTime, maxTime: model.maxTime };
  }

  function resetTrendChartWheel() {
    trendChartWheelDelta = 0;
    if (trendChartWheelResetTimer) window.clearTimeout(trendChartWheelResetTimer);
    trendChartWheelResetTimer = null;
  }

  function hideTrendPointTooltip(chartWrap) {
    hideTrendCrosshair(chartWrap);
    const tooltip = chartWrap && chartWrap.querySelector('[data-history-point-tooltip]');
    if (!tooltip) return;
    tooltip.classList.remove('visible');
    tooltip.setAttribute('aria-hidden', 'true');
  }

  function hideTrendCrosshair(chartWrap) {
    const crosshair = chartWrap && chartWrap.querySelector('[data-history-crosshair]');
    if (crosshair) {
      crosshair.classList.remove('visible');
      crosshair.setAttribute('aria-hidden', 'true');
    }
    chartWrap?.querySelectorAll('.crosshair-active').forEach((node) => node.classList.remove('crosshair-active'));
  }

  function showTrendPointTooltip(chartWrap, point, pointer) {
    const tooltip = chartWrap && chartWrap.querySelector('[data-history-point-tooltip]');
    const time = point && point.dataset.historyPointTime;
    const price = point && point.dataset.historyPointPrice;
    if (!tooltip || !time || !price) {
      hideTrendPointTooltip(chartWrap);
      return;
    }

    const timeNode = tooltip.querySelector('[data-history-point-tooltip-time]');
    const priceNode = tooltip.querySelector('[data-history-point-tooltip-price]');
    if (!timeNode || !priceNode) return;
    timeNode.textContent = time;
    priceNode.textContent = `价格：${price}`;

    const wrapRect = chartWrap.getBoundingClientRect();
    const tooltipWidth = tooltip.offsetWidth || 154;
    const tooltipHeight = tooltip.offsetHeight || 42;
    const pointRect = point.getBoundingClientRect();
    const pointX = pointRect.left - wrapRect.left + pointRect.width / 2;
    const pointY = pointRect.top - wrapRect.top + pointRect.height / 2;
    const pointerX = Number.isFinite(Number(pointer && pointer.clientX))
      ? Number(pointer.clientX) - wrapRect.left
      : pointX;
    const pointerY = Number.isFinite(Number(pointer && pointer.clientY))
      ? Number(pointer.clientY) - wrapRect.top
      : pointY;
    const maxLeft = Math.max(4, wrapRect.width - tooltipWidth - 4);
    const maxTop = Math.max(4, wrapRect.height - tooltipHeight - 4);
    const rightCandidate = pointerX + 12;
    const leftCandidate = pointerX - tooltipWidth - 12;
    const left = rightCandidate <= maxLeft
      ? Math.max(4, rightCandidate)
      : Math.min(maxLeft, Math.max(4, leftCandidate));
    const belowCandidate = pointerY + 12;
    const aboveCandidate = pointerY - tooltipHeight - 12;
    const top = belowCandidate <= maxTop
      ? Math.max(4, belowCandidate)
      : Math.min(maxTop, Math.max(4, aboveCandidate));
    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
    tooltip.classList.add('visible');
    tooltip.setAttribute('aria-hidden', 'false');
  }

  function trendCrosshairYFromPointer(chartWrap, pointer, fallbackY) {
    const svg = chartWrap && chartWrap.querySelector('[data-history-plot]');
    const svgRect = svg && svg.getBoundingClientRect();
    const clientY = Number(pointer && pointer.clientY);
    if (!svgRect || !svgRect.height || !Number.isFinite(clientY)) return fallbackY;
    const viewBoxHeight = Number(svg.viewBox?.baseVal?.height) || 250;
    return Math.min(viewBoxHeight, Math.max(0, ((clientY - svgRect.top) / svgRect.height) * viewBoxHeight));
  }

  function showTrendCrosshair(chartWrap, point, pointer) {
    const crosshair = chartWrap && chartWrap.querySelector('[data-history-crosshair]');
    if (!crosshair || !point) return;
    const pointX = Number(point.getAttribute('cx'));
    const pointY = Number(point.getAttribute('cy'));
    if (!Number.isFinite(pointX) || !Number.isFinite(pointY)) return;
    const vertical = crosshair.querySelector('[data-history-crosshair-x]');
    const horizontal = crosshair.querySelector('[data-history-crosshair-y]');
    const marker = crosshair.querySelector('[data-history-crosshair-point]');
    if (!vertical || !horizontal || !marker) return;
    const crosshairY = trendCrosshairYFromPointer(chartWrap, pointer, pointY);
    vertical.setAttribute('x1', String(pointX));
    vertical.setAttribute('x2', String(pointX));
    horizontal.setAttribute('y1', String(crosshairY));
    horizontal.setAttribute('y2', String(crosshairY));
    marker.setAttribute('transform', `translate(${pointX} ${crosshairY})`);
    chartWrap.querySelectorAll('.crosshair-active').forEach((node) => node.classList.remove('crosshair-active'));
    point.parentElement?.classList.add('crosshair-active');
    crosshair.classList.add('visible');
    crosshair.setAttribute('aria-hidden', 'false');
    showTrendPointTooltip(chartWrap, point, pointer);
  }

  function nearestTrendPoint(chartWrap, clientX) {
    const points = Array.from(chartWrap?.querySelectorAll('[data-history-point]') || []);
    if (!points.length || !Number.isFinite(Number(clientX))) return null;
    return points.reduce((closest, point) => {
      const rect = point.getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - Number(clientX));
      if (!closest || distance < closest.distance) return { point, distance };
      return closest;
    }, null)?.point || null;
  }

  function bindTrendChartGestures(chartWrap) {
    chartWrap.addEventListener('pointermove', (event) => {
      if (trendChartDrag) return hideTrendPointTooltip(chartWrap);
      const point = nearestTrendPoint(chartWrap, event.clientX);
      if (point) showTrendCrosshair(chartWrap, point, event);
      else hideTrendPointTooltip(chartWrap);
    });
    chartWrap.addEventListener('pointerleave', () => hideTrendPointTooltip(chartWrap));
    chartWrap.addEventListener('focusin', (event) => {
      const point = event.target.closest && event.target.closest('[data-history-point]');
      if (point) showTrendCrosshair(chartWrap, point);
    });
    chartWrap.addEventListener('focusout', (event) => {
      const point = event.target.closest && event.target.closest('[data-history-point]');
      if (point) hideTrendPointTooltip(chartWrap);
    });

    chartWrap.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !chartWrap.hasAttribute('data-history-chart-drag')) return;
      cancelTrendChartViewportTransition();
      const { model } = activeTrendChartBounds();
      if (!Number.isFinite(model.visibleWindowMs) || model.maxTime - model.minTime <= model.visibleWindowMs) return;
      const range = historyChartRange(model, state.trendModalVisibleEnd);
      sampleTrendChartAxisTransition(performance.now());
      suppressTrendPointClick = false;
      trendChartDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startVisibleEnd: range.end,
        dragged: false
      };
      chartWrap.setPointerCapture(event.pointerId);
    });

    chartWrap.addEventListener('pointermove', (event) => {
      if (!trendChartDrag || trendChartDrag.pointerId !== event.pointerId) return;
      const deltaX = event.clientX - trendChartDrag.startX;
      if (!trendChartDrag.dragged && Math.abs(deltaX) < 4) return;
      trendChartDrag.dragged = true;
      const { model } = activeTrendChartBounds();
      state.trendModalVisibleEnd = CHART_TIME.shiftVisibleEnd(
        trendChartDrag.startVisibleEnd,
        -deltaX,
        chartWrap.clientWidth,
        model.visibleWindowMs,
        model.minTime,
        model.maxTime
      );
      state.trendModalCenterAt = state.trendModalVisibleEnd - model.visibleWindowMs / 2;
      chartWrap.classList.add('dragging');
      if (event.cancelable) event.preventDefault();
      scheduleTrendChartViewportRefresh();
    });

    const finishTrendChartDrag = (event) => {
      if (!trendChartDrag || trendChartDrag.pointerId !== event.pointerId) return;
      suppressTrendPointClick = trendChartDrag.dragged;
      if (chartWrap.hasPointerCapture(event.pointerId)) chartWrap.releasePointerCapture(event.pointerId);
      chartWrap.classList.remove('dragging');
      if (trendChartDrag.dragged) {
        scheduleTrendChartViewportRefresh();
      }
      trendChartDrag = null;
    };
    chartWrap.addEventListener('pointerup', finishTrendChartDrag);
    chartWrap.addEventListener('pointercancel', finishTrendChartDrag);

    chartWrap.addEventListener('wheel', (event) => {
      if (!chartWrap.hasAttribute('data-history-chart-drag')) return;
      const deltaScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? chartWrap.clientWidth : 1;
      const navigationDelta = CHART_TIME.wheelNavigationDelta(event.deltaX, event.deltaY) * deltaScale;
      if (!navigationDelta) return;
      trendChartWheelDelta = Math.sign(trendChartWheelDelta) === Math.sign(navigationDelta)
        ? trendChartWheelDelta + navigationDelta
        : navigationDelta;
      if (trendChartWheelResetTimer) window.clearTimeout(trendChartWheelResetTimer);
      trendChartWheelResetTimer = window.setTimeout(resetTrendChartWheel, 160);
      event.preventDefault();
      if (Math.abs(trendChartWheelDelta) < 40) return;
      const wheelDirection = Math.sign(trendChartWheelDelta);
      trendChartWheelDelta = 0;
      const { model } = activeTrendChartBounds();
      const range = historyChartRange(
        model,
        trendChartViewportCurrent ? trendChartViewportCurrent.visibleEnd : state.trendModalVisibleEnd
      );
      const historySpan = model.maxTime - model.minTime;
      const minWindowMs = Math.min(CHART_TIME.HOUR_MS, historySpan);
      const currentWindowMs = Math.max(1, range.end - range.start);
      const zoomFactor = wheelDirection > 0 ? 0.8 : 1.25;
      const requestedWindowMs = Math.max(minWindowMs, currentWindowMs * zoomFactor);
      const nextWindowMs = wheelDirection > 0
        ? Math.min(historySpan, requestedWindowMs)
        : requestedWindowMs;
      if (!Number.isFinite(nextWindowMs) || nextWindowMs === currentWindowMs) {
        pendingTrendWheelRequest = null;
        return;
      }
      const wrapRect = chartWrap.getBoundingClientRect();
      const pointerPoint = nearestTrendPoint(chartWrap, event.clientX);
      const activePoint = chartWrap.querySelector('.crosshair-active [data-history-point]');
      const anchorPoint = activePoint || pointerPoint;
      const anchorTime = Number(anchorPoint && anchorPoint.dataset.historyPointAt);
      let pointerRatio = wrapRect.width > 0
        ? Math.min(1, Math.max(0, (event.clientX - wrapRect.left) / wrapRect.width))
        : 0.5;
      if (Number.isFinite(anchorTime) && anchorTime >= range.start && anchorTime <= range.end) {
        pointerRatio = (anchorTime - range.start) / Math.max(1, currentWindowMs);
      }
      const edgeTolerance = Math.max(1, currentWindowMs * 0.001);
      const atLeftEdge = range.start <= model.minTime + edgeTolerance;
      const atRightEdge = range.end >= model.maxTime - edgeTolerance;
      if (atLeftEdge && !atRightEdge) pointerRatio = 0;
      if (atRightEdge && !atLeftEdge) pointerRatio = 1;
      const anchorAt = range.start + currentWindowMs * pointerRatio;
      const requestedVisibleEnd = anchorAt + nextWindowMs * (1 - pointerRatio);
      const nextVisibleEnd = CHART_TIME.clampVisibleEnd(
        model.minTime,
        model.maxTime,
        nextWindowMs,
        requestedVisibleEnd
      );

      if (wheelDirection < 0 && nextWindowMs > historySpan + edgeTolerance) {
        const seedId = state.trendModalSeedId;
        const pendingRequest = {
          seedId,
          visibleWindowMs: nextWindowMs,
          visibleEnd: requestedVisibleEnd
        };
        pendingTrendWheelRequest = pendingRequest;
        const trendHistoryPromise = loadCropTrendHistory(state.trendModalSeedId, trendHistoryWindowForMilliseconds(nextWindowMs), false);
        Promise.resolve(trendHistoryPromise).then(() => {
          if (pendingTrendWheelRequest !== pendingRequest || state.trendModalSeedId !== seedId) return;
          pendingTrendWheelRequest = null;
          const { model: loadedModel } = activeTrendChartBounds();
          const loadedHistorySpan = Math.max(0, loadedModel.maxTime - loadedModel.minTime);
          const loadedWindowMs = Math.min(loadedHistorySpan, pendingRequest.visibleWindowMs);
          if (Number.isFinite(loadedWindowMs) && loadedWindowMs > 0) {
            const loadedVisibleEnd = CHART_TIME.clampVisibleEnd(
              loadedModel.minTime,
              loadedModel.maxTime,
              loadedWindowMs,
              pendingRequest.visibleEnd
            );
            startTrendChartViewportTransition(loadedModel, loadedWindowMs, loadedVisibleEnd);
          }
          render();
        });
        return;
      }
      pendingTrendWheelRequest = null;
      startTrendChartViewportTransition(model, nextWindowMs, nextVisibleEnd);
    }, { passive: false });

    chartWrap.addEventListener('click', (event) => {
      if (suppressTrendPointClick) {
        suppressTrendPointClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const point = event.target.closest && event.target.closest('[data-history-point]');
      if (point) {
        event.stopPropagation();
        point.focus();
      }
    }, true);
  }

  function updateTrendChartViewport(chartWrap) {
    if (!chartWrap || !state.trendModalSeedId) return;
    hideTrendPointTooltip(chartWrap);
    const panel = chartWrap.closest('[data-history-line-panel]');
    const plot = panel && panel.querySelector('[data-history-plot]');
    const axis = panel && panel.querySelector('[data-history-y-axis]');
    const layout = panel && panel.querySelector('[data-history-chart-layout]');
    const stats = panel && panel.querySelector('[data-history-chart-stats]');
    const meta = panel && panel.querySelector('[data-history-chart-meta]');
    const scalePicker = panel && panel.querySelector('[data-trend-scale-picker]');
    if (!panel || !plot || !axis || !layout || !stats || !meta) return;

    const trend = cropTrendData(state.trendModalSeedId);
    const chartOptions = activeTrendChartOptions();
    const model = historyLineChartModel(trend.group, trend.result, chartOptions);
    if (model.timelinePoints.length < 2) return;

    const height = 250;
    const width = 420;
    const range = historyChartRange(model, state.trendModalVisibleEnd);
    const frame = renderAnimatedHistoryLineChartFrame(model, chartOptions, range, width, height);
    if (!trendChartViewportTransition) {
      state.trendModalVisibleEnd = range.end;
      state.trendModalCenterAt = (range.start + range.end) / 2;
    }
    const draggable = Boolean(model.visibleWindowMs && model.maxTime - model.minTime > model.visibleWindowMs);
    const interactive = Boolean(model.maxTime > model.minTime && (draggable || isAdaptiveTrendWindow(model.chartWindow)));
    chartWrap.classList.toggle('draggable', draggable);
    if (interactive) chartWrap.setAttribute('data-history-chart-drag', '');
    else chartWrap.removeAttribute('data-history-chart-drag');
    layout.style.setProperty('--history-axis-width', `${frame.axisWidth}px`);
    axis.innerHTML = frame.axisContent;
    plot.innerHTML = frame.plotContent;
    stats.textContent = frame.chartStats;
    meta.innerHTML = frame.metaContent;
    if (scalePicker) {
      scalePicker.querySelectorAll('[data-trend-scale]').forEach((button) => {
        const active = trendScaleIsActive(model, button.dataset.trendScale);
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    scheduleTrendDetails();
  }

  function scheduleTrendChartViewportRefresh() {
    if (trendChartUpdateFrame) window.cancelAnimationFrame(trendChartUpdateFrame);
    trendChartUpdateFrame = window.requestAnimationFrame(() => {
      trendChartUpdateFrame = 0;
      const chartWrap = document.querySelector('[data-history-chart-wrap]');
      if (chartWrap) updateTrendChartViewport(chartWrap);
    });
  }

  function thresholdAnomalyTimestamps(points, events, threshold) {
    const sortedPoints = Array.isArray(points) ? points : [];
    const limit = Number.isFinite(Number(threshold)) && Number(threshold) > 0 ? Number(threshold) : HISTORY_ANOMALY_THRESHOLD;
    const thresholdEvents = (Array.isArray(events) ? events : [])
      .filter((event) => Number.isFinite(Number(event.capturedAt))
        && Number.isFinite(Number(event.previousCapturedAt))
        && Number.isFinite(Number(event.changeRate))
        && Math.abs(Number(event.changeRate)) >= limit)
      .slice()
      .sort((a, b) => Number(a.capturedAt) - Number(b.capturedAt));
    const pointTimes = new Set(sortedPoints.map((point) => Number(point.capturedAt)));
    const usedEvents = new Set();
    const anomalyTimes = new Set();

    thresholdEvents.forEach((event, index) => {
      if (usedEvents.has(index)) return;
      const direction = Math.sign(Number(event.changeRate));
      const pairIndex = thresholdEvents.findIndex((candidate, candidateIndex) => candidateIndex > index
        && !usedEvents.has(candidateIndex)
        && Math.sign(Number(candidate.changeRate)) === -direction);
      if (pairIndex < 0) {
        const capturedAt = Number(event.capturedAt);
        if (pointTimes.has(capturedAt)) anomalyTimes.add(capturedAt);
        usedEvents.add(index);
        return;
      }

      const pairedEvent = thresholdEvents[pairIndex];
      const rangeStart = Number(event.capturedAt);
      const rangeEnd = Math.max(rangeStart, Number(pairedEvent.previousCapturedAt));
      sortedPoints.forEach((point) => {
        const capturedAt = Number(point.capturedAt);
        if (Number.isFinite(capturedAt) && capturedAt >= rangeStart && capturedAt <= rangeEnd) {
          anomalyTimes.add(capturedAt);
        }
      });
      usedEvents.add(index);
      usedEvents.add(pairIndex);
    });

    return anomalyTimes;
  }

  function anomalyChartPoints(events) {
    const out = [];
    const seen = new Set();
    events.forEach((event) => {
      const previousCapturedAt = Number(event.previousCapturedAt);
      const capturedAt = Number(event.capturedAt);
      const previousPrice = Number(event.previousPrice);
      const currentPrice = Number(event.currentPrice);
      if (Number.isFinite(previousCapturedAt) && Number.isFinite(previousPrice)) {
        const key = `${previousCapturedAt}:prev:${previousPrice}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ capturedAt: previousCapturedAt, price: previousPrice, kind: 'previous' });
        }
      }
      if (Number.isFinite(capturedAt) && Number.isFinite(currentPrice)) {
        const key = `${capturedAt}:current:${currentPrice}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ capturedAt, price: currentPrice, kind: 'current' });
        }
      }
    });
    return out.sort((a, b) => a.capturedAt - b.capturedAt);
  }

  function cropTrendData(seedId) {
    const alerts = state.historyAlerts || {};
    const targeted = widestCachedTrendHistoryForSeed(seedId);
    const cloud = targeted && targeted.result
      ? targeted.result
      : emptyHistoryResult();
    const local = alerts.local || emptyHistoryResult();
    const pointMap = new Map();
    const eventMap = new Map();
    const cloudPointTimes = new Set();
    let localPointCount = 0;
    const detail = Object.values(state.trendHistoryCache)
      .filter(entry => entry.seedId === seedId && entry !== targeted && !entry.aggregate);

    [
      { result: local, source: 'local' },
      { result: cloud, source: 'cloud' },
      ...detail.map(entry => ({ result: entry.result, source: 'cloud' }))
    ].forEach(({ result, source }) => {
      const seriesItem = (Array.isArray(result.series) ? result.series : []).find((item) => item.seedId === seedId);
      const points = seriesItem && Array.isArray(seriesItem.points) ? seriesItem.points : [];
      if (source === 'local') localPointCount = points.length;
      points.forEach((point) => {
        const capturedAt = Number(point.capturedAt);
        const price = Number(point.price);
        if (!Number.isFinite(capturedAt) || !Number.isFinite(price)) return;
        if (source === 'cloud') cloudPointTimes.add(capturedAt);
        pointMap.set(capturedAt, Object.assign({}, point, { capturedAt, price, source }));
      });

      const group = (Array.isArray(result.groups) ? result.groups : []).find((item) => item.seedId === seedId);
      (group && Array.isArray(group.events) ? group.events : []).forEach((event) => {
        const key = `${Number(event.previousCapturedAt) || 0}:${Number(event.capturedAt) || 0}:${Number(event.previousPrice)}:${Number(event.currentPrice)}`;
        eventMap.set(key, event);
      });
    });

    const points = Array.from(pointMap.values()).sort((a, b) => a.capturedAt - b.capturedAt);
    const events = Array.from(eventMap.values()).sort((a, b) => Number(b.capturedAt) - Number(a.capturedAt));
    const sources = [];
    if (cloudPointTimes.size) sources.push(`云端 ${cloudPointTimes.size} 点`);
    if (localPointCount) sources.push(`本地 ${localPointCount} 点`);
    return {
      group: { seedId, events },
      result: { threshold: HISTORY_ANOMALY_THRESHOLD, series: [{ seedId, points }] },
      points,
      sourceLabel: sources.join(' · ') || '暂无历史数据',
      cachedAt: targeted?.cachedAt || 0
    };
  }

  function scheduleTrendDetails() {
    window.clearTimeout(trendDetailTimer);
    const seedId = state.trendModalSeedId;
    const summary = widestCachedTrendHistoryForSeed(seedId);
    const span = Number(state.trendModalVisibleWindowMs);
    if (!summary?.aggregate || !Number.isFinite(span) || span <= 0 || span > SERIES_DETAIL_MS || state.trendHistoryLoading) return;
    const series = summary.result.series[0]?.points || [];
    if (!series.length) return;
    const latest = series.at(-1).capturedAt;
    const end = Math.min(latest, Number(state.trendModalVisibleEnd) || latest);
    const start = Math.max(series[0].capturedAt, end - span);
    const recent = cachedTrendHistoryForSeed(seedId, '7d');
    if (recent && !recent.aggregate && recent.result.series[0]?.points[0]?.capturedAt <= start) return;
    const blocks = [];
    for (let block = Math.floor(start / SERIES_DETAIL_MS) * SERIES_DETAIL_MS; block <= end; block += SERIES_DETAIL_MS) {
      const key = trendHistoryCacheKey(seedId, '7d', block);
      if (!state.trendHistoryCache[key] && lastFailedTrendQuery?.cacheKey !== key) blocks.push(block);
    }
    if (!blocks.length) return;
    trendDetailTimer = window.setTimeout(async () => {
      for (const block of blocks) {
        if (state.trendModalSeedId !== seedId) break;
        if (!await loadCropTrendHistory(seedId, '7d', false, block)) break;
      }
      if (state.trendModalSeedId === seedId) render();
    }, 240);
  }

  function renderCropTrendModal() {
    const seedId = String(state.trendModalSeedId || '');
    const seed = SEED_BY_ID[seedId];
    if (!seed) return '';
    const trend = cropTrendData(seedId);
    const currentPrice = Number((state.prices.shop || {})[seedId]);
    const hasTrend = trend.points.length >= 2;
    const verificationPrompt = hasTrend
      ? '验证后加载更多历史'
      : '完成验证后加载这段历史。';
    const loadingLabel = hasTrend ? '正在刷新历史数据…' : '正在读取历史曲线…';
    const progressLabel = historyVerification?.scope === 'trend:' + seedId ? '等待验证' : loadingLabel;
    const statusMarkup = `
      ${verificationSlot('trend', verificationPrompt)}
      <div class="crop-trend-progress" data-trend-history-progress="${loadingLabel}"
        role="status" ${state.trendHistoryLoading ? '' : 'hidden'}>${progressLabel}</div>`;
    let content = '';
    if (state.trendHistoryLoading && !hasTrend) {
      content = `<div class="crop-trend-loading">${statusMarkup}</div>`;
    } else if (!state.trendHistoryError || hasTrend) {
      content = renderHistoryLineChart(trend.group, trend.result, activeTrendChartOptions(), statusMarkup);
    }
    return `
      <div class="crop-trend-backdrop" data-trend-backdrop>
        <section class="crop-trend-modal" role="dialog" aria-modal="true" aria-labelledby="cropTrendTitle">
          <header class="crop-trend-modal-head">
            <div class="crop-trend-modal-title">
              <img class="crop-trend-modal-icon" src="${escapeHtml(seed.iconUrl)}" alt="" onerror="this.style.display='none'" />
              <div>
                <h2 id="cropTrendTitle">${escapeHtml(seed.name)}价格曲线</h2>
                <p>${trend.sourceLabel}${Number.isFinite(currentPrice) ? ` · 当前 ${formatUsd(currentPrice)}` : ''}</p>
              </div>
            </div>
            <button class="crop-trend-close" type="button" data-trend-close aria-label="关闭价格曲线" title="关闭">×</button>
          </header>
          <div class="crop-trend-modal-body">
            <div class="crop-trend-content">
              ${state.trendHistoryError ? `<div class="history-error" role="status">
                <span>${escapeHtml(state.trendHistoryError)}</span>
                <button type="button" class="btn" data-action="retry-trend-history">重试</button>
              </div>` : ''}
              ${trend.cachedAt ? `<div class="history-cache-note">云端曲线缓存 · ${escapeHtml(formatTime(trend.cachedAt))}</div>` : ''}
              ${content}
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function clearCropTrendModalState() {
    window.clearTimeout(trendDetailTimer);
    resetTrendChartWheel();
    resetTrendChartAxisTransition();
    pendingTrendWheelRequest = null;
    state.trendModalSeedId = '';
    state.trendHideAnomalies = false;
    state.trendModalVisibleEnd = null;
    state.trendModalVisibleWindowMs = null;
    state.trendModalCenterAt = null;
  }

  function closeCropTrendModal() {
    if (!state.trendModalSeedId) return;
    clearCropTrendModalState();
    render();
  }

  function openCropTrendModal(seedId) {
    if (!SEED_BY_ID[seedId]) return;
    clearPriceAlertModalState();
    resetTrendChartWheel();
    resetTrendChartAxisTransition();
    state.trendModalSeedId = seedId;
    state.trendHideAnomalies = false;
    state.trendModalVisibleEnd = null;
    state.trendModalVisibleWindowMs = defaultTrendVisibleWindowMs();
    state.trendModalCenterAt = null;
    state.trendHistoryError = '';
    lastFailedTrendQuery = null;
    const historyPromise = loadCropTrendHistory(seedId, initialTrendHistoryWindow(), false);
    render();
    historyPromise.finally(() => {
      if (state.view === 'table' && state.trendModalSeedId === seedId) render();
    });
  }

  function renderFarmExperienceResult() {
    const progress = farmLevelProgress(state.config.currentTotalExp);
    const bestDailyExp = bestTheoreticalDailyExperience();

    if (progress.isMaxLevel) {
      return `
        <span>当前 <strong>Lv${MAX_FARM_LEVEL}</strong></span>
        <span><strong>已满级</strong></span>
        ${bestDailyExp ? `<span>理论 <strong>${escapeHtml(bestDailyExp.seed.name)} ${formatNumber(bestDailyExp.value, 2)}/天</strong></span>` : '<span>理论 <strong>请先设置地块</strong></span>'}
      `;
    }

    const upgradeDays = bestDailyExp && bestDailyExp.value > 0 ? progress.remainingExp / bestDailyExp.value : null;
    return `
      <span>当前 <strong>Lv${progress.level}</strong></span>
      <span>距 Lv${progress.nextLevel} <strong>${formatNumber(progress.remainingExp, 2)} 经验</strong></span>
      ${bestDailyExp ? `<span>理论 <strong>${escapeHtml(bestDailyExp.seed.name)} ${formatNumber(bestDailyExp.value, 2)}/天</strong></span>` : '<span>理论 <strong>请先设置地块</strong></span>'}
      <span>升级约 <strong>${upgradeDays == null ? '暂无' : formatUpgradeDuration(upgradeDays)}</strong></span>
    `;
  }

  function renderFarmExperienceCalculator() {
    return `
      <div class="experience-calculator">
        <label class="experience-input-field">当前总经验
          <input id="currentTotalExp" class="field experience-total-input" type="number" min="0" step="1" inputmode="numeric" value="${state.config.currentTotalExp}" />
        </label>
        <div id="farmExperienceResult" class="experience-result" aria-live="polite">
          ${renderFarmExperienceResult()}
        </div>
      </div>
    `;
  }

  function updateFarmExperienceCalculator() {
    const result = document.getElementById('farmExperienceResult');
    if (result) result.innerHTML = renderFarmExperienceResult();
  }

  function setSyncStatus(status, message) {
    state.syncStatusState = status || 'idle';
    state.syncStatusMessage = String(message || '等待价格数据');
  }

  function syncStatusView() {
    if (!priceCaptureIsEnabled()) {
      return { state: 'warning', text: syncDisabledMessage() };
    }
    if (priceBridgeRequest) {
      return { state: 'busy', text: '正在同步…' };
    }
    if (state.scriptUpdateRequired) {
      return { state: 'error', text: userscriptUpdateMessage(state.userscriptVersion, requiredUserscriptVersion()) };
    }
    if (state.scriptMissing) {
      return { state: 'error', text: userscriptMissingMessage(state.scriptBridgeReady, requiredUserscriptVersion()) };
    }
    if (state.error) {
      return { state: 'error', text: state.error };
    }
    const message = String(state.syncStatusMessage || '').trim();
    if (message) return { state: state.syncStatusState || 'idle', text: message };
    if (state.lastImportedAt) return { state: 'success', text: `已同步 · ${formatTime(state.lastImportedAt)}` };
    return { state: 'idle', text: '等待价格数据' };
  }

  function syncUploadStatusView() {
    if (!cloudUploadIsEnabled()) return { state: 'warning', text: '云端上传暂时停用' };
    if (state.cloudUploadState === 'busy') return { state: 'busy', text: state.cloudUploadMessage || '正在上传本地快照…' };
    if (state.cloudUploadState === 'error') return { state: 'error', text: state.cloudUploadMessage || '上传失败' };
    if (state.cloudUploadState === 'warning') return { state: 'warning', text: state.cloudUploadMessage || '云端未采用' };
    if (state.cloudUploadState === 'success') return { state: 'success', text: state.cloudUploadMessage || '已上传并同步' };
    if (state.pendingUploadSnapshot) {
      return state.config.autoUploadPrices
        ? { state: 'idle', text: '自动上传已开启' }
        : { state: 'idle', text: '本次抓取仅保存在当前页面' };
    }
    return { state: 'idle', text: '尚无待上传的本地快照' };
  }

  function canUploadPendingSnapshot() {
    return Boolean(state.pendingUploadSnapshot)
      && cloudUploadIsEnabled()
      && !priceBridgeRequest
      && state.cloudUploadState !== 'busy';
  }

  function renderToolbarSyncPrimary() {
    const sync = syncStatusView();
    const upload = syncUploadStatusView();
    const refreshBusy = Boolean(priceBridgeRequest);
    const refreshDisabled = !priceCaptureIsEnabled() || refreshBusy;
    const refreshTitle = !priceCaptureIsEnabled() ? syncDisabledMessage() : '通过用户脚本立即获取交易所价格';
    return `
      <div class="toolbar-sync-primary">
        <button class="btn primary" data-action="refresh-prices" title="${escapeHtml(refreshTitle)}" ${refreshDisabled ? 'disabled' : ''}>${!priceCaptureIsEnabled() ? '↻ 刷新暂时停用' : refreshBusy ? '↻ 同步中…' : '↻ 立即刷新'}</button>
        <button class="btn primary" data-action="upload-cloud" title="${cloudUploadIsEnabled() ? '上传当前本地快照到云端校验池' : '云端上传暂时停用'}" ${canUploadPendingSnapshot() ? '' : 'disabled'}>上传云端</button>
        <div class="toolbar-sync-status" id="syncStatus" data-state="${sync.state}" aria-live="polite"><span class="toolbar-sync-status-dot" aria-hidden="true"></span><strong>${escapeHtml(sync.text)}</strong></div>
        <span class="toolbar-upload-status" id="syncUploadStatus" data-state="${upload.state}">${escapeHtml(upload.text)}</span>
        <span class="toolbar-source-status">价格来源：交易所售价</span>
        <select class="field" id="trendWindow" title="涨跌幅区间">
          <option value="1h" ${trendWindowLabel() === '1h' ? 'selected' : ''}>涨跌幅 1h</option>
          <option value="6h" ${trendWindowLabel() === '6h' ? 'selected' : ''}>涨跌幅 6h</option>
          <option value="12h" ${trendWindowLabel() === '12h' ? 'selected' : ''}>涨跌幅 12h</option>
          <option value="24h" ${trendWindowLabel() === '24h' ? 'selected' : ''}>涨跌幅 24h</option>
          <option value="7d" ${trendWindowLabel() === '7d' ? 'selected' : ''}>涨跌幅 7d</option>
          <option value="30d" ${trendWindowLabel() === '30d' ? 'selected' : ''}>涨跌幅 30d</option>
        </select>
        <select class="field" id="cycleMode">
          <option value="active" ${state.config.cycleMode === 'active' ? 'selected' : ''}>${state.config.activeHours}h 活跃估算</option>
          <option value="full24" ${state.config.cycleMode === 'full24' ? 'selected' : ''}>24h 理论轮转</option>
        </select>
      </div>
    `;
  }

  function renderToolbarSyncActions() {
    const captureEnabled = priceCaptureIsEnabled();
    const uploadEnabled = cloudUploadIsEnabled();
    return `
      <div class="toolbar-sync-secondary" aria-label="同步与自动化">
        <label class="toolbar-sync-toggle${captureEnabled ? '' : ' is-disabled'}" title="${captureEnabled ? '页面打开时自动检查最新价格' : syncDisabledMessage()}">
          <span class="toolbar-sync-toggle-copy"><strong>每小时自动刷新${captureEnabled ? '' : '（暂时停用）'}</strong><small>${captureEnabled ? '页面打开时自动获取最新价格' : syncDisabledMessage()}</small></span>
          <span class="toggle-control"><input id="autoRefreshPrices" type="checkbox" ${state.config.autoRefreshPrices && captureEnabled ? 'checked' : ''} ${captureEnabled ? '' : 'disabled'} /><span class="toggle-track"></span></span>
        </label>
        <label class="toolbar-sync-toggle${uploadEnabled ? '' : ' is-disabled'}" title="${uploadEnabled ? '抓取完成后提交价格快照' : '云端上传暂时停用'}">
          <span class="toolbar-sync-toggle-copy"><strong>导入后自动上传${uploadEnabled ? '' : '（暂时停用）'}</strong><small>${uploadEnabled ? '抓取完成后提交价格快照' : '云端上传暂时停用'}</small></span>
          <span class="toggle-control"><input id="autoUploadPrices" type="checkbox" ${state.config.autoUploadPrices && uploadEnabled ? 'checked' : ''} ${uploadEnabled ? '' : 'disabled'} /><span class="toggle-track"></span></span>
        </label>
        ${!captureEnabled
          ? `<span class="bookmarklet secondary is-disabled" id="userscriptInstallLink" aria-disabled="true">${USERSCRIPT_DISABLED_MESSAGE}</span>`
          : `<a class="bookmarklet secondary${state.scriptUpdateRequired || state.scriptMissing ? ' is-update-required' : ''}" id="userscriptInstallLink" href="${USERSCRIPT_URL}" target="_blank" rel="noopener noreferrer">${state.scriptUpdateRequired ? '更新用户脚本' : '安装用户脚本'}</a>`}
        <a class="bookmarklet secondary" href="https://cdk.hybgzs.com/" target="_blank" rel="noopener noreferrer">打开农场</a>
      </div>
    `;
  }

  function renderTableView(rows, bestRevenue, bestExpDay, bestExpHour) {
    return `
      <section class="toolbar toolbar-sync-setup" aria-label="价格同步">
        ${renderToolbarSyncPrimary()}
        ${renderToolbarSyncActions()}
      </section>
      <section class="landbar">
        <div class="land-title" title="各等级分别按对应产量和生长时间参与全地汇总">全地等级分布：</div>
        ${state.config.landCounts.map((count, index) => `<label class="land-field">Lv${index + 1}<input class="mini-input land-input" data-level="${index + 1}" type="number" min="0" max="${MAX_LANDS}" value="${count}" /></label>`).join('')}
        <div class="land-title">共 ${totalLands()}/${MAX_LANDS} 块</div>
        ${renderFarmExperienceCalculator()}
      </section>
      <section class="formula-bar">
        <span class="formula-title">公式</span>
        <span>全地指标：按左侧 Lv1～Lv7 地块数分别计算后求和；「单地指标等级」只切换表格中的单地指标</span>
        <span>每天次数：${dailyCycleLabel()} ÷ 当前等级生长时间（保留小数，不向上取整）</span>
        <span>收益：Σ(地块数 × (毛产量 - 1) × 售价 × 每天次数（${dailyCycleLabel()}）)</span>
        <span>单块收获经验：单作物经验 × 当前等级毛产量</span>
        <span>每天经验：Σ(地块数 × 单作物经验 × 当前等级毛产量 × 每天次数（${dailyCycleLabel()}）)</span>
        <span>单地每小时经验：单块收获经验 ÷ 当前等级生长时间（已包含地块缩时）</span>
        <span>升级时间：距下一级经验 ÷ 当前全地最高的 24h 理论经验/天</span>
        <span>涨跌幅：所选区间内曲线最早历史价 vs 最新历史价（${trendWindowLabel()}）；不足 2 个时间点不计算</span>
        <span>地块等级：收益与经验产量每级 +1/3；生长时间每级 -1/15</span>
        <span>农场等级：1→2 需 100 经验，之后每级需求 ×1.5</span>
      </section>
      <section class="summary">
        <div>全地收益最优：<span>${bestRevenue ? `${escapeHtml(bestRevenue.row.seed.name)} ${formatUsd(bestRevenue.value)}/天` : '暂无'}</span></div>
        <div>全地经验/天最优：<span>${bestExpDay ? `${escapeHtml(bestExpDay.row.seed.name)} ${formatNumber(bestExpDay.value, 2)}` : '暂无'}</span></div>
        <div>单地经验/小时最优 Lv${state.config.viewLevel}：<span>${bestExpHour ? `${escapeHtml(bestExpHour.row.seed.name)} ${formatNumber(bestExpHour.value, 2)}` : '暂无'}</span></div>
        <label class="summary-level-field" title="只切换表格中的单地指标，不会改变全地混合收益和经验">单地指标等级<select id="viewLevel" class="field" aria-label="单地指标等级">${Array.from({ length: 7 }, (_, index) => `<option value="${index + 1}" ${state.config.viewLevel === index + 1 ? 'selected' : ''}>Lv${index + 1}</option>`).join('')}</select></label>
      </section>
      <section class="table-wrap">
        ${renderTable(rows, bestRevenue && bestRevenue.row)}
      </section>
      ${renderCropTrendModal()}
    `;
  }

  function renderTable(rows, bestRow) {
    const bestId = bestRow && bestRow.seed.id;
    return `
      <table>
        <thead>
          <tr>
            <th>类型</th>
            <th><button data-sort="name">作物${sortMark('name')}</button></th>
            <th>产量 毛/卖</th>
            <th><button data-sort="growth">生长(h)${sortMark('growth')}</button></th>
            <th><button data-sort="dailyCycles">每天次数 ${dailyCycleLabel()}${sortMark('dailyCycles')}</button></th>
            <th><button data-sort="price">当前售价($)${sortMark('price')}</button></th>
            <th><button data-sort="priceChangeRate">涨跌幅度${sortMark('priceChangeRate')}</button></th>
            <th><button data-sort="singleNet">单次收益${sortMark('singleNet')}</button></th>
            <th><button data-sort="hourly">小时收益(单地 Lv${state.config.viewLevel})${sortMark('hourly')}</button></th>
            <th><button data-sort="singleDaily">每天收益(单地 Lv${state.config.viewLevel})${sortMark('singleDaily')}</button></th>
            <th><button data-sort="totalDaily">每天收益(全地混合)${sortMark('totalDaily')}</button></th>
            <th><button data-sort="expPerHarvest">经验(单地 Lv${state.config.viewLevel})${sortMark('expPerHarvest')}</button></th>
            <th><button data-sort="expHourly">经验/小时(单地 Lv${state.config.viewLevel})${sortMark('expHourly')}</button></th>
            <th><button data-sort="expTotalDaily">每天经验(全地)${sortMark('expTotalDaily')}</button></th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row) => renderRow(row, bestId === row.seed.id)).join('')}
        </tbody>
      </table>
    `;
  }

  function renderPriceChangeRate(rate) {
    const value = Number(rate);
    if (!hasFiniteNumber(rate)) return '<span class="price-delta flat"><span class="price-delta-percent">-</span></span>';
    if (Math.abs(value) < 0.000005) return '<span class="price-delta flat"><span class="price-delta-percent">0%</span></span>';
    const direction = priceChangeDirection(value);
    return `<span class="price-delta ${direction}"><span class="price-delta-percent">${formatNumber(Math.abs(value), 2)}%</span></span>`;
  }

  function priceChangeDirection(rate) {
    const value = Number(rate);
    if (!hasFiniteNumber(rate) || Math.abs(value) < 0.000005) return 'flat';
    return value > 0 ? 'up' : 'down';
  }

  function renderCropTrendTrigger(row) {
    const direction = priceChangeDirection(row.priceChangeRate);
    const directionLabel = !hasFiniteNumber(row.priceChangeRate)
      ? '暂无涨跌数据'
      : direction === 'up' ? '上涨' : direction === 'down' ? '下跌' : '持平';
    const path = direction === 'up'
      ? 'M2 12.5 5.4 9l2.4 1.8L13.8 4.5M10.8 4.5h3v3'
      : direction === 'down'
        ? 'M2 3.5 5.4 7l2.4-1.8 6 6.3M10.8 11.5h3v-3'
        : 'M2 8h11.8M11 5l3 3-3 3';
    const title = `查看${row.seed.name}价格曲线（${directionLabel}）`;
    return `<button class="crop-trend-trigger ${direction}" type="button" data-trend-seed="${escapeHtml(row.seed.id)}" aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}"><svg class="crop-trend-trigger-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${path}" /></svg></button>`;
  }

  function priceChangeRateTitle(row) {
    if (!hasFiniteNumber(row.priceChangeRate)) {
      return state.historyLoading
        ? '正在读取价格历史'
        : `${trendWindowLabel()} 区间内历史数据不足，至少需要 2 个不同时间点`;
    }
    return `${trendWindowLabel()} 曲线首末涨跌：${formatSignedPercent(row.priceChangeRate)}，${formatTime(row.priceChangeBaseAt)} ${formatUsd(row.priceChangeBasePrice)} → ${formatTime(row.priceChangeEndAt)} ${formatUsd(row.priceChangeEndPrice)}`;
  }

  function priceAlertRateTitle(row) {
    if (!Number.isFinite(Number(row.priceAlertRate))) return '没有完整的 24 小时涨幅数据';
    const baseText = row.priceAlertBaseAt ? `，基准时间：${formatTime(row.priceAlertBaseAt)}` : '';
    const updatedText = row.priceAlertUpdatedAt ? `，刷新：${formatTime(row.priceAlertUpdatedAt)}` : '';
    return `前后 24 小时涨幅：${formatSignedPercent(row.priceAlertRate)}，当前价格：${formatUsd(row.price)}${baseText}${updatedText}`;
  }

  function renderRow(row, best) {
    const role = SEED_ROLES.get(row.seed.role);
    return `
      <tr class="${row.seed.isVipOnly ? 'vip' : ''} ${best ? 'best' : ''}">
        <td><span class="seed-type-badges">
          <span class="seed-vip-badge ${row.seed.isVipOnly ? 'vip' : 'normal'}">${row.seed.isVipOnly ? 'VIP' : '普通'}</span>
          ${role ? `<abbr class="seed-role-badge ${row.seed.role}" title="${role.title}">${role.label}</abbr>` : ''}
        </span></td>
        <td><div class="crop-cell"><img class="crop-icon" src="${escapeHtml(row.seed.iconUrl)}" alt="" loading="lazy" onerror="this.style.display='none'"/><strong class="crop-name">${escapeHtml(row.seed.name)}</strong></div></td>
        <td title="毛产量 / 卖出产量（扣 1 留种）">${formatNumber(row.stats.grossYield, 0)}/${formatNumber(row.stats.saleYield, 0)}</td>
        <td>${formatNumber(row.stats.growthHours, 2)}</td>
        <td>${formatNumber(row.stats.dailyCycles, 2)}</td>
        <td><input class="price-input" data-price="${escapeHtml(row.seed.id)}" type="number" min="0" step="0.00001" value="${row.price == null ? '' : formatNumber(row.price, 5)}" /></td>
        <td title="${escapeHtml(priceChangeRateTitle(row))}"><div class="price-change-cell">${renderCropTrendTrigger(row)}${renderPriceChangeRate(row.priceChangeRate)}</div></td>
        <td>${formatUsd(row.singleNet)}</td>
        <td>${formatUsd(row.hourly)}</td>
        <td>${formatUsd(row.singleDaily)}</td>
        <td class="blue">${formatUsd(row.totalDaily)}</td>
        <td>${formatNumber(row.expPerHarvest, 0)}</td>
        <td class="green">${formatNumber(row.expHourly, 2)}</td>
        <td class="green">${formatNumber(row.expTotalDaily, 2)}</td>
      </tr>
    `;
  }

  function renderAdminPanel() {
    const config = state.siteConfig || DEFAULT_SITE_CONFIG;
    const admin = state.admin || {};
    const cropSync = admin.authenticated ? cropSyncStatusView() : null;
    const loginDialog = admin.loginOpen && !admin.authenticated
      ? `
        <div class="admin-login-backdrop" data-admin-login-backdrop>
          <form class="admin-login-dialog" id="adminLoginForm" autocomplete="off">
            <div class="settings-head compact">
              <div><span class="settings-kicker">受保护入口</span><h3>管理员登录</h3><p>登录只在本页面临时保留会话，不保存密码。</p></div>
              <button class="icon-button" type="button" data-action="admin-cancel-login" aria-label="关闭">×</button>
            </div>
            <label class="admin-field">管理员密码<input id="adminPassword" type="password" autocomplete="off" required /></label>
            ${verificationSlot('admin')}
            ${admin.error ? `<div class="admin-error" role="alert">${escapeHtml(admin.error)}</div>` : ''}
            <div class="settings-actions admin-dialog-actions">
              <button class="btn" type="button" data-action="admin-cancel-login">取消</button>
              <button class="btn primary" type="submit" ${admin.busy ? 'disabled' : ''}>${admin.busy ? '登录中…' : '登录'}</button>
            </div>
          </form>
        </div>
      `
      : '';
    return `
      <section class="settings-panel settings-group-wide settings-admin-panel" data-settings-group="admin">
        <div class="settings-head compact">
          <div>
            <h2>管理员控制</h2>
            ${admin.authenticated ? '' : '<p>登录后可更新作物资料和管理站点配置。</p>'}
          </div>
          ${admin.authenticated ? '<span class="admin-session-badge">管理员已登录</span>' : ''}
        </div>
        ${admin.authenticated
          ? `
            <div class="settings-row admin-crop-sync">
              <div class="admin-crop-copy">
                <strong class="settings-row-title">作物更新</strong>
                <span id="cropSyncStatus" class="admin-crop-status" role="status" aria-live="polite">${escapeHtml(cropSync.status)}</span>
                <small id="cropSyncSummary">${escapeHtml(cropSync.summary)}</small>
              </div>
              <div class="settings-actions">
                <button type="button" class="btn primary" data-action="start-crop-sync" ${cropSync.disabled ? 'disabled' : ''}>${cropSync.buttonText}</button>
              </div>
            </div>
            <div class="toggle-list admin-control-grid">
              <label class="toggle-row">
                <span class="toggle-text"><strong>站点访问</strong><small>关闭后保留已有数据，只显示维护状态。</small></span>
                <span class="toggle-control"><input id="adminSiteEnabled" type="checkbox" ${config.siteEnabled ? 'checked' : ''} ${admin.busy ? 'disabled' : ''} /><span class="toggle-track"></span></span>
              </label>
              <label class="toggle-row">
                <span class="toggle-text"><strong>当前价格抓取</strong><small>关闭后页面和旧脚本都不能请求 CDK 价格。</small></span>
                <span class="toggle-control"><input id="adminPriceCaptureEnabled" type="checkbox" ${config.priceCaptureEnabled ? 'checked' : ''} ${admin.busy ? 'disabled' : ''} /><span class="toggle-track"></span></span>
              </label>
              <label class="toggle-row">
                <span class="toggle-text"><strong>云端上传</strong><small>关闭后提交接口不会访问 D1。</small></span>
                <span class="toggle-control"><input id="adminCloudUploadEnabled" type="checkbox" ${config.cloudUploadEnabled ? 'checked' : ''} ${admin.busy ? 'disabled' : ''} /><span class="toggle-track"></span></span>
              </label>
            </div>
            <label class="admin-field admin-schedule-field">整点后第几分钟抓取
              <input id="adminPriceCaptureMinute" type="number" min="0" max="59" step="1" inputmode="numeric" value="${escapeHtml(config.priceCaptureMinute)}" ${admin.busy ? 'disabled' : ''} />
              <small>例如设置为 1，表示每小时在 HH:01 由全站共享抓取一次。</small>
            </label>
            <label class="admin-field admin-message-field">维护提示<textarea id="adminMaintenanceMessage" maxlength="240" rows="3" placeholder="可选，例如：价格同步维护中">${escapeHtml(config.maintenanceMessage)}</textarea></label>
            ${admin.error ? `<div class="admin-error" role="alert">${escapeHtml(admin.error)}</div>` : ''}
            <div class="settings-actions">
              <button class="btn primary" type="button" data-action="admin-save-config" ${admin.busy ? 'disabled' : ''}>${admin.busy ? '保存中…' : '保存配置'}</button>
              <button class="btn" type="button" data-action="admin-logout" ${admin.busy ? 'disabled' : ''}>退出管理员模式</button>
              ${config.updatedAt ? `<span class="admin-updated-at">上次更新：${escapeHtml(formatTime(config.updatedAt))}</span>` : ''}
            </div>
          `
          : `
            <div class="admin-entry-row">
              <span class="settings-copy">管理员密码不会写入浏览器存储、导出文件或 URL。</span>
              <button class="btn primary" type="button" data-action="admin-open-login">管理员入口</button>
            </div>
            ${admin.error ? `<div class="admin-error" role="alert">${escapeHtml(admin.error)}</div>` : ''}
          `}
      </section>
      ${loginDialog}
    `;
  }

  function renderSettings() {
    const theme = themeMode();
    return `
      <div class="settings settings-page">
        <section class="settings-panel settings-group-appearance" data-settings-group="appearance">
          <div class="settings-head compact">
            <h2>外观</h2>
          </div>
          <div class="theme-segment" role="group" aria-label="主题">
            <button type="button" data-theme-mode="system" aria-pressed="${theme === 'system'}">跟随系统</button>
            <button type="button" data-theme-mode="light" aria-pressed="${theme === 'light'}">亮色</button>
            <button type="button" data-theme-mode="dark" aria-pressed="${theme === 'dark'}">暗色</button>
          </div>
        </section>

        <section class="settings-panel settings-group-privacy" data-settings-group="privacy">
          <div class="settings-head compact">
            <div>
              <h2>隐私与云端</h2>
              <p>云端保存公开图鉴、图片与价格快照。</p>
            </div>
          </div>
          <div class="settings-copy">同步时，农场账号和登录凭据留在浏览器内。收益表的价格仍可单独上传。</div>
        </section>

        <div class="settings-status" role="status" aria-live="polite">${escapeHtml(state.status)}</div>

        <section class="settings-panel settings-group-wide settings-group-sync" data-settings-group="sync">
          <div class="settings-head compact">
            <h2>同步协助</h2>
          </div>
          <div class="toggle-list">
            <label class="toggle-row">
              <span class="toggle-text"><strong>允许本设备协助同步</strong><small>登录农场、启用新版脚本并打开仪表盘时，可接手管理员发起的更新。</small></span>
              <span class="toggle-control"><input id="allowSyncNode" type="checkbox" ${state.config.allowSyncNode ? 'checked' : ''} /><span class="toggle-track"></span></span>
            </label>
          </div>
        </section>

        <section class="settings-panel settings-group-wide settings-group-alerts" data-settings-group="alerts">
          <div class="settings-head compact">
            <div>
              <h2>价格提醒</h2>
              <p>按完整 24 小时涨幅区分普通与异常暴涨。</p>
            </div>
          </div>
          <div class="price-alert-thresholds">
            <label class="settings-row">
              <span class="settings-row-title">普通暴涨阈值</span>
              <span class="price-alert-threshold-input"><input id="priceAlertNormalThreshold" class="field" type="number" min="0" step="0.1" inputmode="decimal" value="${state.config.priceAlertNormalThreshold}" aria-describedby="priceAlertThresholdUnit" /><span aria-hidden="true">%</span></span>
            </label>
            <label class="settings-row">
              <span class="settings-row-title">异常暴涨阈值</span>
              <span class="price-alert-threshold-input"><input id="priceAlertAnomalyThreshold" class="field" type="number" min="0" step="0.1" inputmode="decimal" value="${state.config.priceAlertAnomalyThreshold}" aria-describedby="priceAlertThresholdUnit" /><span aria-hidden="true">%</span></span>
            </label>
            <span id="priceAlertThresholdUnit" hidden>单位为百分比</span>
          </div>
          <div class="toggle-list">
            <label class="toggle-row">
              <span class="toggle-text"><strong>浏览器系统通知</strong><small>使用系统通知概括当前达标作物</small></span>
              <span class="toggle-control"><input id="browserPriceAlerts" type="checkbox" ${state.config.browserPriceAlerts ? 'checked' : ''} /><span class="toggle-track"></span></span>
            </label>
            <label class="toggle-row">
              <span class="toggle-text"><strong>站内弹窗提醒</strong><small>新价格到达时列出所有未被今日屏蔽的达标作物</small></span>
              <span class="toggle-control"><input id="inAppPriceAlerts" type="checkbox" ${state.config.inAppPriceAlerts ? 'checked' : ''} /><span class="toggle-track"></span></span>
            </label>
          </div>
        </section>

        <section class="settings-panel settings-group-wide settings-group-data settings-manage" data-settings-group="data">
          <div class="settings-head compact">
            <div>
              <h2>数据管理</h2>
              <p>管理本地历史与备份。</p>
            </div>
            <div class="history-stat"><span>历史</span><strong>${state.historyCount}</strong><span>条</span></div>
          </div>
          <div class="settings-actions">
            <button class="btn" data-action="export">导出历史</button>
            <label class="file-label">导入 JSON<input id="importFile" class="hidden-file" type="file" accept="application/json" /></label>
            <button class="btn warn" data-action="clear-history">清空历史</button>
          </div>
        </section>
        ${renderAdminPanel()}
      </div>
    `;
  }

  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach((button) => {
      button.addEventListener('click', () => {
        state.view = button.dataset.view;
        if (state.view !== 'table') {
          pendingTrendWheelRequest = null;
          state.trendModalSeedId = '';
        }
        if (state.view === 'history') {
          const historyPromise = loadHistoryAlerts(false);
          historyPromise.then(() => render()).catch(() => render());
        }
        render();
        if (state.view === 'settings') void refreshCropSyncPage();
      });
    });
    document.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', handleAction);
    });
    document.querySelectorAll('[data-price-alert-open]').forEach((button) => {
      button.addEventListener('click', () => {
        const summary = priceAlertSummary();
        if (openPriceAlertModal(summary.items, true)) render();
      });
    });
    document.querySelectorAll('[data-price-alert-close]').forEach((button) => {
      button.addEventListener('click', closePriceAlertModal);
    });
    const priceAlertMute = document.querySelector('[data-price-alert-mute]');
    if (priceAlertMute) priceAlertMute.addEventListener('change', () => {
      state.priceAlertMuteOnClose = priceAlertMute.checked;
    });
    const priceAlertBackdrop = document.querySelector('[data-price-alert-backdrop]');
    if (priceAlertBackdrop) priceAlertBackdrop.addEventListener('click', (event) => {
      if (event.target === priceAlertBackdrop) closePriceAlertModal();
    });
    const priceAlertDialog = document.querySelector('[data-price-alert-dialog]');
    if (priceAlertDialog) priceAlertDialog.addEventListener('keydown', trapPriceAlertModalFocus);
    document.querySelectorAll('[data-history-record]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = String(button.dataset.historyRecord || '');
        state.historyExpandedKey = state.historyExpandedKey === key ? '' : key;
        render();
      });
    });
    const cycle = document.getElementById('cycleMode');
    if (cycle) cycle.addEventListener('change', () => { state.config.cycleMode = cycle.value; saveState(); render(); });
    const trendWindow = document.getElementById('trendWindow');
    if (trendWindow) trendWindow.addEventListener('change', () => {
      state.config.trendWindow = trendWindow.value;
      saveState();
      render();
      loadCloudPriceTrend(trendWindow.value, false).then((changed) => {
        if (changed) render();
      });
    });
    const viewLevel = document.getElementById('viewLevel');
    if (viewLevel) viewLevel.addEventListener('change', () => { state.config.viewLevel = clampInt(viewLevel.value, 1, 7, 1); saveState(); render(); });
    const currentTotalExp = document.getElementById('currentTotalExp');
    if (currentTotalExp) {
      currentTotalExp.addEventListener('input', () => {
        state.config.currentTotalExp = normalizeTotalExperience(currentTotalExp.value);
        saveState();
        updateFarmExperienceCalculator();
      });
    }
    document.querySelectorAll('.land-input').forEach((input) => {
      input.addEventListener('change', () => {
        const index = clampInt(input.dataset.level, 1, 7, 1) - 1;
        const desired = Math.max(0, Math.floor(Number(input.value) || 0));
        const other = state.config.landCounts.reduce((sum, count, countIndex) => countIndex === index ? sum : sum + count, 0);
        const allowed = Math.max(0, MAX_LANDS - other);
        state.config.landCounts[index] = Math.min(desired, allowed);
        if (desired > allowed) state.status = `地块总数上限 ${MAX_LANDS}，Lv${index + 1} 已限制为 ${allowed}`;
        saveState();
        render();
      });
    });
    document.querySelectorAll('[data-sort]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.sort;
        if (state.config.sortKey === key) state.config.sortDir = state.config.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.config.sortKey = key; state.config.sortDir = key === 'name' || key === 'growth' ? 'asc' : 'desc'; }
        saveState();
        render();
      });
    });
    document.querySelectorAll('[data-price]').forEach((input) => {
      input.addEventListener('change', () => {
        const map = state.prices.shop || (state.prices.shop = {});
        const rateMap = state.priceChangeRates.shop || (state.priceChangeRates.shop = {});
        const trendMap = state.priceTrends.shop || (state.priceTrends.shop = {});
        const value = Number(input.value);
        if (Number.isFinite(value) && value >= 0) map[input.dataset.price] = value;
        else delete map[input.dataset.price];
        delete rateMap[input.dataset.price];
        delete trendMap[input.dataset.price];
        state.lastImportedAt = Date.now();
        state.priceOrigin = 'manual';
        state.status = '已手动更新当前价格。';
        saveState();
        handlePriceAlertsForNewData();
        render();
      });
    });
    document.querySelectorAll('[data-trend-seed]').forEach((button) => {
      button.addEventListener('click', () => openCropTrendModal(button.dataset.trendSeed));
    });
    const trendClose = document.querySelector('[data-trend-close]');
    if (trendClose) trendClose.addEventListener('click', closeCropTrendModal);
    document.querySelectorAll('[data-trend-scale]').forEach((button) => {
      button.addEventListener('click', () => {
        resetTrendChartWheel();
        resetTrendChartAxisTransition();
        pendingTrendWheelRequest = null;
        const { model } = activeTrendChartBounds();
        const historySpan = Math.max(0, model.maxTime - model.minTime);
        const requestedWindow = button.dataset.trendScale === 'all'
          ? historySpan
          : trendScaleMilliseconds(button.dataset.trendScale);
        const windowMs = Math.min(historySpan || requestedWindow, Math.max(CHART_TIME.HOUR_MS, requestedWindow));
        if (!Number.isFinite(windowMs) || windowMs <= 0) return;
        state.trendModalVisibleWindowMs = windowMs;
        state.trendModalVisibleEnd = CHART_TIME.clampVisibleEnd(
          model.minTime,
          model.maxTime,
          windowMs,
          model.maxTime
        );
        state.trendModalCenterAt = state.trendModalVisibleEnd - windowMs / 2;
        const trendHistoryPromise = loadCropTrendHistory(state.trendModalSeedId, trendHistoryWindowForScale(button.dataset.trendScale), false);
        render();
        trendHistoryPromise
          .then((changed) => {
            if (!changed || !state.trendModalSeedId) return;
            const { model: loadedModel } = activeTrendChartBounds();
            const loadedHistorySpan = Math.max(0, loadedModel.maxTime - loadedModel.minTime);
            const requestedLoadedWindow = button.dataset.trendScale === 'all'
              ? loadedHistorySpan
              : trendScaleMilliseconds(button.dataset.trendScale);
            const loadedWindowMs = Math.min(
              loadedHistorySpan || requestedLoadedWindow,
              Math.max(CHART_TIME.HOUR_MS, requestedLoadedWindow)
            );
            if (Number.isFinite(loadedWindowMs) && loadedWindowMs > 0) {
              state.trendModalVisibleWindowMs = loadedWindowMs;
              state.trendModalVisibleEnd = CHART_TIME.clampVisibleEnd(
                loadedModel.minTime,
                loadedModel.maxTime,
                loadedWindowMs,
                loadedModel.maxTime
              );
              state.trendModalCenterAt = state.trendModalVisibleEnd - loadedWindowMs / 2;
            }
            render();
          });
      });
    });
    const trendAnomalyToggle = document.querySelector('[data-trend-anomaly-toggle]');
    if (trendAnomalyToggle) trendAnomalyToggle.addEventListener('click', () => {
      state.trendHideAnomalies = !state.trendHideAnomalies;
      resetTrendChartAxisTransition();
      render();
    });
    const trendChartWrap = document.querySelector('[data-history-chart-wrap]');
    if (trendChartWrap) bindTrendChartGestures(trendChartWrap);
    const trendBackdrop = document.querySelector('[data-trend-backdrop]');
    if (trendBackdrop) trendBackdrop.addEventListener('click', (event) => {
      if (event.target === trendBackdrop) closeCropTrendModal();
    });
    document.querySelectorAll('[data-theme-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        const theme = button.dataset.themeMode;
        state.config.theme = theme;
        applyTheme();
        saveState();
        render();
        document.querySelector(`[data-theme-mode="${theme}"]`)?.focus({ preventScroll: true });
      });
    });
    const autoRefreshPrices = document.getElementById('autoRefreshPrices');
    if (autoRefreshPrices) autoRefreshPrices.addEventListener('change', () => {
      if (!priceCaptureIsEnabled()) return;
      state.config.autoRefreshPrices = autoRefreshPrices.checked;
      state.status = state.config.autoRefreshPrices ? '已开启每小时自动获取实时价格。' : '已关闭每小时自动获取实时价格。';
      saveState();
      render();
      if (state.config.autoRefreshPrices) runAutoRefresh();
      scheduleAutoRefresh();
    });
    const autoUploadPrices = document.getElementById('autoUploadPrices');
    if (autoUploadPrices) autoUploadPrices.addEventListener('change', () => {
      if (!cloudUploadIsEnabled()) return;
      state.config.autoUploadPrices = autoUploadPrices.checked;
      state.status = state.config.autoUploadPrices ? '已开启导入后自动上传云端。' : '已关闭导入后自动上传云端。';
      saveState();
      render();
    });
    const allowSyncNode = document.getElementById('allowSyncNode');
    if (allowSyncNode) allowSyncNode.addEventListener('change', () => {
      state.config.allowSyncNode = allowSyncNode.checked;
      state.status = state.config.allowSyncNode
        ? '已开启本设备作物资料同步协助。'
        : '已关闭本设备作物资料同步协助。';
      saveState();
      render();
      void refreshCropSyncPage();
    });
    const browserPriceAlerts = document.getElementById('browserPriceAlerts');
    if (browserPriceAlerts) browserPriceAlerts.addEventListener('change', () => {
      setBrowserPriceAlerts(browserPriceAlerts.checked).then(() => render()).catch((error) => {
        state.status = `通知设置失败：${String(error && error.message || error)}`;
        render();
      });
    });
    const priceAlertNormalThreshold = document.getElementById('priceAlertNormalThreshold');
    const priceAlertAnomalyThreshold = document.getElementById('priceAlertAnomalyThreshold');
    const saveThresholds = () => {
      savePriceAlertThresholds(priceAlertNormalThreshold.value, priceAlertAnomalyThreshold.value);
      render();
    };
    if (priceAlertNormalThreshold && priceAlertAnomalyThreshold) {
      priceAlertNormalThreshold.addEventListener('change', saveThresholds);
      priceAlertAnomalyThreshold.addEventListener('change', saveThresholds);
    }
    const inAppPriceAlerts = document.getElementById('inAppPriceAlerts');
    if (inAppPriceAlerts) inAppPriceAlerts.addEventListener('change', () => {
      state.config.inAppPriceAlerts = inAppPriceAlerts.checked;
      state.status = state.config.inAppPriceAlerts
        ? '已开启站内弹窗提醒；下一批新价格开始提醒。'
        : '已关闭站内弹窗提醒。';
      saveState();
      render();
    });
    const importFile = document.getElementById('importFile');
    if (importFile) importFile.addEventListener('change', importJsonFile);

    const adminLoginForm = document.getElementById('adminLoginForm');
    if (adminLoginForm) adminLoginForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const password = document.getElementById('adminPassword');
      void loginAdmin(password ? password.value : '');
    });
  }

  async function handleAction(event) {
    const action = event.currentTarget.dataset.action;
    if (action === 'settings') { state.view = 'settings'; render(); void refreshCropSyncPage(); return; }
    if (action === 'start-crop-sync') {
      await startCropSync();
      return;
    }
    if (action === 'refresh-history') {
      state.historyVisibleCount = HISTORY_PAGE_SIZE;
      state.historyExpandedKey = '';
      await loadHistoryAlerts(true);
      render();
      return;
    }
    if (action === 'load-more-history') {
      await loadNextHistoryPage();
      return;
    }
    if (action === 'retry-trend-history') {
      const request = lastFailedTrendQuery;
      if (request && request.seedId === state.trendModalSeedId) {
        const pending = loadCropTrendHistory(request.seedId, request.window, true, request.block);
        render();
        await pending;
        if (state.trendModalSeedId === request.seedId) render();
      }
      return;
    }
    if (action === 'theme') {
      state.config.theme = cycleThemeMode();
      applyTheme();
      saveState();
      render();
      return;
    }
    if (action === 'admin-open-login') {
      state.admin.loginOpen = true;
      state.admin.error = '';
      render();
      return;
    }
    if (action === 'admin-cancel-login') {
      state.admin.loginOpen = false;
      state.admin.error = '';
      state.admin.busy = false;
      render();
      return;
    }
    if (action === 'admin-save-config') {
      await saveAdminConfig();
      return;
    }
    if (action === 'admin-logout') {
      await logoutAdmin();
      return;
    }
    if (action === 'refresh-prices') {
      if (!priceCaptureIsEnabled()) {
        state.status = syncDisabledMessage();
        setSyncStatus('warning', syncDisabledMessage());
        render();
        return;
      }
      if (!requestScriptPrices(true)) {
        state.status = priceBridgeRequest ? '正在刷新实时价格，请稍候。' : '无法刷新实时价格。';
        render();
      }
      return;
    }
    if (action === 'upload-cloud') {
      if (!cloudUploadIsEnabled()) {
        state.status = '云端上传暂时停用';
        setCloudUploadStatus('warning', '云端上传暂时停用');
        render();
        return;
      }
      const snapshot = state.pendingUploadSnapshot;
      if (!snapshot) {
        state.status = '尚无待上传的本地快照';
        setCloudUploadStatus('idle', '尚无待上传的本地快照');
        render();
        return;
      }
      state.status = '正在上传云端校验...';
      setCloudUploadStatus('busy', '手动上传中…');
      render();
      try {
        const result = await submitSnapshotToCloud(snapshot);
        rememberCloudDefault(result);
        const text = cloudSubmissionStatusText(result) || '云端已收到价格数据。';
        const accepted = result && result.status === 'accepted';
        const settled = accepted || (result && result.status === 'rejected');
        if (settled && state.pendingUploadSnapshot === snapshot) state.pendingUploadSnapshot = null;
        setCloudUploadStatus(accepted ? 'success' : 'warning', text.replace(/。$/, ''));
        state.status = text;
      } catch (error) {
        const message = `云端上传失败：${String(error && error.message || error)}`;
        setCloudUploadStatus('error', message);
        state.status = message;
      }
      render();
      return;
    }

    if (action === 'clear-history') {
      if (!confirm(`确认清空 ${state.historyCount} 条历史记录？`)) return;
      await clearHistory();
      state.status = '历史记录已清空。';
      render(); return;
    }
    if (action === 'export') await exportJson();
  }

  async function exportJson() {
    const snapshots = await allSnapshots();
    const payload = { app: 'HYB Farm Dashboard', exportedAt: new Date().toISOString(), state: { config: state.config, prices: state.prices, priceChangeRates: state.priceChangeRates, priceTrends: state.priceTrends, lastImportedAt: state.lastImportedAt }, snapshots };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hyb-farm-dashboard-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importJsonFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (Array.isArray(json.snapshots)) {
        for (const snapshot of json.snapshots) await putSnapshot(snapshot);
        await refreshCachedLocalHistory();
      }
      if (json.state) {
        state.config = Object.assign(state.config, json.state.config || {});
        state.config = normalizePriceAlertConfig(state.config);
        state.prices = Object.assign(state.prices, json.state.prices || {});
        state.priceChangeRates = Object.assign(state.priceChangeRates || { shop: {} }, json.state.priceChangeRates || {});
        state.priceChangeRates.shop = cleanSignedNumberMap((state.priceChangeRates && state.priceChangeRates.shop) || {});
        state.priceTrends = Object.assign(state.priceTrends || { shop: {} }, json.state.priceTrends || {});
        state.priceTrends.shop = cleanTrendMap((state.priceTrends && state.priceTrends.shop) || {});
        state.lastImportedAt = Number(json.state.lastImportedAt) || state.lastImportedAt;
        state.priceOrigin = typeof json.state.priceOrigin === 'string' ? json.state.priceOrigin : 'local';
      } else if (json.prices) {
        await applySnapshot(json);
      }
      state.status = 'JSON 导入完成。';
      saveState(); render();
    } catch (error) {
      state.error = `JSON 导入失败：${String(error && error.message || error)}`;
      render();
    } finally {
      event.target.value = '';
    }
  }

  function sortMark(key) {
    if (state.config.sortKey !== key) return '';
    return state.config.sortDir === 'asc' ? ' ▲' : ' ▼';
  }

  function sourceLabel() {
    return '交易所售价';
  }

  async function setBrowserPriceAlerts(enabled) {
    if (!enabled) {
      state.config.browserPriceAlerts = false;
      state.status = '已关闭浏览器系统通知。';
      saveState();
      return;
    }
    if (!('Notification' in window)) {
      state.config.browserPriceAlerts = false;
      state.status = '当前浏览器不支持系统通知。';
      saveState();
      return;
    }
    let permission = Notification.permission;
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      state.config.browserPriceAlerts = false;
      state.status = '浏览器未授予通知权限，已关闭浏览器系统通知。';
      saveState();
      return;
    }
    state.config.browserPriceAlerts = true;
    state.status = '已开启浏览器系统通知。';
    saveState();
    maybeNotifyPriceRise(priceAlertSummary(), true);
  }

  function savePriceAlertThresholds(normalValue, anomalyValue) {
    const thresholds = PRICE_ALERT.validateThresholds(normalValue, anomalyValue);
    if (!thresholds.ok) {
      state.status = thresholds.message;
      return false;
    }
    state.config.priceAlertNormalThreshold = thresholds.normalThreshold;
    state.config.priceAlertAnomalyThreshold = thresholds.anomalyThreshold;
    state.status = `价格提醒阈值已更新：普通 ${thresholds.normalThreshold}%，异常 ${thresholds.anomalyThreshold}%。`;
    saveState();
    return true;
  }

  function maybeNotifyPriceRise(summary, force) {
    if (!state.config.browserPriceAlerts) return;
    if (!summary || !summary.total || !summary.highest) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const batchKey = PRICE_ALERT.batchKey(state.lastImportedAt, summary.items);
    if (!force && state.config.notifiedPriceAlertKey === batchKey) return;
    state.config.notifiedPriceAlertKey = batchKey;
    saveState();
    const highest = summary.highest;
    const title = summary.anomalyCount > 0
      ? `HYB Farm 24h 异常暴涨 · ${summary.total} 种达标`
      : `HYB Farm 24h 普通上涨 · ${summary.total} 种达标`;
    const notification = new Notification(title, {
      body: `${highest.name} ${formatSignedPercent(highest.rate)}，点击查看全部达标作物`,
      tag: 'hyb-price-rise',
      renotify: true
    });
    notification.onclick = () => {
      window.focus();
      openPriceAlertModal(priceAlertSummary().items, true);
      render();
    };
  }

  function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.min(max, Math.round(number)));
  }

  function formatUsd(value) {
    const number = Number(value);
    if (value == null || !Number.isFinite(number)) return '-';
    return `$${formatNumber(number, 2)}`;
  }

  function formatSignedUsd(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '-';
    const sign = number > 0 ? '+' : number < 0 ? '-' : '';
    return `${sign}$${formatNumber(Math.abs(number), 2)}`;
  }

  function formatSignedPercent(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '-';
    const sign = number > 0 ? '+' : number < 0 ? '-' : '';
    return `${sign}${formatNumber(Math.abs(number), 2)}%`;
  }

  function formatNumber(value, digits) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '-';
    return number.toFixed(digits == null ? 2 : digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  }

  function formatTime(value) {
    const numeric = Number(value);
    const raw = Number.isFinite(numeric) && String(value).trim() !== '' ? numeric : Date.parse(value);
    const date = new Date(raw);
    if (!Number.isFinite(date.getTime())) return '暂无';
    return date.toLocaleString('zh-CN', { hour12: false });
  }

  function formatChartDate(value, rangeMs) {
    const date = new Date(Number(value));
    if (!Number.isFinite(date.getTime())) return '暂无';
    if (Number(rangeMs) <= 48 * 60 * 60 * 1000) {
      return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    }
    return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function init() {
    installPriceBridgeListener();
    try {
      applyCropCatalog(JSON.parse(localStorage.getItem(CROP_CATALOG_STORE_KEY) || 'null'));
    } catch (_) {}
    try {
      const tab = JSON.parse(sessionStorage.getItem(CROP_SYNC_TAB_KEY) || 'null');
      cropSyncOwnJobId = tab?.jobId || '';
      cropSyncDeviceId = tab?.deviceId || '';
    } catch (_) {}
    await Promise.all([loadSiteConfig(false), loadCropCatalog()]);
    await restoreAdminSession();
    installAutoRefreshLifecycleListeners();
    window.addEventListener('resize', scheduleTrendChartViewportRefresh, { passive: true });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const priceAlertDialog = document.querySelector('[data-price-alert-dialog]');
      if (priceAlertDialog) closePriceAlertModal();
      else if (state.trendModalSeedId) closeCropTrendModal();
    });
    await importSnapshotFromHash();
    installThemeListener();
    await loadCloudDefaultPrices(false);
    await loadCloudPriceTrend(trendWindowLabel(), false);
    await refreshHistoryCount();
    render();
    void loadVisitorUsage();
    installVisitorUsageLifecycleListeners();
    appReady = true;
    installCropSyncLifecycleListeners();
    window.setTimeout(runAutoRefresh, 600);
    scheduleAutoRefresh();
  }

  init().catch((error) => {
    state.error = String(error && error.message || error);
    render();
  });
})();
