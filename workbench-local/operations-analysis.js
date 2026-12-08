'use strict';
const ai = require('./ai-gateway');
const { publishedId } = require('./youtube-backfill');

const schema = { type: 'object', properties: {
  summary: { type: 'string' }, highlights: { type: 'array', items: { type: 'string' } },
  improvements: { type: 'array', items: { type: 'string' } }, themes: { type: 'array', items: { type: 'string' } },
  audience: { type: 'array', items: { type: 'string' } },
  suggestions: { type: 'array', items: { type: 'object', properties: {
    title: { type: 'string' }, prompt: { type: 'string' }, reason: { type: 'string' }
  }, required: ['title', 'prompt', 'reason'] } }
}, required: ['summary', 'highlights', 'improvements', 'themes', 'audience', 'suggestions'] };
const text = value => String(value || '').trim().slice(0, 800);
const validDate = value => /^\d{4}-\d\d-\d\d$/.test(value || '');
const reachSummary = rows => {
  if (!rows.length) return null;
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  return { impressions, ctrFraction: impressions ? rows.reduce((sum, row) => sum + row.impressions * row.ctrFraction, 0) / impressions : null,
    source: 'youtube-reporting', method: '按官方逐日视频 CTR 及展示次数加权' };
};

function evidence(data, accountId, startDate, endDate) {
  const account = data.accounts.find(row => row.id === accountId && String(row.platform).toLowerCase() === 'youtube');
  if (!account || !validDate(startDate) || !validDate(endDate) || startDate > endDate)
    throw Object.assign(new Error('账号或统计周期无效'), { status: 400 });
  const official = row => row?.officialMetrics?.source === 'youtube-official';
  const linkedVideos = data.videos.filter(row => row.account_id === accountId && official(row) && publishedId(row))
    .map(row => ({ id: row.id, platformVideoId: publishedId(row), title: text(row.title),
      date: row.date, durationSec: row.duration_sec ?? null, format: text(row.format || row.style || ''),
      description: text((data.reviewQueue || []).find(item => item.account_id === accountId && publishedId(item) === publishedId(row))?.description),
      tags: (() => { const tags = (data.reviewQueue || []).find(item => item.account_id === accountId && publishedId(item) === publishedId(row))?.tags;
        return Array.isArray(tags) ? tags.slice(0, 20).map(text) : []; })(),
      views: row.officialMetrics.views, likes: row.officialMetrics.likes, comments: row.officialMetrics.comments,
      analytics: row.analytics?.source === 'youtube-analytics' && row.analytics.startDate <= endDate && row.analytics.endDate >= startDate
        ? { watchMinutes: row.analytics.watchMinutes, averageViewDurationSec: row.analytics.averageViewDurationSec,
          averageViewPercentage: row.analytics.averageViewPercentage, period: [row.analytics.startDate, row.analytics.endDate] } : null,
      reach: reachSummary((row.reach?.source === 'youtube-reporting' ? row.reach.days : [])?.filter(day => day.date >= startDate && day.date <= endDate) || []),
      retention: row.retentionAnalytics?.source === 'youtube-analytics' ? row.retentionAnalytics.points : null }))
    .filter(row => (row.date >= startDate && row.date <= endDate) || row.analytics);
  const linkedIds = new Set(linkedVideos.map(row => row.platformVideoId));
  const channelId = data.settings?.platformSync?.[accountId]?.channelId;
  const externalVideos = (data.externalVideos || []).filter(row => row.account_id === accountId &&
    official(row) && row.officialMetrics.channelId === channelId && /^[\w-]{11}$/.test(row.platformVideoId || '') &&
    !linkedIds.has(row.platformVideoId) && validDate(row.publishedAt?.slice(0, 10)) &&
    row.publishedAt.slice(0, 10) >= startDate && row.publishedAt.slice(0, 10) <= endDate)
    .map(row => ({ id: row.id, sourceKind: 'external', platformVideoId: row.platformVideoId,
      title: text(row.title), date: row.publishedAt.slice(0, 10), durationSec: null, format: '', description: '', tags: [],
      views: row.officialMetrics.views, likes: row.officialMetrics.likes, comments: row.officialMetrics.comments,
      analytics: null, reach: reachSummary((row.reach?.source === 'youtube-reporting' ? row.reach.days : [])
        ?.filter(day => day.date >= startDate && day.date <= endDate) || []), retention: null }));
  const videos = [...linkedVideos, ...externalVideos].sort((a, b) => a.date.localeCompare(b.date));
  const daily = (data.dailyStats || []).filter(row => row.account_id === accountId && row.date >= startDate && row.date <= endDate &&
    (row.analytics?.source === 'youtube-analytics' || row.reach?.source === 'youtube-reporting'))
    .map(row => ({ date: row.date, ...(row.analytics?.source === 'youtube-analytics' ? row.analytics : {}),
      reach: row.reach?.source === 'youtube-reporting' ? { impressions: row.reach.impressions,
        ctrFraction: row.reach.ctrFraction } : null }));
  if (!videos.length && !daily.length) throw Object.assign(new Error('此周期没有官方同步数据，无法生成报告'), { status: 409 });
  const sorted = videos.slice().sort((a, b) => b.views - a.views);
  const median = sorted.length ? sorted.map(row => row.views).sort((a,b) => a-b)[Math.floor(sorted.length / 2)] : null;
  const reachDays = daily.filter(row => row.reach);
  return { account: { id: account.id, name: account.name, channelId: data.settings?.platformSync?.[accountId]?.channelId,
    analytics: account.analytics?.source === 'youtube-analytics' ? { watchMinutes: account.analytics.watchMinutes,
      averageViewDurationSec: account.analytics.averageViewDurationSec,
      averageViewPercentage: account.analytics.averageViewPercentage } : null,
    reach: reachSummary(reachDays.map(row => ({ impressions: row.reach.impressions, ctrFraction: row.reach.ctrFraction || 0 }))) },
    period: { startDate, endDate }, source: ['youtube-official', ...(daily.some(row => row.source === 'youtube-analytics') || videos.some(row => row.analytics) ? ['youtube-analytics'] : []),
      ...(reachDays.length ? ['youtube-reporting'] : [])],
    videos, daily, baseline: { videoCount: videos.length, linkedCount: linkedVideos.length,
      externalCount: externalVideos.length, medianViews: median },
    gaps: [videos.length < 5 ? '样本少于 5 条，内容和发布时间关联仅供探索' : '',
      !videos.some(row => row.format) ? '没有可靠的制作风格标注，不能比较风格表现' : '',
      '没有逐条脚本结构化标注，不能判断脚本结构与表现的关系',
      !daily.some(row => row.source === 'youtube-analytics') ? '缺少 Analytics 每日趋势' : '',
      !videos.some(row => row.retention?.length) ? '缺少可用留存曲线，不得判断具体流失节点' : '',
      !reachDays.length ? '当前周期暂无 YouTube Reporting API 的 Reach 官方报表' : 'Reach 汇总点击率按官方逐日展示次数加权，不能视作点击数原始字段'].filter(Boolean) };
}

