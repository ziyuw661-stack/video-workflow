'use strict';

const metricColors = [
  ['#f0f6fc', '#b9c8ed', '#3a82ed'], ['#f6f2fd', '#d5c2f2', '#8051f5'],
  ['#fdf0f3', '#f6afb9', '#f52f60'], ['#edf8f5', '#a8d5c7', '#08a47a'],
  ['#fcf6ec', '#f0c792', '#ef9f0a'], ['#edf8f5', '#a8d5c7', '#08a47a']
];
const interactionKeys = ['likes', 'comments', 'shares', 'saves'];
const interactionNames = ['点赞', '评论', '分享', '收藏'];
const interactionColors = ['#3a82ed','#a576ed','#f4a531','#1baa86'];
const chip = (name, action, value, active, prefix = '') => `<button type="button" class="chip" aria-pressed="${active}" data-action="${action}" data-value="${h(value)}">${prefix}${h(name)}</button>`;

const exactNumber = value => (Number(value) || 0).toLocaleString('zh-CN');
const chartPoint = (label, detail) => `data-chart-point data-label="${h(label)}" data-detail="${h(detail)}" tabindex="0" role="button" aria-label="${h(label + '，' + detail)}"`;
const chartBox = content => `<div class="chart-box" data-chart>${content}<div class="chart-tip" hidden><b></b><span></span></div></div>`;

function plotFrame(label, width, height, content) {
  return chartBox(`<svg class="chart" viewBox="0 0 ${width} ${height}" role="group" aria-label="${h(label)}">${content}</svg>`);
}

function playTrend(records, allRecords) {
  if (!records.length) return empty('还没有按天数据。可导入每日数据，或点「＋ 记一天」手记。');
  const width = 530, height = 244, left = 45, right = 10, top = 12, bottom = 29;
  const span = width - left - right, tall = height - top - bottom;
  const end = newest(allRecords)[0]?.date || currentDate();
  const points = Array.from({ length: 14 }, (_, index) => {
    const date = dayShift(end, index - 13);
    const entries = records.filter(row => row.date === date && row.total_plays != null && row.total_plays !== '');
    return { date, count: entries.length, value: sum(entries, 'total_plays'), x: left + index * span / 13 };
  });
  const maximum = Math.max(...points.map(p => p.value), 1);
  const unit = 10 ** Math.floor(Math.log10(maximum / 4));
  const scaled = maximum / 4 / unit;
  const roundedMax = Math.max(4, 4 * unit * ([1, 2, 2.5, 5, 10].find(step => step >= scaled) || 10));
  const y = value => top + tall * (1 - value / roundedMax);
  let content = Array.from({ length: 5 }, (_, index) => {
    const value = roundedMax / 4 * index;
    const label = value >= 10000 ? compact(value, value >= 100000 ? 0 : 1) : String(Math.round(value));
    return `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(value)}" y2="${y(value)}"/><text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${label}</text>`;
  }).join('');
  content += `<path class="axis" fill="none" d="M${left} ${top}V${height-bottom}H${width-right}"/>`;
  let preceding = null;
  for (const [index, point] of points.entries()) {
    if (index % 2 === 0) content += `<text x="${point.x}" y="${height - 7}" text-anchor="middle">${shortDate(point.date)}</text>`;
    if (point.count && preceding) content += `<path d="M${preceding.x} ${y(preceding.value)}L${point.x} ${y(point.value)}" fill="none" stroke="var(--accent)" stroke-width="2"/>`;
    if (point.count) content += `<circle cx="${point.x}" cy="${y(point.value)}" r="2.5" stroke="var(--accent)" fill="white" stroke-width="1.7"/>`;
    preceding = point.count ? point : null;
  }
  const half = span / 26;
  content += points.map((point, index) => {
    const edge = index === 0 || index === points.length - 1;
    const label = point.count ? '总播放 ' + exactNumber(point.value) : '当天暂无播放记录';
    return `<g ${chartPoint(point.date, label)}>
      <rect class="chart-hit" x="${point.x - (index === 0 ? 0 : half)}" y="${top}" width="${edge ? half : 2*half}" height="${height-top}" />
      <line class="chart-guide" x1="${point.x}" x2="${point.x}" y1="${top}" y2="${height-bottom}"/>
      ${point.count ? `<circle class="chart-marker" cx="${point.x}" cy="${y(point.value)}" r="4.5"/>` : ''}</g>`;
  }).join('');
  return plotFrame('近14天每天总播放趋势图', width, height, content);
}

