'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { createHash, randomBytes } = require('node:crypto');

const authScope = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
const analyticsScope = 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
const api = 'https://www.googleapis.com';
const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const error = (message, uncertain = false) => Object.assign(new Error(message), { status: 400, uncertain });
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const tokenFile = (dir, id) => path.join(dir, 'youtube-' + id + '.json');
const operationsTokenFile = (dir, id) => path.join(dir, 'youtube-ops-' + id + '.json');
const analyticsTokenFile = (dir, id) => path.join(dir, 'youtube-analytics-' + id + '.json');
const webClientFile = () => path.resolve(process.env.WORKBENCH_YOUTUBE_WEB_CLIENT ||
  path.join(__dirname, '.video-private', 'youtube-web-client.json'));
const desktopClientFile = () => path.resolve(process.env.WORKBENCH_YOUTUBE_DESKTOP_CLIENT ||
  path.join(__dirname, '.video-private', 'youtube-desktop-client.json'));
const validClient = client => Boolean(client?.client_id && client?.client_secret);

async function getClient(dir, clientId) {
  const desktop = await read(path.join(dir, 'client_secret.json')).then(config => config.installed, () => null);
  if (validClient(desktop) && (!clientId || desktop.client_id === clientId)) return desktop;
  const localDesktop = await read(desktopClientFile()).then(config => config.installed, () => null);
  if (validClient(localDesktop) && (!clientId || localDesktop.client_id === clientId)) return localDesktop;
  if (clientId) {
    const web = await read(webClientFile()).then(config => config.web, () => null);
    if (validClient(web) && web.client_id === clientId) return web;
  }
  throw error('找不到与此授权对应的 Google OAuth 客户端');
}

async function youtubeReady(dir, id) {
  try {
    const token = await read(tokenFile(dir, id));
    return Boolean(token.refresh_token && token.client_id && /^UC[\w-]{22}$/.test(token.channelId) && await getClient(dir, token.client_id));
  } catch { return false; }
}

async function tokenRequest(fields) {
  const response = await networkFetch(fields.grant_type === 'refresh_token' ? 'Google OAuth 令牌刷新' : 'Google OAuth 授权',
    fields.grant_type === 'refresh_token' ? 3 : 1, () => fetch(tokenEndpoint, { method: 'POST', redirect: 'error',
      body: new URLSearchParams(fields), signal: AbortSignal.timeout(30000) }));
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const invalid = response.status === 401 || ['invalid_grant', 'invalid_client', 'unauthorized_client'].includes(problem.error);
    throw Object.assign(error(invalid ? 'Google OAuth 授权已失效，请重新授权' :
      'Google 授权服务暂时无法刷新（HTTP ' + response.status + '）'), { authorizationRequired: invalid });
  }
  return response.json();
}

async function networkFetch(stage, attempts, call) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try { return await call(); }
    catch (problem) {
      if (attempt === attempts) throw Object.assign(error(stage + '连接中断（已尝试 ' + attempts + ' 次）'), { cause: problem });
      await new Promise(resolve => setTimeout(resolve, 300 * attempt));
    }
  }
}

async function channelFor(accessToken, profile = false) {
  const parts = profile ? 'id,snippet,statistics' : 'id,snippet';
  const response = await networkFetch('YouTube 频道校验', 3, () =>
    fetch(api + '/youtube/v3/channels?part=' + parts + '&mine=true&maxResults=50', {
      headers: { Authorization: 'Bearer ' + accessToken }, redirect: 'error', signal: AbortSignal.timeout(30000)
    }));
  if (!response.ok) throw error('无法验证 YouTube 频道。请启用 YouTube Data API 并检查授权范围。');
  const payload = await response.json();
  if (payload.items?.length !== 1 || payload.nextPageToken) throw error('OAuth 未对应唯一频道，请重新选择目标频道');
  return payload.items[0];
}

async function uploadCredentials(privateDir, accountId) {
  if (!await youtubeReady(privateDir, accountId)) throw Object.assign(error('该账号没有有效的本机授权'), { authorizationRequired: true });
  const token = await read(tokenFile(privateDir, accountId));
  const client = await getClient(privateDir, token.client_id);
  const auth = await tokenRequest({ client_id: client.client_id, client_secret: client.client_secret, refresh_token: token.refresh_token, grant_type: 'refresh_token' });
  const channel = await channelFor(auth.access_token);
  if (channel.id !== token.channelId) throw Object.assign(error('实际授权频道与绑定频道不符'), { authorizationRequired: true });
  return { channelId: channel.id, bearer: { Authorization: 'Bearer ' + auth.access_token } };
}

