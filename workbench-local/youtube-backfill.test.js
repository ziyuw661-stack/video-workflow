'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyYoutubeBackfill } = require('./youtube-backfill');

const channel = 'UC' + 'a'.repeat(22);
const id = 'abcdefghijk';
function data() {
  return { seq: 10, accounts: [{ id: 1, platform: 'YouTube', followers: 7 }, { id: 2, platform: 'YouTube' }],
    videos: [{ id: 3, account_id: 1, note: 'https://www.youtube.com/watch?v=' + id,
      plays: 5, likes: 1, comments: 0, review: '人工复盘' },
      { id: 4, account_id: 2, youtubeVideoId: 'zzzzzzzzzzz', plays: 9 }],
    dailyStats: [], reviewQueue: [{ id: 5, account_id: 1, youtube: { id }, status: 'published', note: '审核保留' }],
    settings: { platformSync: { 1: { channelId: channel } } } };
}
const sample = { followers: 100, channelViews: 1000, videoCount: 2, videos: [
  { id, title: '已发布', views: 80, likes: 4, comments: 2 },
  { id: 'lmnopqrstuv', title: '未匹配', views: 30, likes: 3, comments: 1 }] };

test('同账号精确匹配，保留人工数据，重复同步不累加，按日期保存快照', () => {
  const db = data();
  assert.deepEqual(applyYoutubeBackfill(db, 1, channel, sample, '2026-12-04T01:00:00Z', '2026-12-04'),
    { matched: 1, unmatched: 1, ambiguous: 0 });
  assert.equal(db.videos[0].plays, 5);
  assert.equal(db.videos[0].officialMetrics.views, 80);
  assert.equal(db.videos[1].plays, 9);
  assert.equal(db.reviewQueue[0].note, '审核保留');
  assert.equal(db.reviewQueue[0].officialMetrics.views, 80);
  assert.equal(db.externalVideos.length, 1);
  assert.equal(db.dailyStats[0].total_plays, null);
  assert.equal(db.accounts[0].followers, 7);
  assert.equal(db.accounts[0].officialMetrics.followers, 100);
  applyYoutubeBackfill(db, 1, channel, sample, '2026-12-04T02:00:00Z', '2026-12-04');
  assert.equal(db.dailyStats.length, 1);
  assert.equal(db.youtubeSnapshots.length, 2);
  assert.equal(db.externalVideos.length, 1);
  applyYoutubeBackfill(db, 1, channel, { ...sample, channelViews: 1050 }, '2026-12-05T02:00:00Z', '2026-12-05');
  assert.equal(db.dailyStats.length, 2);
  assert.equal(db.youtubeSnapshots.length, 3);
  assert.equal(db.dailyStats[1].channel_views_cumulative, 1050);
  assert.equal(db.dailyStats[1].total_plays, null);
});

test('频道不匹配时拒绝写入', () => {
  const db = data();
  assert.throws(() => applyYoutubeBackfill(db, 1, 'UC' + 'b'.repeat(22), sample, '2026-12-04T01:00:00Z', '2026-12-04'));
  assert.equal(db.youtubeSnapshots, undefined);
});
