'use strict';
const { analyticsCredentials } = require('./youtube');

const analyticsUrl = 'https://youtubeanalytics.googleapis.com/v2/reports';
const dailyMetrics = 'views,likes,comments,shares,estimatedMinutesWatched,averageViewDuration,averageViewPercentage';
const videoMetrics = dailyMetrics;
const retentionMetrics = 'audienceWatchRatio,relativeRetentionPerformance';
const validId = /^[\w-]{11}$/;
const isoDay = date => new Date(date).toISOString().slice(0, 10);
const shift = (date, days) => isoDay(Date.parse(date + 'T12:00:00Z') + days * 86400000);
const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null;

async function collectYoutubeAnalytics(privateDir, accountId, channelId, ids, { days = 90, now = new Date() } = {}) {
  if (!/^UC[\w-]{22}$/.test(channelId) || !Number.isInteger(days) || days < 1 || days > 365)
    throw Object.assign(new Error('Analytics 请求参数无效'), { status: 400 });
  const bearer = await analyticsCredentials(privateDir, accountId, channelId);
  const endDate = shift(isoDay(now), -1);
  const startDate = shift(endDate, 1 - days);
  async function report({ dimensions, metrics, filters, sort, maxResults }) {
    const params = new URLSearchParams({ ids: 'channel==' + channelId, startDate, endDate, ...(dimensions ? { dimensions } : {}), metrics,
      ...(filters ? { filters } : {}), ...(sort ? { sort } : {}), ...(maxResults ? { maxResults: String(maxResults) } : {}) });
    const response = await fetch(analyticsUrl + '?' + params, { headers: { Authorization: 'Bearer ' + bearer },
      redirect: 'error', signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      const reason = detail.error?.errors?.[0]?.reason || detail.error?.status || '';
      const problem = new Error(reason === 'accessNotConfigured'
        ? 'Google Cloud 项目未启用 YouTube Analytics API，请在 API 库启用后重试'
        : 'YouTube Analytics 返回 HTTP ' + response.status);
      problem.status = response.status;
      problem.authorizationRequired = response.status === 401 ||
        response.status === 403 && /insufficientPermissions|authError|PERMISSION_DENIED/i.test(reason);
      throw problem;
    }
    const payload = await response.json();
    const columns = (payload.columnHeaders || []).map(row => row.name);
    const expected = (dimensions ? dimensions.split(',') : []).concat(metrics.split(','));
    if (columns.join(',') !== expected.join(',')) throw new Error('Analytics 返回列与请求不符');
    return (payload.rows || []).map(values => Object.fromEntries(columns.map((key, index) => [key, values[index]])));
  }
  const [aggregate, daily, videos] = await Promise.all([
    report({ dimensions: '', metrics: dailyMetrics }),
    report({ dimensions: 'day', metrics: dailyMetrics, sort: 'day', maxResults: days }),
    report({ dimensions: 'video', metrics: videoMetrics, sort: '-views', maxResults: 200 })
  ]);
  const values = row => ({ views: finite(row.views), likes: finite(row.likes), comments: finite(row.comments),
    shares: finite(row.shares), watchMinutes: finite(row.estimatedMinutesWatched),
    averageViewDurationSec: finite(row.averageViewDuration), averageViewPercentage: finite(row.averageViewPercentage) });
  const byVideo = new Map(videos.filter(row => validId.test(row.video || '')).map(row => [row.video, row]));
  const retention = {};
  const retentionErrors = {};
  const videoDaily = {};
  for (const id of [...new Set(ids)].filter(id => validId.test(id)).slice(0, 30)) {
    if (!byVideo.has(id)) {
      try {
        const individual = await report({ dimensions: '', metrics: videoMetrics, filters: 'video==' + id });
        if (individual[0]) byVideo.set(id, { video: id, ...individual[0] });
      } catch (problem) { if (problem.authorizationRequired) throw problem; }
    }
    try {
      videoDaily[id] = (await report({ dimensions: 'day', metrics: dailyMetrics, filters: 'video==' + id, sort: 'day', maxResults: days }))
        .filter(row => /^\d{4}-\d\d-\d\d$/.test(row.day)).map(row => ({ date: row.day, ...values(row) }));
    } catch (problem) { if (problem.authorizationRequired) throw problem; }
    try {
      retention[id] = (await report({ dimensions: 'elapsedVideoTimeRatio', metrics: retentionMetrics, filters: 'video==' + id }))
        .map(row => ({ elapsedRatio: finite(row.elapsedVideoTimeRatio), audienceWatchRatio: finite(row.audienceWatchRatio),
          relativeRetentionPerformance: finite(row.relativeRetentionPerformance) }));
    } catch (problem) {
      if (problem.authorizationRequired) throw problem;
      retentionErrors[id] = problem.status === 400 ? '该视频留存报告不受支持' : '留存报告暂不可用';
    }
  }
  return { channelId, startDate, endDate, collectedAt: now.toISOString(), source: 'youtube-analytics',
    aggregate: aggregate[0] ? values(aggregate[0]) : null,
    daily: daily.filter(row => /^\d{4}-\d\d-\d\d$/.test(row.day)).map(row => ({ date: row.day, ...values(row) })),
    videos: [...byVideo.values()].map(row => ({ platformVideoId: row.video, ...values(row) })),
    videoDaily, retention, retentionErrors,
    unavailable: { thumbnailImpressions: 'YouTube Analytics reports.query 不提供此指标；需另接 Reporting API',
      thumbnailCtr: 'YouTube Analytics reports.query 不提供此指标；需另接 Reporting API' } };
}

module.exports = { collectYoutubeAnalytics, dailyMetrics, videoMetrics, retentionMetrics };