function followerChart(accounts) {
  const measured = accounts.map(account => ({ ...account, followers: accountFollowers(account).followers })).filter(row => row.followers != null);
  const groups = Map.groupBy(measured, a => knownPlatform(a.platform) || '未填写');
  const platforms = [...new Set([...Object.keys(platformIdentity), ...groups.keys()])]
    .filter(name => groups.has(name)).map(name => [name, sum(groups.get(name), 'followers')]);
  if (!platforms.length) return empty('暂无平台粉丝数据');
  const width = 530, height = 244, left = 45, right = 10, top = 12, bottom = 38;
  const highest = Math.max(...platforms.map(entry => entry[1]), 0);
  const tallest = Math.max(highest, 1);
  const slot = (width - left - right) / platforms.length;
  const y = value => height - bottom - (height - top - bottom) * value / tallest;
  const ticks = [...new Set([0, ...(highest > 15000 ? [15000] : []), highest])];
  const grid = ticks.map(n => `<line class="grid" x1="${left}" x2="${width-right}" y1="${y(n)}" y2="${y(n)}"/><text x="${left-7}" y="${y(n)+4}" text-anchor="end">${n}</text>`).join('');
  const bars = platforms.map(([name, count], index) => {
    const x = left + slot * (index + .5);
    const bar = Math.min(slot * .8, 62);
    return `<g ${chartPoint(name, '粉丝 ' + exactNumber(count))}>
      <rect class="chart-hit chart-band" x="${x-slot/2}" y="${top}" width="${slot}" height="${height-top}" />
      <rect x="${x-bar/2}" y="${y(count)}" width="${bar}" height="${Math.max(count ? 1 : 0, height-bottom-y(count))}" rx="4" fill="${platformDesign(name).color}"/>
      ${platformIcon(name, `x="${x-8}" y="${height-bottom+5}" width="16" height="16"`)}
      <text x="${x}" y="${height-3}" text-anchor="middle">${h(name)}</text></g>`;
  }).join('');
  return plotFrame('各平台粉丝量对比图', width, height, grid + `<path class="axis" fill="none" d="M${left} ${top}V${height-bottom}H${width-right}"/>` + bars);
}

function dashboardMetrics(videos, accounts, revenues, daily, from, to) {
  const n = videos.length;
  const domestic = accounts.filter(a => a.region === 'domestic').length;
  const interactions = interactionKeys.map(key => sum(videos, key));
  const followers = sum(videos, 'new_followers');
  const followerCounts = accounts.map(account => accountFollowers(account).followers).filter(value => value != null);
  const range = '近 ' + days + ' 天';
  const dailyLabel = shortDate(from) + '–' + shortDate(to) + ' · 含老视频';
  const dailyPlays = daily.filter(row => row.total_plays != null && row.total_plays !== '');
  const dailyFollowers = daily.filter(row => row.followers_net != null && row.followers_net !== '');
  const cards = [
    dailyPlays.length ? [range + '总播放（每天口径）', compact(sum(dailyPlays, 'total_plays')), dailyLabel] :
      ['总播放', compact(sum(videos, 'plays')), days ? range + '发布的 ' + n + ' 条视频累计' : n + ' 条视频的累计播放'],
    ['总粉丝', followerCounts.length ? compact(followerCounts.reduce((total, value) => total + Number(value), 0)) : '待同步',
      '有数据 ' + followerCounts.length + ' / ' + accounts.length + ' 个账号 · 国内 ' + domestic + ' / 海外 ' + (accounts.length - domestic)],
    ['总互动', compact(interactions.reduce((total, value) => total + value, 0)), interactions.map((value, i) => interactionNames[i] + ' ' + compact(value)).join(' · ')],
    dailyFollowers.length ? [range + '总涨粉', compact(sum(dailyFollowers, 'followers_net')), dailyLabel] :
      [days ? range + '新发视频涨粉' : '总涨粉（视频带来）', compact(followers), '平均每条涨 ' + (n ? Math.round(followers / n) : 0) + ' 粉'],
    ['平均完播率', percent(mean(videos, 'completion_rate')), mean(videos, 'retention_2s') === null ? '还没回填留存数据' : '2 秒留存平均 ' + percent(mean(videos, 'retention_2s'))],
    ['累计总收益', revenues.length ? money(sum(revenues, 'amount')) : '¥0', revenues.length ? '全部 ' + revenues.length + ' 笔记账合计' : '还没记过收益']
  ];
  return `<div class="metric-grid">${cards.map(([name, value, note], index) => {
    const [tint, edge, mark] = metricColors[index];
    return `<section class="metric" style="--tint:${tint};--edge:${edge};--mark:${mark}"><div class="metric-label"><span aria-hidden="true" class="metric-icon">●</span>${name}</div><strong>${value}</strong><small>${note}</small></section>`;
  }).join('')}</div>`;
}

