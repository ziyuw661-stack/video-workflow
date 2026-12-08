'use strict';
let operationsAccount = '';
let operationsDays = 90;
let operationsReport = '';
const operationsDate = delta => dayShift(currentDate(), delta);
const opsList = values => values?.length ? '<ul>' + values.map(value => '<li>' + h(value) + '</li>').join('') + '</ul>' : empty('数据不足，暂无结论');
const opsNumber = value => value == null ? '—' : exactNumber(value);
function opsVideoPreview(video) {
  const id = String(video.platformVideoId || '');
  if (!/^[\w-]{11}$/.test(id)) return '<div class="ops-video-preview-empty">暂无可用的视频预览</div>';
  const url = 'https://www.youtube.com/watch?v=' + id;
  return `<a class="ops-video-preview" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="在 YouTube 播放 ${h(video.title)}">
    <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="${h(video.title)}的 YouTube 缩略图" loading="lazy" referrerpolicy="no-referrer">
    <span class="ops-video-play" aria-hidden="true">▶</span></a>`;
}
function operationsCurrentHtml(account, sync) {
  if (!account || sync?.method !== 'youtube-official') return panel('当前官方事实', empty('请先连接 YouTube 官方只读数据。'));
  const videos = (sync.latest?.videos || []).filter(row => /^[\w-]{11}$/.test(row.id || ''));
  const findLinked = id => data.videos.find(row => row.account_id === account.id &&
    (row.youtubeVideoId === id || row.officialMetrics?.platformVideoId === id));
  const findExternal = id => (data.externalVideos || []).find(row => row.account_id === account.id && row.platformVideoId === id);
  const linked = videos.filter(row => findLinked(row.id)).length;
  const withReach = videos.filter(row => (findLinked(row.id) || findExternal(row.id))?.reach).length;
  const reach = sync.reachSync || {};
  const reachState = reach.status === 'failed' || reach.status === 'authorization-required'
    ? '最近一次 Reach 同步失败：' + (reach.error || '原因待查')
    : ['synced', 'up-to-date'].includes(reach.status) ? 'Reach 报表已核对 · ' + (reach.availableReportCount ?? 0) + ' 份'
      : 'Reach 报表尚未完成同步';
  return panel('当前官方事实', `<p class="sub">${h(account.name)} · 频道数据最近成功读取：${h(sync.latest?.collectedAt || '尚未读取')} · ${h(reachState)}</p>
    ${statsStrip([['官方频道视频', videos.length], ['已关联 ORIN 视频', linked], ['独立保存的视频', videos.length - linked],
      ['有 Reach 数据的视频', withReach], ['Reach 报表', reach.availableReportCount ?? '—']])}
    <div class="row form-actions">${button('刷新频道事实', 'refreshOperationsOfficial')}${button('核对 Reach 新报表', 'refreshOperationsReach')}</div>
    <details class="ops-report-details"><summary>查看官方频道视频（${videos.length}）</summary><div class="ops-video-grid">${videos.map(video => {
      const record = findLinked(video.id) || findExternal(video.id);
      const currentReach = record?.reach;
      return `<article class="panel"><h3>${h(video.title)}</h3>${opsVideoPreview({ title: video.title, platformVideoId: video.id })}
        <p>${h(video.publishedAt?.slice(0, 10) || '日期未知')} · 官方累计播放 ${opsNumber(video.views)} · ${findLinked(video.id) ? '已关联' : '独立保存'}</p>
        <p>Reach 展示 ${opsNumber(currentReach?.impressions)} · 点击率 ${currentReach?.ctrFraction == null ? '—' : percent(currentReach.ctrFraction * 100, 2)}${currentReach ? ' · ' + h(currentReach.startDate) + '—' + h(currentReach.endDate) : ''}</p></article>`;
    }).join('')}</div></details>`);
}

function operationsReportTiming(plan) {
  const cadence = plan?.enabled ? '每周分析已开启。每 7 天尝试生成一份近 90 天的报告。' : '每周分析已关闭。';
  return `<div class="ops-report-timing">
    <p>报告使用生成时已同步的官方数据。调整范围后，点「生成本期报告」生成新报告。</p>
    <p>${h(cadence)}${plan?.enabled && plan.error ? ` <span class="ops-report-error">上次自动生成失败：${h(plan.error)}</span>` : ''}</p>
  </div>`;
}

function operationsReportResults(report, source = '') {
  return `<div class="ops-report-results">
    ${operationsInference(report.inference, source)}
    ${operationsSuggestions(report)}
  </div>`;
}

renderers.operations = () => {
  const accounts = data.accounts.filter(row => String(row.platform).toLowerCase() === 'youtube');
  if (!operationsAccount || !accounts.some(row => String(row.id) === String(operationsAccount))) operationsAccount = String(accounts[0]?.id || '');
  const reports = (data.operationsReports || []).filter(row => !operationsAccount || String(row.accountId) === operationsAccount)
    .slice().sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  if (!reports.some(row => String(row.id) === operationsReport)) operationsReport = String(reports[0]?.id || '');
  const report = reports.find(row => String(row.id) === operationsReport);
  const account = accounts.find(row => String(row.id) === operationsAccount);
  const sync = data.settings?.platformSync?.[operationsAccount];
  const schedule = data.settings?.operationsAnalysis?.[operationsAccount];
  return heading('运营分析', '查看账号表现与历史报告。') +
    panel('统计范围', `<div class="row form-actions"><label>账号 <select id="operations-account">${accounts.map(row => '<option value="' + row.id + '"' + (String(row.id) === operationsAccount ? ' selected' : '') + '>' + h(row.name) + '</option>').join('')}</select></label>
      <label>范围 <select id="operations-days">${[30,90,180,365].map(days => '<option value="' + days + '"' + (days === operationsDays ? ' selected' : '') + '>近 ' + days + ' 天</option>').join('')}</select></label>
      ${button('生成本期报告', 'generateOperations', '', 'primary')}
      ${button(schedule?.enabled ? '关闭每周分析' : '开启每周分析', 'toggleOperationsSchedule')}</div>
      <p class="sub">${h(account ? '账号：' + account.name : '暂无 YouTube 账号')} · ${h(sync?.analyticsSync?.status === 'synced' ? 'Analytics 最近同步：' + sync.analyticsSync.lastSuccessAt : 'Analytics 未授权或暂无深度数据；报告将明确标注缺口')}</p>${operationsReportTiming(schedule)}`)
    + operationsCurrentHtml(account, sync)
    + panel('历史报告', reports.length ? '<div class="row form-actions">' + reports.map(row => button(row.period.startDate + ' — ' + row.period.endDate + ' · ' + row.createdAt.slice(0,10), 'selectOperationsReport', row.id, String(row.id) === operationsReport ? 'primary' : '')).join('') + '</div>' : empty('尚无报告'))
    + (report ? operationsReportHtml(report) : '');
};

