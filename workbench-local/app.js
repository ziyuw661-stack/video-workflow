'use strict';

const routes = {
  home: ['首页', 'M2 7 8 2l6 5v7H9v-4H7v4H2Z'],
  create: ['创建视频', 'M7 2h2v5h5v2H9v5H7V9H2V7h5z'],
  automation: ['视频管理', 'M3 1 15 8 3 15Zm1 2v10l9-5Z'],
  styleStudio: ['风格工作室', 'M8 1 14 8 8 15 2 8 8 1Zm0 3v8M4 8h8'],
  today: ['今日', 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm-1 10L4 8l1-1 2 2 4-4 1 1z'],
  calendar: ['日历', 'M3 1h1v2h8V1h1v2h2v12H1V3h2Zm-1 6v7h12V7Z'],
  materials: ['内容灵感', 'M1 3h5l2 2h7v9H1Z'],
  accounts: ['账号与数据', 'M6 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-5 12v-1a5 5 0 0 1 10 0v1Zm11 0v-1a6 6 0 0 0-1-3 4 4 0 0 1 4 4Z'],
  dashboard: ['看板', 'M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z'],
  operations: ['运营分析', 'M2 13V8h3v5Zm5 0V3h3v10Zm5 0V6h3v7Z'],
  review: ['复盘', 'M2 8h3v6H2Zm5-6h3v12H7Zm5 4h2v8h-2Z'],
  revenue: ['变现', 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm-.6 2h1.2v1c1.3.2 2 .9 2 1.9H9.3c0-.4-.4-.7-1.1-.7-.7 0-1 .2-1 .6 0 1 3.6.4 3.6 2.8 0 1.2-.9 1.9-2.2 2.1v1.2H7.4v-1.2C6 10.5 5.2 9.7 5.2 8.6h1.4c0 .6.6.9 1.4.9s1.2-.2 1.2-.7c0-1-3.6-.4-3.6-2.8 0-1 .7-1.8 1.8-2Z'],
  pricing: ['套餐与用量', 'M2 3h12v10H2zM4 6h8M4 9h5'],
  channelPublish: ['发布', 'M3 1h1v2h8V1h1v2h2v12H1V3h2Zm-1 6v7h12V7Z'],
  channelInsights: ['分析', 'M2 13V8h3v5Zm5 0V3h3v10Zm5 0V6h3v7Z'],
};
const defaultRoute = 'home';
const navGroups = [
  ['概览', ['home']],
  ['内容制作', ['create', 'automation', 'calendar', 'materials']],
  ['运营管理', ['accounts', 'operations', 'revenue']]
];
const themes = { orin: ['ORIN 蓝', '#1d4fb8', '#f8fafc'] };
const regionNames = { domestic: '国内', overseas: '海外' };
const tierNames = { lead: '主力号', dist: '分发号', test: '测试号' };
const taskKinds = { publish: '发布', produce: '制作', review: '复盘', other: '其他' };
const taskStatuses = { todo: '待办', in_progress: '进行中', done: '已完成' };
const materialTypes = { benchmark: '爆款对标', topic: '选题', script: '脚本', asset: '素材文件' };
const materialStatuses = { pool: '在池中', in_progress: '进行中', used: '已用', archived: '已归档' };
const revenueCategories = { incentive: '平台激励·任务', commerce: '带货佣金·小店', ad_share: '广告分成·流量收益', brand: '品牌合作', live_gift: '直播打赏', membership: '会员', paid_content: '付费内容', other: '其他' };
const queueStatuses = { pending: '待审核', approved: '已通过', rejected: '已打回', published: '已发布' };
const exportNames = { accounts: '账号表', videos: '视频数据', dailyStats: '每日数据', revenues: '收益记录', tasks: '排期任务', materials: '素材库' };
const collectionKeys = [...Object.keys(exportNames), 'pool', 'reviews', 'reviewQueue', 'checklist', 'operationsReports'];
const renderers = {};
const actions = {};
const $ = id => document.getElementById(id);
const h = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const metricValue = (row, key) => row?.officialMetrics?.source === 'youtube-official' &&
  ({ plays: 'views', likes: 'likes', comments: 'comments' })[key] &&
  row.officialMetrics[({ plays: 'views', likes: 'likes', comments: 'comments' })[key]] != null
  ? row.officialMetrics[({ plays: 'views', likes: 'likes', comments: 'comments' })[key]] : row?.[key];
const sum = (rows, key) => rows.reduce((total, row) => total + (Number(metricValue(row, key)) || 0), 0);
const mean = (rows, key) => {
  const values = rows.filter(row => row[key] !== null && row[key] !== undefined && row[key] !== '');
  return values.length ? sum(values, key) / values.length : null;
};
const percent = (value, decimals = 1) => value == null ? '—' : Number(value).toFixed(decimals) + '%';
const money = value => '¥' + Number(value).toFixed(2);
const compact = (value, decimals = value >= 100000 ? 0 : 1) => ORIN_I18N.language === 'en' ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) || 0) : value >= 10000 ? (value / 10000).toFixed(decimals) + '万' : String(Math.round(value));
const currentDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const dayShift = (date, delta) => {
  const utc = new Date(date + 'T12:00:00Z');
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
};
const shortDate = date => date ? ORIN_I18N.t(new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z')), Number(date.slice(5, 7)) + '月' + Number(date.slice(8, 10)) + '日') : '—';
const newest = (rows, key = 'date') => rows.slice().sort((a, b) => String(b[key] || '').localeCompare(String(a[key] || '')) || b.id - a.id);
const button = (label, action, value = '', css = '') => `<button type="button" class="${css}" data-action="${action}" data-value="${h(value)}">${h(label)}</button>`;
const heading = (title, sub = '', action = '') => `<header class="section-intro"><div class="row"><div><h1>${h(title)}</h1>${sub ? '<p class="sub">' + h(sub) + '</p>' : ''}</div>${action}</div></header>`;
const panel = (title, content, sub = '', action = '') => `<section class="panel" aria-label="${h(title)}"><div class="panel-head"><div><h2>${h(title)}</h2>${sub ? '<p>' + h(sub) + '</p>' : ''}</div>${action}</div>${content}</section>`;
const empty = (message = '暂无记录') => `<p class="muted">${h(message)}</p>`;
const badge = text => `<span class="tag">${h(text)}</span>`;
const platformIdentity = {
  抖音: {
    key: 'douyin', color: '#181923', tint: '#ededf4',
    mark: '<path fill="#25e7e0" d="M13 3h2.9a4.7 4.7 0 0 0 4.2 4v3.1c-1.6 0-3-.5-4.2-1.2v6.5a5.3 5.3 0 1 1-5.4-5.3h.9v3.1a2.3 2.3 0 1 0 1.6 2.2z" transform="translate(-.7 .7)"/><path fill="#fff" d="M13 3h2.9a4.7 4.7 0 0 0 4.2 4v3.1c-1.6 0-3-.5-4.2-1.2v6.5a5.3 5.3 0 1 1-5.4-5.3h.9v3.1a2.3 2.3 0 1 0 1.6 2.2z"/>'
  },
  视频号: {
    key: 'channels', color: '#078748', tint: '#e8f7ed',
    mark: '<path d="M3 12a4.5 4.5 0 0 1 7.8-3l4.4 6a3.1 3.1 0 1 0 0-6l-4.4 6A4.5 4.5 0 0 1 3 12Z" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"/><path d="m17.7 10.5 2.4 1.5-2.4 1.5z" fill="white"/>'
  },
  小红书: {
    key: 'rednote', color: '#cc1842', tint: '#fdebf0', iconColor: '#ff2442',
    mark: '<text x="12" y="14.45" text-anchor="middle" fill="white" stroke="white" stroke-width=".16" stroke-linejoin="round" font-size="6.4" font-weight="900" letter-spacing="-.24" font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif">小红书</text>'
  },
  公众号: {
    key: 'wechat', color: '#087967', tint: '#e5f5ef',
    mark: '<path d="M3.4 7.3c2.5-2.6 7-2.9 10-.7C8 6.5 5 10 6.2 14.5l-3 1 .6-2.4a4.5 4.5 0 0 1-.4-5.8Z" fill="#d2fae8"/><path d="M15 7.5c3.9 0 7 2.5 7 5.6 0 1.4-.7 2.7-1.8 3.7l.5 2.1-2.5-1c-.9.5-2 .7-3.2.7-3.9 0-7-2.5-7-5.5 0-3.1 3.1-5.6 7-5.6Z" fill="white"/><path d="M12.6 12h.1m4.6 0h.1" stroke="#087967" stroke-width="2" stroke-linecap="round"/>'
  },
  TikTok: {
    key: 'tiktok', color: '#075d68', tint: '#e4f4f5',
    mark: '<path fill="#25f4ee" d="M13 3h2.9a4.7 4.7 0 0 0 4.2 4v3.1c-1.6 0-3-.5-4.2-1.2v6.5a5.3 5.3 0 1 1-5.4-5.3h.9v3.1a2.3 2.3 0 1 0 1.6 2.2z" transform="translate(-.9 -.5)"/><path fill="#fe4671" d="M13 3h2.9a4.7 4.7 0 0 0 4.2 4v3.1c-1.6 0-3-.5-4.2-1.2v6.5a5.3 5.3 0 1 1-5.4-5.3h.9v3.1a2.3 2.3 0 1 0 1.6 2.2z" transform="translate(.8 .6)"/><path fill="#fff" d="M13 3h2.9a4.7 4.7 0 0 0 4.2 4v3.1c-1.6 0-3-.5-4.2-1.2v6.5a5.3 5.3 0 1 1-5.4-5.3h.9v3.1a2.3 2.3 0 1 0 1.6 2.2z"/>'
  },
  YouTube: {
    key: 'youtube', color: '#c92331', tint: '#fbe9e9',
    mark: '<rect x="3" y="6" width="18" height="12" rx="3.7" fill="white"/><path d="m10.4 9 5 3-5 3z" fill="#c92331"/>'
  },
  Instagram: {
    key: 'instagram', color: '#c13584', tint: '#fbeaf4',
    mark: '<rect x="4" y="4" width="16" height="16" rx="4.6" fill="none" stroke="white" stroke-width="2"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="white" stroke-width="2"/><circle cx="16.9" cy="7.1" r="1.3" fill="white"/>'
  },
  Facebook: {
    key: 'facebook', color: '#1877f2', tint: '#e7f0fe',
    mark: '<circle cx="12" cy="12" r="9" fill="white"/><path d="M13.6 20.5v-6.2h2.1l.4-2.5h-2.5v-1.6c0-.7.3-1.4 1.5-1.4h1.2V6.6s-1-.2-2-.2c-2.1 0-3.4 1.3-3.4 3.5v1.9H8.6v2.5h2.3v6.1a9 9 0 0 0 2.7.1z" fill="#1877f2"/>'
  }
};
const platformAliases = {
  douyin: '抖音', 'wechat channels': '视频号', 'wechat video accounts': '视频号', 微信视频号: '视频号',
  xiaohongshu: '小红书', rednote: '小红书', 微信公众号: '公众号', 'wechat official account': '公众号',
  tiktok: 'TikTok', 'tik tok': 'TikTok', youtube: 'YouTube', yt: 'YouTube',
  instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook'
};
const knownPlatform = name => {
  const label = String(name || '').trim();
  const alias = label.toLowerCase();
  return Object.hasOwn(platformAliases, alias) ? platformAliases[alias] : label;
};
const platformDesign = name => {
  const key = knownPlatform(name);
  return Object.hasOwn(platformIdentity, key) ? platformIdentity[key] : { key: 'other', color: '#586271', tint: '#edf0f4' };
};
const platformStyle = name => `--platform-color:${platformDesign(name).color};--platform-tint:${platformDesign(name).tint}`;
function platformIcon(name, extra = '') {
  const design = platformDesign(name);
  const fallback = String(name || '').trim();
  const mark = design.mark || `<text x="12" y="16" text-anchor="middle" fill="white" font-size="10" font-weight="700" font-family="system-ui, sans-serif">${h(Array.from(fallback)[0] || '·')}</text>`;
  return `<svg class="platform-icon" ${extra} aria-hidden="true" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="${design.iconColor || design.color}"/>${mark}</svg>`;
}
const platformBadge = (name, iconOnly = false) => name
  ? `<span class="platform-badge" data-platform="${platformDesign(name).key}" style="${platformStyle(name)}"${iconOnly ? ' title="' + h(name) + '"' : ''}>${platformIcon(name)}${iconOnly ? '<span class="visually-hidden">' + h(name) + '</span>' : h(name)}</span>`
  : '<span class="muted">—</span>';
const regionBadge = value => `<span class="tag region-tag" data-region="${value === 'domestic' ? 'domestic' : value === 'overseas' ? 'overseas' : 'other'}">${h(regionNames[value] || '未分类')}</span>`;
const table = (columns, rows) => rows.length ? `<div class="table-wrap"><table><thead><tr>${columns.map(col => '<th scope="col">' + h(col) + '</th>').join('')}</tr></thead><tbody>${rows.map(row => '<tr>' + row.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('')}</tbody></table></div>` : empty();
const select = (label, action, options, value) => `<label>${h(label)} <select data-change="${action}">${Object.entries(options).map(([key, text]) => `<option value="${h(key)}"${String(value) === key ? ' selected' : ''}>${h(text)}</option>`).join('')}</select></label>`;
const safeUrl = value => {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
};

let data, etag, saving = false;
let route = defaultRoute;
let selectedChannelId = typeof sessionStorage === 'undefined' ? '' : sessionStorage.getItem('orin-selected-channel') || '';
const expandedChannels = new Set(selectedChannelId ? [selectedChannelId] : []);
let scope = 'all';
let days = 0;
const savedTheme = localStorage.getItem('wb-theme');
let theme = Object.hasOwn(themes, savedTheme) ? savedTheme : 'orin';
const savedMode = localStorage.getItem('wb-mode');
let mode = savedMode === 'night' ? 'night' : 'day';
function applyMode(next = mode) {
  mode = next === 'night' ? 'night' : 'day';
  document.documentElement.dataset.mode = mode;
  localStorage.setItem('wb-mode', mode);
  const toggle = $('mode-toggle');
  if (toggle) {
    toggle.setAttribute('aria-checked', String(mode === 'night'));
    const label = mode === 'night' ? '切换到日间模式' : '切换到夜间模式';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }
  applyTheme();
}
applyMode();
const operator = localStorage.getItem('wb-operator') || '用户';
let teamUser = null;
let teamMode = false;
let localSignup = false;
let teamSessions;
const profileAvatar = name => teamUser?.avatar
  ? `<img class="avatar" src="${h(teamUser.avatar)}" alt="" referrerpolicy="no-referrer">`
  : `<span class="avatar" aria-hidden="true">${h(Array.from(name)[0] || '用')}</span>`;
const account = id => data.accounts.find(record => String(record.id) === String(id));
const accountName = id => account(id)?.name || '—';
const scopedAccounts = () => data.accounts.filter(record =>
  (scope === 'all' || record.region === scope) &&
  (route !== 'channelInsights' || String(record.id) === selectedChannelId));
const inScope = row => (scope === 'all' || account(row.account_id)?.region === scope) &&
  (route !== 'channelInsights' || String(row.account_id) === selectedChannelId);
const todayTasks = () => data.tasks.filter(task => inScope(task) && task.date <= currentDate() && task.status !== 'done');

function status(message, error = false, page = '') {
  if (page && page !== route) return;
  const notice = $('status');
  notice.hidden = !message;
  notice.dataset.error = error;
  notice.dataset.page = message ? page : '';
  notice.querySelector('span').textContent = message;
  notice.querySelector('button').hidden = !message;
}

function showActionError(error) {
  const technical = error instanceof ReferenceError || error instanceof TypeError || error instanceof SyntaxError;
  if (technical) console.error(error);
  const message = technical ? '操作未完成，请刷新工作台后重试。' : (error?.message || '操作未完成，请重试。');
  const dialog = $('video-create-dialog')?.open ? $('video-create-dialog') : $('editor');
  if (!dialog.open) return status(message, true);
  let feedback = dialog.querySelector('.form-error');
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.className = 'form-error';
    feedback.setAttribute('role', 'alert');
    dialog.append(feedback);
  }
  feedback.hidden = false;
  feedback.textContent = message;
}

