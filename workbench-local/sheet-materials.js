'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { randomBytes, createHash, randomUUID } = require('node:crypto');

if (require.main === module) {
  try { process.loadEnvFile(path.join(__dirname, '.env')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

const scope = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const sheetId = process.env.ORIN_SHARED_SHEET_ID || '';
const tabId = Number(process.env.ORIN_SHARED_SHEET_TAB_ID || 0);
const tabName = process.env.ORIN_SHARED_SHEET_TAB_NAME || '工作表1';
const sheetUrl = 'https://docs.google.com/spreadsheets/d/' + sheetId + '/edit?gid=' + tabId;
const columns = ['日期', '类别', '平台', '中文标题', '英文原标题', '频道', '播放量', '链接', '发布时间'];
const privateDir = path.join(__dirname, '.video-private');
const clientPath = path.join(privateDir, 'sheets_client_secret.json');
const tokenPath = path.join(privateDir, 'sheets-materials.json');
const snapshotPath = path.join(privateDir, 'sheets-snapshot.json');
const fail = (status, message) => Object.assign(new Error(message), { status });
const chinaDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const intervalMs = 5 * 60_000;
const retryMs = 60_000;

async function readConfig(file) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch { throw fail(503, '请先完成本机 Google 表格只读授权。'); }
}

async function getClient() {
  const { installed: client } = await readConfig(clientPath);
  if (!client?.client_id || !client?.client_secret) throw fail(503, '请配置 Google 桌面应用 OAuth 凭据。');
  return { client_id: client.client_id, client_secret: client.client_secret };
}

async function requestGoogle(url, options) {
  try {
    return await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(12_000) });
  } catch { throw fail(502, '本机暂时无法连接 Google，请检查网络后重试。'); }
}

async function exchange(params) {
  const res = await requestGoogle('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams(params) });
  if (res.status === 429 || res.status >= 500) throw fail(502, 'Google 授权服务暂时不可用，请稍后重试。');
  if (!res.ok) throw fail(503, 'Google 表格授权失效，请重新授权。');
  return res.json();
}

function readMaterials(values, now = new Date()) {
  if (!columns.every((name, i) => String(values?.[0]?.[i] ?? '').trim() === name)) {
    throw fail(502, '「爆款结果」的表头已变化，请核对列名。');
  }
  const today = chinaDay.format(now);
  const history = values.slice(1).flatMap(row => {
    const [date, category, platform, title, originalTitle, channel, views, rawUrl, publishedAt] = columns.map((_, i) => String(row?.[i] ?? '').trim());
    const day = date.replace(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/, (_, y, m, d) => [y, m.padStart(2, '0'), d.padStart(2, '0')].join('-'));
    if (!(title || originalTitle)) return [];
    let url = '';
    try {
      const candidate = new URL(rawUrl);
      if (['https:', 'http:'].includes(candidate.protocol) && !candidate.username && !candidate.password) url = candidate.href;
    } catch { /* Some rows have no source link. */ }
    return [{ date: day, category, platform, title: title || originalTitle, originalTitle, channel, views, url, publishedAt }];
  });
  const dateKey = row => /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? row.date : '';
  return { today, items: history.filter(row => row.date === today),
    history: history.slice().reverse().sort((a, b) => dateKey(b).localeCompare(dateKey(a))),
    checkedAt: now.toISOString(), sheetUrl };
}

async function fetchMaterials(accessToken) {
  const params = new URLSearchParams({
    ranges: "'" + tabName + "'!A:I",
    fields: 'sheets(properties(sheetId),data(rowData(values(formattedValue,hyperlink))))'
  });
  const res = await requestGoogle('https://sheets.googleapis.com/v4/spreadsheets/' + sheetId + '?' + params, {
    headers: { Authorization: 'Bearer ' + accessToken }
  });
  if ([401, 403].includes(res.status)) throw fail(503, 'Google 拒绝读取。请检查 Sheets API 已启用，且授权账号能打开原表。');
  if (!res.ok) throw fail(502, 'Google 读取失败（HTTP ' + res.status + '）。');
  const result = await res.json();
  const tab = result.sheets?.find(sheet => sheet.properties?.sheetId === tabId);
  if (!tab) throw fail(502, 'Google 返回的标签页与指定的「爆款结果」不匹配。');
  const values = tab.data?.[0]?.rowData?.map(row => row.values?.map((cell, column) =>
    column === 7 ? cell.hyperlink || cell.formattedValue : cell.formattedValue
  ));
  return readMaterials(values);
}

let inFlight;
let snapshot;
let tokenCache;
let failure;

async function readSnapshot() {
  try {
    const stored = JSON.parse(await fs.readFile(snapshotPath, 'utf8'));
    if (stored.sheetUrl === sheetUrl && Array.isArray(stored.history) && Number.isFinite(Date.parse(stored.checkedAt))) {
      return stored;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('无法读取上次 Google 表格快照。');
  }
}

async function saveSnapshot(value) {
  const temporary = snapshotPath + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temporary, JSON.stringify({
      history: value.history, checkedAt: value.checkedAt, sheetUrl: value.sheetUrl, refreshMode: value.refreshMode
    }), { flag: 'wx', mode: 0o600 });
    await fs.rename(temporary, snapshotPath);
  } catch {
    console.error('无法保存 Google 表格快照，本次结果仍可使用。');
  } finally {
    await fs.rm(temporary, { force: true }).catch(() => {});
  }
}