function dashboardToolbar() {
  const exportMenu = button('全部数据（JSON 备份）', 'export', 'json') +
    Object.entries(exportNames).map(([key, name]) => button(name + '（CSV）', 'export', key)).join('');
  return `<div class="toolbar">
    <div class="row"><span class="group-label">范围</span><div class="segment" role="group" aria-label="按国内海外筛选全站">
      ${[['all', '全部', ''], ['domestic', '国内', '#d34b13'], ['overseas', '海外', '#127ac5']].map(([key, label, color]) =>
        chip(label + ' ' + data.accounts.filter(a => key === 'all' || a.region === key).length, 'scope', key, scope === key,
          color ? `<span aria-hidden="true" class="dot" style="--dot:${color}"></span>` : '')).join('')}
    </div></div>
    <div class="row"><span class="group-label">时间</span><div class="row" role="group" aria-label="看板时间范围">
      ${[0, 7, 30].map(value => chip(value ? '近 ' + value + ' 天' : '全部', 'days', value, days === value)).join('')}
    </div><details class="export"><summary class="pill export-trigger">↓ 导出数据 ▾</summary><div class="export-menu">${exportMenu}</div></details>
    ${button('↑ 导入数据', 'import', '', 'pill')}</div>
  </div>`;
}

function retentionPanel(videos) {
  return chartBox([['2 秒留存', 'retention_2s', '开头钩子'], ['5 秒留存', 'retention_5s', '钩子后留存'], ['完播率', 'completion_rate', '看到最后的比例']].map(([label, key, description]) => {
    const average = mean(videos, key);
    const sample = videos.filter(video => video[key] != null && video[key] !== '').length;
    return `<div class="chart-row" ${chartPoint(label, sample ? percent(average) + ' · ' + sample + ' 条视频' : '暂无回填数据')}><p>${label} <b>${percent(average)}</b></p><div class="progress"><span style="width:${barPercent(average)}%"></span></div><p class="muted">${description}</p></div>`;
  }).join(''));
}

function interactionPanel(videos) {
  const counts = interactionKeys.map(key => sum(videos, key));
  const total = counts.reduce((n, value) => n + value, 0);
  if (!total) return empty('暂无互动数据');
  let offset = 0;
  const arcs = counts.map((count, index) => {
    const fraction = count / total * 100;
    const segment = count ? `<circle ${chartPoint(interactionNames[index], exactNumber(count) + ' 次 · ' + percent(fraction))} cx="55" cy="55" r="43" pathLength="100" stroke="${interactionColors[index]}" stroke-width="16" fill="none" stroke-dasharray="${fraction} ${100-fraction}" stroke-dashoffset="${-offset}" transform="rotate(-90 55 55)"/>` : '';
    offset += fraction;
    return segment;
  }).join('');
  return chartBox(`<div class="interaction"><svg viewBox="0 0 110 110" width="115" role="group" aria-label="互动占比">${arcs}</svg><ul class="dash-list">${counts.map((count, index) => `<li><div class="chart-row" ${chartPoint(interactionNames[index], exactNumber(count) + ' 次 · ' + percent(count / total * 100))}><span class="dot" style="--dot:${interactionColors[index]}"></span>${interactionNames[index]} ${compact(count)} · ${percent(count / total * 100)}</div></li>`).join('')}</ul></div><p class="muted">总互动 ${compact(total)} · 互动率 ${percent(sum(videos, 'plays') ? 100 * total / sum(videos, 'plays') : null)}</p>`);
}