function normalize(snapshot, fromImport = false) {
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.accounts)) throw new Error('请选择工作台导出的完整 JSON 备份。');
  const normalized = { ...snapshot, settings: { ...snapshot.settings } };
  for (const key of collectionKeys) {
    const source = snapshot[key] ?? (key === 'reviewQueue' ? snapshot.queue : undefined);
    if (fromImport && !Array.isArray(source) && Object.hasOwn(exportNames, key)) throw new Error('备份缺少「' + exportNames[key] + '」。');
    normalized[key] = source ?? [];
    if (!Array.isArray(normalized[key]) || !normalized[key].every(row => row && Number.isSafeInteger(row.id) && row.id > 0) ||
      new Set(normalized[key].map(row => row.id)).size !== normalized[key].length) throw new Error('记录编号无效或重复：' + key);
  }
  normalized.seq = collectionKeys.reduce((next, key) => normalized[key].reduce((max, row) => Math.max(max, row.id + 1), next), Math.max(1, Number(snapshot.seq) || 1));
  return normalized;
}

async function persist(change) {
  if (saving) throw new Error('正在保存，请稍后再试。');
  saving = true;
  try {
    const next = structuredClone(data);
    const replacement = change(next);
    const snapshot = replacement || next;
    const response = await fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': etag }, body: JSON.stringify(snapshot) });
    if (!response.ok) throw new Error(await response.text());
    data = snapshot;
    etag = response.headers.get('ETag');
    status('');
    render();
  } finally {
    saving = false;
  }
}

