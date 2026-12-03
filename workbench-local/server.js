'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const { COPYFILE_EXCL } = require('node:fs').constants;
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { createVideoAutomation } = require('./video-automation');
const { createStyleStudio } = require('./style-studio');
const { refreshMaterials, startMaterialsRefresh } = require('./sheet-materials');
const { openTeam, collections } = require('./team-workspaces');
const { createPlatformSync, newAccount } = require('./platform-accounts');
const { createYoutubeConnections, connectionCallback } = require('./youtube');

// Load workbench-local/.env for per-machine AI keys; real environment variables keep priority.
for (const line of (() => { try { return require('node:fs').readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/); } catch { return []; } })()) {
  const match = /^\s*([A-Z_]{3,})\s*=\s*(.*?)\s*$/.exec(line);
  if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
}

const port = Number(process.env.WORKBENCH_PORT || 3011);
const address = '127.0.0.1';
const localSignup = process.env.WORKBENCH_LOCAL_SIGNUP === '1';
const teamRoot = process.env.WORKBENCH_TEAM_DIR || (localSignup ? path.join(__dirname, '.team-private', 'local-accounts') : '');
const localOrigin = 'http://' + address + ':' + port;
const publicUrl = new URL((teamRoot && process.env.WORKBENCH_TEAM_ORIGIN) || localOrigin);
if (localSignup && publicUrl.origin !== localOrigin && process.env.WORKBENCH_ALLOW_PUBLIC_SIGNUP !== '1') throw new Error('本机自助注册只能在 127.0.0.1 启用');
if (publicUrl.origin !== localOrigin && (!teamRoot || publicUrl.protocol !== 'https:' || publicUrl.href !== publicUrl.origin + '/')) {
  throw new Error('团队网址必须是 HTTPS 域名，且不带路径');
}
const origin = publicUrl.origin;
const youtubeConnections = createYoutubeConnections(origin);
const dataFile = path.resolve(process.env.WORKBENCH_DATA || path.join(__dirname, 'data.json'));
const assets = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/i18n.js': ['i18n.js', 'text/javascript'],
  '/assets/orin-login-logo.webp': ['assets/orin-login-logo.webp', 'image/webp'],
  '/assets/orin-login-landscape-v1.webp': ['assets/orin-login-landscape-v1.webp', 'image/webp'],
  '/assets/orin-login-landscape-v2.webp': ['assets/orin-login-landscape-v2.webp', 'image/webp'],
  '/assets/orin-login-creator-v1.webp': ['assets/orin-login-creator-v1.webp', 'image/webp'],
  '/assets/orin-snow-mountain.png': ['assets/orin-snow-mountain.png', 'image/png'],
  '/assets/orin-video-flow.png': ['assets/orin-video-flow.png', 'image/png'],
  '/orin-logo.png': ['orin-logo.png', 'image/png'],
  '/orin-home-bg.png': ['orin-home-bg.png', 'image/png'],
  '/app.js': ['app.js', 'text/javascript'],
  '/dashboard.js': ['dashboard.js', 'text/javascript'],
  '/pages.js': ['pages.js', 'text/javascript'],
  '/import.js': ['import.js', 'text/javascript'],
  '/excel-import-worker.js': ['excel-import-worker.js', 'text/javascript'],
  '/vendor/read-excel-file-9.3.20.min.js': ['vendor/read-excel-file-9.3.20.min.js', 'text/javascript'],
  '/video-ui.js': ['video-ui.js', 'text/javascript'],
  '/style-studio-ui.js': ['style-studio-ui.js', 'text/javascript'],
  '/create-flow.js': ['create-flow.js', 'text/javascript'],
  '/style-demos/slideshow.mp4': ['style-demos/slideshow.mp4', 'video/mp4'],
  '/style-demos/whiteboard-basic.mp4': ['style-demos/whiteboard-basic.mp4', 'video/mp4'],
  '/style-demos/whiteboard-handwrite.mp4': ['style-demos/whiteboard-handwrite.mp4', 'video/mp4'],
  '/style-demos/slideshow.jpg': ['style-demos/slideshow.jpg', 'image/jpeg'],
  '/style-demos/whiteboard-basic.jpg': ['style-demos/whiteboard-basic.jpg', 'image/jpeg'],
  '/style-demos/whiteboard-handwrite.jpg': ['style-demos/whiteboard-handwrite.jpg', 'image/jpeg'],
  '/style-demos/stickman-story.mp4': ['style-demos/stickman-story.mp4', 'video/mp4'],
  '/style-demos/stickman-story.jpg': ['style-demos/stickman-story.jpg', 'image/jpeg'],
  '/style-demos/pet-cartoon.mp4': ['style-demos/pet-cartoon.mp4', 'video/mp4'],
  '/style-demos/pet-cartoon.jpg': ['style-demos/pet-cartoon.jpg', 'image/jpeg']
};
let team;
let writes = Promise.resolve();
const revision = buffer => '"' + createHash('sha256').update(buffer).digest('hex') + '"';