function operationsReportHtml(report) {
  const facts = report.facts || {};
  const videos = facts.videos || [];
  const daily = facts.daily || [];
  const currentAccount = data.accounts.find(row => row.id === report.accountId);
  const newerAccountReach = !facts.account?.reach && currentAccount?.reach;
  const currentVideo = video => data.videos.find(row => row.account_id === report.accountId &&
    row.youtubeVideoId === video.platformVideoId);
  const newerVideoReach = videos.filter(video => !video.reach && currentVideo(video)?.reach);
  const sourceNames = { 'youtube-official': 'YouTube 官方数据', 'youtube-analytics': 'YouTube Analytics', 'youtube-reporting': 'YouTube Reach' };
  return panel('客观数据', `<p class="sub">${h(report.period.startDate + ' — ' + report.period.endDate)} · ${h((report.source || []).map(value => sourceNames[value] || value).join('、'))} · 更新于 ${h((report.createdAt || '').slice(0, 10))}</p>
    ${statsStrip([['正式视频样本', opsNumber(facts.baseline?.videoCount)], ['累计播放中位数', opsNumber(facts.baseline?.medianViews)],
      ['频道观看时长', facts.account?.analytics?.watchMinutes == null ? '—' : opsNumber(facts.account.analytics.watchMinutes) + ' 分钟'],
      ['平均观看时长', facts.account?.analytics?.averageViewDurationSec == null ? '—' : Number(facts.account.analytics.averageViewDurationSec).toFixed(1) + ' 秒'],
      ['平均观看百分比', percent(facts.account?.analytics?.averageViewPercentage, 1)], ['Reach 展示次数', opsNumber(facts.account?.reach?.impressions)],
      ['Reach 展示点击率', facts.account?.reach?.ctrFraction == null ? '—' : percent(facts.account.reach.ctrFraction * 100, 2)],
      ['有效日期', daily.length]])}
    ${facts.gaps?.length ? '<details class="ops-data-notes"><summary>数据说明</summary><p class="sub">' + h(facts.gaps.join('；')) + '</p></details>' : ''}
    ${newerAccountReach || newerVideoReach.length ? `<div class="ops-newer-reach"><strong>报告生成后同步了 Reach 数据</strong><p>上方统计保留生成报告时的快照。下方补充最新官方回填；这些新数据未参与本报告的 AI 推断。</p>
      ${newerAccountReach ? `<p>频道当前 Reach：展示 ${opsNumber(currentAccount.reach.impressions)} · 点击率 ${currentAccount.reach.ctrFraction == null ? '—' : percent(currentAccount.reach.ctrFraction * 100, 2)} · ${h(currentAccount.reach.startDate)}—${h(currentAccount.reach.endDate)}</p>` : ''}</div>` : ''}
    <details class="ops-report-details"><summary>查看视频明细（${videos.length}）</summary><div class="ops-video-grid">${videos.map(video => { const reach = video.reach || currentVideo(video)?.reach; return `<article class="panel"><h3>${h(video.title)}</h3>${opsVideoPreview(video)}
      <p>${/^[\w-]{11}$/.test(video.platformVideoId || '') ? `<a href="https://www.youtube.com/watch?v=${video.platformVideoId}" target="_blank" rel="noopener noreferrer">播放 / 直接跳转</a>` : '暂无播放链接'} · ${h(video.date)} · ${h(video.durationSec == null ? '时长未知' : video.durationSec + ' 秒')}</p>
      <p>累计播放 ${opsNumber(video.views)} · 累计点赞 ${opsNumber(video.likes)} · 累计评论 ${opsNumber(video.comments)} · 周期观看 ${video.analytics?.watchMinutes == null ? '暂无 Analytics' : opsNumber(video.analytics.watchMinutes) + ' 分钟'} · ${!video.reach && reach ? '最新回填 Reach' : 'Reach'} 展示 ${opsNumber(reach?.impressions)} · 点击率 ${reach?.ctrFraction == null ? '—' : percent(reach.ctrFraction * 100, 2)}${!video.reach && reach ? ' · ' + h(reach.startDate) + '—' + h(reach.endDate) : ''}</p>
      ${video.sourceKind === 'external' ? '' : button('查看视频详情', 'videoDetail', video.id)}</article>`; }).join('')}</div></details>
    ${daily.length ? '<details class="ops-report-details"><summary>查看每日趋势（' + daily.length + ' 天）</summary><div class="table-wrap"><table><thead><tr><th>日期</th><th>播放</th><th>点赞</th><th>评论</th><th>观看分钟</th><th>Reach 展示</th><th>展示点击率</th></tr></thead><tbody>' + daily.map(day => '<tr><td>' + h(day.date) + '</td><td>' + opsNumber(day.views) + '</td><td>' + opsNumber(day.likes) + '</td><td>' + opsNumber(day.comments) + '</td><td>' + opsNumber(day.watchMinutes) + '</td><td>' + opsNumber(day.reach?.impressions) + '</td><td>' + (day.reach?.ctrFraction == null ? '—' : percent(day.reach.ctrFraction * 100, 2)) + '</td></tr>').join('') + '</tbody></table></div></details>' : '<p class="sub">每日 Analytics / Reach 趋势暂无数据。</p>'}`)
    + operationsReportResults(report, [report.provider || 'AI', report.model].filter(Boolean).join(' · '));
}

const inferenceSparkle = 'M12 2c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9Zm8 0v5m-2.5-2.5h5';

