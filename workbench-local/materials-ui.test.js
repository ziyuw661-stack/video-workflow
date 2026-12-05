'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

test('materials opens directly, renders imported and sheet-only rows, and survives a failed refresh', async () => {
  const elements = new Map();
  const createElement = () => ({
      dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, setAttribute() {},
      append() {}, appendChild() {}, before() {}, querySelector: getElementById, showModal() {}, close() {}, style: { setProperty() {} }
  });
  const getElementById = id => {
    if (!elements.has(id)) elements.set(id, createElement());
    return elements.get(id);
  };
  const events = new Map();
  const warnings = [];
  const snapshot = {
    settings: { uiLanguage: 'zh-CN' },
    accounts: [],
    materials: [
      { id: 1, title: '本地素材 <测试>', status: 'pool', platform: 'YouTube', url: 'https://www.youtube.com/watch?v=jDa0PE8k-5o' }
    ]
  };
  const sheet = { today: '2026-12-02', items: [
    { title: '已入库素材的表格记录', url: snapshot.materials[0].url },
    { title: '表格独有素材', url: 'https://www.youtube.com/watch?v=jt9SIXKNhes' }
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
  assert.match(getElementById('main').innerHTML, /素材库/, JSON.stringify(warnings));
  assert.match(getElementById('main').innerHTML, /aria-label="修改状态：本地素材 &lt;测试&gt;"/);
  assert.equal(warnings.length, 0);

  await vm.runInContext('refreshSharedLibrary(true)', context);
  let html = getElementById('shared-material-table').innerHTML;
  assert.equal(typeof html, 'string', getElementById('shared-material-status').textContent);
  assert.match(html, /表格独有素材/);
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
  assert.match(html, /282 条 · 第 1 \/ 12 页/);
  assert.match(html, /最后一条有真实封面/);
  assert.ok(html.indexOf('最后一条有真实封面') < html.indexOf('素材 1'));
  vm.runInContext('sharedSheetPage = 11; updateSharedLibraryTable()', context);
  html = getElementById('shared-material-table').innerHTML;
  assert.match(html, /282 条 · 第 12 \/ 12 页/);
  assert.equal((html.match(/data-change="materialQuickStatus"/g) || []).length, 7);
  vm.runInContext("materialPlatform = ''; sharedSheetPage = 0", context);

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
