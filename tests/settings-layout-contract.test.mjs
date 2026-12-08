import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

const [app, style, priceAlertUtils] = await Promise.all([
  readFile(new URL('../web/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../web/style.css', import.meta.url), 'utf8'),
  readFile(new URL('../web/price-alert-utils.js', import.meta.url), 'utf8')
]);

const settingsSource = app.match(/function renderSettings\(\)[\s\S]*?(?=\n  function bindEvents)/)?.[0] || '';
const tableSource = app.match(/function renderTableView\([\s\S]*?(?=\n  function renderTable\()/)?.[0] || '';
const toolbarPrimarySource = app.match(/function renderToolbarSyncPrimary\(\)[\s\S]*?(?=\n  function renderToolbarSyncActions)/)?.[0] || '';
const toolbarSyncSource = app.match(/function renderToolbarSyncActions\(\)[\s\S]*?(?=\n  function renderTableView)/)?.[0] || '';
const bindSource = app.match(/function bindEvents\(\)[\s\S]*?(?=\n  async function handleAction)/)?.[0] || '';
const actionSource = app.match(/async function handleAction\(event\)[\s\S]*?(?=\n  async function exportJson)/)?.[0] || '';
const requestSource = app.match(/function requestScriptPrices\(force\)[\s\S]*?(?=\n  function runAutoRefresh)/)?.[0] || '';

test('settings groups sync participation with the other synchronization controls', () => {
  assert.match(app, /allowSyncNode:\s*false/);
  assert.match(settingsSource, /class="settings settings-page"/);
  assert.match(settingsSource, /data-settings-group="sync"/);
  assert.match(settingsSource, /id="allowSyncNode"/);
  assert.match(settingsSource, /允许本设备协助同步/);
  assert.match(settingsSource, /data-settings-group="alerts"/);
  assert.match(settingsSource, /data-settings-group="appearance"/);
  assert.match(settingsSource, /data-settings-group="privacy"/);
  assert.match(settingsSource, /data-settings-group="data"/);
});

test('sync participation switch persists locally and reports its new state', () => {
  assert.match(bindSource, /const allowSyncNode = document\.getElementById\('allowSyncNode'\)/);
  assert.match(bindSource, /state\.config\.allowSyncNode = allowSyncNode\.checked/);
  assert.match(bindSource, /已开启本设备作物资料同步协助/);
  assert.match(bindSource, /已关闭本设备作物资料同步协助/);
  assert.match(bindSource, /saveState\(\)/);
});

test('settings render crop updates exclusively in the authenticated admin panel', () => {
  const context = createContext({ document: { documentElement: { dataset: {} } } });
  context.window = context;
  runInContext(priceAlertUtils, context);
  const setup = app.slice(0, app.indexOf('  init().catch('));
  runInContext(setup + 'window.settingsTest = { state, renderSettings }; })();', context);
  const { state, renderSettings } = context.settingsTest;
  state.config.allowSyncNode = true;
  const visitor = renderSettings();
  assert.match(visitor, /data-settings-group="sync"[\s\S]*?id="allowSyncNode"/);
  assert.doesNotMatch(visitor, /start-crop-sync|cropSyncStatus|cropSyncSummary/);

  state.admin.authenticated = true;
  state.siteConfig.priceCaptureEnabled = true;
  state.siteConfig.cloudUploadEnabled = true;
  state.config.theme = 'dark';
  const admin = renderSettings();
  const adminPanel = admin.slice(admin.indexOf('data-settings-group="admin"'));
  assert.match(adminPanel, /id="cropSyncStatus"/);
  assert.match(adminPanel, /id="cropSyncSummary"/);
  assert.match(adminPanel, /data-action="start-crop-sync"\s*>一键更新作物/);
  assert.doesNotMatch(admin, /安装用户脚本|更新用户脚本/);
  assert.doesNotMatch(admin.slice(0, -adminPanel.length), /start-crop-sync|cropSyncStatus|cropSyncSummary/);
  const firstRow = visitor.slice(0, visitor.indexOf('class="settings-status"'));
  assert.deepEqual([...firstRow.matchAll(/data-settings-group="([^"]+)"/g)].map(match => match[1]), ['appearance', 'privacy']);
  assert.deepEqual([...admin.matchAll(/data-theme-mode="([^"]+)" aria-pressed="([^"]+)"/g)].map(match => match.slice(1)),
    [['system', 'false'], ['light', 'false'], ['dark', 'true']]);
});

test('settings page has a responsive grouped layout', () => {
  assert.match(style, /\.settings-page\s*\{/);
  assert.match(style, /\.settings-group-sync\s*\{/);
  assert.match(style, /\.settings-group-wide\s*\{/);
  assert.match(style, /\.settings-page\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(style, /\.theme-segment\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(style, /@media \(max-width: 820px\)[\s\S]*\.settings-page/);
});

test('settings page fills the available desktop content width', () => {
  assert.match(style, /\.settings-page\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*none;/s);
});

test('home page follows the card-style sync row and removes the redundant live import action', () => {
  assert.doesNotMatch(tableSource, /home-layout/);
  assert.doesNotMatch(tableSource, /renderHomeSyncPanel\(\)/);
  assert.doesNotMatch(tableSource, /data-action="settings"/);
  assert.match(tableSource, /class="toolbar toolbar-sync-setup"/);
  assert.match(tableSource, /renderToolbarSyncPrimary\(\)/);
  assert.match(tableSource, /renderToolbarSyncActions\(\)/);
  assert.match(toolbarPrimarySource, /class="toolbar-sync-primary"/);
  assert.match(toolbarPrimarySource, /id="syncStatus"/);
  assert.match(toolbarPrimarySource, /id="syncUploadStatus"/);
  assert.match(toolbarPrimarySource, /data-action="refresh-prices"/);
  assert.match(toolbarPrimarySource, /data-action="upload-cloud"/);
  assert.match(app, /尚无待上传的本地快照/);
  assert.match(toolbarSyncSource, /class="toolbar-sync-secondary"/);
  assert.match(toolbarSyncSource, /id="autoRefreshPrices"/);
  assert.match(toolbarSyncSource, /id="autoUploadPrices"/);
  assert.match(toolbarSyncSource, /id="userscriptInstallLink"/);
  assert.match(toolbarSyncSource, /https:\/\/cdk\.hybgzs\.com\//);
  assert.match(toolbarSyncSource, /每小时自动刷新/);
  assert.match(toolbarSyncSource, /导入后自动上传/);
  assert.doesNotMatch(settingsSource, /id="autoRefreshPrices"/);
  assert.doesNotMatch(settingsSource, /id="autoUploadPrices"/);
  assert.doesNotMatch(settingsSource, /id="userscriptInstallLink"/);
  assert.match(settingsSource, /id="allowSyncNode"/);
  assert.doesNotMatch(tableSource, /<section class="notice">/);
});

test('home sync row mirrors card primary and secondary alignment with responsive wrapping', () => {
  assert.match(toolbarPrimarySource, /class="btn primary" data-action="refresh-prices"/);
  assert.match(toolbarPrimarySource, /class="btn primary" data-action="upload-cloud"/);
  assert.match(toolbarSyncSource, /class="toolbar-sync-toggle-copy"/);
  assert.match(toolbarSyncSource, /页面打开时自动获取最新价格/);
  assert.match(toolbarSyncSource, /抓取完成后提交价格快照/);
  assert.match(toolbarSyncSource, /安装用户脚本/);
  assert.match(toolbarSyncSource, /class="bookmarklet secondary/);
  assert.match(style, /\.toolbar-sync-primary\s*\{[^}]*display:\s*flex/s);
  assert.match(style, /\.toolbar-sync-secondary\s*\{[^}]*margin-left:\s*auto/s);
  assert.match(style, /\.toolbar-sync-primary \.btn\.primary[\s\S]*?min-height:\s*34px[\s\S]*?padding:\s*0 11px[\s\S]*?border-radius:\s*9px[\s\S]*?font-size:\s*\.78rem[\s\S]*?font-weight:\s*760/s);
  assert.match(style, /\.toolbar-sync-secondary \.bookmarklet\.secondary[\s\S]*?min-height:\s*34px[\s\S]*?padding:\s*0 11px[\s\S]*?border-radius:\s*9px[\s\S]*?font-size:\s*\.78rem[\s\S]*?font-weight:\s*760/s);
  assert.match(style, /\.toolbar-sync-primary \.btn\.primary:disabled\s*\{[^}]*opacity:\s*1/s);
  assert.match(style, /\.bookmarklet\.secondary\s*\{[^}]*color:\s*var\(--text\)[^}]*background:\s*transparent[^}]*border-color:\s*var\(--control-border\)/s);
  assert.match(style, /\.toolbar-sync-status\s*\{[^}]*border-radius:\s*9px/s);
  assert.match(style, /\.toolbar-sync-toggle\s*\{[^}]*min-width:\s*150px/s);
  assert.match(style, /\.toolbar-sync-toggle-copy strong\s*\{[^}]*font-size:\s*\.76rem/s);
  assert.match(style, /\.toolbar-sync-toggle-copy small\s*\{[^}]*font-size:\s*\.66rem/s);
  assert.match(style, /\.toolbar-sync-status\[data-state="success"\]/);
  assert.match(style, /\.toolbar-sync-status\[data-state="busy"\]/);
  assert.match(style, /\.toolbar-sync-status\[data-state="error"\]/);
  assert.match(style, /@media \(max-width: 820px\)[\s\S]*\.toolbar-sync-primary[\s\S]*width:\s*100%/);
  assert.match(style, /@media \(max-width: 820px\)[\s\S]*\.toolbar-sync-secondary[\s\S]*width:\s*100%/);
});

test('home sync row tracks local pending uploads and prompts for a missing script', () => {
  assert.match(app, /pendingUploadSnapshot:\s*null/);
  assert.match(app, /state\.pendingUploadSnapshot\s*=\s*snapshot/);
  assert.match(app, /state\.pendingUploadSnapshot\s*=\s*null/);
  assert.match(app, /userscriptMissingMessage\(state\.scriptBridgeReady, requiredUserscriptVersion\(\)\)/);
  assert.match(app, /userscriptUpdateMessage\(version = '', minimum = REQUIRED_USERSCRIPT_VERSION\)/);
  assert.match(app, /renderUserscriptLink\(\)/);
});

test('refresh and upload actions follow card-style busy and pending rules', () => {
  assert.match(requestSource, /setSyncStatus\('busy'/);
  assert.match(requestSource, /state\.scriptMissing\s*=\s*true/);
  assert.match(requestSource, /userscriptMissingMessage\(state\.scriptBridgeReady, requiredUserscriptVersion\(\)\)/);
  assert.match(requestSource, /sharedCaptureSkippedMessage\(nextAllowedAt\)/);
  assert.doesNotMatch(requestSource, /loadCloudDefaultPrices\(/);
  assert.match(actionSource, /state\.pendingUploadSnapshot/);
  assert.match(actionSource, /尚无待上传的本地快照/);
  assert.doesNotMatch(actionSource, /snapshotFromCurrentPrices/);
});
