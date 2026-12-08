'use strict';

let channelPublishTab = 'schedule';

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
    const method = data.settings?.platformSync?.[id]?.method;
    const connected = ['youtube-official', 'tiktok-official'].includes(method);
    return `<div class="channel-nav-item">
      <button type="button" class="channel-nav-head" data-action="toggleChannel" data-value="${h(id)}" aria-expanded="${open}" aria-controls="channel-links-${h(id)}">
        ${channelAvatar(row)}<span class="channel-nav-name">${h(row.name)}<small>${h(row.platform)} · ${connected ? '已授权' : '未授权'}</small></span><span class="channel-chevron" aria-hidden="true">${open ? '⌄' : '›'}</span></button>
      <div class="channel-nav-links" id="channel-links-${h(id)}"${open ? '' : ' hidden'}>
        <button type="button" data-action="openChannelPublish" data-value="${h(id)}"${selected && route === 'channelPublish' ? ' aria-current="page"' : ''}><span aria-hidden="true">▣</span>发布</button>
        <button type="button" data-action="openChannelInsights" data-value="${h(id)}"${selected && route === 'channelInsights' ? ' aria-current="page"' : ''}><span aria-hidden="true">▥</span>分析</button>
      </div></div>`;
  }).join('');
  return `<div class="nav-group nav-primary">${navItem('home', active)}${navItem('create', active)}</div>
    <div class="nav-group nav-channels"><p class="nav-group-label">海外频道 <span>${overseas.length}</span></p>${rows || '<p class="channel-nav-empty">尚无海外频道</p>'}
      <div class="connect-channels"><p>连接更多频道</p><div class="connect-platforms">
        <button type="button" data-action="newYoutubeAccount" aria-label="连接 YouTube 频道" title="连接 YouTube">${platformIcon('YouTube')}</button>
        <button type="button" data-action="newTikTokAccount" aria-label="连接 TikTok 频道" title="连接 TikTok">${platformIcon('TikTok')}</button>
        <button type="button" data-action="addAccount" aria-label="查看其他可连接平台" title="其他平台">＋</button>
      </div><small>官方授权：YouTube、TikTok</small></div></div>
    <details class="nav-tools"${['automation','calendar','materials','accounts','dashboard','operations','revenue'].includes(active) ? ' open' : ''}><summary>工作台工具</summary>
      <div class="nav-group">${['automation','calendar','materials','accounts','operations','revenue'].map(key => navItem(key, active, key === 'calendar' ? pendingCount : 0)).join('')}</div></details>`;
}

actions.toggleChannel = id => {
  if (expandedChannels.has(String(id))) expandedChannels.delete(String(id));
  else expandedChannels.add(String(id));
  render();
};
function openChannel(id, target) {
  if (!account(id) || account(id).region !== 'overseas') return;
  selectedChannelId = String(id);
  if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('orin-selected-channel', selectedChannelId);
  expandedChannels.add(selectedChannelId);
  calendarAccount = selectedChannelId;
  navigate(target);
}
actions.openChannelPublish = id => openChannel(id, 'channelPublish');
actions.openChannelInsights = id => openChannel(id, 'channelInsights');
actions.channelPublishTab = tab => { channelPublishTab = tab; render(); };
actions.openChannelVideo = value => {
  navigate('automation');
  actions.selectVideo(value);
};

const channelRow = row => `<li class="channel-work-row"><div><strong>${h(row.title || '未命名视频')}</strong><small>${h(row.date || row.generated_date || row.publishedAt?.slice(0, 10) || '日期待定')}</small></div></li>`;
const channelEmpty = message => `<div class="channel-empty">${h(message)}</div>`;

function channelDrafts(accountRow) {
  const queue = newest((data.reviewQueue || []).filter(row => String(row.account_id) === String(accountRow.id) && row.status !== 'published'), 'generated_date');
  const videos = newest(data.videos.filter(row => String(row.account_id) === String(accountRow.id)));
  return `<div class="channel-content-grid">${panel('待处理成片', queue.length ? `<ul class="channel-work-list">${queue.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>${h(queueStatuses[row.status] || row.status)} · ${h(row.generated_date || '日期待定')}</small></div>${button('查看与审核', 'openChannelVideo', 'video:' + row.id)}</li>`).join('')}</ul>` : channelEmpty('这个频道暂无待处理成片。'), '', button('打开完整视频管理', 'nav', 'automation'))}
    ${panel('视频记录', videos.length ? `<ul class="channel-work-list">${videos.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>${h(row.date || '日期待定')} · 播放 ${exactNumber(metricValue(row, 'plays'))}</small></div>${button('查看详情', 'videoDetail', row.id)}</li>`).join('')}</ul>` : channelEmpty('这个频道暂无视频记录。'))}</div>`;
}

