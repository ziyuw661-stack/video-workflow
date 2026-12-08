'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, createHash, createPublicKey, verify } = require('node:crypto');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const callbackPath = '/api/youtube/connect/callback';
const clientFile = () => path.resolve(process.env.WORKBENCH_GOOGLE_LOGIN_CLIENT || process.env.WORKBENCH_YOUTUBE_WEB_CLIENT ||
  path.join(__dirname, '.video-private', 'youtube-web-client.json'));

function createGoogleLogin(origin) {
  const redirectUri = origin + callbackPath;
  const pending = new Map();
  let keys = { until: 0, values: [] };
  async function client() {
    let web;
    try { web = (JSON.parse(await fs.readFile(clientFile(), 'utf8'))).web; } catch { /* no configured client */ }
    if (!web?.client_id || !web?.client_secret || !web.redirect_uris?.includes(redirectUri)) {
      throw fail('Google 登录尚未配置当前网址的 OAuth 客户端', 503);
    }
    return web;
  }
  async function status() {
    try { await client(); return { available: true }; }
    catch (error) { return { available: false, reason: error.message }; }
  }
  async function start(req) {
    const web = await client();
    for (const [key, row] of pending) if (row.expires <= Date.now()) pending.delete(key);
    if (pending.size >= 500) throw fail('登录请求过多，请稍后重试', 429);
    const state = 'login_' + randomBytes(24).toString('base64url');
    const browser = randomBytes(24).toString('base64url');
    const nonce = randomBytes(24).toString('base64url');
    const verifier = randomBytes(42).toString('base64url');
    pending.set(state, { browser: createHash('sha256').update(browser).digest('hex'), nonce, verifier, expires: Date.now() + 10 * 60_000 });
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({ client_id: web.client_id, redirect_uri: redirectUri, response_type: 'code',
      scope: 'openid email profile', state, nonce, prompt: 'select_account',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
    return { url: url.href, cookie: `orin_google_login=${browser}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${origin.startsWith('https:') ? '; Secure' : ''}` };
  }
  async function googleKeys() {
    if (keys.until > Date.now()) return keys.values;
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw fail('暂时无法验证 Google 登录身份', 502);
    const data = await response.json();
    const age = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') || '')?.[1] || 300);
    keys = { values: data.keys || [], until: Date.now() + Math.min(age, 3600) * 1000 };
    return keys.values;
  }
  async function identity(jwt, web, nonce) {
    const parts = typeof jwt === 'string' && jwt.split('.');
    if (!parts || parts.length !== 3 || parts.some(part => part.length > 16000)) throw fail('Google 登录身份无效', 403);
    let header, payload;
    try { header = JSON.parse(Buffer.from(parts[0], 'base64url')); payload = JSON.parse(Buffer.from(parts[1], 'base64url')); }
    catch { throw fail('Google 登录身份无效', 403); }
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw fail('Google 登录签名无效', 403);
    const jwk = (await googleKeys()).find(key => key.kid === header.kid && key.kty === 'RSA' && key.use === 'sig');
    if (!jwk || !verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'))) {
      throw fail('Google 登录签名无效', 403);
    }
    if (!['https://accounts.google.com', 'accounts.google.com'].includes(payload.iss) || payload.aud !== web.client_id ||
      !Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now() || payload.nonce !== nonce ||
      payload.email_verified !== true || typeof payload.email !== 'string' || typeof payload.sub !== 'string') {
      throw fail('Google 登录身份校验失败', 403);
    }
    return payload;
  }
  async function finish(req, params) {
    const state = params.get('state');
    const draft = pending.get(state);
    pending.delete(state);
    const browser = (req.headers.cookie || '').split(';').map(value => value.trim())
      .find(value => value.startsWith('orin_google_login='))?.slice('orin_google_login='.length);
    if (!draft || draft.expires <= Date.now() || !browser ||
      createHash('sha256').update(browser).digest('hex') !== draft.browser) throw fail('Google 登录请求已失效，请重新发起', 403);
    if (params.get('error')) throw fail('Google 登录已取消', 400);
    const code = params.get('code');
    if (!code) throw fail('Google 未返回授权码', 400);
    const web = await client();
    const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', redirect: 'error',
      body: new URLSearchParams({ client_id: web.client_id, client_secret: web.client_secret, code,
        code_verifier: draft.verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' }), signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw Object.assign(fail('Google 登录授权交换失败', 502), {
        oauthStatus: response.status,
        oauthCode: typeof problem.error === 'string' ? problem.error.slice(0, 64) : ''
      });
    }
    const tokens = await response.json();
    return identity(tokens.id_token, web, draft.nonce);
  }
  return { status, start, finish };
}

module.exports = { createGoogleLogin };