function cachedMaterials(error) {
  if (!snapshot || error.status !== 502) return null;
  const today = chinaDay.format(new Date());
  const items = snapshot.today === today ? snapshot.items : snapshot.history.filter(row => row.date === today);
  return { ...snapshot, today, items, warning: error.message };
}

async function refreshMaterials(force, refreshMode = 'request') {
  if (!sheetId) return { history: [], items: [], today: chinaDay.format(new Date()), todayCount: 0 };
  if (inFlight) return inFlight;
  if (!force && failure && Date.now() - failure.at < retryMs) {
    const cached = cachedMaterials(failure.error);
    if (cached) return cached;
    throw failure.error;
  }
  if (!force && !failure && snapshot && snapshot.today === chinaDay.format(new Date()) && Date.now() - Date.parse(snapshot.checkedAt) < intervalMs) return snapshot;
  inFlight = (async () => {
    const [client, local] = await Promise.all([getClient(), readConfig(tokenPath)]);
    if (!local.refresh_token || local.client_id !== client.client_id) throw fail(503, '本机 Google 表格需要重新只读授权。');
    if (tokenCache?.refreshToken !== local.refresh_token || tokenCache.expires <= Date.now()) {
      const token = await exchange({ ...client, refresh_token: local.refresh_token, grant_type: 'refresh_token' });
      tokenCache = { refreshToken: local.refresh_token, accessToken: token.access_token, expires: Date.now() + (Number(token.expires_in) - 30) * 1000 };
    }
    snapshot = { ...await fetchMaterials(tokenCache.accessToken), refreshMode };
    await saveSnapshot(snapshot);
    return snapshot;
  })();
  inFlight = inFlight.then(data => {
    failure = undefined;
    return data;
  }, async error => {
    if (!snapshot && error.status === 502) snapshot = await readSnapshot();
    failure = { at: Date.now(), error };
    const cached = cachedMaterials(error);
    if (cached) return cached;
    throw error;
  }).finally(() => { inFlight = undefined; });
  return inFlight;
}

function startMaterialsRefresh() {
  if (!sheetId) return;
  const refresh = () => refreshMaterials(true, 'background').catch(error => {
    console.error('Google 表格后台读取失败：', error.status ? error.message : '内部错误');
  });
  refresh();
  setInterval(refresh, intervalMs).unref();
}

async function authorize() {
  if (!sheetId) throw fail(400, '请先在 .env 配置团队表格 ID。');
  const client = await getClient();
  const verifier = randomBytes(48).toString('base64url');
  const state = randomBytes(24).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  let redirectUri;
  let processing = false;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, redirectUri);
    if (url.pathname !== '/' || url.searchParams.get('state') !== state || processing) return res.writeHead(404).end();
    processing = true;
    let status = 200;
    let message;
    try {
      const code = url.searchParams.get('code');
      if (!code) throw fail(400, 'Google 表格只读授权未获批准。');
      const token = await exchange({ ...client, code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' });
      if (!token.refresh_token || !token.scope?.split(' ').includes(scope)) throw fail(400, 'Google 未返回可续期的表格只读授权。');
      await fetchMaterials(token.access_token);
      const temporary = tokenPath + '.' + state + '.tmp';
      try {
        await fs.writeFile(temporary, JSON.stringify({ client_id: client.client_id, refresh_token: token.refresh_token }), { flag: 'wx', mode: 0o600 });
        await fs.rename(temporary, tokenPath);
      } finally { await fs.rm(temporary, { force: true }); }
      message = '已验证 Google 表格只读访问。请返回新版视频自动化。';
    } catch (error) {
      status = error.status || 500;
      message = error.status ? error.message : '无法保存本机授权。';
      process.exitCode = 1;
    }
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(message);
    clearTimeout(timer);
    server.close();
  });
  const timer = setTimeout(() => { server.close(); console.error('Google 授权等待超时。'); process.exitCode = 1; }, 15 * 60_000);
  server.once('error', () => { clearTimeout(timer); console.error('本机授权端口启动失败。'); process.exitCode = 1; });
  server.listen(0, '127.0.0.1', () => {
    redirectUri = 'http://127.0.0.1:' + server.address().port + '/';
    const params = new URLSearchParams({
      client_id: client.client_id, redirect_uri: redirectUri, response_type: 'code', scope,
      access_type: 'offline', prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256'
    });
    console.log('请打开 Google 授权链接：\nhttps://accounts.google.com/o/oauth2/v2/auth?' + params);
  });
}

if (require.main === module) authorize().catch(error => {
  console.error(error.status ? error.message : 'Google 授权启动失败。');
  process.exitCode = 1;
});

module.exports = { readMaterials, refreshMaterials, startMaterialsRefresh };