const nativeScheduleLead = 25 * 60000;
function checkNativePublishTime(publishAt, now = Date.now()) {
  if (!Number.isFinite(Date.parse(publishAt)) || Date.parse(publishAt) - now < nativeScheduleLead) {
    throw error('距离原生公开排期不足 25 分钟，未发送上传。请选较晚的时间。');
  }
}

function youtubeUploadStatus(status, requestedPrivacy, requestedAt) {
  if (['failed','rejected','deleted'].includes(status.uploadStatus)) return 'failed';
  if (status.privacyStatus === 'public' && status.uploadStatus === 'processed' && requestedPrivacy === 'public') return 'public';
  if (requestedAt) {
    return status.privacyStatus === 'private' && Date.parse(status.publishAt) === Date.parse(requestedAt) ? 'scheduled' : 'needs_check';
  }
  if (status.privacyStatus !== requestedPrivacy) return 'needs_check';
  if (status.uploadStatus !== 'processed') return 'processing';
  return status.privacyStatus;
}

async function uploadYoutube({ privateDir, accountId, file, row, privacy, nativePublishAt }) {
  const [{ channelId, bearer }, info] = await Promise.all([uploadCredentials(privateDir, accountId), fs.stat(file)]);
  if (nativePublishAt) checkNativePublishTime(nativePublishAt);
  const metadata = {
    snippet: { title: Array.from(row.publishTitle || row.title).slice(0, 100).join(''), description: String(row.description || '').slice(0, 4800), categoryId: '22' },
    status: { privacyStatus: nativePublishAt ? 'private' : privacy,
      ...(nativePublishAt ? { publishAt: nativePublishAt } : {}),
      selfDeclaredMadeForKids: row.madeForKids === true, containsSyntheticMedia: row.containsSyntheticMedia === true }
  };
  const tags = (row.tags || []).map(tag => tag.trim()).filter(Boolean).slice(0, 8).map(tag => tag.slice(0, 45));
  if (tags.length) metadata.snippet.tags = tags;
  const initial = await fetch(api + '/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { ...bearer, 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(info.size) },
    body: JSON.stringify(metadata)
  });
  if (!initial.ok) throw Object.assign(error('YouTube 拒绝开始上传（HTTP ' + initial.status + '）'),
    { authorizationRequired: initial.status === 401 });
  const session = new URL(initial.headers.get('location'));
  if (session.protocol !== 'https:' || !['www.googleapis.com','youtube.googleapis.com'].includes(session.hostname) || session.port || session.username || session.password) throw error('YouTube 返回了无效的上传地址');
  let response;
  try {
    response = await fetch(session, {
      method: 'PUT', redirect: 'manual', duplex: 'half', signal: AbortSignal.timeout(20 * 60000),
      headers: { ...bearer, 'Content-Type': 'video/mp4', 'Content-Length': String(info.size), 'Content-Range': `bytes 0-${info.size - 1}/${info.size}` },
      body: createReadStream(file)
    });
  } catch { throw error('上传连接中断，结果不确定，请到 YouTube Studio 核实，避免重复发布。', true); }
  if (!response.ok) {
    if (response.status === 308 || response.status >= 500 || response.status === 408) throw error('上传未收到最终结果，请先到 YouTube Studio 核实。', true);
    throw error('YouTube 拒绝了上传（HTTP ' + response.status + '）');
  }
  const result = await response.json().catch(() => null);
  if (!result?.id || !result.status?.privacyStatus) throw error('YouTube 未返回完整视频结果，请先在 Studio 核实。', true);
  return { id: result.id, channelId, privacy: result.status.privacyStatus, uploadedAt: new Date().toISOString(),
    requestedPrivacy: privacy, requestedAt: nativePublishAt || null, publishAt: result.status.publishAt || null,
    state: youtubeUploadStatus(result.status, privacy, nativePublishAt), checkedAt: new Date().toISOString() };
}