const barPercent = value => Math.max(0, Math.min(100, Number(value) || 0));
const dataBar = (label, detail, share) => chartBox(`<div class="progress interactive-progress" ${chartPoint(label, detail)}><span style="width:${barPercent(share)}%"></span></div>`);

let activePoint = null;
let pinnedPoint = null;

function hideChartTip() {
  if (!activePoint) return;
  activePoint.removeAttribute('data-active');
  activePoint.closest('[data-chart]').querySelector('.chart-tip').hidden = true;
  activePoint = null;
}

function resetChartTip() {
  pinnedPoint = null;
  hideChartTip();
}

function showChartTip(point, event) {
  if (activePoint !== point) hideChartTip();
  activePoint = point;
  point.setAttribute('data-active', '');
  const chart = point.closest('[data-chart]');
  const tip = chart.querySelector('.chart-tip');
  tip.querySelector('b').textContent = point.dataset.label;
  tip.querySelector('span').textContent = point.dataset.detail;
  tip.hidden = false;
  const area = chart.getBoundingClientRect();
  const anchor = point.querySelector('.chart-marker') || point;
  const bounds = anchor.getBoundingClientRect();
  const cursor = event?.pointerType === 'mouse';
  const x = cursor ? event.clientX : bounds.left + bounds.width / 2;
  const y = cursor ? event.clientY : bounds.top + bounds.height / 2;
  const left = x - area.left;
  const top = y - area.top;
  tip.style.left = Math.max(0, Math.min(left + 10, area.width - tip.offsetWidth)) + 'px';
  tip.style.top = Math.max(0, top < tip.offsetHeight + 10 ? top + 14 : top - tip.offsetHeight - 8) + 'px';
}

const chartMain = $('main');
const findPoint = target => target?.closest?.('[data-chart-point]');
function moveChartTip(event) {
  if (pinnedPoint?.isConnected || event.pointerType === 'touch') return;
  const point = findPoint(event.target);
  if (point) showChartTip(point, event);
  else if (!activePoint?.matches(':focus-visible')) hideChartTip();
}
chartMain.addEventListener('pointerover', moveChartTip);
chartMain.addEventListener('pointermove', moveChartTip);
chartMain.addEventListener('pointerout', event => {
  const point = findPoint(event.target);
  if (point === activePoint && point && point !== pinnedPoint && !point.matches(':focus-visible') && findPoint(event.relatedTarget || chartMain) !== point) hideChartTip();
});
chartMain.addEventListener('focusin', event => {
  const point = findPoint(event.target);
  if (point) {
    if (pinnedPoint !== point) pinnedPoint = null;
    showChartTip(point);
  }
});
chartMain.addEventListener('focusout', event => {
  if (findPoint(event.target) === activePoint && !pinnedPoint) hideChartTip();
});
document.addEventListener('click', event => {
  const point = findPoint(event.target);
  if (!point && !pinnedPoint && event.target.closest('[data-chart]')) return;
  if (!point || point === pinnedPoint) {
    resetChartTip();
  } else {
    pinnedPoint = point;
    showChartTip(point);
  }
});
chartMain.addEventListener('keydown', event => {
  const point = findPoint(event.target);
  if (!point) return;
  if (event.key === 'Escape') { pinnedPoint = null; hideChartTip(); }
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); point.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (direction) {
    event.preventDefault();
    const points = Array.from(point.closest('[data-chart]').querySelectorAll('[data-chart-point]'));
    points[(points.indexOf(point) + direction + points.length) % points.length].focus();
  }
});