function operationsInference(inference = {}, source = '') {
  const groups = [
    ['表现亮点', 'M8 3h8v5a4 4 0 0 1-8 0V3ZM8 5H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v6m-5 2h10m-8-2h6', inference?.highlights],
    ['待改进', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-4 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-4 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z', inference?.improvements],
    ['主题与风格', 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5', inference?.themes],
    ['观众行为（官方数据）', 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-4M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3.5-3a3.5 3.5 0 0 1 0 7', inference?.audience]
  ];
  return `<section class="panel ops-inference" aria-label="AI 推断">
    <header class="ops-inference-head">${lineIcon(inferenceSparkle)}<h2>AI 推断</h2>${source ? `<small>${h(source)}</small>` : ''}</header>
    <div class="ops-inference-summary"><span>${lineIcon('M6 3h12v18H6zM9 9h6m-6 5h6')}</span><p>${h(inference?.summary || '无有效总结')}</p></div>
    <div class="ops-inference-groups">${groups.map(([label, icon, values]) => `<section class="ops-inference-group">
      ${lineIcon(icon)}<div><h3>${h(label)}</h3>${opsList(values)}</div>
    </section>`).join('')}</div>
  </section>`;
}

function operationsSuggestions(report) {
  const suggestions = report.suggestions || [];
  const counts = { adopted: 0, pending: 0, ignored: 0 };
  const icons = {
    heading: inferenceSparkle,
    total: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5',
    adopted: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 0 3 3 5-6',
    pending: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l4 2',
    ignored: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 0h8',
    discuss: 'M4 4h16v12H9l-5 4V4Zm4 6h.1m3.9 0h.1m3.9 0h.1',
    target: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-4 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
    chart: 'M3 13h4v8H3zM10 8h4v13h-4zM17 3h4v18h-4z',
    edit: 'm15 5 4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20Z',
    play: 'm8 5 12 7-12 7V5Z'
  };
  const items = suggestions.map((item, index) => {
    const actionId = report.id + ':' + index;
    const key = item.state === 'adopted' || item.state === 'ignored' ? item.state : 'pending';
    counts[key]++;
    const [state, tone] = { adopted: ['已采用', 'green'], ignored: ['已忽略', 'neutral'], pending: ['待决定', 'blue'] }[key];
    const icon = [/互动|评论|引导/, /选题|痛点|受众/, /完播|测试|表现|节奏/].findIndex(pattern => pattern.test(item.title || ''));
    return `<article class="ops-suggestion">
      <span class="ops-suggestion-icon">${lineIcon(icons[['discuss', 'target', 'chart'][icon]] || icons.total)}</span>
      <div class="ops-suggestion-content">
        <header><h3>${h(item.title)}</h3><span class="tag state-tag" data-tone="${tone}">${h(state)}</span></header>
        ${item.reason ? `<p class="ops-suggestion-reason">${h(item.reason)}</p>` : ''}
        <label class="ops-suggestion-field" for="ops-prompt-${index}">${lineIcon(icons.edit)}<span>可修改创作需求</span></label>
        <textarea id="ops-prompt-${index}" rows="2" maxlength="3600">${h(item.adoptedPrompt || item.prompt)}</textarea>
        <div class="row ops-suggestion-actions">
          <button type="button" class="primary" data-action="adoptOperations" data-value="${h(actionId)}">${lineIcon(icons.play)}<span>采用并带入创建视频</span></button>
          ${button('忽略', 'ignoreOperations', actionId)}
        </div>
      </div>
    </article>`;
  }).join('');
  const metrics = [['推荐建议', suggestions.length, 'total'], ['已采用', counts.adopted, 'adopted'],
    ['待决定', counts.pending, 'pending'], ['已忽略', counts.ignored, 'ignored']];
  return `<section class="ops-suggestions" aria-labelledby="ops-suggestions-title">
    <div class="ops-suggestions-overview">
      <header class="ops-suggestions-head"><span class="ops-suggestion-icon">${lineIcon(icons.heading)}</span><div>
        <h2 id="ops-suggestions-title">下一阶段创作建议</h2><p>根据已发布视频的分析结果，选择一条建议作为下个视频的创作需求。</p>
      </div></header>
      <dl class="ops-suggestion-metrics">${metrics.map(([label, value, icon]) => `<div><dt><span class="ops-suggestion-icon">${lineIcon(icons[icon])}</span>${h(label)}</dt><dd>${value} 条</dd></div>`).join('')}</dl>
    </div>
    ${items || empty('暂无可执行建议')}
  </section>`;
}

async function operationsReload() {
  const response = await fetch('/api/data');
  if (!response.ok) throw new Error(await response.text());
  data = normalize(await response.json());
  etag = response.headers.get('ETag');
  render();
}
actions.selectOperationsReport = id => { operationsReport = String(id); render(); };
actions.refreshOperationsOfficial = async () => {
  if (!operationsAccount) throw new Error('请先选择 YouTube 账号');
  const result = await platformSyncRequest(Number(operationsAccount), { action: 'sync' });
  await operationsReload();
  status(result.status === 'synced' ? '频道官方数据已刷新' : result.error || '频道数据暂未更新', result.status === 'failed');
};
actions.refreshOperationsReach = async () => {
  if (!operationsAccount) throw new Error('请先选择 YouTube 账号');
  const result = await platformSyncRequest(Number(operationsAccount), { action: 'reach-sync' });
  await operationsReload();
  status(['synced', 'up-to-date'].includes(result.status) ? 'Reach 官方报表已核对' : result.error || 'Reach 报表暂未更新',
    ['failed', 'authorization-required'].includes(result.status));
};
actions.generateOperations = async () => {
  if (!operationsAccount) throw new Error('请先连接 YouTube 账号');
  status('正在分析官方数据…');
  const endDate = operationsDate(-1);
  const startDate = dayShift(endDate, 1 - operationsDays);
  const response = await fetch('/api/operations-analysis', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId: Number(operationsAccount), startDate, endDate }) });
  if (!response.ok) throw new Error(await response.text());
  const report = await response.json();
  operationsReport = String(report.id);
  await operationsReload();
  status('已生成真实数据分析报告');
};
actions.toggleOperationsSchedule = async () => {
  const noticePage = route;
  const enabled = !data.settings?.operationsAnalysis?.[operationsAccount]?.enabled;
  const response = await fetch('/api/operations-analysis/schedule', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: Number(operationsAccount), enabled }) });
  if (!response.ok) throw new Error(await response.text());
  await operationsReload();
  status(enabled ? '已开启每周分析' : '已关闭每周分析', false, noticePage);
};
async function decideOperations(value, state) {
  const [reportId, index] = value.split(':');
  const prompt = $('ops-prompt-' + index)?.value.trim() || '';
  if (state === 'adopted' && !prompt) throw new Error('请填写创作需求');
  const response = await fetch('/api/operations-analysis/' + reportId + '/suggestions/' + index,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state, prompt }) });
  if (!response.ok) throw new Error(await response.text());
  await operationsReload();
  if (state === 'adopted') { nlDraft = prompt; navigate('create'); status('建议已传入创作中心，请选择风格并确认生成。'); }
}
actions.adoptOperations = value => decideOperations(value, 'adopted');
actions.ignoreOperations = value => decideOperations(value, 'ignored');
document.addEventListener('change', event => {
  if (event.target.id === 'operations-account') { operationsAccount = event.target.value; operationsReport = ''; render(); }
  if (event.target.id === 'operations-days') { operationsDays = Number(event.target.value); render(); }
});
'use strict';