function reply(res, status, body, contentType = 'text/plain', headers = {}) {
  res.writeHead(status, {
    'Content-Type': contentType + '; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
    ...(teamRoot ? {
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com https://img.youtube.com https://yt3.googleusercontent.com; media-src 'self' blob:; frame-src https://www.youtube.com https://www.youtube-nocookie.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    } : {}), ...headers
  });
  res.end(body);
}

async function readData() {
  const current = await fs.readFile(dataFile);
  return { data: JSON.parse(current), current, etag: revision(current) };
}

function transact(change, expected) {
  const save = writes.then(async () => {
    const { data, current, etag } = await readData();
    if (expected !== undefined && expected !== etag) throw Object.assign(new Error('数据有更新，请刷新重试'), { status: 409 });
    const result = await change(data);
    if (result === false) return { etag, result };
    const output = Buffer.from(JSON.stringify(result?.replacement || data, null, 2) + '\n');
    if (!current.equals(output)) {
      const temp = dataFile + '.' + randomUUID() + '.tmp';
      try {
        await fs.writeFile(temp, output, { flag: 'wx' });
        await fs.rename(temp, dataFile);
      } finally { await fs.rm(temp, { force: true }); }
    }
    return { etag: revision(output), result };
  });
  writes = save.catch(() => {});
  return save;
}

async function requestJson(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('数据超过允许的大小'), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('JSON 格式无效'), { status: 400 }); }
}

const automation = createVideoAutomation({ root: __dirname, readData, transact, reply, requestJson, origin });
const localPlatformSync = createPlatformSync({ readData, transact,
  privateDir: path.resolve(process.env.WORKBENCH_YOUTUBE_DIR || path.join(__dirname, '.video-private')) });
const studio = createStyleStudio({ root: __dirname,
  outputRoot: path.resolve(process.env.WORKBENCH_VIDEO_OUTPUT || path.join(__dirname, 'video-output')),
  readData, transact, reply, requestJson, origin });