function applyTheme() {
  const [name, accent, side] = themes[theme];
  const night = document.documentElement.dataset.mode === 'night';
  document.documentElement.style.setProperty('--accent', night ? '' : accent);
  document.documentElement.style.setProperty('--side', night ? '' : side);
  const swatches = Object.entries(themes).map(([key, [label, color]]) => `<button type="button" class="swatch" aria-label="${label}" title="${label}" aria-pressed="${key === theme}" data-action="theme" data-value="${key}" style="--swatch:${color}"></button>`).join('') + '<span>' + name + '</span>';
  if ($('themes')) $('themes').innerHTML = swatches;
  if ($('profile-themes')) $('profile-themes').innerHTML = swatches;
}

function render() {
  if (typeof ORIN_I18N !== 'undefined') ORIN_I18N.mount();
  const focus = document.activeElement?.matches(':focus-visible') ? document.activeElement : null;
  const { action, value, change } = focus?.dataset || {};
  const count = data.tasks.filter(task => task.date <= currentDate() && task.status !== 'done').length;
  const sidebarRoute = { dashboard: 'accounts', today: 'calendar', styleStudio: 'create' }[route] || route;
  if (!account(selectedChannelId) || account(selectedChannelId).region !== 'overseas')
    selectedChannelId = String(data.accounts.find(row => row.region === 'overseas')?.id || '');
  $('nav').innerHTML = typeof renderChannelNavigation === 'function'
    ? renderChannelNavigation(sidebarRoute, count)
    : navGroups.map(([group, keys]) => `<div class="nav-group"><p class="nav-group-label">${group}</p>${keys.map(key => {
      const [label, icon] = routes[key];
      return `<button type="button" data-action="nav" data-value="${key}"${key === sidebarRoute ? ' aria-current="page"' : ''}><svg class="nav-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${icon}"/></svg>${label}</button>`;
    }).join('')}</div>`).join('');
  $('breadcrumb').innerHTML = ORIN_I18N.t('Workspace / <b>','工作台 / <b>') + routes[sidebarRoute][0] + '</b>' + (route !== 'dashboard' && scope !== 'all' ? ' ' + button(ORIN_I18N.t(scope === 'domestic' ? 'Domestic ×' : 'International ×', regionNames[scope] + ' ×'), 'scope', 'all', 'scope-reset') : '');
  const accounts = scopedAccounts();
  const visibleFollowers = accounts.reduce((total, row) => total + (Number(accountFollowers(row).followers) || 0), 0);
  $('header-summary').textContent = route === 'home' ? '' : ORIN_I18N.t(`${accounts.length} channels · ${compact(visibleFollowers)} followers`, `${accounts.length} 个账号 · 总粉丝 ${compact(visibleFollowers)}`);
  $('notifications').innerHTML = '<svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.1c2.1 0 3.6 1.7 3.6 4v3.3l1.6 2.4v.6H2.8v-.6l1.6-2.4V5.1c0-2.3 1.5-4 3.6-4Zm-1.9 11.4h3.8a1.9 1.9 0 0 1-3.8 0Z"/></svg>' + (count ? `<span class="counter">${count}</span>` : '');
  $('notifications').setAttribute('aria-label', ORIN_I18N.t(`${count} notifications`, `消息提醒：${count} 件待处理`));
  const displayName = teamUser?.name || operator;
  const profile = `<span class="profile-layout">${profileAvatar(displayName)}<strong>${h(displayName)}</strong><span class="profile-arrow" aria-hidden="true">⌄</span></span>`;
  $('profile').innerHTML = profile;
  if (typeof loadPricingStatus === 'function' && !pricingStatus && !pricingStatusLoading && !pricingStatusError) loadPricingStatus();
  const planId = typeof ORIN_PRICING === 'undefined' ? null : ORIN_PRICING.currentPlan(pricingStatus);
  const planName = planId === 'free' ? ORIN_I18N.t('Free plan','免费方案') : (typeof ORIN_PRICING !== 'undefined' ? ORIN_PRICING.plans.find(plan => plan.id === planId)?.name : '') || ORIN_I18N.t('Plan unavailable','套餐待核对');
  $('sidebar-profile').innerHTML = `<span class="profile-layout">${profileAvatar(displayName)}<span class="sidebar-profile-copy"><strong>${h(displayName)}</strong><small>${h(planName)}</small></span><span class="profile-arrow" aria-hidden="true">⌄</span></span>`;
  resetChartTip();
  $('main').dataset.page = route;
  const accountTabs = sidebarRoute === 'accounts' ? `<nav class="row section-tabs" aria-label="账号与数据">
    ${chip('账号管理','nav','accounts',route === 'accounts')}${chip('数据看板','nav','dashboard',route === 'dashboard')}</nav>` : '';
  const calendarTabs = sidebarRoute === 'calendar' ? `<nav class="row section-tabs" aria-label="日历视图">
    ${chip('排期日历','nav','calendar',route === 'calendar')}${chip('今日待办','nav','today',route === 'today')}</nav>` : '';
  const main = $('main');
  try {
    main.innerHTML = (route !== 'dashboard' && scope !== 'all' ? '<div class="mobile-scope">' + button(ORIN_I18N.t(`Scope: ${scope === 'domestic' ? 'Domestic' : 'International'} · Clear`, '当前范围：' + regionNames[scope] + ' · 清除'), 'scope', 'all', 'scope-reset') + '</div>' : '') + accountTabs + calendarTabs + renderers[route]();
  } catch (error) {
    console.error('工作台页面渲染失败', route, error);
    const retry = button('重试当前页面', 'nav', route, 'primary');
    const home = route === defaultRoute ? '' : button('返回首页', 'nav', defaultRoute);
    main.innerHTML = accountTabs + calendarTabs + heading('当前页面暂时打不开', '可以重试，或从左侧打开其他页面。', retry + home);
    return;
  }
  if (route === 'materials') refreshVisibleMaterialMetrics();
  if (route === 'styleStudio' && typeof loadStyleStudio === 'function') loadStyleStudio().catch(error => status(error.message, true));
  if (typeof ORIN_I18N !== 'undefined') ORIN_I18N.apply(document.body);
  if (focus && !focus.isConnected && (action || change)) {
    const replacement = [...document.querySelectorAll('[data-action], [data-change]')]
      .find(node => (action && node.dataset.action === action && node.dataset.value === value) ||
        (change && node.dataset.change === change && node.dataset.id === focus.dataset.id));
    replacement?.focus({ preventScroll: true });
  }
}