const savedChannelPublishTab = typeof sessionStorage === 'undefined' ? '' : sessionStorage.getItem('orin-channel-publish-tab');
let channelPublishTab = ['schedule', 'drafts', 'queue'].includes(savedChannelPublishTab) ? savedChannelPublishTab : 'schedule';
let channelInsightRange = '30';
let channelInsightSort = 'views';
let channelInsightPage = 0;

function navItem(key, active, count = 0) {
  const [label, icon] = routes[key];
  return `<button type="button" data-action="nav" data-value="${key}"${active === key ? ' aria-current="page"' : ''}>
    <svg class="nav-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${icon}"/></svg><span>${label}</span>${count ? `<span class="counter">${count}</span>` : ''}</button>`;
}

function renderChannelNavigation(active, pendingCount) {
  const overseas = data.accounts.filter(row => row.region === 'overseas');
  const rows = overseas.map(row => {
    const id = String(row.id);
    const open = expandedChannels.has(id);
    const selected = id === selectedChannelId;
    return `<div class="channel-nav-item">
      <button type="button" class="channel-nav-head" data-action="toggleChannel" data-value="${h(id)}" aria-expanded="${open}" aria-controls="channel-links-${h(id)}">
        ${channelAvatar(row)}<span class="channel-nav-name">${h(row.name)}</span><span class="channel-chevron" aria-hidden="true">${open ? '⌄' : '›'}</span></button>
      <div class="channel-nav-links" id="channel-links-${h(id)}"${open ? '' : ' hidden'}>
        <button type="button" data-action="openChannelPublish" data-value="${h(id)}"${selected && route === 'channelPublish' ? ' aria-current="page"' : ''}><span aria-hidden="true">▣</span>发布</button>
        <button type="button" data-action="openChannelInsights" data-value="${h(id)}"${selected && route === 'channelInsights' ? ' aria-current="page"' : ''}><span aria-hidden="true">▥</span>分析</button>
      </div></div>`;
  }).join('');
  return `<div class="nav-feature">${navItem('create', active)}</div>
    <div class="nav-group nav-primary">${navItem('home', active)}${navItem('calendar', active, pendingCount)}</div>
    <div class="nav-group nav-channels"><div class="connect-channels"><p>连接频道</p><div class="connect-platforms">
        <button type="button" data-action="newYoutubeAccount" aria-label="连接 YouTube 频道" title="连接 YouTube">${platformIcon('YouTube')}</button>
        <button type="button" data-action="newTikTokAccount" aria-label="连接 TikTok 频道" title="连接 TikTok">${platformIcon('TikTok')}</button>
        <button type="button" data-action="accountFromLink" aria-label="连接 Instagram 账号" title="连接 Instagram">${platformIcon('Instagram')}</button>
        <button type="button" data-action="accountFromLink" aria-label="连接 Facebook 主页" title="连接 Facebook">${platformIcon('Facebook')}</button>
        <button type="button" data-action="addAccount" aria-label="添加更多频道" title="添加更多频道">＋</button>
      </div></div><p class="nav-group-label">频道 <span>${overseas.length}</span></p>${rows || '<p class="channel-nav-empty">暂无频道</p>'}</div>
    <details class="nav-tools"${['automation','materials','accounts','dashboard','operations','revenue'].includes(active) ? ' open' : ''}><summary>工作台工具</summary>
      <div class="nav-group">${['automation','materials','accounts','operations','revenue'].map(key => navItem(key, active)).join('')}</div></details>`;
}

actions.toggleChannel = id => {
  if (expandedChannels.has(String(id))) expandedChannels.delete(String(id));
  else expandedChannels.add(String(id));
  render();
};
function openChannel(id, target) {
  if (!account(id) || account(id).region !== 'overseas') return;
  videoDrawerKey = '';
  videoSelected.clear();
  if (String(id) !== selectedChannelId) {
    channelDraftTab = 'all';
    sessionStorage.setItem('orin-channel-draft-tab', channelDraftTab);
  }
  selectedChannelId = String(id);
  if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('orin-selected-channel', selectedChannelId);
  expandedChannels.add(selectedChannelId);
  calendarAccount = selectedChannelId;
  navigate(target);
}
actions.openChannelPublish = id => openChannel(id, 'channelPublish');
actions.openChannelInsights = id => openChannel(id, 'channelInsights');
actions.channelPublishTab = tab => {
  channelPublishTab = ['schedule', 'drafts', 'queue'].includes(tab) ? tab : 'schedule';
  sessionStorage.setItem('orin-channel-publish-tab', channelPublishTab);
  videoDrawerKey = '';
  videoSelected.clear();
  render();
};
actions.newChannelSchedule = () => openTaskComposer({ cadence: 'daily', accountId: selectedChannelId });
actions.openChannelVideo = value => {
  const row = value.startsWith('video:') ? videoRow(value.slice(6)) : null;
  channelPublishTab = 'drafts';
  sessionStorage.setItem('orin-channel-publish-tab', channelPublishTab);
  channelDraftTab = row ? videoQueueLane(row) : 'all';
  sessionStorage.setItem('orin-channel-draft-tab', channelDraftTab);
  videoDrawerKey = value;
  render();
  document.querySelector('.video-drawer-close')?.focus();
};