const workspaces = new Map();
function memberWorkspace(id) {
  if (!workspaces.has(id)) {
    const read = () => team.readData(id);
    const write = (change, expected) => team.transact(id, change, expected);
    const { privateDir } = team.paths(id);
    const platforms = createPlatformSync({ readData: read, transact: write, privateDir });
    const worker = createVideoAutomation({
      root: __dirname, readData: read, transact: write, reply, requestJson, origin, ...team.paths(id)
    });
    const styles = createStyleStudio({ root: __dirname, outputRoot: team.paths(id).outputRoot,
      readData: read, transact: write, reply, requestJson, origin });
    workspaces.set(id, { read, write, worker, styles, platforms });
    worker.start();
  }
  return workspaces.get(id);
}
const json = (res, status, value, headers) => reply(res, status, JSON.stringify(value), 'application/json', headers);
async function handle(req, res) {
  if (req.headers.host !== publicUrl.host) return reply(res, 403, '请使用 ' + origin);
  const user = team?.userFor(req);
  if (req.url === '/api/session' && req.method === 'GET') {
    return json(res, 200, { team: Boolean(team), localSignup, user: user ? team.publicUser(user) : null });
  }
  if (team && req.url.startsWith('/api/team/')) {
    if (req.method !== 'POST' || req.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(res, 403, '请通过工作台操作');
    }
    const { value, headers } = await team.auth(req, await requestJson(req, 4096), user);
    if (req.url === '/api/team/accept' || req.url === '/api/team/register') for (const id of team.memberIds()) memberWorkspace(id);
    return json(res, 200, value, headers);
  }
  if (team && req.url.startsWith('/api/') && !user) return reply(res, 401, '请先登录团队工作台');
  const workspace = user ? memberWorkspace(user.id) :
    { read: readData, write: transact, worker: automation, styles: studio, platforms: localPlatformSync };
  const [route, query = ''] = req.url.split('?', 2);
  if (route === '/api/platform-accounts/add') {
    if (req.method !== 'POST' || req.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(res, 403, '请通过工作台新增账号');
    }
    return json(res, 200, await workspace.platforms.onboard(await requestJson(req, 4096) || {}));
  }
  const youtubeAccount = /^\/api\/youtube\/connect\/([1-9]\d{0,14})$/.exec(route);
  const newYoutube = route === '/api/youtube/connect/new';
  const confirmYoutube = route === '/api/youtube/connect/confirm';
  if (youtubeAccount || newYoutube || confirmYoutube || route === connectionCallback) {
    if (!user) return reply(res, 401, '请先用自己的 ORIN 成员账号登录');
    const { privateDir } = team.paths(user.id);
    async function getYouTubeAccount(id) {
      const { data } = await workspace.read();
      const account = data.accounts.find(item => item.id === id);
      if (!account || !['youtube','yt'].includes(String(account.platform).trim().toLowerCase())) {
        throw Object.assign(new Error('找不到此工作区的 YouTube 账号'), { status: 404 });
      }
      return { ...account, declaredChannel: data.settings?.platformSync?.[id]?.channelId };
    }
    async function saveYouTube(channel, boundId, saveToken) {
      const { result } = await workspace.write(async data => {
        const links = data.settings?.platformSync || {};
        const handleUrl = channel.handle && new URL('https://www.youtube.com/' + channel.handle).href.toLowerCase();
        const isYoutube = row => ['youtube', 'yt'].includes(row.platform.toLowerCase());
        const matching = data.accounts.filter(row => isYoutube(row) &&
          (links[row.id]?.channelId === channel.id ||
            (handleUrl && !links[row.id]?.channelId && links[row.id]?.url?.toLowerCase() === handleUrl)));
        const bound = boundId && data.accounts.find(row => row.id === boundId && isYoutube(row));
        if ((boundId && !bound) || (!bound && matching.length > 1) || matching.some(row => bound && row.id !== bound.id)) {
          throw Object.assign(new Error('现有频道绑定需要先在账号管理中确认'), { status: 409 });
        }
        const row = bound || matching[0] || newAccount(data, 'YouTube', channel.name);
        await saveToken({ ...row, declaredChannel: links[row.id]?.channelId });
        workspace.platforms.bindYoutube(data, row, channel);
        return row.id;
      });
      void workspace.platforms.sync(result, true).catch(() => {});
      return result;
    }
    if (route === connectionCallback) {
      if (req.method !== 'GET') return reply(res, 405, '无效 OAuth 回调方式');
      const completed = await youtubeConnections.finish({ memberId: user.id, dir: privateDir,
        params: new URLSearchParams(query), save: saveYouTube });
      const params = new URLSearchParams({ yt: completed.result });
      if (completed.confirmation) params.set('ytConfirm', completed.confirmation);
      const destination = '/?' + params + '#accounts';
      return reply(res, 303, '', 'text/plain', { Location: destination, 'Referrer-Policy': 'no-referrer' });
    }
    const account = youtubeAccount && await getYouTubeAccount(Number(youtubeAccount[1]));
    if (req.method === 'GET' && !confirmYoutube) return json(res, 200, await youtubeConnections.status(privateDir, account?.id));
    if (req.method === 'DELETE' && account) return json(res, 200, await youtubeConnections.disconnect({ memberId: user.id, dir: privateDir, account }));
    if (req.method !== 'POST' || req.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(res, 403, '请从账号管理发起授权');
    }
    const body = await requestJson(req, 1024);
    if (confirmYoutube) {
      const result = await youtubeConnections.confirm({ memberId: user.id, dir: privateDir,
        key: body?.key, action: body?.action, save: saveYouTube });
      return json(res, 200, result, { 'Cache-Control': 'no-store' });
    }
    const expectedChannel = typeof body?.expectedChannel === 'string' ? body.expectedChannel.trim() : '';
    if (account?.declaredChannel && expectedChannel && account.declaredChannel !== expectedChannel) {
      return reply(res, 409, '频道 ID 与此账号已保存的频道主页不一致');
    }
    const result = await youtubeConnections.start({ memberId: user.id, dir: privateDir, account,
      expectedChannel: account?.declaredChannel || expectedChannel });
    return json(res, 200, result);
  }
  const platformAccount = /^\/api\/platform-accounts\/(\d+)$/.exec(route);
  if (platformAccount) {
    if (req.method !== 'POST' || req.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(res, 403, '请通过工作台执行账号同步');
    }
    const body = await requestJson(req, 4096);
    if (!body || typeof body !== 'object') return reply(res, 400, '请求参数无效');
    const result = await workspace.platforms.update(Number(platformAccount[1]), body);
    if (result === false) return reply(res, 409, '账号同步设置已变更');
    return json(res, 200, result);
  }
  if (req.method === 'GET' && route === '/api/video/materials') {
    if (req.headers['sec-fetch-site'] === 'cross-site') return reply(res, 403, '请通过本地工作台读取素材');
    const params = new URLSearchParams(query);
    const { history, ...latest } = await refreshMaterials(params.get('refresh') === '1');
    const materials = params.get('scope') === 'all' ? { ...latest, items: history, todayCount: latest.items.length } : latest;
    materials.coverStates = Object.fromEntries(materials.items.flatMap(item => {
      const url = item.url;
      if (!url) return [];
      const meta = coverMeta[createHash('sha1').update(url).digest('hex')];
      if (meta?.file && require('node:fs').existsSync(path.join(coverDir, meta.file))) return [[url, 'available']];
      if (meta?.failed && Date.now() - meta.failed < 45 * 60_000) return [[url, 'unavailable']];
      return [];
    }));
    return json(res, 200, materials);
  }
  if (req.method === 'GET' && route === '/api/cover') {
    if (req.headers['sec-fetch-site'] === 'cross-site') return reply(res, 403, '请通过本地工作台读取封面');
    const params = new URLSearchParams(query);
    return coverImage(res, params.get('u') || '');
  }
  if (req.url.startsWith('/api/video/')) return workspace.worker.handle(req, res);
  if (req.url.startsWith('/api/style/')) return workspace.styles.handle(req, res);
  if (req.url === '/api/data' && req.method === 'GET') {
    const { current, etag } = await workspace.read();
    return reply(res, 200, current, 'application/json', { ETag: etag });
  }
  if (req.url === '/api/data' && req.method === 'PUT') {
    if (req.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(res, 403, '请通过本地工作台保存数据');
    }
    const data = await requestJson(req, 25 * 1024 * 1024);
    if (!data || !collections.every(key => Array.isArray(data[key]) && data[key].every(row =>
      row && typeof row === 'object' && Number.isSafeInteger(row.id) && row.id > 0
    ) && new Set(data[key].map(row => row.id)).size === data[key].length)) {
      return reply(res, 400, '业务数据格式无效');
    }
    const saved = await workspace.write(current => {
      workspace.worker.preserve(current, data);
      workspace.platforms.preserve(current, data);
      return { replacement: data };
    }, req.headers['if-match'] || '');
    return reply(res, 200, '{"ok":true}', 'application/json', { ETag: saved.etag });
  }
  const asset = Object.hasOwn(assets, req.url) && assets[req.url];
  if (req.method === 'GET' && asset) {
    const headers = req.url.startsWith('/assets/orin-login-') ? { 'Cache-Control': 'public, max-age=86400' } : {};
    if (req.url === '/excel-import-worker.js') headers['Content-Security-Policy'] =
      "default-src 'none'; script-src 'self'; worker-src blob:";
    return reply(res, 200, await fs.readFile(path.join(__dirname, asset[0])), asset[1], headers);
  }
  reply(res, 404, '页面不存在');
}

