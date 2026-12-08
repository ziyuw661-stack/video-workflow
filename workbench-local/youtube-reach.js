'use strict';

const { analyticsCredentials } = require('./youtube');
const base = 'https://youtubereporting.googleapis.com/v1/';
const typeId = 'channel_reach_basic_a1';
const channelIdPattern = /^UC[\w-]{22}$/;
const videoIdPattern = /^[\w-]{11}$/;

function apiError(response, payload) {
  const reason = payload?.error?.errors?.[0]?.reason || payload?.error?.status || '';
  const message = /accessNotConfigured|SERVICE_DISABLED/i.test(reason + ' ' + payload?.error?.message)
    ? 'Google Cloud 项目尚未启用 YouTube Reporting API'
    : response.status === 403 && /insufficientPermissions|PERMISSION_DENIED/i.test(reason)
      ? '当前频道未授予 Reporting API 所需的只读权限'
      : 'YouTube Reporting API 返回 HTTP ' + response.status;
  return Object.assign(new Error(message), { status: response.status,
    authorizationRequired: response.status === 401 || /insufficientPermissions|authError/i.test(reason), reason });
}

async function request(url, token, { method = 'GET', body, http = fetch, csv = false } = {}) {
  const parsed = new URL(url, base);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'youtubereporting.googleapis.com')
    throw new Error('Reporting 下载地址不属于 Google 官方 API');
  let response;
  const attempts = method === 'GET' ? 3 : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      response = await http(parsed, { method, headers: { Authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: 'error', signal: AbortSignal.timeout(30000) });
      break;
    } catch (problem) {
      if (attempt === attempts) {
        const stage = csv ? 'CSV 下载' : parsed.pathname.endsWith('/reportTypes') ? '报表类型读取' :
          parsed.pathname.endsWith('/reports') ? '报表清单读取' : '任务读取';
        throw Object.assign(new Error('YouTube Reporting ' + stage + '连接中断（已重试 ' + attempts + ' 次）'),
          { cause: problem, networkStage: stage });
      }
      await new Promise(resolve => setTimeout(resolve, 300 * attempt));
    }
  }
  if (!response.ok) throw apiError(response, await response.json().catch(() => ({})));
  if (csv) {
    const length = Number(response.headers?.get?.('content-length'));
    if (Number.isFinite(length) && length > 20_000_000) throw new Error('Reporting 报表超过 20MB 安全上限');
    const content = await response.text();
    if (content.length > 20_000_000) throw new Error('Reporting 报表超过 20MB 安全上限');
    return content;
  }
  return response.json();
}

function parseCsv(content) {
  const result = [];
  let row = [], value = '', quoted = false;
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (quoted && char === '"' && content[i + 1] === '"') { value += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && (char === ',' || char === '\t')) { row.push(value); value = ''; }
    else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && content[i + 1] === '\n') i++;
      row.push(value); value = '';
      if (row.some(cell => cell !== '')) result.push(row);
      row = [];
    } else value += char;
  }
  if (quoted) throw new Error('Reporting CSV 引号不完整');
  if (value || row.length) { row.push(value); result.push(row); }
  return result;
}

function parseReachReport(content, channelId) {
  const [header, ...lines] = parseCsv(content.replace(/^\uFEFF/, ''));
  const required = ['date', 'channel_id', 'video_id', 'video_thumbnail_impressions', 'video_thumbnail_impressions_ctr'];
  if (!header || !required.every(name => header.includes(name)) || new Set(header).size !== header.length)
    throw new Error('Reach 报表列不符合官方 channel_reach_basic_a1 结构');
  return lines.map(values => {
    if (values.length !== header.length) throw new Error('Reach 报表行列数不匹配');
    const item = Object.fromEntries(header.map((key, index) => [key, values[index]]));
    const date = /^\d{8}$/.test(item.date) ? item.date.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') : item.date;
    const impressions = Number(item.video_thumbnail_impressions);
    const ctr = Number(item.video_thumbnail_impressions_ctr);
    if (item.channel_id && item.channel_id !== channelId || item.video_id && !videoIdPattern.test(item.video_id) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isSafeInteger(impressions) || impressions < 0 ||
      !Number.isFinite(ctr) || ctr < 0 || ctr > 1) throw new Error('Reach 报表存在频道、日期或指标异常');
    return { date, platformVideoId: item.video_id || null, channelIdMissing: !item.channel_id,
      impressions, ctrFraction: ctr };
  });
}

async function collectYoutubeReach(privateDir, accountId, channelId, knownIds = [],
  { maxReports = 30, existingJobId = null, http = fetch, getToken = analyticsCredentials } = {}) {
  if (!channelIdPattern.test(channelId) || !Number.isInteger(maxReports) || maxReports < 1 || maxReports > 365)
    throw new Error('Reporting 请求参数无效');
  const token = await getToken(privateDir, accountId, channelId);
  const types = await request('reportTypes', token, { http });
  if (!types.reportTypes?.some(row => row.id === typeId))
    return { status: 'unavailable', reason: '当前频道尚未提供官方 Reach Basic 报表类型', reports: [] };
  let job;
  if (existingJobId) {
    job = await request('jobs/' + encodeURIComponent(existingJobId), token, { http });
    if (job.id !== existingJobId || job.reportTypeId !== typeId)
      throw new Error('已有 Reach 报表任务的 ID 或报告类型不匹配，已停止同步且不会重建任务');
  } else {
    const jobs = await request('jobs?includeSystemManaged=true', token, { http });
    job = jobs.jobs?.find(row => row.reportTypeId === typeId);
  }
  if (!job) {
    job = await request('jobs', token, { method: 'POST', body: { reportTypeId: typeId, name: 'ORIN YouTube Reach Basic' }, http });
    if (!job.id) throw new Error('Reporting API 未返回报表任务 ID');
    return { status: 'pending', reason: '已创建官方 Reach 报表任务，等待 YouTube 生成首份报表',
      jobId: job.id, jobCreatedAt: job.createTime, availableReportCount: 0, reports: [] };
  }
  const metadata = [];
  let pageToken = '';
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ pageSize: '100', ...(pageToken ? { pageToken } : {}) });
    const result = await request('jobs/' + encodeURIComponent(job.id) + '/reports?' + query, token, { http });
    metadata.push(...(result.reports || []));
    pageToken = result.nextPageToken || '';
    if (!pageToken) break;
  }
  const known = new Set(knownIds);
  const fresh = metadata.filter(row => row.id && row.downloadUrl && !known.has(row.id))
    .sort((a, b) => String(a.createTime).localeCompare(String(b.createTime))).slice(-maxReports);
  const reports = [];
  for (const item of fresh) {
    const content = await request(item.downloadUrl, token, { http, csv: true });
    const rows = parseReachReport(content, channelId);
    reports.push({ reportId: item.id, jobId: job.id, createTime: item.createTime,
      startTime: item.startTime, endTime: item.endTime, rows,
      downloadStatus: 'success', downloadedAt: new Date().toISOString(), downloadedBytes: Buffer.byteLength(content),
      parsedRows: rows.length });
  }
  return { status: reports.length ? 'synced' : metadata.length ? 'up-to-date' : 'pending',
    reason: metadata.length ? null : '官方报表任务已存在，YouTube 尚未生成可下载报表', jobId: job.id,
    jobCreatedAt: job.createTime, reportTypeId: job.reportTypeId, availableReportCount: metadata.length,
    collectedAt: new Date().toISOString(), source: 'youtube-reporting', channelId, reports };
}

module.exports = { collectYoutubeReach, parseReachReport, typeId };