const channelRow = row => `<li class="channel-work-row"><div><strong>${h(row.title || '未命名视频')}</strong><small>${h(row.date || row.generated_date || row.publishedAt?.slice(0, 10) || '日期待定')}</small></div></li>`;
const channelEmpty = message => `<div class="channel-empty">${h(message)}</div>`;

function channelDrafts(accountRow) {
  const count = videoTaskEntries('all', accountRow.id, true).length;
  return `<div class="channel-draft-intro"><h2>草稿视频 <span>${count}</span></h2><p>这个账号的制作任务、待审核成片和待发布视频都在这里。选择状态查看，点击任一行可直接打开完整详情。</p></div>
    ${renderVideoTasks(accountRow.id, true)}`;
}

function channelQueue(accountRow) {
  const tasks = newest(data.tasks.filter(row => String(row.account_id) === String(accountRow.id) && row.kind === 'publish' && row.status !== 'done'));
  const approved = (data.reviewQueue || []).filter(row => String(row.account_id) === String(accountRow.id) && row.status === 'approved');
  const plans = (data.settings?.localVideo?.schedules || []).filter(plan => String(plan.task?.accountId) === String(accountRow.id) && plan.state !== 'archived');
  const published = channelPublishedVideos(accountRow);
  return `<div class="channel-release-view"><section class="channel-release-section" aria-label="已发布视频">
    <div class="channel-release-heading"><h2>已发布 <span>${published.videos.length}</span></h2>${button('新增排期', 'dateTask', currentDate())}</div>
    ${channelPublishedCards(published.videos, accountRow, published.own)}</section>
    <section class="channel-release-section channel-release-upcoming" aria-label="待发布排期"><div class="channel-release-heading"><h2>待发布排期</h2></div>
    ${plans.length ? `<ul class="channel-work-list">${plans.map(plan => `<li class="channel-work-row"><div><strong>${h(plan.task?.title || '定时制作计划')}</strong><small>${h(plan.nextAt || plan.startAt || '时间待定')} · ${h(plan.state || '待运行')}</small></div>${button('查看计划', 'manageVideoSchedule', plan.id)}</li>`).join('')}</ul>` : ''}
    ${tasks.length ? `<ul class="channel-work-list">${tasks.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>${h(row.date)} · ${h(taskStatuses[row.status] || row.status)}</small></div>${button('编辑排期', 'edit', 'tasks:' + row.id)}</li>`).join('')}</ul>` : channelEmpty('暂无发布排期。')}
    ${approved.length ? `<h3 class="channel-list-heading">已审核成片</h3><ul class="channel-work-list">${approved.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>已通过审核 · ${h(row.generated_date || '')}</small></div>${button('查看发布状态', 'openChannelVideo', 'video:' + row.id)}</li>`).join('')}</ul>` : ''}</section></div>`;
}

function channelPublishedVideos(accountRow) {
  const accountId = String(accountRow.id);
  const confirmed = video => /^[\w-]{11}$/.test(video.youtubeVideoId || video.officialMetrics?.platformVideoId || '') ||
    (data.reviewQueue || []).some(row => String(row.account_id) === accountId && row.status === 'published' &&
      row.platformVideoId && (row.platformVideoId === video.youtubeVideoId || row.platformVideoId === video.officialMetrics?.platformVideoId));
  const own = data.videos.filter(video => String(video.account_id) === accountId && confirmed(video));
  const linkedIds = new Set(own.map(video => video.youtubeVideoId || video.officialMetrics?.platformVideoId).filter(Boolean));
  const official = (data.externalVideos || []).filter(video => String(video.account_id) === accountId &&
    video.officialMetrics?.source === 'youtube-official' && !linkedIds.has(video.platformVideoId));
  const represented = new Set([...linkedIds, ...official.map(video => video.platformVideoId)]);
  const fromWorkbench = (data.reviewQueue || []).filter(row => String(row.account_id) === accountId && row.status === 'published')
    .map(row => {
      const id = [row.platformVideoId, row.receipt?.platformId, row.youtube?.id].find(value => /^[\w-]{11}$/.test(value || ''));
      if (!id || represented.has(id)) return null;
      represented.add(id);
      return { _queueId: row.id, account_id: row.account_id, platformVideoId: id, title: row.publishTitle || row.title,
        description: row.description, publishedAt: row.receipt?.publishedAt || row.publishedAt || row.generated_date,
        url: row.receipt?.url || row.youtube_url || 'https://www.youtube.com/watch?v=' + id, officialMetrics: row.officialMetrics };
    }).filter(Boolean);
  const videos = [...own, ...official, ...fromWorkbench].sort((a, b) => String(b.publishedAt || b.date || '').localeCompare(String(a.publishedAt || a.date || '')));
  return { own, official, videos };
}

