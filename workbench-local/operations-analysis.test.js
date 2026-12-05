'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { evidence } = require('./operations-analysis');

test('operations evidence excludes manual-only videos and other accounts', () => {
  const id = 'a'.repeat(11);
  const data = { settings: { platformSync: { 1: { channelId: 'UC' + 'a'.repeat(22) } } },
    accounts: [{ id: 1, name: 'A', platform: 'YouTube' }, { id: 2, name: 'B', platform: 'YouTube' }],
    videos: [{ id: 3, account_id: 1, date: '2026-12-02', title: 'official', youtubeVideoId: id,
      officialMetrics: { source: 'youtube-official', views: 12 } },
      { id: 4, account_id: 1, date: '2026-12-02', title: 'manual', plays: 500 },
      { id: 5, account_id: 2, date: '2026-12-02', title: 'other', youtubeVideoId: id,
        officialMetrics: { source: 'youtube-official', views: 1000 } }], dailyStats: [] };
  const report = evidence(data, 1, '2026-12-01', '2026-12-03');
  assert.deepEqual(report.videos.map(row => row.id), [3]);
  assert.equal(report.baseline.medianViews, 12);
  assert.ok(report.gaps.some(row => row.includes('留存')));
});
