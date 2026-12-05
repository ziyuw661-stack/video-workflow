'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createTikTokConnections } = require('./tiktok');
const { createPlatformSync, resolveTikTokAccount } = require('./platform-accounts');

const origin = 'http://127.0.0.1:3015';
const env = { WORKBENCH_TIKTOK_CLIENT_KEY: 'app-key', WORKBENCH_TIKTOK_CLIENT_SECRET: 'server-secret' };
const scopes = 'user.info.basic,user.info.profile,user.info.stats,video.list';
function fakeRequest(calls) {
  return async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/v2/oauth/token/')) {
      const body = new URLSearchParams(init.body);
      assert.equal(body.get('client_secret'), 'server-secret');
      return new Response(JSON.stringify({ access_token: body.get('grant_type') === 'refresh_token' ? 'access-refreshed' : 'access-first',
        refresh_token: body.get('grant_type') === 'refresh_token' ? 'refresh-rotated' : 'refresh-first',
        open_id: 'open-123', scope: scopes, expires_in: 7200, refresh_expires_in: 86400 }), { status: 200 });
    }
    if (url.includes('/v2/user/info/')) return new Response(JSON.stringify({
      data: { user: { open_id: 'open-123', username: 'orin.test', display_name: 'ORIN Test',
        follower_count: 42, video_count: 1 } }, error: { code: 'ok' }
    }));
    if (url.includes('/v2/video/list/')) return new Response(JSON.stringify({
      data: { videos: [{ id: '123456789', title: 'Real sample', create_time: 1785571200,
        share_url: 'https://www.tiktok.com/@orin.test/video/123456789', view_count: 120,
        like_count: 9, comment_count: 2, share_count: 1, duration: 15 }] }, error: { code: 'ok' }
    }));
    if (url.endsWith('/v2/oauth/revoke/')) return new Response('{}');
    throw new Error('Unexpected URL: ' + url);
  };
}

test('TikTok desktop OAuth binds only the initiating member, stores tokens privately and reads official fields', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-tiktok-'));
  const other = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-tiktok-other-'));
  try {
    const calls = [];
    const tiktok = createTikTokConnections(origin, { env, fetch: fakeRequest(calls) });
    const { url } = await tiktok.start({ dir, memberId: 'member-a', accountId: 5 });
    const auth = new URL(url);
    assert.equal(auth.origin, 'https://www.tiktok.com');
    assert.match(auth.searchParams.get('code_challenge'), /^[0-9a-f]{64}$/);
    assert.equal(auth.searchParams.get('redirect_uri'), origin + '/api/tiktok/callback');
    const params = new URLSearchParams({ code: 'code-123', state: auth.searchParams.get('state') });
    await assert.rejects(tiktok.finish({ dir, memberId: 'member-b', params, save: () => 5 }), /会话/);
    let bound;
    const result = await tiktok.finish({ dir, memberId: 'member-a', params, save: async payload => {
      bound = payload;
      await payload.persist(5);
      return 5;
    } });
    assert.deepEqual(result, { result: 'connected', accountId: 5 });
    assert.equal(bound.user.username, 'orin.test');
    assert.equal(bound.requestedAccountId, 5);
    assert.equal((await tiktok.status(dir, 5)).connected, true);
    assert.equal((await tiktok.status(other, 5)).connected, false);
    const sample = await tiktok.collect(dir, 5);
    assert.equal(sample.followers, 42);
    assert.equal(sample.videos[0].views, 120);
    assert.equal(sample.videos[0].shares, 1);
    assert.equal(JSON.stringify(sample).includes('access-first'), false);
    assert.equal(calls.find(call => call.url.includes('/v2/video/list/')).init.headers.Authorization, 'Bearer access-first');
    await assert.rejects(tiktok.finish({ dir, memberId: 'member-a', params, save: () => 5 }), /过期/);
    assert.equal((await tiktok.disconnect(dir, 5)).platformRevoked, true);
    assert.equal((await tiktok.status(dir, 5)).connected, false);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(other, { recursive: true, force: true });
  }
});