function channelPublishedCard(video, accountRow, isOwn) {
  const id = video.youtubeVideoId || video.officialMetrics?.platformVideoId || video.platformVideoId;
  const youtubeId = /^[\w-]{11}$/.test(id || '') ? id : '';
  const publication = youtubeId && (data.reviewQueue || []).find(item => String(item.account_id) === String(accountRow.id) &&
    (item.platformVideoId === youtubeId || item.youtube?.id === youtubeId));
  const description = String(video.description || publication?.description || '').trim();
  const publishedAt = video.publishedAt || video.date || '';
  const validTime = publishedAt.includes('T') && Number.isFinite(Date.parse(publishedAt));
  const time = validTime ? new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai' }).format(new Date(publishedAt)) : '';
  const url = safeUrl(video.url) || (youtubeId ? 'https://www.youtube.com/watch?v=' + youtubeId : '');
  const metric = (key, fallback) => video.officialMetrics?.[key] ?? fallback;
  const metrics = [
    ['播放', metric('views', metricValue(video, 'plays'))],
    ['点赞', metric('likes', metricValue(video, 'likes'))],
    ['评论', metric('comments', metricValue(video, 'comments'))],
    ['Reach 展示', video.reach?.impressions]
  ];
  return `<article class="channel-post"><div class="channel-post-time">${time ? `<time datetime="${h(publishedAt)}">${h(time)}</time>` : '<span>时间未记录</span>'}</div>
    <div class="channel-post-card"><div class="channel-post-body"><div class="channel-post-main"><div class="channel-post-copy">
      <div class="channel-post-author">${channelAvatar(accountRow)}<span><strong>${h(accountRow.name)}</strong><small>${h(accountRow.platform)} · 已发布</small></span></div>
      <h3>${h(video.title || '未命名视频')}</h3>
      ${description ? `<p class="channel-post-excerpt">${h(description.slice(0, 210))}${description.length > 210 ? '…' : ''}</p>${description.length > 210 ? `<details class="channel-post-more"><summary>查看完整简介</summary><p>${h(description)}</p></details>` : ''}` : '<p class="channel-post-missing">平台简介尚未保存</p>'}
    </div>${youtubeId ? `<a class="channel-post-media" href="${h(url)}" target="_blank" rel="noopener noreferrer" aria-label="在 YouTube 播放 ${h(video.title || '视频')}"><img src="https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg" alt="${h(video.title || '视频')}的封面" loading="lazy"><span class="channel-post-play" aria-hidden="true">▶</span></a>` : '<div class="channel-post-media channel-post-media-empty">暂无封面</div>'}</div></div>
    <div class="channel-post-metrics">${metrics.map(([label, value]) => `<div><small>${label}</small><strong>${value == null ? '—' : exactNumber(value)}</strong></div>`).join('')}</div>
    <div class="channel-post-footer"><span>${video._queueId ? '工作台发布记录' : isOwn ? '工作台记录 · 官方指标优先' : 'YouTube 官方频道记录'}</span><div>${isOwn ? button('查看详情', 'videoDetail', video.id) : ''}${url ? `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">前往视频 ↗</a>` : ''}</div></div></div></article>`;
}

function channelPublishedCards(videos, accountRow, own) {
  if (!videos.length) return channelEmpty('这个频道尚无已发布视频。');
  let previousDate = '';
  return `<div class="channel-published-list">${videos.map(video => {
    const date = String(video.publishedAt || video.date || '').slice(0, 10);
    const heading = date !== previousDate ? `<h3 class="channel-post-date">${h(date || '日期待定')}</h3>` : '';
    previousDate = date;
    return heading + channelPublishedCard(video, accountRow, own.includes(video));
  }).join('')}</div>`;
}

renderers.channelPublish = () => {
  const row = account(selectedChannelId);
  if (!row) return heading('选择频道', '请从左侧选择一个海外频道。');
  calendarAccount = String(row.id);
  const tabs = [['schedule','定时排期'],['drafts','草稿视频'],['queue','排期发布列表']];
  const content = channelPublishTab === 'schedule'
    ? `<div class="channel-schedule-intro">${button('新建定时制作计划', 'newChannelSchedule', '', 'primary')}<span>已选 ${h(row.name)}，设置时间后沿用现有制作及审核流程。</span></div>${renderers.calendar().replace('<h1>', '<h2>').replace('</h1>', '</h2>')}`
    : channelPublishTab === 'drafts' ? channelDrafts(row) : channelQueue(row);
  const authorized = ['youtube-official', 'tiktok-official'].includes(data.settings?.platformSync?.[row.id]?.method);
  return `<header class="channel-page-head">${channelAvatar(row)}<div><h1>${h(row.name)} · 发布</h1><small class="channel-auth-note">${authorized ? '已授权' : '尚未授权'}</small></div>${button('频道设置', 'accountDetail', row.id)}</header>
    <div class="channel-tabs" role="tablist" aria-label="发布视图">${tabs.map(([key, label]) => button(label, 'channelPublishTab', key, key === channelPublishTab ? 'is-active' : '')).join('')}</div>${content}`;
};

actions.channelInsightRange = value => { channelInsightRange = ['7', '30', 'month'].includes(value) ? value : '30'; channelInsightPage = 0; render(); };
actions.channelInsightSort = value => { channelInsightSort = ['views', 'reactions', 'comments', 'engagement', 'date'].includes(value) ? value : 'views'; channelInsightPage = 0; render(); };
actions.channelInsightPage = value => { channelInsightPage = Math.max(0, Number(value) || 0); render(); };
actions.generateChannelOperations = async () => { operationsAccount = selectedChannelId; await actions.generateOperations(); };
actions.toggleChannelOperationsSchedule = async () => { operationsAccount = selectedChannelId; await actions.toggleOperationsSchedule(); };

function channelAiAnalysis(row) {
  if (knownPlatform(row.platform) !== 'YouTube') return '';
  operationsAccount = String(row.id);
  const reports = (data.operationsReports || []).filter(item => String(item.accountId) === String(row.id))
    .slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (!reports.some(item => String(item.id) === operationsReport)) operationsReport = String(reports[0]?.id || '');
  const report = reports.find(item => String(item.id) === operationsReport);
  const sync = data.settings?.platformSync?.[row.id];
  const schedule = data.settings?.operationsAnalysis?.[row.id];
  return `<section class="insight-ai-section" aria-label="AI 运营分析"><div class="insight-section-head"><div><h3>AI 运营分析</h3><p>基于已保存的官方数据生成账号报告；历史报告保持生成时的快照。</p></div></div>
    <div class="insight-ai-controls"><label>报告范围 <select id="operations-days">${[30,90,180,365].map(days => `<option value="${days}"${days === operationsDays ? ' selected' : ''}>近 ${days} 天</option>`).join('')}</select></label>
      ${button('生成本期报告', 'generateChannelOperations', '', 'primary')}${button(schedule?.enabled ? '关闭每周分析' : '开启每周分析', 'toggleChannelOperationsSchedule')}</div>
    ${operationsReportTiming(schedule)}
    <p class="insight-ai-source">${h(sync?.analyticsSync?.status === 'synced' ? 'Analytics 最近同步：' + sync.analyticsSync.lastSuccessAt : 'Analytics 尚无深度数据，报告会标明数据缺口')}</p>
    ${reports.length ? `<div class="insight-ai-history"><h4>历史报告</h4><div>${reports.map(item => button(item.period.startDate + '—' + item.period.endDate, 'selectOperationsReport', item.id, String(item.id) === operationsReport ? 'primary' : '')).join('')}</div></div>` : '<p class="insight-ai-empty">这个频道还没有 AI 分析报告。</p>'}
    ${report ? `<p class="insight-ai-report-meta">统计范围 ${h(report.period.startDate)}—${h(report.period.endDate)} · 生成于 ${h((report.createdAt || '').slice(0, 10))}</p>
      ${operationsReportResults(report, [report.provider || 'AI', report.model].filter(Boolean).join(' · '))}` : ''}</section>`;
}

