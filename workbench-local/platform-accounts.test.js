'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPlatformSync, parseProfile } = require('./platform-accounts');

test('public feed, deduplicated scheduling, isolation and workspace import protection', async t => {
  const channel = 'UCYO_jab_esuFRV4b17AJtAw';
  const url = 'https://www.youtube.com/channel/' + channel;
  assert.deepEqual(parseProfile(url + '?feature=share'), { platform: 'YouTube', channelId: channel, url });
  assert.throws(() => parseProfile('https://youtube.com.example.test/channel/' + channel));
  assert.throws(() => parseProfile('https://someone@www.youtube.com/channel/' + channel));
  const feed = '<feed><yt:channelId>' + channel.slice(2) + '</yt:channelId><name>Sample</name><entry>' +
    '<yt:videoId>jDa0PE8k-5o</yt:videoId><yt:channelId>' + channel + '</yt:channelId>' +
    '<title>A &amp; B</title><published>2026-12-01T00:00:00Z</published><media:statistics views="42"/></entry></feed>';
  const fetcher = t.mock.method(globalThis, 'fetch', async () => new Response(feed));
  function workspace() {
    const data = { accounts: [{ id: 1, platform: 'YouTube', followers: 12 }], settings: {} };
    const sync = createPlatformSync({ readData: async () => ({ data: structuredClone(data) }),
      transact: async mutator => ({ result: mutator(data) }) });
    return { data, sync };
  }
  const a = workspace(), b = workspace();
  const source = await a.sync.update(1, { action: 'configure', method: 'youtube-public', url, automatic: true });
  assert.equal(source.status, 'synced');
  assert.equal(source.latest.videos[0].title, 'A & B');
  assert.equal(source.latest.videos[0].views, 42);
  assert.equal(source.latest.videos[0].comments, null);
  assert.equal(source.latest.followers, null);
  assert.equal(a.data.accounts[0].followers, 12);
  assert.equal(b.data.settings.platformSync, undefined);
  await a.sync.tick();
  assert.equal(fetcher.mock.callCount(), 1);
  await assert.rejects(b.sync.update(1, { action: 'sync' }), /请先/);
  const replacement = { accounts: a.data.accounts, settings: { platformSync: { 1: 'forged' } } };
  a.sync.preserve(a.data, replacement);
  assert.equal(replacement.settings.platformSync[1].status, 'synced');
});

test('account onboarding recognizes supported links, saves without invented metrics, and deduplicates per workspace', async () => {
  const makeWorkspace = () => {
    const data = { seq: 1, accounts: [], settings: {} };
    const sync = createPlatformSync({ readData: async () => ({ data }),
      transact: async mutator => ({ result: await mutator(data) }) });
    return { data, sync };
  };
  const a = makeWorkspace(), b = makeWorkspace();
  const profiles = [['youtube.com/@Example', 'YouTube'], ['tiktok.com/@Example', 'TikTok'],
    ['instagram.com/Example', 'Instagram'], ['facebook.com/Example', 'Facebook']];
  for (const [url, platform] of profiles) {
    assert.equal((await a.sync.onboard({ action: 'preview', url })).platform, platform);
    const { id } = await a.sync.onboard({ action: 'add', url, name: 'Example' });
    assert.equal(a.data.settings.platformSync[id].status, 'link-only');
    assert.equal(a.data.accounts.find(row => row.id === id).followers, undefined);
    await assert.rejects(a.sync.onboard({ action: 'add', url: 'https://www.' + url + '/?utm_medium=test', name: 'Same' }), /已添加/);
  }
  assert.equal((await b.sync.onboard({ action: 'add', url: profiles[1][0], name: 'Other' })).id, 1);
  await assert.rejects(a.sync.onboard({ action: 'preview', url: 'instagram.com/reel/example' }), /账号主页/);
});