async function readYoutubeUpload(privateDir, accountId, previous) {
  const { channelId, bearer } = await uploadCredentials(privateDir, accountId);
  if (channelId !== previous.channelId || !/^[\w-]{11}$/.test(previous.id)) throw error('视频回执与当前授权频道不一致');
  const response = await fetch(api + '/youtube/v3/videos?' + new URLSearchParams({ id: previous.id, part: 'status,snippet' }), {
    headers: bearer, redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw error('读取 YouTube 回执失败（HTTP ' + response.status + '）');
  const result = (await response.json()).items?.[0];
  if (result?.snippet?.channelId !== channelId || !result?.status?.privacyStatus) throw error('YouTube 未返回该视频的可见性');
  return { ...previous, privacy: result.status.privacyStatus, publishAt: result.status.publishAt || null,
    state: youtubeUploadStatus(result.status, previous.requestedPrivacy || previous.privacy, previous.requestedAt),
    checkedAt: new Date().toISOString() };
}
async function authorize(dir, id, expectedChannel, operationsOnly = false) {
  const client = await getClient(dir);
  const verifier = randomBytes(42).toString('base64url');
  const state = randomBytes(24).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  let server, redirectUri;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { server?.close(); reject(error('授权等待超时')); }, 5 * 60000);
    let handling = false;
    server = http.createServer(async (req, res) => {
      const url = new URL(req.url, redirectUri);
      if (url.pathname !== '/' || url.searchParams.get('state') !== state || handling) {
        res.writeHead(404).end();
        return;
      }
      handling = true;
      try {
        const code = url.searchParams.get('code');
        if (!code) throw error('没有收到授权代码');
        const tokens = await tokenRequest({ client_id: client.client_id, client_secret: client.client_secret, code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' });
        if (!tokens.refresh_token) throw error('Google 未返回离线授权，请重新授权');
        const channel = await channelFor(tokens.access_token);
        if (channel.id !== expectedChannel) throw error('授权选中的频道与预期频道不一致');
        await fs.mkdir(dir, { recursive: true });
        const target = (operationsOnly ? operationsTokenFile : tokenFile)(dir, id);
        const temp = target + '.' + state + '.tmp';
        try {
          await fs.writeFile(temp, JSON.stringify({ refresh_token: tokens.refresh_token, channelId: channel.id, client_id: client.client_id }), { mode: 0o600, flag: 'wx' });
          await fs.rename(temp, target);
        } finally { await fs.rm(temp, { force: true }); }
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('已绑定目标频道。可以关闭本页。');
        resolve();
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('授权未完成。请查看本地命令输出。');
        reject(err);
      } finally {
        clearTimeout(timer);
        server.close();
      }
    });
    server.on('error', err => { clearTimeout(timer); reject(err); });
    server.listen(0, '127.0.0.1', () => {
      redirectUri = 'http://127.0.0.1:' + server.address().port + '/';
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: client.client_id, redirect_uri: redirectUri, response_type: 'code',
        scope: operationsOnly ? 'https://www.googleapis.com/auth/youtube.readonly' : authScope,
        state, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent'
      }).toString();
      console.log('在浏览器打开并选择目标频道：\n' + url.href);
    });
  });
}

if (require.main === module) {
  const [, , action, id, channel] = process.argv;
  if (!['authorize','authorize-operations'].includes(action) || !/^\d+$/.test(id || '') || !/^UC[\w-]{22}$/.test(channel || '')) {
    console.error('用法：node youtube.js authorize-operations 工作台账号ID YouTube频道ID');
    process.exitCode = 1;
  } else {
    const dir = path.resolve(process.env.WORKBENCH_YOUTUBE_DIR || path.join(__dirname, '.video-private'));
    authorize(dir, Number(id), channel, action === 'authorize-operations').catch(err => { console.error(err.status ? err.message : '授权失败，请检查凭据文件和网络'); process.exitCode = 1; });
  }
}

