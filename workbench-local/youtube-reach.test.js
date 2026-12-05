'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseReachReport, collectYoutubeReach } = require('./youtube-reach');
const { applyReach } = require('./youtube-reach-backfill');

const channel = 'UC' + 'a'.repeat(22);
const other = 'UC' + 'b'.repeat(22);
const videoId = 'x'.repeat(11);
const csv = `date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr\n20261201,${channel},${videoId},100,0.12\n20261202,${channel},${videoId},200,0.06\n`;

test('official Reach CSV validates channel, fields and CTR fraction', () => {
  assert.deepEqual(parseReachReport(csv, channel).map(row => [row.date, row.impressions, row.ctrFraction]),
    [['2026-12-01', 100, 0.12], ['2026-12-02', 200, 0.06]]);
  assert.throws(() => parseReachReport(csv, other), /频道/);
  assert.throws(() => parseReachReport(csv.replace('0.12', '4.5'), channel), /指标/);
  assert.equal(parseReachReport(csv.replace(`,${videoId},100`, ',,100'), channel)[0].platformVideoId, null);
});

test('Reach upsert preserves manual data and remains idempotent', () => {
  const data = { seq: 20, settings: { platformSync: { 5: { channelId: channel } } },
    accounts: [{ id: 5, platform: 'YouTube' }, { id: 6, platform: 'YouTube' }],
    videos: [{ id: 1, account_id: 5, youtubeVideoId: videoId, plays: 17, ctr: 9, note: '人工复盘' },
      { id: 2, account_id: 6, youtubeVideoId: videoId, plays: 6 }],
    reviewQueue: [{ id: 3, account_id: 5, platformVideoId: videoId, note: '审核记录' }],
    dailyStats: [{ id: 4, account_id: 5, date: '2026-12-01', total_plays: 88, note: '人工日值' }] };
  const sample = { source: 'youtube-reporting', channelId: channel, collectedAt: '2026-12-04T00:00:00Z',
    reports: [{ reportId: 'r1', jobId: 'j1', createTime: '2026-12-03T00:00:00Z',
      startTime: '2026-12-01T08:00:00Z', endTime: '2026-12-02T08:00:00Z',
      rows: parseReachReport(csv, channel).slice(0, 1) },
    { reportId: 'r2', jobId: 'j1', createTime: '2026-12-04T00:00:00Z',
      startTime: '2026-12-02T08:00:00Z', endTime: '2026-12-03T08:00:00Z',
      rows: parseReachReport(csv, channel).slice(1) }] };
  applyReach(data, 5, channel, sample);
  applyReach(data, 5, channel, sample);
  assert.equal(data.reachReports.length, 2);
  assert.equal(data.videos[0].reach.impressions, 300);
  assert.equal(data.videos[0].reach.ctrFraction, 0.08);
  assert.equal(data.videos[0].plays, 17);
  assert.equal(data.videos[0].ctr, 9);
  assert.equal(data.videos[0].note, '人工复盘');
  assert.equal(data.videos[1].reach, undefined);
  assert.equal(data.reviewQueue[0].note, '审核记录');
  assert.equal(data.dailyStats.find(row => row.id === 4).total_plays, 88);
  assert.equal(data.dailyStats.find(row => row.id === 4).reach.impressions, 100);
  assert.equal(data.dailyStats.filter(row => row.account_id === 5).length, 2);
  assert.throws(() => applyReach(data, 5, other, sample), /频道/);
  const revision = { ...sample, collectedAt: '2026-12-05T00:00:00Z', reports: [{ reportId: 'r3', jobId: 'j1',
    createTime: '2026-12-05T00:00:00Z', startTime: '2026-12-01T08:00:00Z', endTime: '2026-12-02T08:00:00Z',
    rows: [] }] };
  applyReach(data, 5, channel, revision);
  assert.equal(data.dailyStats.find(row => row.id === 4).reach, undefined);
  assert.equal(data.videos[0].reach.impressions, 200);
});

test('collector creates a job, then reads official download URL on later runs', async () => {
  let hasJob = false;
  const calls = [];
  const http = async (url, options) => {
    calls.push([url.pathname, options.method]);
    const body = url.pathname.endsWith('/reportTypes') ? { reportTypes: [{ id: 'channel_reach_basic_a1' }] }
      : url.pathname.endsWith('/jobs') && options.method === 'POST' ? (hasJob = true, { id: 'j1' })
      : url.pathname.endsWith('/jobs') ? { jobs: hasJob ? [{ id: 'j1', reportTypeId: 'channel_reach_basic_a1' }] : [] }
      : url.pathname.endsWith('/reports') ? { reports: [{ id: 'r1', downloadUrl: 'https://youtubereporting.googleapis.com/v1/media/r1',
        createTime: '2026-12-03T00:00:00Z' }] } : null;
    return { ok: true, status: 200, json: async () => body, text: async () => csv,
      headers: { get: () => null } };
  };
  const options = { http, getToken: async () => 'test-token' };
  assert.equal((await collectYoutubeReach('', 5, channel, [], options)).status, 'pending');
  const result = await collectYoutubeReach('', 5, channel, [], options);
  assert.equal(result.status, 'synced');
  assert.equal(result.reports[0].rows.length, 2);
  assert.equal((await collectYoutubeReach('', 5, channel, ['r1'], options)).status, 'up-to-date');
  assert.equal(calls.filter(([path, method]) => path.endsWith('/jobs') && method === 'POST').length, 1);
});

test('stored Reach job is read directly and never recreated', async () => {
  const calls = [];
  const http = async (url, options) => {
    calls.push([url.pathname, options.method]);
    const body = url.pathname.endsWith('/reportTypes') ? { reportTypes: [{ id: 'channel_reach_basic_a1' }] }
      : url.pathname.endsWith('/jobs/j1') ? { id: 'j1', reportTypeId: 'channel_reach_basic_a1', createTime: '2026-12-01T00:00:00Z' }
      : url.pathname.endsWith('/reports') ? { reports: [{ id: 'r1', downloadUrl: 'https://youtubereporting.googleapis.com/v1/media/r1',
        createTime: '2026-12-03T00:00:00Z' }] } : null;
    return { ok: true, status: 200, json: async () => body, text: async () => csv,
      headers: { get: () => null } };
  };
  const result = await collectYoutubeReach('', 5, channel, [], { existingJobId: 'j1', http,
    getToken: async () => 'test-token' });
  assert.equal(result.jobId, 'j1');
  assert.equal(result.reports[0].downloadStatus, 'success');
  assert.equal(result.reports[0].parsedRows, 2);
  assert.equal(calls.some(([path, method]) => path.endsWith('/jobs') && method === 'POST'), false);
});