// 封面代理：为非 YouTube 素材抓取网页 og:image 并缓存到本地，避免直连外域
const coverDir = path.join(__dirname, '.video-private', 'covers');
const coverMetaFile = path.join(coverDir, 'meta.json');
const coverTypes = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
let coverMeta = {};
try { coverMeta = JSON.parse(require('node:fs').readFileSync(coverMetaFile, 'utf8')); } catch { coverMeta = {}; }
const saveCoverMeta = () => { fs.writeFile(coverMetaFile, JSON.stringify(coverMeta)).catch(() => {}); };
const coverInflight = new Map();

function sendCover(res, buffer, type) {
  res.writeHead(200, {
    'Content-Type': type, 'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin'
  });
  res.end(buffer);
}

function coverUnavailable(res, message = '封面暂不可用') {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(message);
}

async function resolveCover(parsed, hash) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
  };
  const page = await fetch(parsed.href, { headers, redirect: 'follow', signal: AbortSignal.timeout(12_000) });
  if (!page.ok) throw new Error('网页暂不可用（' + page.status + '）');
  const directType = (page.headers.get('content-type') || '').split(';')[0];
  let image = page;
  if (!Object.values(coverTypes).includes(directType)) {
    const html = await page.text();
    const match = /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)["']/i.exec(html)
      || /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i.exec(html)
      || /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]*content=["']([^"']+)["']/i.exec(html);
    const raw = match?.[1]?.replace(/&amp;/g, '&');
    if (!raw) throw new Error('页面没有封面元信息');
    const imageUrl = new URL(raw, parsed.href).href;
    image = await fetch(imageUrl, { headers: { ...headers, Referer: parsed.origin + '/' }, redirect: 'follow', signal: AbortSignal.timeout(12_000) });
  }
  const type = (image.headers.get('content-type') || '').split(';')[0];
  const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }[type];
  if (!image.ok || !ext) throw new Error('封面图不可用（' + (type || image.status) + '）');
  const buffer = Buffer.from(await image.arrayBuffer());
  if (buffer.length > 5 * 1024 * 1024) throw new Error('封面图超过 5MB');
  await fs.mkdir(coverDir, { recursive: true });
  const file = hash + ext;
  await fs.writeFile(path.join(coverDir, file), buffer);
  coverMeta[hash] = { file, at: Date.now() };
  saveCoverMeta();
}