async function readYoutubeOperations(privateDir, accountId, expectedChannel) {
  let client, token;
  try {
    token = await read(operationsTokenFile(privateDir, accountId))
      .catch(problem => { if (problem.code !== 'ENOENT') throw problem; return read(tokenFile(privateDir, accountId)); });
    if (!token.client_id) throw error('YouTube 授权缺少客户端身份');
    client = await getClient(privateDir, token.client_id);
  } catch { throw Object.assign(error('此工作台账号尚无有效的 YouTube 只读授权'), { authorizationRequired: true }); }
  if (!token.refresh_token || token.client_id !== client.client_id) throw Object.assign(error('YouTube 授权凭据不匹配，请重新授权'), { authorizationRequired: true });
  if (token.channelId !== expectedChannel) throw Object.assign(error('授权频道与账号链接不一致'), { authorizationRequired: true });
  const auth = await tokenRequest({ client_id: client.client_id, client_secret: client.client_secret,
    refresh_token: token.refresh_token, grant_type: 'refresh_token' });
  const headers = { Authorization: 'Bearer ' + auth.access_token };
  async function get(resource, fields) {
    const response = await fetch(api + '/youtube/v3/' + resource + '?' + new URLSearchParams(fields), {
      headers, redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw Object.assign(error('YouTube Data API 返回 HTTP ' + response.status + '，请核对只读权限及配额'),
      { authorizationRequired: response.status === 401 });
    return response.json();
  }
  const { items } = await get('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' });
  if (items?.length !== 1 || items[0].id !== expectedChannel) throw error('Google 返回的频道与目标账号不一致');
  const channel = items[0];
  const statistics = channel.statistics || {};
  const thumbnail = channel.snippet?.thumbnails?.default?.url;
  const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw error('YouTube 未提供该频道的上传列表');
  const playlist = await get('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50' });
  const ids = (playlist.items || []).map(row => row.contentDetails?.videoId).filter(id => /^[\w-]{11}$/.test(id));
  const videos = ids.length ? await get('videos', { part: 'snippet,statistics', id: ids.join(',') }) : { items: [] };
  const count = value => /^\d+$/.test(value || '') && Number.isSafeInteger(Number(value)) ? Number(value) : null;
  return {
    name: channel.snippet?.title,
    avatar: /^https:\/\/yt3\.(?:googleusercontent\.com|ggpht\.com)\//.test(thumbnail || '') ? thumbnail : null,
    followers: statistics.hiddenSubscriberCount ? null : count(statistics.subscriberCount),
    videoCount: count(statistics.videoCount),
    channelViews: count(statistics.viewCount),
    complete: !playlist.nextPageToken && ids.length === (playlist.items || []).length && (videos.items || []).length === ids.length,
    videos: (videos.items || []).filter(row => row.snippet?.channelId === expectedChannel).map(row => ({
      id: row.id, title: row.snippet.title, description: row.snippet.description || '', publishedAt: row.snippet.publishedAt,
      url: 'https://www.youtube.com/watch?v=' + row.id,
      views: count(row.statistics?.viewCount), likes: count(row.statistics?.likeCount), comments: count(row.statistics?.commentCount)
    }))
  };
}

const channelIdFormat = /^UC[\w-]{22}$/;
const connectionCallback = '/api/youtube/connect/callback';
const connectionError = (status, message) => Object.assign(new Error(message), { status });