function closeMobileNavigation() {
  const toggle = $('mobile-nav-toggle');
  if (!toggle || typeof toggle.getAttribute !== 'function') return;
  if (toggle.getAttribute('aria-expanded') !== 'true') return;
  toggle.setAttribute('aria-expanded', 'false');
  if ($('nav').contains(document.activeElement)) toggle.focus({ preventScroll: true });
}

function navigate(target, replace = false) {
  if (target === 'review') {
    target = 'dashboard';
    replace = true;
  }
  if (!Object.hasOwn(routes, target)) return;
  closeMobileNavigation();
  const noticePage = $('status').dataset.page;
  if (noticePage && noticePage !== target) status('');
  route = target;
  if (location.hash.slice(1) !== route) history[replace ? 'replaceState' : 'pushState'](null, '', '#' + route);
  $('search-results').hidden = true;
  document.querySelector('.topbar-search .search').hidden = true;
  $('search-toggle').setAttribute('aria-expanded', 'false');
  render();
  if (!replace) window.scrollTo(0, 0);
  if (target === 'automation' || target === 'home') refreshVideoPage();
  if (target === 'materials') refreshSharedLibrary();
}

function search() {
  const q = $('search').value.trim().toLowerCase();
  const box = $('search-results');
  box.hidden = !q || !data;
  if (box.hidden) return;
  const groups = { accounts: '账号', videos: '视频', materials: '素材', tasks: '任务' };
  const matches = Object.entries(groups).flatMap(([key, label]) => data[key].filter(row => [row.name, row.title, row.platform, row.direction, row.note, key !== 'accounts' ? accountName(row.account_id) : ''].some(value => String(value || '').toLowerCase().includes(q))).slice(0, 5)
    .map(row => {
      const platform = row.platform || account(row.account_id)?.platform;
      return `<button type="button" class="search-result" data-action="searchResult" data-value="${key}:${row.id}">${platform ? platformIcon(platform) : ''}<span>${h(label + ' · ' + (row.name || row.title))}</span></button>`;
    }));
  box.innerHTML = matches.join('') || empty('没有匹配的记录');
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function exportData(key) {
  if (key === 'json') return download('新媒体运营工作台-' + currentDate() + '.json', JSON.stringify(data, null, 2), 'application/json');
  if (!Object.hasOwn(exportNames, key)) return;
  const records = data[key];
  const fields = [...new Set(records.flatMap(Object.keys))];
  const csvCell = value => {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const lines = [fields.map(csvCell), ...records.map(row => fields.map(field => csvCell(row[field])))];
  download(exportNames[key] + '-' + currentDate() + '.csv', '\uFEFF' + lines.map(line => line.join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}

function openProfilePanel(title, content) {
  const dialog = $('editor');
  dialog.innerHTML = `<section class="account-menu" aria-label="${title}">
    <header class="account-menu-header"><h2>${title}</h2>${button('关闭', 'close')}</header>${content}</section>`;
  dialog.showModal();
  return dialog;
}

function showProfileInfo() {
  const name = teamUser?.name || operator;
  const dialog = openProfilePanel('个人信息', `
    <div class="account-menu-identity">${profileAvatar(name)}
      <div><strong>${h(name)}</strong>${teamUser ? `<p class="account-menu-email">${h(teamUser.email)}</p>` : ''}</div>
      ${teamUser ? `<span class="account-menu-role">${teamUser.role === 'owner' ? '团队管理员' : '团队成员'}</span>` : ''}
    </div>
    ${teamUser ? `<section class="profile-section"><h3>我的资料</h3>
      <form class="profile-name-form"><label>显示名称<input name="name" required maxlength="40" value="${h(name)}" autocomplete="name"></label>
      <div class="profile-form-footer"><p class="form-error" role="alert" hidden></p><p class="policy-saved" role="status" hidden>名称已保存。</p><button class="primary">保存名称</button></div></form>
      <div class="profile-readonly"><span>登录邮箱</span><strong>${h(teamUser.email)}</strong></div>
      <div class="profile-readonly"><span>登录方式</span><strong>邮箱密码${teamUser.googleLinked ? ' · Google 已关联' : ' · Google 未关联'}</strong></div>
    </section>
    <section class="profile-section"><h3>账户安全</h3><p class="profile-help">修改密码后，其他设备需要重新登录。</p>
      <form class="profile-password-form"><label>当前密码<input name="currentPassword" type="password" required autocomplete="current-password"></label>
      <label>新密码<input name="newPassword" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label>
      <div class="profile-form-footer"><p class="form-error" role="alert" hidden></p><p class="policy-saved" role="status" hidden>密码已更新。</p><button>修改密码</button></div></form></section>` : ''}
    <section class="profile-section"><h3>平台账号</h3><p class="profile-help">发布和数据读取授权在各平台账号中管理。</p>
      <button type="button" class="profile-channels-button">查看平台连接</button></section>`);
  dialog.querySelector('.account-menu').classList.add('profile-menu');
  dialog.querySelector('.profile-channels-button').addEventListener('click', () => { dialog.close(); navigate('accounts'); });
  const bindForm = (selector, action, success) => dialog.querySelector(selector)?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    const error = form.querySelector('.form-error');
    const saved = form.querySelector('.policy-saved');
    error.hidden = true; saved.hidden = true; button.disabled = true;
    try { success(await teamRequest(action, Object.fromEntries(new FormData(form))), form); saved.hidden = false; }
    catch (problem) { error.textContent = problem.message; error.hidden = false; }
    finally { button.disabled = false; }
  });
  bindForm('.profile-name-form', 'profile', result => {
    teamUser = result.user;
    dialog.querySelector('.account-menu-identity strong').textContent = result.user.name;
    dialog.querySelector('.account-menu-identity .avatar').outerHTML = profileAvatar(result.user.name);
    render();
  });
  bindForm('.profile-password-form', 'change-password', (_result, form) => form.reset());
}

async function leaveWorkspace() {
  try { await teamRequest('logout', {}); }
  catch (error) { status(error.message, true); return; }
  teamSessions?.postMessage('changed');
  history.replaceState(null, '', '/');
  location.reload();
}

function setupProfileDropdown() {
  const dropdown = document.createElement('nav');
  dropdown.id = 'profile-dropdown';
  dropdown.className = 'profile-dropdown';
  dropdown.setAttribute('aria-label', '账户菜单');
  dropdown.hidden = true;
  const items = [['个人信息', showProfileInfo], ['套餐与用量', () => navigate('pricing')], ['设置', showProfileSettings], ['退出登录', leaveWorkspace]];
  let active;
  function close(restoreFocus = false) {
    dropdown.hidden = true;
    active?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) active?.focus();
    active = null;
  }
  for (const [label, action] of items) {
    const item = document.createElement('button');
    item.type = 'button';
    item.textContent = label;
    if (action === leaveWorkspace) item.dataset.logout = '';
    item.addEventListener('click', () => { close(true); action(); });
    dropdown.append(item);
  }
  for (const id of ['profile', 'sidebar-profile']) {
    const trigger = $(id);
    const wrapper = document.createElement('div');
    wrapper.className = 'profile-trigger';
    trigger.before(wrapper);
    wrapper.append(trigger);
    trigger.setAttribute('aria-label', '账户菜单');
    trigger.setAttribute('aria-controls', dropdown.id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.addEventListener('click', () => {
      if (!data) return;
      if (active === trigger) return close();
      close();
      active = trigger;
      wrapper.append(dropdown);
      dropdown.querySelector('[data-logout]').hidden = !teamUser;
      dropdown.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      dropdown.querySelector('button').focus();
    });
  }
  document.addEventListener('click', event => {
    if (active && !active.parentElement.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') { event.preventDefault(); close(true); }
  });
}

async function teamRequest(action, body) {
  const response = await fetch('/api/team/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

function renderAccessPage(title, lead, { registering, invitation }) {
  document.body.classList.add('team-signed-out');
  const language = ORIN_I18N.language;
  const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"></path></svg>`;
  const arrow = icon('M4 12h15m-6-6 6 6-6 6');
  const nav = [['examples', '视频示例'], ['workflow', '制作流程'], ['platforms', '平台连接'], ['styles', '风格'], ['faq', '常见问题']];
  const plans = typeof ORIN_PRICING === 'undefined' ? [] : ORIN_PRICING.plans.filter(plan => plan.id !== 'team');
  if (plans.length) nav.splice(4, 0, ['plans', '套餐']);
  const steps = [
    ['选题与脚本', '写下选题，或从现有文稿和参考素材开始。', 'M4 4h16v12H9l-5 4zm4 5h8m-8 3h5'],
    ['风格与制作', '选画面、配音和画幅，看看成片效果。', 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5'],
    ['审片与排期', '看完成片，把下一步安排进日历。', 'M4 6h16v14H4zm0 4h16M8 3v5m8-5v5m-7 7 2 2 4-4']
  ];
  const featuredTitle = '城市醒来之前';
  const otherWorks = [
    ['一口锅的晚餐', '生活', 'lifestyle'],
    ['天空为什么是蓝色的', '科普', 'science'],
    ['小狐狸的回家路', '动画', 'animation'],
    ['修表师的一天', '人物', 'profile']
  ];
  const styles = [
    ['Whiteboard', '干净白板，大字标题', 'whiteboard'],
    ['Warm Paper', '柔和纸面，平静配音', 'paper'],
    ['Studio Dark', '深色影棚，锐利图表', 'studio']
  ];
  const platforms = ['YouTube', 'TikTok', 'Instagram', 'Facebook'];
  const questions = [
    ['视频制作', [
      ['从哪里开始制作第一条视频？', '在「创建视频」输入选题、创作描述或完整文稿，再选择风格和制作设置。'],
      ['可以用自己的文稿和参考素材吗？', '可以。创建视频时可粘贴或上传文稿，也可以从素材库导入参考。'],
      ['可以做横屏和竖屏视频吗？', '可以。在制作设置中选择横屏 16:9 或竖屏 9:16，具体选项取决于所选风格。'],
      ['能保存并复用自己的风格吗？', '可以。在风格工作室保存常用设置，创建下一条视频时可以再次选用。']
    ]],
    ['频道与账号', [
      ['一定要先连接频道吗？', '可以先制作和预览视频，根据需要再连接频道。'],
      ['发布前可以先审片吗？', '可以。在视频管理里打开成片，预览后再安排下一步。'],
      ['注册账号需要邀请吗？', localSignup ? '可以直接用邮箱注册。密码至少 12 位。' : '团队账号通过管理员邀请注册。'],
      ['在哪里查看套餐和用量？', '登录后，在账号菜单里打开「套餐与用量」。']
    ]]
  ];
  const entryLabel = registering ? '创建账号' : '开始创作';
  const loginLink = invitation ? '/' : '#access-login';
  const registerLink = localSignup ? '#register' : '#access-faq';
  const openLogin = invitation ? '' : ' data-access-jump';
  const channelStrip = (id, placement) => `<section class="access-channel-strip ${placement}" id="${id}" aria-label="连接你的频道" tabindex="-1">
    <h2>连接你的频道</h2>
    <ul class="access-channel-list">${platforms.map(name => `<li>
      ${platformIcon(name)}<span>${name}</span>
    </li>`).join('')}</ul>
  </section>`;
  $('main').innerHTML = `<div class="team-access notranslate" id="access-top" tabindex="-1" translate="no">
    <header class="access-header">
      <div class="access-wrap access-nav">
        <a class="access-brand" href="#access-top" data-access-jump aria-label="ORIN">
          <img src="/assets/orin-login-logo.webp" alt="ORIN" width="128" height="43">
        </a>
        <nav class="access-nav-links" aria-label="产品导航">
          ${nav.map(([id, label]) => `<a href="#access-${id}" data-access-jump>${label}</a>`).join('')}
        </nav>
        <div class="access-nav-actions">
          <div class="access-language" role="group" aria-label="Language / 语言">
            <button type="button" lang="zh-CN" data-access-lang="zh-CN" aria-pressed="${language === 'zh-CN'}">中文</button>
            <button type="button" lang="en" data-access-lang="en" aria-pressed="${language === 'en'}">EN</button>
          </div>
          ${localSignup && !registering ? '<a class="access-button access-button-quiet" href="#access-login" data-access-jump>登录</a><a class="access-button access-button-strong" href="#register">创建账号</a>'
            : `<a class="access-button access-button-strong" href="#access-login" data-access-jump>${entryLabel}</a>`}
        </div>
      </div>
    </header>

    <div class="access-intro">
    <section class="access-wrap access-hero" aria-labelledby="access-headline">
        <div class="access-story">
          <h1 id="access-headline"><span>从一个想法，</span> <span>到一条视频。</span></h1>
          <p>写下选题，选好风格，在 ORIN 制作和审片。</p>
          <div class="access-hero-actions">
            <a class="access-button access-button-strong" href="#access-login" data-access-jump>${entryLabel}${arrow}</a>
            <a class="access-text-link" href="#access-examples" data-access-jump>查看视频示例</a>
          </div>
          ${channelStrip('access-platforms', 'access-channel-strip-left')}
        </div>

        <section class="team-login" id="access-login" aria-labelledby="team-login-title" tabindex="-1">
          <h2 id="team-login-title">${title}</h2>
          <p class="access-lead">${lead}</p>
          ${localSignup ? `<nav class="access-account-mode" aria-label="账号入口">
            <a href="${registering ? '/' : '#access-login'}"${registering ? '' : ' data-access-jump aria-current="page"'}>登录</a>
            <a href="${registerLink}"${registering ? ' aria-current="page"' : ''}>创建账号</a>
          </nav>` : ''}
          ${registering ? '' : `<div class="access-google" hidden><button type="button" class="google-login-button" aria-label="使用 Google 账号登录">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.8 6.1C12.3 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.9 24.5c0-1.6-.2-3.1-.4-4.5H24v9h12.8c-.6 2.9-2.2 5.4-4.6 7.1l7.3 5.7c4.7-4.3 7.4-10.6 7.4-17.3z"/><path fill="#FBBC05" d="M10.4 28.6A14.7 14.7 0 0 1 9.5 24c0-1.6.3-3.1.8-4.6l-7.8-6.1A23.8 23.8 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.9 2.2-8.6 2.2-6.3 0-11.7-4.2-13.6-9.9l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
        <span>使用 Google 账号登录</span></button>
            <div class="login-alternative"><span>或</span></div>
            <p class="google-login-error form-error" role="alert" hidden></p>
          </div>`}
          <form class="access-form">
            ${registering ? '<div class="access-field"><label for="access-name">姓名</label><input id="access-name" name="name" autocomplete="name" required maxlength="40"></div>' : ''}
            <div class="access-field"><label for="access-email">邮箱</label>
              <input id="access-email" name="email" type="email" autocomplete="username" placeholder="name@example.com" required maxlength="254">
            </div>
            <div class="access-field"><label for="access-password">密码</label>
              <div class="access-password">
                <input id="access-password" name="password" type="password" autocomplete="${registering ? 'new-password' : 'current-password'}" required minlength="12" maxlength="128"${registering ? ' placeholder="至少 12 位"' : ''}>
                <button type="button" aria-label="显示密码" aria-controls="access-password" aria-pressed="false">${icon('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z')}<span aria-hidden="true"></span></button>
              </div>
            </div>
            <p class="form-error" role="alert" hidden></p>
            <button type="submit" class="access-button access-button-strong">${registering ? '创建账号' : '登录'}${arrow}</button>
          </form>
          ${registering ? '<p class="access-login-help"><a href="/">已有账号，返回登录</a></p>'
            : localSignup ? '' : `<p class="access-login-help"><a href="${registerLink}" data-access-jump>如何加入团队？</a></p>`}
        </section>
        <a class="access-scroll-cue" href="#access-examples" data-access-jump aria-label="向下查看视频示例">
          <svg viewBox="0 0 50 74" width="38" height="54" aria-hidden="true">
            <path d="M26 5C10 10 9 24 18 26c8 2 22-11 25-4 6 12-20 27-30 23-9-4 4-18 13-14 8 4 0 17-1 27" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="5 6"/>
            <path d="m18 60 7 10 7-10z" fill="currentColor"/>
          </svg>
        </a>
      </section>

      ${channelStrip('access-platforms-small', 'access-channel-strip-small access-wrap')}
    </div>

    <section class="access-section access-showcase" id="access-examples" tabindex="-1">
      <div class="access-wrap">
        <div class="access-section-head"><h2>每次都有独特的视频</h2><p>选择任何领域的视频</p></div>
        <div class="access-showcase-grid">
        <figure class="access-featured-work">
          <div class="access-work-cover" aria-hidden="true"></div>
          <figcaption><strong>${featuredTitle}</strong></figcaption>
        </figure>
        <ul class="access-more-works">
          ${otherWorks.map(([title, category, cover]) => `<li>
            <div class="access-card-cover" data-cover="${cover}" aria-hidden="true"></div>
            <strong>${title}</strong><span>${category}</span>
          </li>`).join('')}
        </ul>
        </div>
      </div>
    </section>

      <section class="access-section" id="access-workflow" tabindex="-1">
        <div class="access-wrap access-feature-split">
        <div class="access-section-head"><h2>怎么制作视频</h2></div>
        <div class="access-steps">${steps.map(([name, description, path], index) => `<article class="access-tile">
          <span class="access-icon">${icon(path)}</span><div class="access-step-copy"><h3>${name}</h3><p>${description}</p></div><span class="access-step-number">0${index + 1}</span>
        </article>`).join('')}</div>
        </div>
      </section>

      <section class="access-section" id="access-styles" tabindex="-1">
        <div class="access-wrap">
        <div class="access-section-head"><h2>创作风格</h2></div>
        <div class="access-styles">${styles.map(([name, description, theme]) => `<article class="access-style">
          <div class="access-style-art" data-style="${theme}">${name}</div>
          <div class="access-style-body"><span>${description}</span></div>
        </article>`).join('')}</div>
        </div>
      </section>

      ${plans.length ? `<section class="access-section" id="access-plans" tabindex="-1">
        <div class="access-wrap">
        <div class="access-section-head"><h2>套餐与用量</h2></div>
        <div class="access-plans">${plans.map(plan => `<article class="access-plan${plan.id === 'creator' ? ' access-plan-featured' : ''}">
          <span class="access-plan-tag">${plan.name}</span><h3>${plan.monthly ? 'US$' + plan.monthly : '免费'}</h3>
          <p><span>${plan.monthly ? '月付参考价' : '免费方案'}</span> · ${plan.credits} <span>生成积分</span></p>
          <a class="access-button ${plan.id === 'creator' ? 'access-button-strong' : 'access-button-quiet'}" href="#pricing" data-access-pricing>登录后查看套餐</a>
        </article>`).join('')}</div>
        </div>
      </section>` : ''}

      <section class="access-section" id="access-faq" tabindex="-1">
        <div class="access-wrap">
        <div class="access-section-head"><h2>常见问题</h2></div>
        <div class="access-questions">${questions.map(([group, entries]) => `<div class="access-question-group">
          <h3>${group}</h3>
          ${entries.map(([question, answer]) => `<div class="access-answer"><h4>${question}</h4><p>${answer}</p></div>`).join('')}
        </div>`).join('')}</div>
        </div>
      </section>
    <footer class="access-footer">
      <div class="access-wrap"><span>© ${new Date().getFullYear()} ORIN</span><a href="${loginLink}"${openLogin}>${invitation ? '返回登录' : entryLabel}</a></div>
    </footer>
  </div>`;
  ORIN_I18N.apply($('main'));
}

function expireTeamSession() {
  if (!teamUser) return;
  teamUser = null;
  data = undefined;
  etag = undefined;
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  status('');
  teamLogin(true);
}

function teamLogin(expired = false) {
  const accessLanguage = localStorage.getItem('orin-access-language');
  ORIN_I18N.set(accessLanguage === 'en' || accessLanguage === 'zh-CN'
    ? accessLanguage
    : /^zh(?:-|$)/i.test(navigator.language) ? 'zh-CN' : 'en');
  const invitation = localSignup ? null : new URLSearchParams(location.hash.slice(1)).get('invite');
  const registering = localSignup ? location.hash === '#register' : Boolean(invitation);
  const googleResult = new URLSearchParams(location.search).get('google');
  if (googleResult) history.replaceState(null, '', location.pathname + location.hash);
  const lead = googleResult ? (googleResult === 'account' ? '该 Google 邮箱尚未关联 ORIN 账号，请先注册或用邮箱密码登录。' : 'Google 登录未完成，请重试。') : expired ? '登录已过期，请重新登录。' : registering
    ? (localSignup ? '输入邮箱并设置密码，创建本机账号。' : '使用邀请指定的邮箱，设置你自己的密码。')
    : '登录后继续制作和管理你的视频。';
  renderAccessPage(registering ? '注册 ORIN 账号' : '欢迎登录 ORIN', lead, { registering, invitation });
  const page = $('main').querySelector('.team-access');
  const form = page.querySelector('.access-form');
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('.form-error');
  const password = form.elements.password;
  const showPassword = form.querySelector('.access-password button');
  showPassword.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    showPassword.setAttribute('aria-pressed', String(visible));
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    error.hidden = true;
    try {
      const action = registering ? (localSignup ? 'register' : 'accept') : 'login';
      await teamRequest(action, { ...Object.fromEntries(new FormData(form)), ...(invitation ? { token: invitation } : {}) });
      if (registering) history.replaceState(null, '', '/');
      teamSessions?.postMessage('changed');
      location.reload();
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
      ORIN_I18N.apply(page);
      submit.disabled = false;
    }
  });

  for (const link of page.querySelectorAll('[data-access-jump]')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      const destination = document.getElementById(link.hash.slice(1));
      destination.focus({ preventScroll: true });
      destination.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
  }
  for (const link of page.querySelectorAll('[data-access-pricing]')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      if (!registering) history.replaceState(null, '', '#pricing');
      const login = page.querySelector('#access-login');
      login.focus({ preventScroll: true });
      login.scrollIntoView({ behavior: 'auto' });
    });
  }
  const languages = [...page.querySelectorAll('[data-access-lang]')];
  for (const button of languages) {
    button.addEventListener('click', () => {
      localStorage.setItem('orin-access-language', button.dataset.accessLang);
      ORIN_I18N.set(button.dataset.accessLang);
      for (const option of languages) option.setAttribute('aria-pressed', String(option === button));
    });
  }
  const googleButton = page.querySelector('.google-login-button');
  if (googleButton) {
    fetch('/api/team/google/status').then(response => response.json()).then(config => {
      googleButton.closest('.access-google').hidden = !config.available;
    }).catch(() => {});
    googleButton.addEventListener('click', async () => {
      const error = page.querySelector('.google-login-error');
      googleButton.disabled = true;
      error.hidden = true;
      try {
        const response = await fetch('/api/team/google/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        if (!response.ok) throw new Error(await response.text());
        const { url } = await response.json();
        location.assign(url);
      } catch (problem) { error.textContent = problem.message; error.hidden = false; ORIN_I18N.apply(page); googleButton.disabled = false; }
    });
  }
}

function showProfileSettings() {
  const dialog = openProfilePanel('设置', `
    <section class="settings-section"><header class="settings-section-heading"><h3>语言与外观</h3><p>调整工作台的显示方式。</p></header>
      <div class="settings-row"><span>界面语言</span><div id="profile-language-slot"></div></div>
      <div class="settings-row"><span>显示模式</span><button type="button" class="account-mode-button"></button></div>
      <div class="settings-row"><label for="default-landing-page">登录后打开</label><select id="default-landing-page" aria-label="登录后打开">
        <option value="home">首页</option><option value="automation">视频管理</option><option value="accounts">账号管理</option></select></div></section>
    <section class="settings-section"><header class="settings-section-heading"><h3>视频发布审核</h3><p>设置新生成视频进入发布流程的方式。</p></header>
      <form class="video-review-policy"><label class="settings-field">默认处理方式<select name="mode"><option value="human"${data.settings?.videoReviewMode === 'automatic' ? '' : ' selected'}>人工审核后发布</option><option value="automatic"${data.settings?.videoReviewMode === 'automatic' ? ' selected' : ''}>通过技术检查后自动发布</option></select></label>
      <details class="settings-details"><summary>自动发布的适用条件</summary><p>仅适用于已授权的 YouTube 定时任务。须设置至少晚于生成 60 分钟的发布时间，并填写平台内容声明。只对之后入队的任务生效；已有待审核成片不变。</p></details>
      <div class="settings-actions"><p class="form-error" role="alert" hidden></p><p class="policy-saved" role="status" hidden>审核设置已保存。</p><button class="primary">保存审核设置</button></div></form></section>
    ${!localSignup && teamUser?.role === 'owner' ? `<details class="account-menu-section"><summary>邀请成员</summary>
      <form class="team-invite">
        <div class="account-menu-form"><label>成员邮箱<input type="email" name="email" required maxlength="254" autocomplete="off" placeholder="name@example.com"></label>
        <button class="primary">生成邀请链接</button></div>
        <p class="form-error" role="alert" hidden></p>
        <div class="team-invite-link" hidden>
          <p>链接绑定指定邮箱，可使用一次，72 小时内有效。</p>
          <div class="account-menu-form"><label>邀请链接<input type="text" readonly></label>
          <button type="button" class="team-copy-invite">复制链接</button></div>
          <p class="team-copy-status" role="status"></p>
        </div>
      </form></details>` : ''}`);
  dialog.querySelector('.account-menu').classList.add('settings-menu');
  const reviewMode = dialog.querySelector('.video-review-policy select[name="mode"]');
  const conditions = dialog.querySelector('.settings-details');
  const updateConditions = () => { conditions.open = reviewMode.value === 'automatic'; };
  reviewMode.addEventListener('change', updateConditions);
  updateConditions();
  const modeButton = dialog.querySelector('.account-mode-button');
  const updateModeButton = () => { modeButton.textContent = mode === 'night' ? '切到日间模式' : '切到夜间模式'; };
  modeButton.addEventListener('click', () => { applyMode(mode === 'night' ? 'day' : 'night'); updateModeButton(); });
  updateModeButton();
  const landingPage = dialog.querySelector('#default-landing-page');
  landingPage.value = ['home', 'automation', 'accounts'].includes(data.settings?.defaultLandingPage) ? data.settings.defaultLandingPage : 'home';
  landingPage.addEventListener('change', async () => {
    const previous = data.settings?.defaultLandingPage || 'home';
    landingPage.disabled = true;
    try { await persist(next => { next.settings.defaultLandingPage = landingPage.value; }); status('默认页面已保存。'); }
    catch (problem) { landingPage.value = previous; status(problem.message, true); }
    finally { landingPage.disabled = false; }
  });
  ORIN_I18N.mount();
  applyTheme();
  dialog.querySelector('.video-review-policy')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const mode = new FormData(form).get('mode');
    const error = form.querySelector('.form-error');
    const submit = form.querySelector('button');
    error.hidden = true; form.querySelector('.policy-saved').hidden = true; submit.disabled = true;
    try { await persist(next => { next.settings.videoReviewMode = mode; }); form.querySelector('.policy-saved').hidden = false; }
    catch (problem) { error.textContent = problem.message; error.hidden = false; }
    finally { submit.disabled = false; }
  });
  async function run(button, action, body, error, done) {
    button.disabled = true;
    error.hidden = true;
    try { done(await teamRequest(action, body)); }
    catch (problem) { error.textContent = problem.message; error.hidden = false; }
    finally { button.disabled = false; }
  }
  dialog.querySelector('.team-invite')?.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    const output = form.querySelector('.team-invite-link');
    output.hidden = true;
    output.querySelector('.team-copy-status').textContent = '';
    run(form.querySelector('button'), 'invite', Object.fromEntries(new FormData(form)), form.querySelector('.form-error'), result => {
      output.hidden = false;
      const link = output.querySelector('input');
      link.value = result.url;
      output.querySelector('.team-copy-invite').focus();
    });
  });
  dialog.querySelector('.team-copy-invite')?.addEventListener('click', async () => {
    const link = dialog.querySelector('.team-invite-link input');
    const feedback = dialog.querySelector('.team-copy-status');
    try {
      await navigator.clipboard.writeText(link.value);
      feedback.textContent = '已复制，可以发给受邀成员。';
    } catch {
      link.select();
      feedback.textContent = '链接已选中，可手动复制。';
    }
  });
}