test('TikTok refresh rotates the saved refresh token before reading data', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-tiktok-refresh-'));
  try {
    const calls = [];
    const tiktok = createTikTokConnections(origin, { env, fetch: fakeRequest(calls), now: () => 1_000_000 });
    const { url } = await tiktok.start({ dir, memberId: 'member-a' });
    const params = new URLSearchParams({ code: 'code', state: new URL(url).searchParams.get('state') });
    await tiktok.finish({ dir, memberId: 'member-a', params, save: async ({ persist }) => { await persist(8); return 8; } });
    const file = tiktok.tokenPath(dir, 8);
    const token = JSON.parse(await fs.readFile(file, 'utf8'));
    token.expiresAt = 1_000_001;
    await fs.writeFile(file, JSON.stringify(token));
    await tiktok.collect(dir, 8);
    const rotated = JSON.parse(await fs.readFile(file, 'utf8'));
    assert.equal(rotated.refresh_token, 'refresh-rotated');
    assert.equal(calls.filter(call => call.url.endsWith('/v2/oauth/token/')).length, 2);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('TikTok authorization is unavailable without a developer app', async () => {
  const tiktok = createTikTokConnections(origin, { env: {} });
  assert.equal((await tiktok.status(os.tmpdir(), null)).browserAvailable, false);
  await assert.rejects(tiktok.start({ dir: os.tmpdir(), memberId: 'member-a' }), /尚未配置/);
});

test('TikTok official sync stores dated video metrics and rejects an account identity change', async () => {
  const data = { accounts: [{ id: 7, platform: 'TikTok', name: 'ORIN Test' }],
    settings: { platformSync: { 7: { platform: 'TikTok', method: 'tiktok-official',
      url: 'https://www.tiktok.com/@orin.test', openId: 'open-123', automatic: true, status: 'pending' } } } };
  let identity = 'open-123';
  const platforms = createPlatformSync({ readData: async () => ({ data }),
    transact: async change => ({ result: await change(data) }), privateDir: os.tmpdir(),
    tiktok: { collect: async () => ({ openId: identity, followers: 42, videoCount: 1, channelViews: null,
      videos: [{ id: '123', title: 'Sample', views: 120, likes: 9, comments: 2, shares: 1 }] }) } });
  await platforms.sync(7, true);
  assert.equal(data.settings.platformSync[7].status, 'synced');
  assert.equal(data.settings.platformSync[7].latest.source, 'tiktok-official');
  assert.equal(data.settings.platformSync[7].history[0].videoViews['123'], 120);
  identity = 'different-account';
  data.settings.platformSync[7].attemptedAt = '2020-01-01T00:00:00.000Z';
  await platforms.sync(7, true);
  assert.equal(data.settings.platformSync[7].status, 'authorization-required');
  assert.match(data.settings.platformSync[7].error, /身份/);
});

test('TikTok account binding refuses a different profile or duplicate account', () => {
  const data = { seq: 9, accounts: [{ id: 7, platform: 'TikTok', name: 'Expected' },
    { id: 8, platform: 'TikTok', name: 'Other' }], settings: { platformSync: {
      7: { url: 'https://www.tiktok.com/@expected' },
      8: { url: 'https://www.tiktok.com/@other', openId: 'other-open-id' }
    } } };
  assert.throws(() => resolveTikTokAccount(data, { username: 'other', open_id: 'other-open-id' }, 7), /另一条/);
  assert.throws(() => resolveTikTokAccount(data, { username: 'different', open_id: 'new-open-id' }, 7), /主页不符/);
  assert.equal(resolveTikTokAccount(data, { username: 'expected', open_id: 'expected-id' }, 7).id, 7);
  assert.equal(resolveTikTokAccount(data, { username: 'other', open_id: 'other-open-id' }).id, 8);
});