async function coverImage(res, target) {
  let parsed;
  try { parsed = new URL(target); } catch { return coverUnavailable(res, '封面链接无效'); }
  if (!/^https?:$/.test(parsed.protocol) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(parsed.hostname) ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/i.test(parsed.hostname)) {
    return coverUnavailable(res, '仅支持公网网页封面');
  }
  const hash = createHash('sha1').update(parsed.href).digest('hex');
  const meta = coverMeta[hash];
  const now = Date.now();
  if (meta?.file && now - (meta.at || 0) < 7 * 86_400_000) {
    try { return sendCover(res, await fs.readFile(path.join(coverDir, meta.file)), coverTypes[path.extname(meta.file)] || 'image/jpeg'); } catch { /* 缓存失效，重新抓取 */ }
  }
  if (meta?.failed && now - meta.failed < 45 * 60_000) return coverUnavailable(res);
  if (coverInflight.has(hash)) await coverInflight.get(hash);
  else {
    const job = resolveCover(parsed, hash).catch(error => {
      coverMeta[hash] = { ...(coverMeta[hash] || {}), failed: Date.now() };
      saveCoverMeta();
      if (!error.status) console.error('封面抓取失败', parsed.href, error.message);
    }).finally(() => coverInflight.delete(hash));
    coverInflight.set(hash, job);
    await job;
  }
  const stored = coverMeta[hash];
  if (stored?.file) {
    try { return sendCover(res, await fs.readFile(path.join(coverDir, stored.file)), coverTypes[path.extname(stored.file)] || 'image/jpeg'); } catch { /* fallthrough */ }
  }
  return coverUnavailable(res);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(error => {
    if (!error.status) console.error(error);
    if (!res.headersSent) reply(res, error.status || 500, error.status ? error.message : '本地操作失败，请检查工作台日志');
  });
});
async function start() {
  if (teamRoot) {
    team = await openTeam(path.resolve(teamRoot), origin, localSignup);
  } else {
    await fs.access(dataFile).catch(async error => {
      if (error.code !== 'ENOENT' || process.env.WORKBENCH_DATA) throw error;
      await fs.copyFile(path.join(__dirname, 'data.example.json'), dataFile, COPYFILE_EXCL)
        .catch(copyError => { if (copyError.code !== 'EEXIST') throw copyError; });
    });
  }
  server.listen(port, address, () => {
    console.log('新媒体运营工作台 ' + origin);
    if (team) for (const id of team.memberIds()) memberWorkspace(id);
    else automation.start();
    startMaterialsRefresh();
    let platformTickRunning = false;
    async function tickPlatforms() {
      if (platformTickRunning) return;
      platformTickRunning = true;
      try {
        const collectors = team ? team.memberIds().map(id => memberWorkspace(id).platforms) : [localPlatformSync];
        for (const collector of collectors) await collector.tick().catch(() => console.error('运营数据后台同步失败'));
      } finally { platformTickRunning = false; }
    }
    setInterval(tickPlatforms, 60_000).unref();
    tickPlatforms();
  });
}
start().catch(error => { console.error(error.message); process.exitCode = 1; });