function channelQueue(accountRow) {
  const tasks = newest(data.tasks.filter(row => String(row.account_id) === String(accountRow.id) && row.kind === 'publish' && row.status !== 'done'));
  const approved = (data.reviewQueue || []).filter(row => String(row.account_id) === String(accountRow.id) && row.status === 'approved');
  return panel('排期发布列表', `<p class="sub">这里列出该频道已有的发布排期及通过审核的成片。只有符合平台授权和审核规则的任务才会自动发布。</p>
    ${tasks.length ? `<ul class="channel-work-list">${tasks.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>${h(row.date)} · ${h(taskStatuses[row.status] || row.status)}</small></div>${button('编辑排期', 'edit', 'tasks:' + row.id)}</li>`).join('')}</ul>` : channelEmpty('暂无发布排期。')}
    ${approved.length ? `<h3 class="channel-list-heading">已审核成片</h3><ul class="channel-work-list">${approved.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>已通过审核 · ${h(row.generated_date || '')}</small></div>${button('查看发布状态', 'openChannelVideo', 'video:' + row.id)}</li>`).join('')}</ul>` : ''}`, '', button('新增排期', 'dateTask', currentDate()));
}

function channelSent(accountRow) {
  const own = data.videos.filter(row => String(row.account_id) === String(accountRow.id));
  const linked = new Set(own.map(row => row.youtubeVideoId || row.officialMetrics?.platformVideoId).filter(Boolean));
  const external = (data.externalVideos || []).filter(row => String(row.account_id) === String(accountRow.id) && !linked.has(row.platformVideoId));
  const rows = [...own.map(row => ({ ...row, publishedAt: row.date, local: true })), ...external.map(row => ({ ...row, local: false }))]
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  return panel('已发布视频', rows.length ? `<ul class="channel-work-list">${rows.map(row => `<li class="channel-work-row"><div><strong>${h(row.title)}</strong><small>${h(String(row.publishedAt || '').slice(0, 10))} · ${row.local ? '工作台记录' : '官方频道记录'}</small></div>${row.local ? button('查看详情', 'videoDetail', row.id) : safeUrl(row.url) ? `<a href="${h(safeUrl(row.url))}" target="_blank" rel="noopener noreferrer">在平台查看</a>` : ''}</li>`).join('')}</ul>` : channelEmpty('这个频道尚无已发布视频。'));
}

renderers.channelPublish = () => {
  const row = account(selectedChannelId);
  if (!row) return heading('选择频道', '请从左侧选择一个海外频道。');
  calendarAccount = String(row.id);
  const tabs = [['schedule','定时排期'],['drafts','草稿与视频'],['queue','排期发布列表'],['sent','已发布']];
  const content = channelPublishTab === 'schedule'
    ? `<div class="channel-schedule-intro">${button('新建定时制作计划', 'newVideoSchedule', '', 'primary')}<span>选择时间和目标账号，沿用现有制作及审核流程。</span></div>${renderers.calendar()}`
    : channelPublishTab === 'drafts' ? channelDrafts(row)
      : channelPublishTab === 'queue' ? channelQueue(row) : channelSent(row);
  return `<header class="channel-page-head">${channelAvatar(row)}<div><small>${h(row.platform)} 频道</small><h1>${h(row.name)} · 发布</h1></div>${button('频道设置', 'accountDetail', row.id)}</header>
    <div class="channel-tabs" role="tablist" aria-label="发布视图">${tabs.map(([key, label]) => button(label, 'channelPublishTab', key, key === channelPublishTab ? 'is-active' : '')).join('')}</div>${content}`;
};

renderers.channelInsights = () => {
  const row = account(selectedChannelId);
  if (!row) return heading('选择频道', '请从左侧选择一个海外频道。');
  const own = data.videos.filter(video => String(video.account_id) === String(row.id));
  const official = (data.externalVideos || []).filter(video => String(video.account_id) === String(row.id));
  const sync = data.settings?.platformSync?.[row.id];
  const current = knownPlatform(row.platform) === 'YouTube' && typeof operationsCurrentHtml === 'function'
    ? operationsCurrentHtml(row, sync) : '';
  return `<header class="channel-page-head">${channelAvatar(row)}<div><small>${h(row.platform)} 频道</small><h1>${h(row.name)} · 分析</h1></div>${button('频道设置', 'accountDetail', row.id)}</header>
    <div class="channel-insight-strip">${statsStrip([['工作台视频', own.length], ['官方独立视频', official.length], ['累计播放', sum(own, 'plays')], ['粉丝', accountFollowers(row).followers]])}</div>
    ${current}${renderers.dashboard()}${knownPlatform(row.platform) === 'YouTube' ? button('查看完整运营回测', 'nav', 'operations') : ''}`;
};
