'use strict';

const videoId = /^[\w-]{11}$/;
const number = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const fromUrl = text => /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(String(text || ''))?.[1] || null;
const publishedId = row => {
  const ids = [row.youtubeVideoId, row.platformVideoId, row.youtube?.id,
    row.receipt?.platformId, fromUrl(row.url), fromUrl(row.youtube_url), fromUrl(row.note), fromUrl(row.receipt?.url)]
    .filter(id => videoId.test(id || ''));
  return new Set(ids).size === 1 ? ids[0] : null;
};

function applyYoutubeBackfill(data, accountId, channelId, sample, collectedAt, date) {
  if (!/^UC[\w-]{22}$/.test(channelId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('无效的频道或快照日期');
  const account = data.accounts.find(row => row.id === accountId && String(row.platform).toLowerCase() === 'youtube');
  if (!account || data.settings?.platformSync?.[accountId]?.channelId !== channelId) throw new Error('YouTube 频道与账号不匹配');
  const source = 'youtube-official';
  const identity = { source, collectedAt, channelId };
  account.officialMetrics = { ...identity, followers: number(sample.followers),
    channelViews: number(sample.channelViews), videoCount: number(sample.videoCount) };
  account.channel_views_cumulative = account.officialMetrics.channelViews;
  account.video_count = account.officialMetrics.videoCount;
  account.data_updated_at = collectedAt;
  if (account.followers == null) account.followers = account.officialMetrics.followers;

  data.externalVideos ||= [];
  data.youtubeSnapshots ||= [];
  const seen = new Set();
  let matched = 0, unmatched = 0, ambiguous = 0;
  for (const item of sample.videos || []) {
    if (!videoId.test(item.id || '') || seen.has(item.id)) continue;
    seen.add(item.id);
    const metrics = { ...identity, platformVideoId: item.id, views: number(item.views),
      likes: number(item.likes), comments: number(item.comments) };
    const videos = data.videos.filter(row => row.account_id === accountId && publishedId(row) === item.id);
    const reviews = (data.reviewQueue || []).filter(row => row.account_id === accountId && publishedId(row) === item.id);
    if (videos.length > 1 || reviews.length > 1) { ambiguous++; continue; }
    if (videos.length === 1) {
      const row = videos[0];
      row.youtubeVideoId = item.id;
      row.officialMetrics = metrics;
      row.data_updated_at = collectedAt;
      for (const [field, value] of [['plays', metrics.views], ['likes', metrics.likes], ['comments', metrics.comments]]) {
        if (row[field] == null && value != null) row[field] = value;
      }
      matched++;
    } else {
      const row = data.externalVideos.find(row => row.account_id === accountId && row.platformVideoId === item.id);
      const values = { account_id: accountId, platform: 'YouTube', platformVideoId: item.id,
        title: item.title, publishedAt: item.publishedAt, url: item.url, officialMetrics: metrics };
      if (typeof item.description === 'string') values.description = item.description;
      if (row) Object.assign(row, values);
      else data.externalVideos.push({ id: data.seq++, ...values });
      unmatched++;
    }
    if (reviews.length === 1) {
      reviews[0].platformVideoId = item.id;
      reviews[0].officialMetrics = metrics;
    }
  }
  const snapshot = { account_id: accountId, platform: 'YouTube', date, ...identity,
    followers_total: account.officialMetrics.followers, channel_views_cumulative: account.officialMetrics.channelViews,
    video_count: account.officialMetrics.videoCount,
    videoViews: Object.fromEntries((sample.videos || []).filter(row => videoId.test(row.id || '') && number(row.views) != null)
      .map(row => [row.id, row.views])) };
  if (!data.youtubeSnapshots.some(row => row.account_id === accountId && row.channelId === channelId && row.collectedAt === collectedAt))
    data.youtubeSnapshots.push(snapshot);
  const daily = data.dailyStats.find(row => row.account_id === accountId && row.date === date);
  if (daily) daily.officialSnapshot = snapshot;
  else data.dailyStats.push({ id: data.seq++, account_id: accountId, platform: 'YouTube', date,
    source, collectedAt, platformChannelId: channelId, total_plays: null,
    followers_total: snapshot.followers_total, channel_views_cumulative: snapshot.channel_views_cumulative,
    video_count: snapshot.video_count, officialSnapshot: snapshot });
  return { matched, unmatched, ambiguous };
}

module.exports = { applyYoutubeBackfill, publishedId };
