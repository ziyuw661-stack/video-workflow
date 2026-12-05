'use strict';
const { publishedId } = require('./youtube-backfill');

function applyReach(data, accountId, channelId, sample) {
  const account = data.accounts.find(row => row.id === accountId && String(row.platform).toLowerCase() === 'youtube');
  if (!account || data.settings?.platformSync?.[accountId]?.channelId !== channelId ||
    sample.channelId !== channelId || sample.source !== 'youtube-reporting') throw new Error('Reach 报表频道与账号不匹配');
  data.reachReports ||= [];
  for (const report of sample.reports) {
    if (!data.reachReports.some(row => row.account_id === accountId && row.reportId === report.reportId))
      data.reachReports.push({ account_id: accountId, channelId, source: sample.source,
        collectedAt: sample.collectedAt, ...report });
  }
  const latestReports = new Map();
  for (const report of data.reachReports.filter(row => row.account_id === accountId && row.channelId === channelId)
    .sort((a, b) => String(a.createTime).localeCompare(String(b.createTime)))) {
    const period = report.startTime && report.endTime ? report.startTime + '/' + report.endTime : report.rows[0]?.date || report.reportId;
    latestReports.set(period, report);
  }
  const latest = new Map();
  for (const report of latestReports.values()) for (const item of report.rows)
    latest.set(item.date + ':' + item.platformVideoId,
      { ...item, reportId: report.reportId, reportCreatedAt: report.createTime, collectedAt: report.collectedAt });
  for (const row of data.dailyStats || []) if (row.account_id === accountId) delete row.reach;
  for (const row of data.videos || []) if (row.account_id === accountId) delete row.reach;
  for (const row of data.reviewQueue || []) if (row.account_id === accountId) delete row.reach;
  for (const row of data.externalVideos || []) if (row.account_id === accountId) delete row.reach;
  const byDay = new Map(), byVideo = new Map();
  for (const item of latest.values()) {
    const day = byDay.get(item.date) || [];
    day.push(item); byDay.set(item.date, day);
    if (item.platformVideoId) {
      const video = byVideo.get(item.platformVideoId) || [];
      video.push(item); byVideo.set(item.platformVideoId, video);
    }
  }
  const entry = (rows, platformVideoId) => {
    const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
    const weighted = impressions ? rows.reduce((sum, row) => sum + row.impressions * row.ctrFraction, 0) / impressions : null;
    return { source: 'youtube-reporting', channelId, ...(platformVideoId ? { platformVideoId } : {}),
      collectedAt: sample.collectedAt, impressions, ctrFraction: weighted,
      ctrMethod: '按官方逐日视频 CTR 及展示次数加权，非原始报告字段',
      startDate: rows.map(row => row.date).sort()[0], endDate: rows.map(row => row.date).sort().at(-1) };
  };
  data.dailyStats ||= [];
  for (const [date, rows] of byDay) {
    let daily = data.dailyStats.find(row => row.account_id === accountId && row.date === date);
    if (!daily) { daily = { id: data.seq++, account_id: accountId, platform: 'YouTube', date,
      source: 'youtube-reporting', total_plays: null }; data.dailyStats.push(daily); }
    daily.reach = { ...entry(rows), date };
  }
  let matched = 0, unmatched = 0;
  data.externalVideos ||= [];
  for (const [videoId, rows] of byVideo) {
    const reach = { ...entry(rows, videoId), days: rows.sort((a, b) => a.date.localeCompare(b.date)) };
    const videos = data.videos.filter(row => row.account_id === accountId && publishedId(row) === videoId);
    const reviews = (data.reviewQueue || []).filter(row => row.account_id === accountId && publishedId(row) === videoId);
    if (videos.length === 1) { videos[0].reach = reach; matched++; }
    else {
      let external = data.externalVideos.find(row => row.account_id === accountId && row.platformVideoId === videoId);
      if (!external) { external = { id: data.seq++, account_id: accountId, platform: 'YouTube',
        platformVideoId: videoId, url: 'https://www.youtube.com/watch?v=' + videoId }; data.externalVideos.push(external); }
      external.reach = reach; unmatched++;
    }
    if (reviews.length === 1) reviews[0].reach = reach;
  }
  account.reach = latest.size ? { ...entry([...latest.values()]), videoCount: byVideo.size } : null;
  return { reports: sample.reports.length, days: byDay.size, matched, unmatched };
}

module.exports = { applyReach };
