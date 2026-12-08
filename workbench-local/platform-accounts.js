'use strict';
const fs = require('node:fs/promises');
const https = require('node:https');
const path = require('node:path');
const { readYoutubeOperations } = require('./youtube');
const { applyYoutubeBackfill } = require('./youtube-backfill');
const { publishedId } = require('./youtube-backfill');
const { collectYoutubeAnalytics } = require('./youtube-analytics');
const { applyAnalytics } = require('./youtube-analytics-backfill');
const { collectYoutubeReach } = require('./youtube-reach');
const { applyReach } = require('./youtube-reach-backfill');

const platforms = ['YouTube', 'TikTok', 'Instagram', 'Facebook'];
const hosts = {
  'youtube.com': 'YouTube', 'tiktok.com': 'TikTok', 'instagram.com': 'Instagram',
  'facebook.com': 'Facebook'
};
const channelPath = /^\/channel\/(UC[\w-]{22})$/;
const hour = 3600_000;
const day = 24 * hour;
const calendarDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const platformKey = value => {
  const key = String(value || '').trim().toLowerCase();
  return { yt: 'youtube', 'tik tok': 'tiktok', ig: 'instagram', fb: 'facebook' }[key] || key;
};

function parseProfile(value) {
  let link;
  const input = String(value || '').trim();
  try { link = new URL(input.includes('://') ? input : 'https://' + input); }
  catch { throw fail('请输入 HTTPS 账号主页链接'); }
  const host = link.hostname.replace(/^www\./, '');
  const platform = Object.hasOwn(hosts, host) && hosts[host];
  if (!platform || link.protocol !== 'https:' || link.username || link.password || link.port) {
    throw fail('请选择四个平台的官方 HTTPS 账号主页');
  }
  const pathname = link.pathname.replace(/\/$/, '');
  const rules = {
    YouTube: /^(?:\/channel\/UC[\w-]{22}|\/@[^/?#]+)$/,
    TikTok: /^\/@[\w.]+$/,
    Instagram: /^\/[\w.]+$/,
    Facebook: /^\/[\w.]+$/
  };
  if (!rules[platform].test(pathname) || /^\/(?:watch|reels?|videos|stories|explore|accounts|share|login|p|groups|help|home\.php|tv|discover|direct|settings|marketplace|events|pages|gaming|notifications|privacy|search|live)$/i.test(pathname)) {
    throw fail('请输入账号主页链接。YouTube 公开订阅需要 /channel/UC… 链接');
  }
  if (platform === 'Facebook' && pathname.toLowerCase() === '/profile.php') {
    const identifier = link.searchParams.get('id');
    if (!/^\d+$/.test(identifier || '')) throw fail('Facebook 账号链接缺少主页 ID');
    return { platform, channelId: null, url: 'https://www.facebook.com/profile.php?id=' + identifier };
  }
  return { platform, channelId: channelPath.exec(pathname)?.[1] || null, url: 'https://www.' + host + pathname };
}

function sameProfile(left, right) {
  if (!left || !right || left.platform !== right.platform) return false;
  if (left.channelId || right.channelId) return Boolean(left.channelId && left.channelId === right.channelId);
  return left.url?.toLowerCase() === right.url?.toLowerCase();
}

function newAccount(data, platform, name) {
  const id = Math.max(Number.isSafeInteger(data.seq) ? data.seq : 1, 1,
    data.accounts.reduce((next, row) => Math.max(next, row.id + 1), 1));
  data.seq = id + 1;
  const account = { id, platform, name, region: 'overseas', tier: '' };
  data.accounts.push(account);
  return account;
}

function resolveTikTokAccount(data, profile, requestedId = null) {
  const links = data.settings?.platformSync || {};
  const profileUrl = 'https://www.tiktok.com/@' + profile.username.toLowerCase();
  const tiktok = row => platformKey(row.platform) === 'tiktok';
  const matching = data.accounts.filter(row => tiktok(row) &&
    (links[row.id]?.openId === profile.open_id || links[row.id]?.url?.toLowerCase() === profileUrl));
  const selected = requestedId == null ? null : data.accounts.find(row => row.id === requestedId && tiktok(row));
  if ((requestedId != null && !selected) || matching.length > 1 ||
      matching.some(row => selected && row.id !== selected.id)) throw fail('该 TikTok 账号已关联另一条运营账号', 409);
  if (selected && ((links[selected.id]?.openId && links[selected.id].openId !== profile.open_id) ||
      (links[selected.id]?.url && links[selected.id].url.toLowerCase() !== profileUrl))) {
    throw fail('授权的 TikTok 账号与此运营账号主页不符', 409);
  }
  return selected || matching[0] || newAccount(data, 'TikTok', profile.display_name || profile.username);
}

function decodeText(value) {
  return value.replace(/&(?:amp|lt|gt|apos|quot|#\d+|#x[\da-f]+);/gi, entity => {
    const symbols = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&apos;': "'", '&quot;': '"' };
    if (symbols[entity]) return symbols[entity];
    const hexadecimal = entity.startsWith('&#x');
    const point = Number.parseInt(entity.slice(hexadecimal ? 3 : 2, -1), hexadecimal ? 16 : 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  }).trim();
}

async function readYoutubeFeed(channelId) {
  if (!/^UC[\w-]{22}$/.test(channelId)) throw fail('公开订阅需要有效的 YouTube 频道 ID');
  const response = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + channelId, {
    redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw fail('YouTube 公开订阅返回 HTTP ' + response.status);
  const feed = await response.text();
  const value = (xml, tag) => new RegExp('<' + tag + '>([^<]*)</' + tag + '>').exec(xml)?.[1];
  const header = feed.split('<entry>')[0];
  const headerId = value(header, 'yt:channelId');
  if (!feed.includes('<feed') || !feed.includes('</feed>') || ![channelId, channelId.slice(2)].includes(headerId)) {
    throw fail('YouTube 公开订阅未返回预期频道');
  }
  const videos = [];
  for (const match of feed.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const entry = match[1];
    const id = value(entry, 'yt:videoId');
    const title = value(entry, 'title');
    const publishedAt = value(entry, 'published');
    if (!/^[\w-]{11}$/.test(id || '') || value(entry, 'yt:channelId') !== channelId || !title || !Number.isFinite(Date.parse(publishedAt))) continue;
    const viewText = /<media:statistics\b[^>]*\bviews="(\d+)"/.exec(entry)?.[1];
    videos.push({ id, title: decodeText(title), publishedAt, url: 'https://www.youtube.com/watch?v=' + id,
      views: viewText !== undefined && Number.isSafeInteger(Number(viewText)) ? Number(viewText) : null,
      likes: null, comments: null });
  }
  return { name: decodeText(value(header, 'name') || ''), followers: null, videoCount: null, channelViews: null, videos };
}

const embedEndpoints = {
  TikTok: 'https://www.tiktok.com/oembed',
  Instagram: 'https://graph.facebook.com/v27.0/instagram_oembed',
  Facebook: 'https://graph.facebook.com/v27.0/oembed_video'
};

function publicVideoUrl(link, value) {
  let video;
  try { video = new URL(value); } catch { throw fail('请输入完整的公开视频链接'); }
  if (video.protocol !== 'https:' || video.username || video.password || video.port ||
      hosts[video.hostname.replace(/^www\./, '')] !== link.platform) throw fail('视频链接与账号平台不符');
  const pathname = video.pathname.replace(/\/$/, '');
  const accountPath = new URL(link.url).pathname.toLowerCase();
  const match = {
    TikTok: /^\/(@[\w.]+)\/video\/(\d+)$/,
    Instagram: /^\/(?:p|reel)\/([\w-]+)$/,
    Facebook: /^\/(?:[\w.]+\/videos|reel)\/(\d+)$/
  }[link.platform]?.exec(pathname);
  if (!match || (link.platform === 'TikTok' && '/' + match[1].toLowerCase() !== accountPath)) {
    throw fail('请填写该账号的标准公开视频链接，短链和分享链接需要先展开');
  }
  return video.origin + pathname + '/';
}

async function checkPublicEmbed(link) {
  const endpoint = new URL(embedEndpoints[link.platform]);
  endpoint.searchParams.set('url', link.videoUrl);
  const proxy = link.platform === 'TikTok' ? await fs.readFile(path.join(__dirname,'.video-private','tiktok-public-proxy.txt'),'utf8')
    .catch(problem => { if (problem.code !== 'ENOENT') throw problem; return ''; }) : '';
  const result = proxy.trim() ? await fetchTikTokViaProxy(endpoint, proxy.trim()) : await fetch(endpoint, {
    redirect: 'error', signal: AbortSignal.timeout(15000)
  }).then(response => {
    if (!response.ok) throw fail(link.platform + ' 公开内容探测返回 HTTP ' + response.status);
    return response.json();
  });
  if (result.provider_name !== link.platform || !result.html) throw fail('平台未返回可嵌入的公开视频');
  return { availability: 'embeddable', videos: [], followers: null, videoCount: null, channelViews: null };
}

async function fetchTikTokViaProxy(endpoint, proxy) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(proxy)) throw fail('TikTok 公开探测的 HTTP 代理配置无效');
  const agent = new https.Agent({ proxyEnv: { HTTPS_PROXY: proxy } });
  try {
    return await new Promise((resolve, reject) => {
      const request = https.get(endpoint, { agent, signal: AbortSignal.timeout(15_000) }, async response => {
        try {
          if (response.statusCode !== 200) throw fail('TikTok 公开内容探测返回 HTTP ' + response.statusCode);
          let body = '';
          response.setEncoding('utf8');
          for await (const chunk of response) {
            body += chunk;
            if (body.length > 500_000) throw fail('TikTok 公开内容探测响应过大');
          }
          resolve(JSON.parse(body));
        } catch (problem) { reject(problem); }
      });
      request.once('error', reject);
    });
  } finally { agent.destroy(); }
}

const adapters = {
  'youtube-public': { interval: 6 * hour, collect: link => readYoutubeFeed(link.channelId) },
  'youtube-official': { interval: hour, collect: (link, privateDir, id) => readYoutubeOperations(privateDir, id, link.channelId) },
  'public-embed': { interval: day, collect: checkPublicEmbed }
};

function createPlatformSync({ readData, transact, privateDir, tiktok }) {
  const running = new Map();
  const availableAdapters = { ...adapters,
    ...(tiktok ? { 'tiktok-official': { interval: hour, collect: (link, dir, id) => tiktok.collect(dir, id) } } : {}) };
  const records = data => data.settings?.platformSync || {};
  const store = data => ((data.settings ||= {}).platformSync ||= {});

  async function onboard(body) {
    const link = parseProfile(body.url);
    const method = link.channelId ? 'youtube-public' : 'link';
    if (body.action === 'preview') {
      let name, warning;
      if (link.channelId) {
        try { name = (await readYoutubeFeed(link.channelId)).name; }
        catch { warning = '暂时无法读取公开订阅，可以填写名称后保存，后台会再尝试同步。'; }
      }
      const slug = new URL(link.url).pathname.split('/').pop();
      let label = slug;
      try { label = decodeURIComponent(slug); } catch { /* Keep the encoded name if needed. */ }
      return { ...link, method, name: name || (link.channelId ? '' : label.replace(/^@/, '').replace(/^profile\.php$/i, '')), warning };
    }
    if (body.action !== 'add') throw fail('未知账号新增操作');
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 150) throw fail('请填写 1–150 个字符的账号名称');
    const { result } = await transact(data => {
      const duplicate = data.accounts.find(row => sameProfile(records(data)[row.id], link));
      if (duplicate) throw fail('这个主页已添加到「' + duplicate.name + '」', 409);
      const account = newAccount(data, link.platform, name);
      store(data)[account.id] = { ...link, method, automatic: method !== 'link',
        status: method === 'link' ? 'link-only' : 'pending' };
      return { id: account.id };
    });
    if (method === 'youtube-public') void sync(result.id, true).catch(() => {});
    return result;
  }

  function bindYoutube(data, account, channel) {
    const previous = records(data)[account.id];
    const link = parseProfile('https://www.youtube.com/channel/' + channel.id);
    const sampledAt = new Date().toISOString();
    store(data)[account.id] = { ...link, method: 'youtube-official', automatic: true, status: 'pending',
      ...(previous?.channelId === channel.id ? { history: previous.history, latest: previous.latest,
        analyticsEnabled: previous.analyticsEnabled, analyticsSync: previous.analyticsSync, reachSync: previous.reachSync } : {}),
      profile: { name: channel.name, avatar: channel.avatar, followers: channel.followers, sampledAt } };
  }

  function bindTikTok(data, account, user) {
    const previous = records(data)[account.id];
    const link = parseProfile('https://www.tiktok.com/@' + user.username);
    store(data)[account.id] = { ...link, openId: user.open_id, method: 'tiktok-official', automatic: true,
      status: 'pending', ...(previous?.openId === user.open_id ? { history: previous.history, latest: previous.latest } : {}),
      profile: { name: user.display_name || user.username, avatar: user.avatar_url || '',
        followers: Number.isSafeInteger(user.follower_count) ? user.follower_count : null,
        sampledAt: new Date().toISOString() } };
  }

  async function update(id, body) {
    if (body.action === 'sync') return sync(id, true);
    if (body.action === 'analytics-sync' || body.action === 'analytics-backfill')
      return syncAnalytics(id, true, body.action === 'analytics-backfill' ? 365 : 90);
    if (body.action === 'reach-sync' || body.action === 'reach-backfill')
      return syncReach(id, true, body.action === 'reach-backfill' ? 365 : 30);
    const { result } = await transact(data => {
      const account = data.accounts.find(row => row.id === id);
      if (!account) throw fail('该账号不存在', 404);
      const before = records(data)[id];
      if (body.action === 'disconnect') {
        if (!before) return false;
        delete store(data)[id];
        return { status: 'disconnected' };
      }
      if (body.action !== 'configure') throw fail('未知账号同步操作');
      const link = parseProfile(body.url);
      if (platformKey(link.platform) !== platformKey(account.platform)) throw fail('主页平台与 ORIN 中的账号平台不一致');
      const method = body.method;
      if (method === 'public-embed' && Object.hasOwn(embedEndpoints, link.platform)) {
        link.videoUrl = publicVideoUrl(link, body.videoUrl);
      } else if (method !== 'link' && (link.platform !== 'YouTube' || !link.channelId || !['youtube-public', 'youtube-official'].includes(method))) {
        throw fail('当前账号链接不支持指定同步方式');
      }
      const identical = before?.url === link.url && before?.method === method && before?.videoUrl === link.videoUrl;
      const record = { ...link, method, automatic: method !== 'link' && body.automatic === true,
        status: identical ? before.status : method === 'link' ? 'link-only' : 'pending',
        ...(identical ? { latest: before.latest, history: before.history, attemptedAt: before.attemptedAt,
          error: before.error, profile: before.profile, analyticsEnabled: before.analyticsEnabled,
          analyticsSync: before.analyticsSync, reachSync: before.reachSync } : {}) };
      store(data)[id] = record;
      return record;
    });
    if (body.action === 'configure' && result?.status === 'pending') return sync(id, true);
    return result;
  }

  function sync(id, manual) {
    if (running.has(id)) return running.get(id);
    const work = (async () => {
      const { data } = await readData();
      const config = records(data)[id];
      const adapter = availableAdapters[config?.method];
      const account = data.accounts.find(row => row.id === id);
      if (!config || !adapter || platformKey(account?.platform) !== platformKey(config.platform)) throw fail('请先为该账号选择可用的采集方式');
      const elapsed = Date.now() - Date.parse(config.attemptedAt);
      const interval = config.status === 'failed' && config.retryAt ? Date.parse(config.retryAt) - Date.parse(config.attemptedAt) : adapter.interval;
      if (elapsed < (manual ? 60_000 : interval)) {
        if (manual) throw fail('请在上次刷新一分钟后重试', 429);
        return config;
      }
      let sample, reason, authorizationRequired = false;
      try { sample = await adapter.collect(config, privateDir, id); }
      catch (error) { reason = error.status ? error.message : '无法完成平台读取，请稍后重试'; authorizationRequired = Boolean(error.authorizationRequired); }
      const now = new Date();
      return (await transact(current => {
        const row = records(current)[id];
        if (row?.url !== config.url || row?.method !== config.method || row?.videoUrl !== config.videoUrl ||
          !current.accounts.some(account => account.id === id && platformKey(account.platform) === platformKey(config.platform))) return false;
        row.attemptedAt = now.toISOString();
        row.status = sample ? 'synced' : authorizationRequired ? 'authorization-required' : 'failed';
        row.error = reason;
        if (sample && config.method === 'tiktok-official' && sample.openId !== config.openId) {
          sample = null; reason = 'TikTok 返回的账号身份与授权绑定不符'; authorizationRequired = true;
          row.status = 'authorization-required'; row.error = reason;
        }
        if (sample) {
          row.failureCount = 0;
          delete row.retryAt;
          row.latest = { ...sample, source: config.method, collectedAt: row.attemptedAt };
          if (config.method === 'youtube-official' && sample.avatar) {
            row.profile = { ...row.profile, name: sample.name || row.profile?.name,
              avatar: sample.avatar, sampledAt: row.attemptedAt };
          }
          if (config.platform === 'YouTube' || config.method === 'tiktok-official') {
            const date = calendarDay.format(now);
            if (config.method === 'youtube-official') {
              row.backfill = applyYoutubeBackfill(current, id, config.channelId, sample, row.attemptedAt, date);
            }
            const daily = { date, source: config.method, collectedAt: row.attemptedAt,
              followers: sample.followers, videoCount: sample.videoCount, channelViews: sample.channelViews,
              videoViews: Object.fromEntries(sample.videos.filter(video => video.views != null).map(video => [video.id, video.views])) };
            row.history = [...(row.history || []).filter(item => item.date !== date), daily].slice(-30);
          }
        } else {
          row.failureCount = (row.failureCount || 0) + 1;
          row.retryAt = authorizationRequired ? null : new Date(now.getTime() + Math.min(2 ** Math.min(row.failureCount, 6) * 60_000, adapter.interval)).toISOString();
        }
        return row;
      })).result;
    })().finally(() => running.delete(id));
    running.set(id, work);
    return work;
  }

  function syncAnalytics(id, manual, days = 90) {
    const key = 'analytics:' + id;
    if (running.has(key)) return running.get(key);
    const work = (async () => {
      const { data } = await readData();
      const config = records(data)[id];
      const account = data.accounts.find(row => row.id === id && platformKey(row.platform) === 'youtube');
      if (!account || config?.method !== 'youtube-official' || !config.channelId || !config.analyticsEnabled)
        throw fail('请先为此账号授权 YouTube Analytics', 409);
      const before = config.analyticsSync || {};
      const interval = before.status === 'failed' && before.retryAt ? Date.parse(before.retryAt) - Date.parse(before.attemptedAt) : 6 * hour;
      if (Date.now() - Date.parse(before.attemptedAt || 0) < (manual ? 60_000 : interval)) {
        if (manual) throw fail('请在上次 Analytics 刷新一分钟后重试', 429);
        return before;
      }
      const ids = data.videos.filter(row => row.account_id === id).map(publishedId).filter(Boolean);
      let sample, problem;
      try { sample = await collectYoutubeAnalytics(privateDir, id, config.channelId, ids, { days }); }
      catch (error) { problem = error; }
      return (await transact(current => {
        const row = records(current)[id];
        if (row?.channelId !== config.channelId || row?.method !== 'youtube-official' || !row.analyticsEnabled) return false;
        const now = new Date().toISOString();
        row.analyticsSync ||= {};
        row.analyticsSync.attemptedAt = now;
        if (sample) {
          row.analyticsSync.status = 'synced';
          row.analyticsSync.error = null;
          row.analyticsSync.failureCount = 0;
          row.analyticsSync.lastSuccessAt = now;
          row.analyticsSync.result = applyAnalytics(current, id, config.channelId, sample);
        } else {
          row.analyticsSync.status = problem?.authorizationRequired ? 'authorization-required' : 'failed';
          row.analyticsSync.error = problem?.status ? problem.message : 'Analytics 暂时无法读取';
          row.analyticsSync.failureCount = (row.analyticsSync.failureCount || 0) + 1;
          row.analyticsSync.retryAt = problem?.authorizationRequired ? null :
            new Date(Date.now() + Math.min(2 ** Math.min(row.analyticsSync.failureCount, 6) * 60_000, 6 * hour)).toISOString();
        }
        return row.analyticsSync;
      })).result;
    })().finally(() => running.delete(key));
    running.set(key, work);
    return work;
  }

  function syncReach(id, manual, maxReports = 30) {
    const key = 'reach:' + id;
    if (running.has(key)) return running.get(key);
    const work = (async () => {
      const { data } = await readData();
      const config = records(data)[id];
      const account = data.accounts.find(row => row.id === id && platformKey(row.platform) === 'youtube');
      if (!account || config?.method !== 'youtube-official' || !config.channelId || !config.analyticsEnabled)
        throw fail('请先连接并授权此 YouTube 频道的 Analytics 只读权限', 409);
      const before = config.reachSync || {};
      const interval = before.status === 'failed' && before.retryAt ? Date.parse(before.retryAt) - Date.parse(before.attemptedAt)
        : before.status === 'pending' ? hour : 24 * hour;
      if (Date.now() - Date.parse(before.attemptedAt || 0) < (manual ? 60_000 : interval)) {
        if (manual) throw fail('请在上次 Reach 刷新一分钟后重试', 429);
        return before;
      }
      const knownIds = (data.reachReports || []).filter(row => row.account_id === id && row.channelId === config.channelId)
        .map(row => row.reportId);
      let sample, problem;
      try { sample = await collectYoutubeReach(privateDir, id, config.channelId, knownIds,
        { maxReports, existingJobId: before.jobId || null }); }
      catch (error) { problem = error; }
      return (await transact(current => {
        const row = records(current)[id];
        if (row?.channelId !== config.channelId || row?.method !== 'youtube-official' || !row.analyticsEnabled) return false;
        const now = new Date().toISOString();
        row.reachSync ||= {};
        Object.assign(row.reachSync, { attemptedAt: now, status: sample?.status ||
          (problem?.authorizationRequired ? 'authorization-required' : 'failed'),
          error: sample?.reason || (problem ? problem.message : null), jobId: sample?.jobId || row.reachSync.jobId,
          jobCreatedAt: sample?.jobCreatedAt || row.reachSync.jobCreatedAt,
          reportTypeId: sample?.reportTypeId || row.reachSync.reportTypeId,
          availableReportCount: sample?.availableReportCount ?? row.reachSync.availableReportCount });
        row.reachSync.pollHistory ||= [];
        row.reachSync.pollHistory.push({ checkedAt: now, status: row.reachSync.status,
          jobId: row.reachSync.jobId, availableReportCount: sample?.availableReportCount ?? null,
          downloadedReports: sample?.reports?.length || 0,
          parsedRows: sample?.reports?.reduce((sum, report) => sum + report.rows.length, 0) || 0,
          error: row.reachSync.error });
        row.reachSync.pollHistory = row.reachSync.pollHistory.slice(-100);
        if (row.reachSync.status === 'pending' && row.reachSync.jobCreatedAt &&
          Date.now() - Date.parse(row.reachSync.jobCreatedAt) >= 48 * hour) {
          row.reachSync.diagnostic = { checkedAt: now, jobId: row.reachSync.jobId,
            reportTypeId: row.reachSync.reportTypeId || 'channel_reach_basic_a1',
            availableReportCount: row.reachSync.availableReportCount || 0,
            channelId: config.channelId, officialError: row.reachSync.error,
            conclusion: '任务创建超过 48 小时且尚无官方报表；保留任务并继续轮询，需核查频道报表资格和官方任务状态' };
        }
        if (sample) {
          row.reachSync.failureCount = 0;
          row.reachSync.retryAt = null;
          if (sample.status === 'synced') {
            row.reachSync.lastSuccessAt = now;
            row.reachSync.result = applyReach(current, id, config.channelId, sample);
          }
        } else {
          row.reachSync.failureCount = (row.reachSync.failureCount || 0) + 1;
          row.reachSync.retryAt = problem?.authorizationRequired ? null :
            new Date(Date.now() + Math.min(2 ** Math.min(row.reachSync.failureCount, 6) * 60_000, 24 * hour)).toISOString();
        }
        return row.reachSync;
      })).result;
    })().finally(() => running.delete(key));
    running.set(key, work);
    return work;
  }

  async function tick() {
    await transact(data => {
      const cutoff = Date.now() - 30 * day;
      let changed = false;
      for (const row of Object.values(records(data))) {
        const history = row.history?.filter(sample => Date.parse(sample.collectedAt) >= cutoff);
        if (history && history.length !== row.history.length) { row.history = history; changed = true; }
        if (row.latest && Date.parse(row.latest.collectedAt) < cutoff) { delete row.latest; changed = true; }
      }
      return changed;
    });
    const { data } = await readData();
    for (const account of data.accounts) {
      const row = records(data)[account.id];
      if (row?.automatic && availableAdapters[row.method] && row.status !== 'authorization-required' &&
        (!row.retryAt || Date.now() >= Date.parse(row.retryAt))) {
        await sync(account.id, false).catch(error => {
          if (!error.status) console.error('运营数据定时同步失败');
        });
      }
      if (row?.analyticsEnabled && row.analyticsSync?.status !== 'authorization-required' &&
        (!row.analyticsSync?.retryAt || Date.now() >= Date.parse(row.analyticsSync.retryAt))) {
        await syncAnalytics(account.id, false).catch(error => {
          if (!error.status) console.error('YouTube Analytics 定时同步失败');
        });
      }
      if (row?.analyticsEnabled && row?.method === 'youtube-official' &&
        !['authorization-required', 'unavailable'].includes(row.reachSync?.status) &&
        (!row.reachSync?.retryAt || Date.now() >= Date.parse(row.reachSync.retryAt))) {
        await syncReach(account.id, false).catch(error => {
          if (!error.status) console.error('YouTube Reach 定时同步失败');
        });
      }
    }
  }

  function preserve(current, replacement) {
    const stable = records(current);
    if (Object.keys(stable).length) {
      (replacement.settings ||= {}).platformSync = Object.fromEntries(replacement.accounts
        .filter(account => stable[account.id] && platformKey(stable[account.id].platform) === platformKey(account.platform))
        .map(account => [account.id, stable[account.id]]));
    } else if (replacement.settings) delete replacement.settings.platformSync;
  }

  return { update, tick, preserve, onboard, bindYoutube, bindTikTok, sync, syncAnalytics, syncReach };
}

module.exports = { createPlatformSync, parseProfile, newAccount, resolveTikTokAccount,
  readYoutubeFeed, checkPublicEmbed, platforms };