function createYoutubeConnections(origin) {
  const redirectUri = origin + connectionCallback;
  const pending = new Map();
  const confirmations = new Map();
  const writes = new Map();
  const lifetime = 30 * 60_000;

  async function clientForOrigin() {
    const web = await read(webClientFile()).then(config => config.web, () => null);
    if (validClient(web) && web.redirect_uris?.includes(redirectUri)) return web;
    if (/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
      const desktop = await read(desktopClientFile()).then(config => config.installed, () => null);
      if (validClient(desktop)) return desktop;
    }
    if (validClient(web)) throw connectionError(503, '部署端未登记当前网址的 Google OAuth 回调地址：' + redirectUri);
    throw connectionError(503, '本机尚未配置 YouTube 桌面 OAuth 客户端；团队服务尚未配置网页 OAuth 客户端');
  }

  async function status(dir, id) {
    const token = id && await read(tokenFile(dir, id)).catch(problem => {
      if (problem.code !== 'ENOENT') throw problem;
      return null;
    });
    let browserAvailable = true;
    let reason = '';
    try { await clientForOrigin(); } catch (problem) { browserAvailable = false; reason = problem.message; }
    const connected = Boolean(token && await youtubeReady(dir, id));
    const analytics = id && await read(analyticsTokenFile(dir, id)).catch(() => null);
    return { connected, analyticsConnected: Boolean(analytics?.refresh_token && analytics.channelId === token?.channelId &&
      analytics.scopes?.includes('https://www.googleapis.com/auth/yt-analytics.readonly')), browserAvailable, reason,
      channelId: channelIdFormat.test(token?.channelId || '') ? token.channelId : null,
      channelName: connected && typeof token.channelName === 'string' ? token.channelName : null };
  }

  async function start({ memberId, account, dir, expectedChannel, analytics = false }) {
    const client = await clientForOrigin();
    const accountId = account?.id;
    const existing = await status(dir, accountId);
    const expected = String(expectedChannel || existing.channelId || '').trim();
    if (expected && !channelIdFormat.test(expected)) throw connectionError(400, 'YouTube 频道 ID 必须以 UC 开头');
    if (existing.channelId && expected !== existing.channelId) throw connectionError(409, '本条运营账号已绑定其他频道，请为新频道新增一条运营账号');
    const now = Date.now();
    for (const bucket of [pending, confirmations]) {
      for (const [key, record] of bucket) {
        if (record.expires <= now || (record.memberId === memberId && record.accountId === accountId)) bucket.delete(key);
      }
    }
    if (pending.size >= 500 || [...pending.values()].filter(record => record.memberId === memberId).length >= 10) {
      throw connectionError(429, '暂存授权过多，请完成已有授权后再试');
    }
    const verifier = randomBytes(42).toString('base64url');
    const state = randomBytes(24).toString('base64url');
    if (analytics && (!accountId || !existing.connected || !existing.channelId)) throw connectionError(409, '请先连接对应的 YouTube 频道');
    pending.set(state, { memberId, accountId, expected, verifier, analytics, clientId: client.client_id, expires: now + lifetime });
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({ client_id: client.client_id, redirect_uri: redirectUri, response_type: 'code',
      scope: analytics ? analyticsScope : authScope, state, access_type: 'offline', prompt: 'select_account consent',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
    return { url: url.href };
  }

  async function finish({ memberId, dir, params, getAccount, save }) {
    const state = params.get('state');
    const draft = pending.get(state);
    if (!draft || draft.memberId !== memberId || draft.expires <= Date.now()) {
      throw connectionError(400, '连接请求已失效，请回到发起授权的 ORIN 账号重试');
    }
    pending.delete(state);
    const code = params.get('code');
    if (params.get('error') || !code) return { accountId: draft.accountId, result: 'cancelled' };
    const client = await getClient(dir, draft.clientId);
    const tokens = await tokenRequest({ client_id: client.client_id, client_secret: client.client_secret,
      code, code_verifier: draft.verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' });
    const scopes = new Set(String(tokens.scope || '').split(/\s+/));
    const requiredScopes = draft.analytics ? analyticsScope : authScope;
    if (!tokens.access_token || !tokens.refresh_token || !requiredScopes.split(' ').every(scope => scopes.has(scope))) {
      throw connectionError(400, 'Google 未授予所需的可续期 YouTube 权限');
    }
    const channel = await channelFor(tokens.access_token, true);
    if (!channelIdFormat.test(channel.id) || (draft.expected && draft.expected !== channel.id)) {
      throw connectionError(409, '所选 Google 频道与当前 ORIN 账号不匹配');
    }
    if (draft.analytics) {
      const account = await getAccount(draft.accountId);
      if (account.declaredChannel !== channel.id) throw connectionError(409, 'Analytics 授权频道与账号绑定不一致');
      const target = analyticsTokenFile(dir, draft.accountId);
      const temporary = target + '.' + randomBytes(12).toString('hex') + '.tmp';
      await fs.mkdir(dir, { recursive: true, mode: 0o700 });
      try {
        await fs.writeFile(temporary, JSON.stringify({ refresh_token: tokens.refresh_token, client_id: client.client_id,
          channelId: channel.id, scopes: [...scopes] }), { flag: 'wx', mode: 0o600 });
        await fs.rename(temporary, target);
      } finally { await fs.rm(temporary, { force: true }); }
      return { accountId: draft.accountId, result: 'analytics-connected' };
    }
    const thumbnail = channel.snippet?.thumbnails?.default?.url;
    const subscribers = channel.statistics?.subscriberCount;
    const handle = channel.snippet?.customUrl;
    const profile = { id: channel.id, name: String(channel.snippet?.title || channel.id).slice(0, 150),
      handle: typeof handle === 'string' && /^@[^/?#]+$/.test(handle) ? handle : null,
      avatar: /^https:\/\/yt3\.(?:googleusercontent\.com|ggpht\.com)\//.test(thumbnail || '') ? thumbnail : null,
      followers: !channel.statistics?.hiddenSubscriberCount && /^\d+$/.test(subscribers ?? '') &&
        Number.isSafeInteger(Number(subscribers)) ? Number(subscribers) : null };
    const entry = { memberId, accountId: draft.accountId, profile, expires: Date.now() + lifetime,
      credential: { refresh_token: tokens.refresh_token, client_id: client.client_id, channelId: profile.id, channelName: profile.name } };
    const confirmation = randomBytes(24).toString('base64url');
    confirmations.set(confirmation, entry);
    return { accountId: draft.accountId, result: 'confirm', confirmation };
  }

  async function serialize(memberId, job) {
    const commit = (writes.get(memberId) || Promise.resolve()).catch(() => {}).then(job);
    writes.set(memberId, commit);
    try { return await commit; } finally { if (writes.get(memberId) === commit) writes.delete(memberId); }
  }

  async function savedChannels(dir) {
    const names = await fs.readdir(dir).catch(problem => {
      if (problem.code !== 'ENOENT') throw problem;
      return [];
    });
    const rows = names.filter(name => /^youtube-\d+\.json$/.test(name));
    return Promise.all(rows.map(async name => ({
      id: Number(name.slice(8, -5)), channelId: (await read(path.join(dir, name))).channelId
    })));
  }

  async function storeToken(dir, account, { profile, credential }) {
      if (account.declaredChannel && account.declaredChannel !== profile.id) {
        throw connectionError(409, '账号主页已改为其他频道，请重新发起连接');
      }
      await fs.mkdir(dir, { recursive: true, mode: 0o700 });
      const records = await savedChannels(dir);
      const existing = records.find(row => row.id === account.id);
      if (existing && existing.channelId !== profile.id) throw connectionError(409, '此账号已绑定其他频道');
      if (records.some(row => row.id !== account.id && row.channelId === profile.id)) {
        throw connectionError(409, '这个频道已绑定到你工作区内的另一条账号');
      }
      const target = tokenFile(dir, account.id);
      const temporary = target + '.' + randomBytes(12).toString('hex') + '.tmp';
      try {
        await fs.writeFile(temporary, JSON.stringify(credential), { flag: 'wx', mode: 0o600 });
        await fs.rename(temporary, target);
      } finally { await fs.rm(temporary, { force: true }); }
      return existing ? null : () => fs.rm(target, { force: true });
  }

  async function confirm({ memberId, dir, key, action, save }) {
    return serialize(memberId, async () => {
      const entry = confirmations.get(key);
      if (!entry || entry.expires <= Date.now() || entry.memberId !== memberId) {
        throw connectionError(404, '待确认的频道已失效，请重新连接 YouTube');
      }
      if (action === 'preview') return entry.profile;
      if (action === 'cancel') { confirmations.delete(key); return { cancelled: true }; }
      if (action !== 'save') throw connectionError(400, '未知频道确认操作');
      const bound = (await savedChannels(dir)).find(row => row.channelId === entry.profile.id);
      const id = await saveConnection(dir, entry, entry.accountId || bound?.id, save);
      confirmations.delete(key);
      return { id };
    });
  }

  async function saveConnection(dir, entry, id, save) {
    let undo;
    try {
      return await save(entry.profile, id, async account => { undo = await storeToken(dir, account, entry); });
    } catch (problem) {
      if (undo) await undo();
      throw problem;
    }
  }

  async function disconnect({ dir, account }) {
    const target = tokenFile(dir, account.id);
    const token = await read(target).catch(() => null);
    let revoked = false;
    if (token?.refresh_token) {
      try {
        const response = await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: token.refresh_token }), signal: AbortSignal.timeout(30000) });
        revoked = response.ok;
      } catch { revoked = false; }
    }
    await fs.rm(target, { force: true });
    await fs.rm(analyticsTokenFile(dir, account.id), { force: true });
    return { accountId: account.id, result: 'disconnected', revoked };
  }

  return { status, start, finish, confirm, disconnect };
}

async function analyticsCredentials(dir, id, expectedChannel) {
  let token;
  try { token = await read(analyticsTokenFile(dir, id)); }
  catch { throw Object.assign(error('Analytics 尚未授权'), { authorizationRequired: true }); }
  if (token.channelId !== expectedChannel || !token.scopes?.includes('https://www.googleapis.com/auth/yt-analytics.readonly'))
    throw Object.assign(error('Analytics 授权与当前频道不匹配'), { authorizationRequired: true });
  const client = await getClient(dir, token.client_id);
  const auth = await tokenRequest({ client_id: client.client_id, client_secret: client.client_secret,
    refresh_token: token.refresh_token, grant_type: 'refresh_token' });
  const channel = await channelFor(auth.access_token);
  if (channel.id !== expectedChannel) throw Object.assign(error('Analytics 授权频道已变化'), { authorizationRequired: true });
  return auth.access_token;
}

module.exports = { youtubeReady, uploadYoutube, readYoutubeOperations, readYoutubeUpload, checkNativePublishTime, youtubeUploadStatus,
  createYoutubeConnections, connectionCallback, analyticsCredentials };
