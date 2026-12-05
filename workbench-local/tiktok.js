'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomBytes } = require('node:crypto');

const callbackPath = '/api/tiktok/callback';
const api = 'https://open.tiktokapis.com';
const authorize = 'https://www.tiktok.com/v2/auth/authorize/';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const scopes = ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list'];
const tokenPath = (dir, id) => path.join(dir, `tiktok-${id}.json`);
const pendingPath = (dir, state) => path.join(dir, `tiktok-pending-${createHash('sha256').update(state).digest('hex')}.json`);
const readJson = file => fs.readFile(file, 'utf8').then(JSON.parse);

async function atomicJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
  try {
    await fs.writeFile(temp, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, { force: true }); }
}

function createTikTokConnections(origin, options = {}) {
  const request = options.fetch || fetch;
  const clock = options.now || Date.now;
  const env = options.env || process.env;
  const clientKey = env.WORKBENCH_TIKTOK_CLIENT_KEY || '';
  const clientSecret = env.WORKBENCH_TIKTOK_CLIENT_SECRET || '';
  const redirectUri = origin + callbackPath;
  const local = new URL(origin).hostname === '127.0.0.1' || new URL(origin).hostname === 'localhost';
  const configured = Boolean(clientKey && clientSecret && (origin.startsWith('https://') || local));

  async function call(url, init = {}) {
    let response;
    try { response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(20000), ...init }); }
    catch { throw fail('TikTok 接口暂时无法连接，请稍后重试', 502); }
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || (payload.error && payload.error.code && payload.error.code !== 'ok') ||
        (payload.error && typeof payload.error === 'string')) {
      const code = typeof payload?.error === 'string' ? payload.error : payload?.error?.code;
      const auth = response.status === 401 || ['invalid_grant', 'access_token_invalid', 'scope_not_authorized'].includes(code);
      const problem = fail(auth ? 'TikTok 授权已失效或权限不足，请重新连接' : `TikTok 接口返回错误（HTTP ${response.status}）`, auth ? 401 : 502);
      problem.authorizationRequired = auth;
      throw problem;
    }
    return payload;
  }

  async function tokenRequest(fields) {
    return call(api + '/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, ...fields }) });
  }

  function tokenRecord(payload) {
    if (!payload.access_token || !payload.refresh_token || !payload.open_id || !Number.isFinite(Number(payload.expires_in)))
      throw fail('TikTok 未返回完整授权令牌', 502);
    const now = clock();
    return { access_token: payload.access_token, refresh_token: payload.refresh_token, open_id: payload.open_id,
      scope: payload.scope || '', expiresAt: now + Number(payload.expires_in) * 1000,
      refreshExpiresAt: now + Number(payload.refresh_expires_in || 0) * 1000 };
  }

  async function bearer(dir, id) {
    const file = tokenPath(dir, id);
    const saved = await readJson(file).catch(error => {
      if (error.code === 'ENOENT') throw fail('此账号尚未连接 TikTok', 409);
      throw error;
    });
    if (saved.refreshExpiresAt <= clock()) throw Object.assign(fail('TikTok 授权已过期，请重新连接', 401), { authorizationRequired: true });
    if (saved.expiresAt > clock() + 5 * 60000) return saved;
    const updated = tokenRecord(await tokenRequest({ grant_type: 'refresh_token', refresh_token: saved.refresh_token }));
    if (updated.open_id !== saved.open_id) throw fail('TikTok 刷新后账号身份发生变化，请重新连接', 409);
    await atomicJson(file, updated);
    return updated;
  }

  async function profile(accessToken, granted) {
    const fields = ['open_id', 'display_name', 'avatar_url'];
    if (granted.includes('user.info.profile')) fields.push('username');
    if (granted.includes('user.info.stats')) fields.push('follower_count', 'video_count');
    const payload = await call(api + '/v2/user/info/?fields=' + fields.join(','), {
      headers: { Authorization: 'Bearer ' + accessToken }
    });
    if (!payload.data?.user?.open_id) throw fail('TikTok 没有返回可核对的账号身份', 502);
    return payload.data.user;
  }

  async function status(dir, id) {
    const saved = id == null ? null : await readJson(tokenPath(dir, id)).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    return { browserAvailable: configured, connected: Boolean(saved?.refresh_token && saved.refreshExpiresAt > clock()),
      scopes: saved?.scope?.split(',').filter(Boolean) || [],
      reason: configured ? '' : '尚未配置 TikTok 开发者应用的 Client Key 与 Client Secret。' };
  }

  async function start({ dir, memberId, accountId = null }) {
    if (!configured) throw fail('尚未配置 TikTok 开发者应用，暂时无法发起官方授权', 503);
    const state = randomBytes(32).toString('hex');
    const verifier = local ? randomBytes(48).toString('base64url') : null;
    await atomicJson(pendingPath(dir, state), { memberId, accountId, createdAt: clock(), verifier });
    const url = new URL(authorize);
    for (const [key, value] of Object.entries({ client_key: clientKey, response_type: 'code', scope: scopes.join(','),
      redirect_uri: redirectUri, state })) url.searchParams.set(key, value);
    if (verifier) {
      // TikTok Desktop Login Kit explicitly requires SHA-256 encoded as hex.
      url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('hex'));
      url.searchParams.set('code_challenge_method', 'S256');
    }
    return { url: url.href };
  }

  async function finish({ dir, memberId, params, save }) {
    const state = params.get('state') || '';
    if (!/^[0-9a-f]{64}$/.test(state)) throw fail('TikTok 授权状态无效', 403);
    const file = pendingPath(dir, state);
    const pending = await readJson(file).catch(() => { throw fail('TikTok 授权已过期，请重新连接', 403); });
    if (pending.memberId !== memberId || clock() - pending.createdAt > 10 * 60000) throw fail('TikTok 授权会话已失效', 403);
    await fs.rm(file, { force: true });
    if (params.get('error')) return { result: 'cancelled' };
    const code = params.get('code');
    if (!code) throw fail('TikTok 未返回授权代码', 400);
    const payload = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri,
      ...(pending.verifier ? { code_verifier: pending.verifier } : {}) });
    const token = tokenRecord(payload);
    const granted = token.scope.split(',').filter(Boolean);
    if (!granted.includes('user.info.basic') || !granted.includes('user.info.profile'))
      throw fail('需要授权基础资料和账号主页权限，才能安全绑定 TikTok 账号', 403);
    const user = await profile(token.access_token, granted);
    if (user.open_id !== token.open_id || !/^[\w.]{2,24}$/.test(user.username || ''))
      throw fail('TikTok 未提供可核对的账号主页，无法安全绑定', 409);
    const accountId = await save({ user, token, requestedAccountId: pending.accountId,
      persist: id => atomicJson(tokenPath(dir, id), token) });
    return { result: 'connected', accountId };
  }

  async function collect(dir, id) {
    const token = await bearer(dir, id);
    const granted = token.scope.split(',').filter(Boolean);
    if (!granted.includes('user.info.basic') || !granted.includes('video.list'))
      throw Object.assign(fail('TikTok 视频读取权限未授权，请重新连接', 401), { authorizationRequired: true });
    const user = await profile(token.access_token, granted);
    if (user.open_id !== token.open_id) throw fail('TikTok 账号身份与保存的授权不符', 409);
    const fields = 'id,title,video_description,create_time,share_url,view_count,like_count,comment_count,share_count,duration';
    const listing = await call(api + '/v2/video/list/?fields=' + fields, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ max_count: 20 })
    });
    if (!Array.isArray(listing.data?.videos)) throw fail('TikTok 未返回有效的公开视频列表', 502);
    const number = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
    return { name: user.display_name || user.username || '', username: user.username || '', openId: user.open_id,
      followers: number(user.follower_count), videoCount: number(user.video_count), channelViews: null,
      videos: listing.data.videos.filter(item => item.id && Number.isFinite(item.create_time)).map(item => ({
        id: String(item.id), title: item.title || item.video_description || '未命名视频',
        publishedAt: new Date(item.create_time * 1000).toISOString(),
        url: item.share_url || (user.username ? `https://www.tiktok.com/@${user.username}/video/${item.id}` : ''),
        views: number(item.view_count), likes: number(item.like_count), comments: number(item.comment_count),
        shares: number(item.share_count), duration: number(item.duration)
      })) };
  }

  async function disconnect(dir, id) {
    let platformRevoked = false;
    const saved = await readJson(tokenPath(dir, id)).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (saved?.access_token && configured) {
      try {
        const response = await request(api + '/v2/oauth/revoke/', { method: 'POST', redirect: 'error',
          signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, token: saved.access_token }) });
        const payload = await response.json().catch(() => ({}));
        platformRevoked = response.ok && !payload.error;
      } catch { /* Local credentials still need to be removed if TikTok is unavailable. */ }
    }
    await fs.rm(tokenPath(dir, id), { force: true });
    return { disconnected: true, platformRevoked };
  }

  return { status, start, finish, collect, disconnect, tokenPath };
}

module.exports = { createTikTokConnections, callbackPath };