const insightVideoId = video => video.youtubeVideoId || video.officialMetrics?.platformVideoId || video.platformVideoId || '';
const insightVideoKey = video => video._queueId ? 'queue:' + video._queueId : video.officialMetrics?.source === 'youtube-official' && video.platformVideoId ? 'external:' + video.platformVideoId : 'own:' + video.id;
const insightDate = video => String(video.publishedAt || video.date || '').slice(0, 10);
const insightMetric = (video, key) => {
  const value = video.officialMetrics?.[key] ?? metricValue(video, { views: 'plays', likes: 'likes', comments: 'comments' }[key]);
  return value == null || value === '' ? null : Number(value);
};
const insightRate = video => {
  const views = insightMetric(video, 'views');
  const likes = insightMetric(video, 'likes');
  const comments = insightMetric(video, 'comments');
  return views > 0 && (likes != null || comments != null) ? ((likes || 0) + (comments || 0)) / views * 100 : null;
};
const insightDisplay = value => value == null || !Number.isFinite(value) ? '—' : exactNumber(value);
const insightTotal = (videos, key) => {
  const values = videos.map(video => insightMetric(video, key)).filter(value => value != null && Number.isFinite(value));
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
};

actions.channelInsightDetail = key => {
  const row = account(selectedChannelId);
  if (!row) return;
  const video = channelPublishedVideos(row).videos.find(item => insightVideoKey(item) === key);
  if (!video) return;
  const id = insightVideoId(video);
  const url = safeUrl(video.url) || (/^[\w-]{11}$/.test(id) ? 'https://www.youtube.com/watch?v=' + id : '');
  const publication = (data.reviewQueue || []).find(item => String(item.account_id) === String(row.id) &&
    (item.platformVideoId === id || item.youtube?.id === id));
  const description = String(video.description || publication?.description || '').trim();
  const date = insightDate(video);
  const publishedAt = video.publishedAt || video.date || '';
  const time = String(publishedAt).includes('T') && Number.isFinite(Date.parse(publishedAt)) ?
    new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai' }).format(new Date(publishedAt)) : '';
  const metrics = [['反应', insightMetric(video, 'likes')], ['评论', insightMetric(video, 'comments')], ['互动率', insightRate(video)], ['视频观看次数', insightMetric(video, 'views')]];
  const deep = video.reach || video.analytics ? `<details class="insight-deep"><summary>查看更多官方分析</summary>
    ${video.reach ? `<p>Reach 展示 ${insightDisplay(video.reach.impressions)} · 点击率 ${video.reach.ctrFraction == null ? '—' : percent(video.reach.ctrFraction * 100, 2)}</p>` : ''}
    ${video.analytics ? `<p>观看时长 ${insightDisplay(video.analytics.watchMinutes)} 分钟 · 平均观看 ${video.analytics.averageViewDurationSec == null ? '—' : Number(video.analytics.averageViewDurationSec).toFixed(1) + ' 秒'}</p>` : ''}</details>` : '';
  const dialog = $('editor');
  dialog.innerHTML = `<div class="insight-detail"><header class="insight-detail-head"><div><small>发布于 ${h(date || '日期待定')}${time ? ' ' + h(time) : ''}</small><strong>${h(video.title || '未命名视频')}</strong></div>${button('关闭', 'close')}</header>
    <div class="insight-detail-body"><div class="insight-detail-author">${channelAvatar(row)}<strong>${h(row.name)}</strong></div>
      ${description ? `<p class="insight-detail-copy">${h(description.slice(0, 320))}${description.length > 320 ? '…' : ''}</p>${description.length > 320 ? `<details class="insight-detail-more"><summary>查看更多</summary><p>${h(description)}</p></details>` : ''}` : '<p class="insight-detail-empty">平台简介尚未保存</p>'}
      ${/^[\w-]{11}$/.test(id) ? `<a class="insight-detail-media" href="${h(url)}" target="_blank" rel="noopener noreferrer" aria-label="在 YouTube 查看视频"><img src="https://i.ytimg.com/vi/${h(id)}/hqdefault.jpg" alt="${h(video.title || '视频')}封面" loading="lazy"><span aria-hidden="true">▶</span></a>` : ''}</div>
    <div class="insight-detail-metrics">${metrics.map(([label, value]) => `<div><small>${label}</small><strong>${label === '互动率' ? (value == null ? '—' : percent(value, 2)) : insightDisplay(value)}</strong></div>`).join('')}</div>
    ${deep}<footer class="insight-detail-foot"><span>发布至 ${h(row.platform)}</span><div>${video.id && !video._queueId && data.videos.some(item => item.id === video.id) ? button('完整数据', 'videoDetail', video.id) : ''}${url ? `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">前往视频 ↗</a>` : ''}</div></footer></div>`;
  if (!dialog.open) dialog.showModal();
};

