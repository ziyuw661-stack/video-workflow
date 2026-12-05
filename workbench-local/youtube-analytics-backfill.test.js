'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyAnalytics } = require('./youtube-analytics-backfill');

test('Analytics backfill stays within account and preserves manual values on repeat', () => {
  const channelId = 'UC' + 'a'.repeat(22);
  const id = 'a'.repeat(11);
  const sample = { channelId, source: 'youtube-analytics', startDate: '2026-12-01', endDate: '2026-12-02',
    collectedAt: '2026-12-04T01:00:00.000Z', aggregate: { watchMinutes: 22 }, unavailable: {},
    videos: [{ platformVideoId: id, views: 7, watchMinutes: 3 }],
    daily: [{ date: '2026-12-01', views: 4, watchMinutes: 2 }, { date: '2026-12-02', views: 3, watchMinutes: 1 }],
    videoDaily: { [id]: [{ date: '2026-12-01', views: 4 }] }, retention: { [id]: [{ elapsedRatio: .5, audienceWatchRatio: .6 }] }, retentionErrors: {} };
  const data = { seq: 20, settings: { platformSync: { 1: { channelId } } },
    accounts: [{ id: 1, platform: 'YouTube' }, { id: 2, platform: 'YouTube' }],
    videos: [{ id: 3, account_id: 1, youtubeVideoId: id, plays: 99, note: '人工复盘' },
      { id: 4, account_id: 2, youtubeVideoId: id, plays: 88 }],
    reviewQueue: [{ id: 5, account_id: 1, platformVideoId: id, note: '审核保留' }],
    dailyStats: [{ id: 6, account_id: 1, date: '2026-12-01', total_plays: 123, source: 'manual' }] };
  applyAnalytics(data, 1, channelId, sample);
  applyAnalytics(data, 1, channelId, sample);
  assert.equal(data.videos[0].plays, 99);
  assert.equal(data.videos[0].note, '人工复盘');
  assert.equal(data.videos[1].analytics, undefined);
  assert.equal(data.reviewQueue[0].note, '审核保留');
  assert.equal(data.dailyStats[0].total_plays, 123);
  assert.equal(data.dailyStats.length, 2);
  assert.equal(data.analyticsSnapshots.length, 1);
  assert.equal(data.videos[0].analyticsDaily.days.length, 1);
});