async function generateReport(data, accountId, startDate, endDate) {
  const facts = evidence(data, accountId, startDate, endDate);
  const promptFacts = { ...facts, videos: facts.videos.slice(0, 30).map(row => ({ ...row,
    retention: row.retention?.filter((_, index) => index % 20 === 0).slice(0, 6) || null })),
    daily: facts.daily.slice(-30).map(row => ({ date: row.date, views: row.views, likes: row.likes,
      comments: row.comments, watchMinutes: row.watchMinutes, reach: row.reach })) };
  const promptBody = { task: '生成本期总结、优劣视频、选题与风格探索、观众行为、下一阶段创作建议。每项推断说明证据与限制。', facts: promptFacts };
  if (JSON.stringify(promptBody).length > 13000) {
    promptFacts.videos = promptFacts.videos.slice(0, 8);
    promptFacts.daily = promptFacts.daily.slice(-14);
  }
  const result = await ai.generate({ schema, maxOutputTokens: 2200,
    system: '你是 ORIN 运营分析师。只基于给定官方数据回答。严格区分事实、推断、建议；不能把相关性写为因果。样本不足时说明。缺少留存或点击率时不得编造。不得讨论收益。建议不改变现有风格，用户自行确认。输出中文 JSON。',
    prompt: JSON.stringify(promptBody) });
  const value = result.value || {};
  const list = key => Array.isArray(value[key]) ? value[key].slice(0, 8).map(text).filter(Boolean) : [];
  const suggestions = Array.isArray(value.suggestions) ? value.suggestions.slice(0, 5).map(item => ({
    title: text(item.title), prompt: text(item.prompt).slice(0, 3600), reason: text(item.reason), state: 'new'
  })).filter(item => item.title && item.prompt) : [];
  return sanitizeReport({ id: 0, accountId, period: facts.period, createdAt: new Date().toISOString(),
    source: facts.source, provider: result.provider, model: result.model, facts: { account: facts.account,
      baseline: facts.baseline, videos: facts.videos, daily: facts.daily, gaps: facts.gaps },
    inference: { summary: text(value.summary), highlights: list('highlights'), improvements: list('improvements'),
      themes: list('themes'), audience: list('audience') }, suggestions });
}

function sanitizeReport(report) {
  const unsupported = /算法|权重|用户粘性|更感兴趣|初级投资者|进阶者|学习型观众|暗示观众|数据证实.*观众|缺失|转化|传播广度|显著差异|吸引力|可以提升|能提升|会提升|能够提升/;
  for (const key of ['highlights', 'improvements', 'themes']) {
    report.inference[key] = (report.inference[key] || []).filter(item => !unsupported.test(item));
  }
  const analytics = report.facts.account?.analytics;
  report.inference.audience = analytics ? [`频道周期平均观看时长 ${analytics.averageViewDurationSec ?? '—'} 秒；平均观看百分比 ${analytics.averageViewPercentage ?? '—'}%。`] : [];
  for (const suggestion of report.suggestions || []) {
    if (unsupported.test(suggestion.reason)) suggestion.reason =
      `基于 ${report.facts.baseline.videoCount} 条已发布视频的探索性建议，效果须在后续内容验证。`;
    if (/高胜率|被动收入|获利模式/.test(suggestion.prompt)) suggestion.prompt =
      '围绕期权策略的风险、适用条件与具体案例制作教学视频；先确认选题和既有风格，再观察下一条视频表现。';
  }
  report.inference.summary = report.inference.summary.replace(/显著差异/g, '差异');
  return report;
}

module.exports = { evidence, generateReport, sanitizeReport };
