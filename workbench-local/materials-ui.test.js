'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

test('materials opens directly, renders imported and sheet-only rows, and survives a failed refresh', async () => {
  const elements = new Map();
  const createElement = () => ({
      dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, addEventListener() {}, setAttribute() {},
      append() {}, appendChild() {}, before() {}, querySelector: getElementById, showModal() {}, close() {}, style: { setProperty() {} }
  });
  const getElementById = id => {
    if (!elements.has(id)) elements.set(id, createElement());
    return elements.get(id);
  };
  const events = new Map();
  const warnings = [];
  const snapshot = {
    settings: { uiLanguage: 'zh-CN', platformSync: {
      2: { method: 'tiktok-official', openId: 'verified', latest: { source: 'tiktok-official', openId: 'verified',
        videos: [{ id: '6718335390845095173', publishedAt: '2026-11-22T10:00:00Z', views: 24500 }] } },
      3: { method: 'tiktok-official', openId: 'bound', latest: { source: 'tiktok-official', openId: 'different',
        videos: [{ id: '6718335390845095174', publishedAt: '2026-11-23T10:00:00Z', views: 999 }] } }
    } },
    accounts: [],
    materials: [
      { id: 1, title: '本地素材 <测试>', status: 'pool', platform: 'YouTube', url: 'https://www.youtube.com/watch?v=jDa0PE8k-5o' }
    ]
  };
  const sheet = { today: '2026-12-02', items: [
    { title: '已入库素材的表格记录', url: 'https://youtu.be/jDa0PE8k-5o', publishedAt: '2026-11-30T12:00:00Z', views: '262,318' },
    { title: '表格独有素材', url: 'https://www.youtube.com/watch?v=jt9SIXKNhes', date: '2026-12-02', views: '0' }
  ] };
  let sheetResult = sheet;
  let saved;
  const context = vm.createContext({
    URL, URLSearchParams, structuredClone,
    document: { body: getElementById('body'), documentElement: getElementById('html'), createElement, getElementById, querySelector() { return createElement(); }, addEventListener() {} },
    window: { addEventListener: (name, callback) => events.set(name, callback), scrollTo() {} },
    localStorage: { getItem: () => null, setItem() {} },
    location: { hash: '#materials', search: '', origin: 'http://127.0.0.1:3015' },
    history: { pushState() {}, replaceState() {} },
    setInterval() {},
    console: { error: (...args) => warnings.push(args.map(value => value?.stack || String(value))) },
    fetch: async (url, options = {}) => {
      if (options.method === 'PUT') saved = JSON.parse(options.body);
      return ({
      ok: true,
      headers: new Headers({ ETag: 'test-etag' }),
      json: async () => structuredClone(url === '/api/session' ? { team: false } : url === '/api/data' ? snapshot : sheetResult)
    }); }
  });
  for (const file of ['i18n.js', 'app.js', 'dashboard.js', 'pages.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), context, { filename: file });
  }

  await events.get('DOMContentLoaded')();
  await new Promise(setImmediate);
  assert.match(getElementById('main').innerHTML, /<h1>内容灵感<\/h1>/, JSON.stringify(warnings));
  assert.match(getElementById('main').innerHTML, /aria-label="修改状态：本地素材 &lt;测试&gt;"/);
  assert.equal(warnings.length, 0);

  await vm.runInContext('refreshSharedLibrary(true)', context);
  let html = getElementById('shared-material-table').innerHTML;
  assert.equal(typeof html, 'string', getElementById('shared-material-status').textContent);
  assert.match(html, /表格独有素材/);
  assert.match(html, /data-material-date="jDa0PE8k-5o">2026-11-30</);
  assert.match(html, /data-material-views="jDa0PE8k-5o">26.2w</);
  assert.match(html, /data-material-date="jt9SIXKNhes">—</);
  assert.match(html, /data-material-views="jt9SIXKNhes">0</);
  assert.equal(vm.runInContext("compactMaterialViews('4,728')", context), '4.7k');
  assert.equal(vm.runInContext(`materialDisplayRow({ local: { hook: '发布时间 2026-11-25 · 播放量 4,728' }, sheet: { views: '—' } }).views`, context), '4,728');
  assert.equal(vm.runInContext(`materialDisplayRow({ local: { hook: '2026-11-24 · 播放量 513 · 发布时间 未知' } }).publishedAt`, context), undefined);
  assert.match(html, /data-action="editSharedMaterial" data-value="1"/);
  assert.match(html, /data-action="scheduleSharedMaterial" data-value="1"/);
  assert.match(html, /data-sheet-index="1"/);
  assert.equal((html.match(/data-change="materialQuickStatus"/g) || []).length, 2);
  assert.match(html, /class="material-thumb-ph"[^>]*>.*?platform-icon/);
  assert.doesNotMatch(html, /data-id="undefined"/);
  assert.match(html, /data-action="playMaterial" data-value="https:\/\/www\.youtube\.com\/watch\?v=jDa0PE8k-5o"/);
  vm.runInContext("actions.playMaterial('https://www.youtube.com/watch?v=jDa0PE8k-5o')", context);
  assert.match(getElementById('material-player').innerHTML, /www\.youtube\.com\/embed\/jDa0PE8k-5o/);
  assert.match(getElementById('material-player').innerHTML, /class="material-player-layout"/);
  assert.match(getElementById('material-player').innerHTML, /本地素材 &lt;测试&gt;/);
  assert.match(getElementById('material-player').innerHTML, /素材库链接与付费结账尚未接通/);

  const tiktok = 'https://www.tiktok.com/@creator/video/6718335390845095173';
  assert.equal(vm.runInContext(`materialDisplayRow({ local: { url: '${tiktok}?lang=zh' } }).views`, context), 24500);
  assert.equal(vm.runInContext(`materialDisplayRow({ local: { url: '${tiktok}' } }).publishedAt`, context), '2026-11-22T10:00:00Z');
  assert.equal(vm.runInContext("syncedTikTokMaterial('https://www.tiktok.com/@creator/video/6718335390845095174')", context), null);
  assert.equal(vm.runInContext("syncedTikTokMaterial('https://example.com/@creator/video/6718335390845095173')", context), null);
  assert.match(vm.runInContext(`materialPreview({ title: '视频', platform: 'TikTok', url: '${tiktok}' })`, context), /data-action="playMaterial"/);
  vm.runInContext(`actions.playMaterial('${tiktok}')`, context);
  assert.match(getElementById('material-player').innerHTML, /www\.tiktok\.com\/player\/v1\/6718335390845095173/);
  assert.match(getElementById('material-player').innerHTML, /在TikTok打开/);
  vm.runInContext("actions.playMaterial('https://example.com/sample.mp4')", context);
  assert.match(getElementById('material-player').innerHTML, /<video src="https:\/\/example\.com\/sample\.mp4" controls/);
  assert.equal(vm.runInContext("materialPlayerSource('https://evil.tiktok.com/@a/video/6718335390845095173')", context), null);

  sheetResult = { items: null };
  await vm.runInContext('refreshSharedLibrary(true)', context);
  assert.equal(getElementById('shared-material-table').innerHTML, html);
  assert.match(getElementById('shared-material-status').textContent, /返回格式异常/);

  // Sheet-only rows can set a real saved status and then retain the same record on repeat actions.
  await vm.runInContext("actions.materialQuickStatus('used', { dataset: { sheetIndex: '1' }, value: 'used' })", context);
  assert.equal(saved.materials.length, 2);
  assert.equal(saved.materials[1].status, 'used');
  assert.equal(saved.materials[1].url, sheet.items[1].url);
  const persistedId = saved.materials[1].id;
  await vm.runInContext("ensureSheetMaterial(1)", context);
  assert.equal(saved.materials.find(row => row.id === persistedId).status, 'used');
  assert.equal((getElementById('main').innerHTML.match(/data-action="scheduleMaterial"/g) || []).length, 2);

  // Availability is ranked across the full 282-row library before making twelve pages.
  const history = Array.from({ length: 282 }, (_, index) => ({
    title: index === 281 ? '最后一条有真实封面' : `素材 ${index + 1}`,
    platform: 'TikTok', url: `https://www.tiktok.com/@fixture/video/${1000000 + index}`
  }));
  sheetResult = { ...sheet, items: history, coverStates: { [history[281].url]: 'available' } };
  await vm.runInContext('refreshSharedLibrary(true)', context);
  vm.runInContext("materialPlatform = 'TikTok'; sharedSheetPage = 0; updateSharedLibraryTable()", context);
  html = getElementById('shared-material-table').innerHTML;
  assert.match(html, /282 条 · 第 1 \/ 36 页/);
  assert.equal((html.match(/class="material-grid-card"/g) || []).length, 8);
  vm.runInContext("actions.materialView('list'); updateSharedLibraryTable()", context);
  html = getElementById('shared-material-table').innerHTML;
  assert.match(html, /282 条 · 第 1 \/ 12 页/);
  assert.match(html, /发布日期/);
  assert.match(html, /最后一条有真实封面/);
  assert.ok(html.indexOf('最后一条有真实封面') < html.indexOf('素材 1'));
  vm.runInContext('sharedSheetPage = 11; updateSharedLibraryTable()', context);
  html = getElementById('shared-material-table').innerHTML;
  assert.match(html, /282 条 · 第 12 \/ 12 页/);
  assert.equal((html.match(/data-change="materialQuickStatus"/g) || []).length, 7);
  vm.runInContext("materialPlatform = ''; sharedSheetPage = 0", context);

  vm.runInContext(`
    data.materials.push(
      { id: 5001, title: '同一链接的第二条素材', url: data.materials[0].url },
      { id: 5002, title: '无链接的选题', structure: '先给出一个生活化例子' }
    );
    route = 'home';
    actions.previewHomeMaterial('5001');
  `, context);
  assert.match(getElementById('material-player').innerHTML, /同一链接的第二条素材/);
  assert.match(getElementById('material-player').innerHTML, /youtube\.com\/embed\/jDa0PE8k-5o/);
  assert.equal(vm.runInContext('route', context), 'home');
  vm.runInContext("actions.previewHomeMaterial('5002')", context);
  assert.match(getElementById('material-player').innerHTML, /无链接的选题.*先给出一个生活化例子/);
  assert.doesNotMatch(getElementById('material-player').innerHTML, /<iframe|打开原始链接/);
  vm.runInContext("route = 'materials'", context);

  vm.runInContext(`renderers.materials = () => { throw new ReferenceError('fixture'); };
    render();
    renderers.accounts = () => '账号管理加载成功';`, context);
  html = getElementById('main').innerHTML;
  assert.match(html, /当前页面暂时打不开/);
  assert.match(html, /重试当前页面/);
  assert.doesNotMatch(html, /fixture|无法打开工作台/);
  vm.runInContext("navigate('accounts')", context);
  assert.match(getElementById('main').innerHTML, /账号管理加载成功/);
});

test('public metrics come from the selected YouTube video, even when playback requires login', () => {
  const { readYoutubeMaterialMetrics } = require('./material-metrics');
  const id = 'jDa0PE8k-5o';
  const data = {
    currentVideoEndpoint: { watchEndpoint: { videoId: id } },
    contents: { twoColumnWatchNextResults: { results: { results: { contents: [
      { videoPrimaryInfoRenderer: {
        dateText: { simpleText: 'Nov 30, 2026' },
        viewCount: { videoViewCountRenderer: { originalViewCount: '262355' } }
      } }
    ] } } } }
  };
  const html = '<script>var ytInitialData = ' + JSON.stringify(data) + ';</script>';
  assert.deepEqual(readYoutubeMaterialMetrics(html, id), { publishedAt: '2026-11-30', views: 262355 });
  assert.equal(readYoutubeMaterialMetrics(html, 'jt9SIXKNhes'), null);
  const player = { videoDetails: { videoId: id, viewCount: '0', lengthSeconds: '192' },
    microformat: { playerMicroformatRenderer: { publishDate: '2026-12-01T23:50:00-08:00' } } };
  const playerHtml = '<script>var ytInitialPlayerResponse = ' + JSON.stringify(player) + ';</script>';
  assert.deepEqual(readYoutubeMaterialMetrics(playerHtml, id), { publishedAt: '2026-12-01', views: 0, duration: 192 });
});