Object.assign(actions, {
  nav: target => navigate(target), close: () => $('editor').close(), theme: key => {
    if (!Object.hasOwn(themes, key)) return;
    theme = key;
    localStorage.setItem('wb-theme', key);
    applyTheme();
  },
  scope: value => { scope = value; resetIncompatibleFilters(); render(); },
  days: value => { days = Number(value); render(); },
  searchResult: value => {
    const [key, id] = value.split(':');
    if (key === 'accounts') return actions.accountDetail(id);
    if (key === 'videos') return actions.videoDetail(id);
    return actions.edit(value);
  },
  export: exportData, import: () => $('import-file').click()
});

$('mobile-nav-toggle')?.addEventListener('click', event => {
  const toggle = event.currentTarget;
  if (toggle.getAttribute('aria-expanded') === 'true') closeMobileNavigation();
  else toggle.setAttribute('aria-expanded', 'true');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && (event.target === $('mobile-nav-toggle') || $('nav').contains(event.target))) {
    closeMobileNavigation();
  }
});

$('dismiss-status').addEventListener('click', () => status(''));
document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (target && data && Object.hasOwn(actions, target.dataset.action)) {
    if (target.closest('.export-menu')) target.closest('details').open = false;
    if (target.closest('#search-results')) $('search-results').hidden = true;
    Promise.resolve().then(() => actions[target.dataset.action](target.dataset.value, target)).catch(showActionError);
  }
  if (!event.target.closest('.topbar-search')) {
    $('search-results').hidden = true;
    document.querySelector('.topbar-search .search').hidden = true;
    $('search-toggle').setAttribute('aria-expanded', 'false');
  }
  if (!event.target.closest('.export')) document.querySelector('.export')?.removeAttribute('open');
});
document.addEventListener('change', event => {
  const key = event.target.dataset.change;
  if (key && data && Object.hasOwn(actions, key)) Promise.resolve().then(() => actions[key](event.target.value, event.target)).catch(showActionError);
});
$('search').addEventListener('input', search);
$('search').addEventListener('focus', search);
$('search-toggle').addEventListener('click', () => {
  const panel = document.querySelector('.topbar-search .search');
  panel.hidden = !panel.hidden;
  $('search-toggle').setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) $('search').focus();
  else $('search-results').hidden = true;
});
$('search').addEventListener('keydown', event => {
  if (event.key === 'Escape') { $('search-results').hidden = true; document.querySelector('.topbar-search .search').hidden = true; $('search-toggle').setAttribute('aria-expanded', 'false'); $('search-toggle').focus(); return; }
  if ($('search-results').hidden) return;
  const first = $('search-results').querySelector('button');
  if (event.key === 'ArrowDown' && first) { event.preventDefault(); first.focus(); }
  if (event.key === 'Enter' && first) { event.preventDefault(); first.click(); }
});
$('search-results').addEventListener('keydown', event => {
  const direction = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!direction && event.key !== 'Escape') return;
  event.preventDefault();
  const buttons = Array.from($('search-results').querySelectorAll('button'));
  const target = direction && buttons[buttons.indexOf(document.activeElement) + direction];
  if (target) target.focus();
  else { $('search').focus(); if (!direction) $('search-results').hidden = true; }
});
function openNotifications() {
  if (!data) return;
  const tasks = data.tasks.filter(task => task.date <= currentDate() && task.status !== 'done').sort((a, b) => a.date.localeCompare(b.date));
  const today = currentDate();
  const dialog = $('notifications-dialog');
  dialog.innerHTML = `<header class="notifications-header"><div><h2 id="notifications-title">消息提醒</h2><p>${tasks.length ? `有 ${tasks.length} 件待处理事项` : '目前没有待处理事项'}</p></div><button type="button" class="notifications-close" aria-label="关闭消息提醒">×</button></header>
    ${tasks.length ? `<ul class="notifications-list">${tasks.map(task => `<li><span class="notification-indicator" aria-hidden="true"></span><div><strong>${h(task.title)}</strong><p>${h(task.date)} · ${h(task.date < today ? '已逾期' : '今日待办')}${task.account_id ? ' · ' + h(accountName(task.account_id)) : ''}</p></div></li>`).join('')}</ul>` : '<p class="notifications-empty">新的待办消息会显示在这里。</p>'}`;
  dialog.querySelector('.notifications-close').addEventListener('click', () => dialog.close());
  dialog.showModal();
}
$('mode-toggle').addEventListener('click', () => applyMode(mode === 'night' ? 'day' : 'night'));
$('notifications').addEventListener('click', openNotifications);
setupProfileDropdown();
$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const snapshot = normalize(JSON.parse((await file.text()).replace(/^\uFEFF/, '')), true);
    if (!confirm(teamMode ? '导入会替换你自己的运营数据，并保留团队素材。确认导入？' : '导入会替换新版当前的数据。确认导入这份 JSON 备份？')) return;
    if (teamMode) snapshot.materials = data.materials;
    await persist(() => snapshot);
    status('已导入本地数据。');
  } catch (error) { status(error.message, true); }
});

