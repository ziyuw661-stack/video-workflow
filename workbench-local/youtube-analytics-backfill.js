'use strict';
const { publishedId } = require('./youtube-backfill');

function applyAnalytics(data, accountId, channelId, sample) {
  const account = data.accounts.find(row => row.id === accountId && String(row.platform).toLowerCase() === 'youtube');
  if (!account || data.settings?.platformSync?.[accountId]?.channelId !== channelId || sample.channelId !== channelId ||
      sample.source !== 'youtube-analytics') throw new Error('Analytics 频道与账号不匹配');
  const provenance = { source: sample.source, collectedAt: sample.collectedAt, startDate: sample.startDate,
    endDate: sample.endDate, channelId };
  account.analytics = { ...provenance, ...sample.aggregate, unavailable: sample.unavailable };
  let matched = 0, unmatched = 0;
  for (const item of sample.videos) {
    const rows = data.videos.filter(row => row.account_id === accountId && publishedId(row) === item.platformVideoId);
    const reviews = (data.reviewQueue || []).filter(row => row.account_id === accountId && publishedId(row) === item.platformVideoId);
    if (rows.length === 1) { rows[0].analytics = { ...provenance, ...item }; matched++; }
    else unmatched++;
    if (reviews.length === 1) reviews[0].analytics = { ...provenance, ...item };
    const external = (data.externalVideos || []).find(row => row.account_id === accountId && row.platformVideoId === item.platformVideoId);
    if (external) external.analytics = { ...provenance, ...item };
  }
  for (const [id, points] of Object.entries(sample.retention)) {
    const rows = data.videos.filter(row => row.account_id === accountId && publishedId(row) === id);
    const reviews = (data.reviewQueue || []).filter(row => row.account_id === accountId && publishedId(row) === id);
    if (rows.length === 1) rows[0].retentionAnalytics = { ...provenance, platformVideoId: id, points };
    if (reviews.length === 1) reviews[0].retentionAnalytics = { ...provenance, platformVideoId: id, points };
  }
  for (const [id, days] of Object.entries(sample.videoDaily || {})) {
    const rows = data.videos.filter(row => row.account_id === accountId && publishedId(row) === id);
    if (rows.length === 1) rows[0].analyticsDaily = { ...provenance, platformVideoId: id, days };
  }
  data.dailyStats ||= [];
  for (const item of sample.daily) {
    let row = data.dailyStats.find(row => row.account_id === accountId && row.date === item.date);
    if (!row) {
      row = { id: data.seq++, account_id: accountId, platform: 'YouTube', date: item.date,
        source: 'youtube-analytics', total_plays: item.views };
      data.dailyStats.push(row);
    }
    row.analytics = { ...provenance, date: item.date, ...item };
    if (row.total_plays == null) row.total_plays = item.views;
  }
  data.analyticsSnapshots ||= [];
  if (!data.analyticsSnapshots.some(row => row.account_id === accountId && row.collectedAt === sample.collectedAt))
    data.analyticsSnapshots.push({ account_id: accountId, ...provenance, aggregate: sample.aggregate,
      daily: sample.daily, videos: sample.videos, videoDaily: sample.videoDaily,
      retention: sample.retention, retentionErrors: sample.retentionErrors });
  return { matched, unmatched, daily: sample.daily.length, retention: Object.keys(sample.retention).length };
}

module.exports = { applyAnalytics };