const list = entries => entries.length ? '<ul class="dash-list">' + entries.map(entry => '<li>' + entry + '</li>').join('') + '</ul>' : empty();

renderers.dashboard = () => {
  const accounts = scopedAccounts();
  const today = currentDate();
  const cutoff = days ? dayShift(today, 1 - days) : '';
  const dateFiltered = row => inScope(row) && (!cutoff || row.date >= cutoff && row.date <= today);
  const videos = data.videos.filter(dateFiltered).sort((a, b) => (metricValue(b, 'plays') || 0) - (metricValue(a, 'plays') || 0));
  const revenues = data.revenues.filter(row => inScope(row) && row.currency === 'CNY');
  const dailyEnd = newest(data.dailyStats)[0]?.date || today;
  const dailyStart = days ? dayShift(dailyEnd, 1 - days) : dailyEnd;
  const daily = days ? data.dailyStats.filter(row => inScope(row) && row.date >= dailyStart && row.date <= dailyEnd) : [];
  const accountsRank = accounts.map(a => {
    const own = videos.filter(v => v.account_id === a.id);
    return { account: a, count: own.length, plays: sum(own, 'plays'), completion: mean(own, 'completion_rate'), newFollowers: sum(own, 'new_followers'), interactions: interactionKeys.reduce((n, key) => n + sum(own, key), 0) };
  }).sort((a, b) => b.plays - a.plays);
  const leader = accountsRank[0];
  const top = videos[0];
  const low = videos.filter(v => v.retention_2s != null).sort((a, b) => a.retention_2s - b.retention_2s)[0];
  const onSchedule = new Set(data.tasks.map(row => row.material_id).filter(id => id != null));
  const backlog = data.materials.filter(record => record.status === 'pool' && !onSchedule.has(record.id)).length;
  const overdue = todayTasks().filter(record => record.date < currentDate()).length;
  const weekday = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const weekStart = dayShift(today, -weekday);
  const weekEnd = dayShift(weekStart, 6);
  const thisWeek = data.tasks.filter(row => inScope(row) && row.date >= weekStart && row.date <= weekEnd);
  const analyticsAccounts = accounts.filter(row => row.platform === 'YouTube');
  return `<h1>数据看板</h1><p class="sub sub-home">先看总数，再看趋势。</p>` + dashboardToolbar() + dashboardMetrics(videos, accounts, revenues, daily, dailyStart, dailyEnd) +
    panel('YouTube Analytics 深度表现', analyticsAccounts.length ? list(analyticsAccounts.map(row => {
      const analytics = row.analytics?.source === 'youtube-analytics'
        ? `${h(row.analytics.startDate + ' — ' + row.analytics.endDate)} · 观看 ${exactNumber(row.analytics.watchMinutes)} 分钟 · 平均 ${row.analytics.averageViewDurationSec == null ? '—' : Number(row.analytics.averageViewDurationSec).toFixed(1) + ' 秒'} · 平均观看 ${percent(row.analytics.averageViewPercentage, 1)}`
        : '未授权或暂无 Analytics 报告';
      const reach = row.reach?.source === 'youtube-reporting'
        ? ` · Reach ${h(row.reach.startDate + ' — ' + row.reach.endDate)} · 展示 ${exactNumber(row.reach.impressions)} · 点击率 ${row.reach.ctrFraction == null ? '—' : (row.reach.ctrFraction * 100).toFixed(2) + '%'}`
        : ' · Reach 等待官方报表或暂无可用数据';
      return `${button(row.name, 'accountDetail', row.id)} · ${analytics}${reach}${row.analytics?.source === 'youtube-analytics' ? ' · ' + button('AI 运营分析', 'nav', 'operations') : ''}`;
    })) : empty('暂无 YouTube 账号'),
      'YouTube 官方报告；收益指标未接入。') +
    `<div class="chart-grid">${panel('近 14 天每天总播放', playTrend(data.dailyStats.filter(inScope), data.dailyStats), '含老视频，当天实际被看的次数。', `<div class="row">${button('每日明细', 'dailyDetail', '', 'text-button')}${button('＋ 记一天', 'edit', 'dailyStats')}</div>`)}${panel('各平台粉丝量对比', followerChart(accounts), '粉丝数在账号页维护。')}</div>` +
    panel('结论', list([
      ...(leader?.count ? [`<b>最值得加投入</b>　${h(leader.account.name)}（${h(leader.account.platform)}） · 累计播放 ${compact(leader.plays)} · ${leader.count} 条视频 · 平均完播 ${percent(leader.completion)}`] : []),
      ...(top ? [`<b>跑得最好的一条</b>　${h(top.title)} · ${h(accountName(top.account_id))} · 播放 ${compact(top.plays)} · 完播 ${percent(top.completion_rate, 2)}`] : []),
      ...(low ? [`<b>最需要先改的</b>　${h(low.title)} · 2 秒留存 ${percent(low.retention_2s, 2)}`] : [])
    ])) +
    panel('异常与待办提醒', list([overdue ? '有 ' + overdue + ' 件任务逾期。' : '没有逾期任务，排期是干净的。', ...(low ? [`《${h(low.title)}》2 秒留存最低（${percent(low.retention_2s, 2)}）。`] : []), '素材池里还有 ' + backlog + ' 条没排期。', '本周任务完成 ' + thisWeek.filter(row => row.status === 'done').length + '/' + thisWeek.length + '，已回填视频 ' + data.videos.filter(row => inScope(row) && row.date >= weekStart && row.date <= weekEnd).length + ' 条。']) +
      `<div class="row">${button('去今日处理', 'nav', 'today')}</div>`) +
    `<div class="two-col">${panel('留存漏斗：人是在哪一步走的', retentionPanel(videos), '2 秒掉得多是开头问题，完播掉得多是中段问题。')}${panel('互动构成：观众更愿意做哪种动作', interactionPanel(videos), '分享、收藏占比高 = 有传播和留存价值。')}</div>` +
    panel('账号排行', list(accountsRank.map(({account: a, count, plays, completion, newFollowers, interactions}, index) =>
      `${index+1} ${button(a.name, 'accountDetail', a.id)} ${platformBadge(a.platform)} ${regionBadge(a.region)} ${badge(tierNames[a.tier])}<div class="record-meta">粉丝 ${followersLabel(a)} · 总播放 ${compact(plays)} · 已记录视频 ${count} 条 · 平均播放 ${count ? compact(plays/count) : '—'} · 互动率 ${percent(plays ? 100*interactions/plays : null)} · 平均完播 ${percent(completion)} · 涨粉 ${compact(newFollowers)}</div>${dataBar(a.name, '总播放 ' + exactNumber(plays), leader?.plays ? plays / leader.plays * 100 : 0)}`))) +
    panel('单条排行 Top 5', list(videos.slice(0, 5).map((v, index) =>
      `<b>#${index + 1}</b> ${button(v.title, 'videoDetail', v.id, 'text-button')}<div class="record-meta">${account(v.account_id)?.platform ? platformBadge(account(v.account_id).platform) : ''}${h(accountName(v.account_id))} · ${shortDate(v.date)} · 点赞率 ${percent(metricValue(v, 'plays') ? metricValue(v, 'likes')/metricValue(v, 'plays')*100 : null)} · 分享率 ${percent(metricValue(v, 'plays') ? v.shares/metricValue(v, 'plays')*100 : null)} · 完播 ${percent(v.completion_rate, 2)} · 2秒留存 ${percent(v.retention_2s, 2)} · ${compact(metricValue(v, 'plays'))} 播放</div>${dataBar(v.title, '播放 ' + exactNumber(metricValue(v, 'plays')), metricValue(top, 'plays') ? metricValue(v, 'plays') / metricValue(top, 'plays') * 100 : 0)}`)), '', button('查看明细 / 回填', 'openDashboardReview', 'videos')) + dashboardReviewDetails();
};