window.addEventListener('DOMContentLoaded', async () => {
  document.body.classList.add('session-loading');
  applyTheme();
  try {
    const session = await fetch('/api/session');
    if (session.ok) {
      ({ team: teamMode, user: teamUser, localSignup = false } = await session.json());
      if (teamMode && 'BroadcastChannel' in window) {
        teamSessions = new BroadcastChannel('workbench-team-session');
        teamSessions.addEventListener('message', event => { if (teamUser && event.data === 'changed') location.reload(); });
      }
      if (teamMode && !teamUser) return teamLogin();
    } else if (session.status !== 404) {
      throw new Error(await session.text());
    }
    const response = await fetch('/api/data');
    if (response.status === 401 && teamMode) return teamLogin();
    if (!response.ok) throw new Error(await response.text());
    const snapshot = normalize(await response.json());
    const target = location.hash.slice(1);
    if (!teamMode && /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(snapshot.settings.localLoginUrl || '')) {
      const login = new URL('/', snapshot.settings.localLoginUrl);
      if (login.origin !== location.origin) {
        if (Object.hasOwn(routes, target)) login.hash = target;
        document.body.classList.add('team-signed-out');
        location.replace(login.href);
        return;
      }
    }
    if (!teamMode && snapshot.settings.teamLoginUrl) {
      const configured = safeUrl(snapshot.settings.teamLoginUrl);
      if (!configured.startsWith('https:')) throw new Error('ORIN 登录网址不可用。');
      const login = new URL('/', configured);
      if (Object.hasOwn(routes, target)) login.hash = target;
      document.body.classList.add('team-signed-out');
      location.replace(login.href);
      return;
    }
    etag = response.headers.get('ETag');
    data = snapshot;
    if (typeof ORIN_I18N !== 'undefined') ORIN_I18N.init(snapshot);
    const preferredRoute = ['home', 'automation', 'accounts'].includes(snapshot.settings?.defaultLandingPage)
      ? snapshot.settings.defaultLandingPage : defaultRoute;
    navigate(Object.hasOwn(routes, target) ? target : preferredRoute, true);
    const oauth = new URLSearchParams(location.search);
    const oauthResult = oauth.get('yt');
    if (oauthResult === 'confirm') {
      history.replaceState(null, '', location.pathname + location.hash);
      await confirmNewYoutube(oauth.get('ytConfirm')).catch(error => status(error.message, true));
    } else if (oauthResult === 'connected' || oauthResult === 'analytics-connected' || oauthResult === 'cancelled') {
      history.replaceState(null, '', location.pathname + location.hash);
      status(oauthResult === 'analytics-connected' ? 'YouTube Analytics 已授权，正在同步深度数据。' :
        oauthResult === 'connected' ? 'YouTube 频道授权已保存。' : 'YouTube 授权已取消。');
    }
    const tiktokResult = oauth.get('tt');
    if (tiktokResult === 'connected' || tiktokResult === 'cancelled' || tiktokResult === 'failed') {
      history.replaceState(null, '', location.pathname + location.hash);
      status(tiktokResult === 'connected' ? 'TikTok 账号已授权，正在同步公开视频数据。' :
        tiktokResult === 'cancelled' ? 'TikTok 授权已取消。' :
        (oauth.get('ttError') || 'TikTok 授权未完成，请重试。'), tiktokResult === 'failed');
    }
  } catch (error) {
    console.error('工作台启动失败', error);
    const main = $('main');
    main.innerHTML = heading('无法打开工作台', '请确认工作台服务正常运行，再重新加载。', '<button type="button" class="primary" id="retry-workbench">重新加载</button>');
    $('retry-workbench').addEventListener('click', () => location.reload());
  } finally { document.body.classList.remove('session-loading'); }
});
window.addEventListener('popstate', () => {
  if (data) navigate(Object.hasOwn(routes, location.hash.slice(1)) ? location.hash.slice(1) : defaultRoute, true);
});
window.addEventListener('hashchange', () => {
  if (teamMode && !teamUser) teamLogin();
});