renderers.channelInsights = () => {
  const row = account(selectedChannelId);
  if (!row) return heading('选择频道', '请从左侧选择一个频道。');
  const videos = channelPublishedVideos(row).videos;
  const end = currentDate();
  const start = channelInsightRange === 'month' ? end.slice(0, 8) + '01' : dayShift(end, 1 - Number(channelInsightRange));
  const priorStart = dayShift(start, -(Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1));
  const filtered = videos.filter(video => insightDate(video) >= start && insightDate(video) <= end);
  const prior = videos.filter(video => insightDate(video) >= priorStart && insightDate(video) < start);
  const views = insightTotal(filtered, 'views');
  const likes = insightTotal(filtered, 'likes');
  const comments = insightTotal(filtered, 'comments');
  const engagement = views > 0 && (likes != null || comments != null) ? ((likes || 0) + (comments || 0)) / views * 100 : null;
  const follower = accountFollowers(row);
  const sync = data.settings?.platformSync?.[row.id];
  const displayDate = date => date ? date.replaceAll('-', '/') : '—';
  const compare = filtered.length - prior.length;
  const cards = [
    ['关注者总数', follower.followers == null ? '—' : exactNumber(follower.followers), follower.source || '尚无粉丝数据'],
    ['帖子', exactNumber(filtered.length), `较上期 ${compare > 0 ? '+' : ''}${compare}`],
    ['反应', insightDisplay(likes), '已发布视频的当前点赞累计'],
    ['评论', insightDisplay(comments), '已发布视频的当前评论累计'],
    ['互动率', engagement == null ? '—' : percent(engagement, 2), '（点赞＋评论）÷观看次数'],
    ['视频观看次数', insightDisplay(views), '已发布视频的当前观看累计']
  ];
  const sortable = [...filtered].sort((a, b) => {
    const metric = video => channelInsightSort === 'date' ? Date.parse(insightDate(video) || '1970-01-01') : channelInsightSort === 'engagement' ? insightRate(video) : channelInsightSort === 'reactions' ? insightMetric(video, 'likes') : insightMetric(video, channelInsightSort === 'comments' ? 'comments' : 'views');
    return (metric(b) ?? -1) - (metric(a) ?? -1) || insightDate(b).localeCompare(insightDate(a));
  });
  const pages = Math.max(1, Math.ceil(sortable.length / 10));
  channelInsightPage = Math.min(channelInsightPage, pages - 1);
  const pageRows = sortable.slice(channelInsightPage * 10, (channelInsightPage + 1) * 10);
  const sortButton = (label, key) => `<button type="button" data-action="channelInsightSort" data-value="${key}" aria-label="按${label}排序"${channelInsightSort === key ? ' aria-pressed="true"' : ''}>${label}${channelInsightSort === key ? ' ↓' : ''}</button>`;
  return `<header class="channel-page-head insight-page-head">${channelAvatar(row)}<div><h1>${h(row.name)} · 分析</h1></div>${button('频道设置', 'accountDetail', row.id)}</header>
    <div class="insight-filter-head"><h2>所有见解</h2><div class="insight-ranges" role="group" aria-label="统计日期">${[['7','7天'],['30','30天'],['month','本月至今']].map(([key, label]) => `<button type="button" data-action="channelInsightRange" data-value="${key}" aria-pressed="${channelInsightRange === key}">${label}</button>`).join('')}</div></div>
    <section class="insight-overview" aria-label="概括"><div class="insight-section-head"><div><h3>概括</h3><p>${displayDate(start)}—${displayDate(end)} · 与 ${displayDate(priorStart)}—${displayDate(dayShift(start, -1))} 相比</p></div></div>
      <div class="insight-summary-grid">${cards.map(([label, value, help]) => `<div class="insight-summary-card"><span>${label}</span><span class="insight-help" title="${h(help)}" aria-label="${h(help)}">ⓘ</span><strong>${value}</strong></div>`).join('')}</div>
      <p class="insight-source-note">${h(sync?.latest?.collectedAt ? '最近一次官方读取：' + sync.latest.collectedAt : '当前保存的工作台数据')}。视频互动与观看为这些视频目前保存的累计值。</p></section>
    ${channelAiAnalysis(row)}
    <section class="insight-performance" aria-label="每篇帖子的表现"><div class="insight-section-head"><div><h3>每篇帖子的表现</h3><p>${displayDate(start)}—${displayDate(end)}</p></div></div>
      <div class="insight-table-wrap"><table class="insight-table"><thead><tr><th>帖子数：${filtered.length}</th><th>${sortButton('反应','reactions')}</th><th>${sortButton('评论','comments')}</th><th>${sortButton('互动率','engagement')}</th><th>${sortButton('视频观看次数','views')}</th><th>操作</th></tr></thead><tbody>
      ${pageRows.length ? pageRows.map((video, index) => { const id = insightVideoId(video); const rate = insightRate(video); return `<tr><td><button type="button" class="insight-post-link" data-action="channelInsightDetail" data-value="${h(insightVideoKey(video))}"><span class="insight-rank"># ${channelInsightPage * 10 + index + 1}</span>${/^[\w-]{11}$/.test(id) ? `<img src="https://i.ytimg.com/vi/${h(id)}/mqdefault.jpg" alt="" loading="lazy">` : '<span class="insight-thumb-empty">▶</span>'}<span class="insight-post-meta"><strong>${h(video.title || '未命名视频')}</strong><small>${h(insightDate(video) || '日期待定')}</small></span></button></td><td>${insightDisplay(insightMetric(video, 'likes'))}</td><td>${insightDisplay(insightMetric(video, 'comments'))}</td><td>${rate == null ? '—' : percent(rate, 2)}</td><td>${insightDisplay(insightMetric(video, 'views'))}</td><td>${button('查看', 'channelInsightDetail', insightVideoKey(video))}</td></tr>`; }).join('') : `<tr><td colspan="6" class="insight-no-posts">这个日期范围内没有已发布视频。</td></tr>`}</tbody></table></div>
      ${pages > 1 ? `<div class="insight-pagination">${button('上一页', 'channelInsightPage', Math.max(0, channelInsightPage - 1))}<span>${channelInsightPage + 1} / ${pages}</span>${button('下一页', 'channelInsightPage', Math.min(pages - 1, channelInsightPage + 1))}</div>` : ''}</section>
    <div class="row form-actions">${button('每日数据', 'openDashboardReview', 'dailyStats')}${button('完整运营回测', 'nav', 'operations')}</div>`;
};
