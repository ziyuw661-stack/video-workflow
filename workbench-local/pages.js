'use strict';

const field = (name, label, type = 'text', options = {}) => ({ name, label, type, ...options });
const required = (name, label, type = 'text') => field(name, label, type, { required: true });
const number = (name, label, step = '1', min = 0, max) => field(name, label, 'number', { step, min, max });
const note = field('note', '备注', 'textarea');
const titleField = required('title', '标题');
const dateField = required('date', '日期', 'date');
const accountField = field('account_id', '账号', 'account');
const editorDefinitions = {
  accounts: ['账号', [
    required('name', '账号名称'), required('platform', '平台'), field('region', '地区', 'select', { choices: regionNames }),
    field('tier', '账号分级', 'select', { choices: tierNames }), number('followers', '粉丝数'), number('week_posts', '本周发了几条'),
    field('monetization', '变现路径'), note
  ], () => ({ region: 'overseas', tier: '' })],
  tasks: ['任务', [titleField, accountField, dateField, field('start_time', '开始时间', 'time'), field('end_time', '结束时间', 'time'), field('kind', '类型', 'select', { choices: taskKinds }), field('status', '状态', 'select', { choices: taskStatuses }), note],
    () => ({ date: currentDate(), kind: 'publish', status: 'todo' })],
  materials: ['素材', [
    titleField, field('type', '类型', 'select', { choices: materialTypes }), field('platform', '平台'), field('direction', '内容方向'), field('url', '原始链接', 'url'),
    field('status', '状态', 'select', { choices: materialStatuses }), field('hook', '开头钩子', 'textarea'), field('structure', '内容结构', 'textarea'), field('reusable', '可复用的地方', 'textarea')
  ], () => ({ type: 'benchmark', status: 'pool' })],
  videos: ['视频数据', [
    titleField, accountField, dateField, number('duration_sec', '时长（秒）', '0.01'), number('plays', '播放'), number('likes', '点赞'),
    number('comments', '评论'), number('shares', '分享'), number('saves', '收藏'), number('new_followers', '涨粉', '1', undefined),
    number('retention_2s', '2 秒留存（%）', '0.01', 0, 100), number('retention_5s', '5 秒留存（%）', '0.01', 0, 100),
    number('completion_rate', '完播率（%）', '0.01', 0, 100), number('avg_watch_sec', '平均观看（秒）', '0.01'), number('ctr', '点击率（%）', '0.01', 0, 100), note
  ], () => ({ date: currentDate(), plays: 0, likes: 0, comments: 0, shares: 0, saves: 0, new_followers: 0 })],
  dailyStats: ['每日数据', [accountField, dateField, { ...number('total_plays', '当天总播放'), required: true }, number('posts_count', '投稿数'),
    number('followers_total', '粉丝总数'), { ...number('followers_net', '粉丝净增'), min: undefined }, note], () => ({ date: currentDate() })],
  revenues: ['收益', [accountField, required('date', '记账日期', 'date'), field('category', '收益类别', 'select', { choices: revenueCategories }),
    { ...number('amount', '记账金额', '0.01'), min: undefined, required: true }, field('currency', '币种', 'select', { choices: { CNY: '人民币 CNY', USD: '美元 USD', HKD: '港币 HKD', EUR: '欧元 EUR', GBP: '英镑 GBP', JPY: '日元 JPY', SGD: '新加坡元 SGD' } }), note],
    () => ({ date: currentDate(), category: 'incentive', currency: 'CNY' })],
  reviewQueue: ['成片', [titleField, accountField, field('source_form', '生成形式'), field('file_path', '成片文件路径'), number('duration_sec', '时长（秒）', '0.01'),
    required('generated_date', '生成日期', 'date'), note], () => ({ generated_date: currentDate(), status: 'pending' })],
  checklist: ['视频检查项', [required('label', '检查内容'), accountField, field('stage', '检查阶段', 'select', { choices: { before: '生成前', publish: '审核／发布前' } })], () => ({ stage: 'before', sort: data.checklist.length + 1 })],
  reviews: ['复盘记录', [titleField, accountField, dateField, note], () => ({ date: currentDate() })]
};

const editButton = (label, collection, id, css) => button(label, 'edit', collection + (id ? ':' + id : ''), css);
const editNew = (label, collection) => editButton(label, collection, '', 'primary');
const removeButton = (collection, row, label = '删除') => `<button type="button" class="record-delete" data-action="removeRecord" data-value="${collection}:${row.id}" aria-label="${h(label + '：' + (row.title || row.name || row.label || ''))}">${label}</button>`;
const accountChoices = (records = scopedAccounts()) => Object.fromEntries([['', '全部账号'], ...records.map(a => [a.id, a.name + ' · ' + a.platform])]);
const statusTone = key => ({ todo: 'neutral', pending: 'amber', pool: 'blue', in_progress: 'amber', used: 'green', done: 'green', approved: 'green', published: 'purple', archived: 'neutral', rejected: 'red' })[key] || 'neutral';
const statusBadge = (key, names) => `<span class="tag state-tag" data-tone="${statusTone(key)}">${h(names[key] || key || '未设置')}</span>`;
const accountCell = id => {
  const row = account(id);
  return row ? `<div class="account-cell">${platformBadge(row.platform, true)}<span>${h(row.name)}</span></div>` : '<span class="muted">—</span>';
};
const directionBadge = value => {
  const tone = ({ AI: 'purple', AI宠物: 'amber', 平台热门: 'blue', 娱乐搞笑: 'red', 期权: 'green' })[value] || 'neutral';
  return `<span class="tag state-tag" data-tone="${tone}">${h(value || '未分类')}</span>`;
};

function resetIncompatibleFilters() {
  const available = new Set(scopedAccounts().map(row => String(row.id)));
  if (!available.has(calendarAccount)) calendarAccount = '';
  if (!available.has(reviewAccount)) reviewAccount = '';
  if (!available.has(revenueAccount)) revenueAccount = '';
  revenueCategory = '';
  revenuePlatform = '';
  if (scope !== 'all') accountFilter = 'all';
}

function fieldMarkup(spec, value) {
  const { name, label, type, required: mustFill, step, min, max } = spec;
  const attributes = ` name="${name}"${mustFill ? ' required' : ''}`;
  let control;
  if (type === 'select' || type === 'account') {
    const choices = type === 'account' ? { ...accountChoices(data.accounts), '': '未关联' } : { ...spec.choices };
    if (value !== '' && value != null && !Object.hasOwn(choices, value)) choices[value] = value;
    control = `<select${attributes}>${Object.entries(choices).map(([key, text]) => `<option value="${h(key)}"${String(value ?? '') === key ? ' selected' : ''}>${h(text)}</option>`).join('')}</select>`;
  } else if (type === 'textarea') {
    control = `<textarea${attributes} rows="3">${h(value)}</textarea>`;
  } else {
    control = `<input${attributes} type="${type}" value="${h(value)}"${step ? ' step="' + step + '"' : ''}${min != null ? ' min="' + min + '"' : ''}${max != null ? ' max="' + max + '"' : ''}>`;
  }
  return `<label>${h(label)}${control}</label>`;
}

function openEditor(key, id, initial = {}) {
  if (!Object.hasOwn(editorDefinitions, key)) return;
  const [label, fields, defaults] = editorDefinitions[key];
  const existing = id ? data[key].find(row => row.id === id) : null;
  if (id && !existing) throw new Error('这条记录已经不存在。');
  const base = existing
    ? (key === 'checklist' ? { ...existing, stage: videoCheckStage(existing) } : existing)
    : { ...defaults(), ...initial };
  const dialog = $('editor');
  const accountFields = key === 'accounts' ? fields.filter(spec => existing || !['followers', 'week_posts', 'monetization'].includes(spec.name)) : fields;
  const fieldList = (specs) => specs.map(spec => fieldMarkup(spec, base[spec.name])).join('');
  const markup = key === 'accounts' ? `<div class="form-grid">${fieldList(accountFields.slice(0, 2))}</div>
    <details><summary>更多设置</summary><div class="form-grid">${fieldList(accountFields.slice(2))}</div></details>` :
    `<div class="form-grid">${fieldList(fields)}</div>`;
  dialog.innerHTML = `<form><h2>${existing ? '编辑' : '新增'}${label}</h2>${markup}${!existing && key === 'dailyStats' ? '<p class="muted">同一账号、同一天重复记账时更新原记录。</p>' : ''}<p class="form-error" role="alert" hidden></p><div class="row form-actions">${existing ? '<button type="button" class="delete-record">删除</button>' : ''}${button('取消', 'close')}<button type="submit" class="primary">保存</button></div></form>`;
  const form = dialog.querySelector('form');
  const errorBox = form.querySelector('.form-error');
  const showError = error => { errorBox.hidden = false; errorBox.textContent = error.message; };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      const values = new FormData(form);
      const updated = { ...base };
      for (const spec of accountFields) {
        const value = String(values.get(spec.name) ?? '').trim();
        if (spec.required && value === '') throw new Error('请填写「' + spec.label + '」。');
        updated[spec.name] = ['number', 'account'].includes(spec.type) ? (value === '' ? null : Number(value)) : value;
      }
      if (key === 'accounts') updated.platform = knownPlatform(updated.platform);
      if (key === 'tasks' && updated.end_time && (!updated.start_time || updated.end_time <= updated.start_time)) {
        throw new Error('请填写开始时间，并让结束时间晚于开始时间。');
      }
      if (key === 'materials' && updated.url && !safeUrl(updated.url)) throw new Error('请输入 http 或 https 链接。');
      await persist(next => {
        const rows = next[key];
        const index = id ? rows.findIndex(row => row.id === id) : -1;
        const sameDay = key === 'dailyStats' ? rows.findIndex(row => row.id !== id && row.account_id === updated.account_id && row.date === updated.date) : -1;
        if (id && sameDay >= 0) throw new Error('这天该账号已有一条记录，请编辑那条记录。');
        const target = index >= 0 ? index : sameDay;
        if (target >= 0) rows[target] = { ...rows[target], ...updated, id: rows[target].id };
        else rows.push({ ...updated, id: next.seq++ });
        if (key === 'tasks' && updated.material_id) {
          const material = next.materials.find(row => row.id === updated.material_id);
          if (material?.status === 'pool') material.status = 'in_progress';
        }
      });
      dialog.close();
      status('已保存到本地。');
    } catch (error) { showError(error); }
    finally { submit.disabled = false; }
  });
  if (existing) form.querySelector('.delete-record').addEventListener('click', async () => {
    try {
      if (key === 'accounts') return actions.confirmAccountRemoval(id);
      if (await removeRecord(key, id)) dialog.close();
    } catch (error) { showError(error); }
  });
  if (!dialog.open) dialog.showModal();
}

async function removeRecord(key, id, confirmed = false) {
  if (!Object.hasOwn(editorDefinitions, key)) return false;
  const row = data[key].find(item => item.id === id);
  if (!row) throw new Error('这条记录已经不存在。');
  const [label] = editorDefinitions[key];
  const name = row.title || row.name || row.label || row.date;
  if (!confirmed && !confirm('确认删除' + label + (name ? '「' + name + '」' : '') + '？')) return false;
  if (key === 'accounts' && isTikTokAccount(row)) {
    const response = await fetch('/api/tiktok/connect/' + id, { method: 'DELETE' });
    if (!response.ok) throw new Error(await response.text());
  }
  await persist(next => {
    next[key] = next[key].filter(record => record.id !== id);
    if (key === 'accounts' && next.settings.platformSync) delete next.settings.platformSync[id];
    if (key === 'accounts') for (const group of collectionKeys) {
      for (const record of next[group]) if (record.account_id === id) record.account_id = null;
    }
    if (key === 'materials') for (const task of next.tasks) {
      if (task.material_id === id) delete task.material_id;
    }
  });
  resetIncompatibleFilters();
  render();
  status('已删除本地' + label + '。');
  return true;
}

async function updateField(key, id, fieldName, value, message) {
  await persist(next => {
    const row = next[key].find(record => record.id === Number(id));
    if (!row) throw new Error('这条记录已经不存在。');
    row[fieldName] = value;
  });
  if (message) status(message);
}

actions.edit = value => {
  const [key, id] = value.split(':');
  openEditor(key, Number(id));
};
actions.removeRecord = value => {
  const [key, id] = value.split(':');
  return removeRecord(key, Number(id));
};
function videoCheckStage(row) {
  return row.stage || (/文案|置顶|备份|发布/.test(row.label) ? 'publish' : 'before');
}

function videoCheckForm(stage, accountId, selected = []) {
  const rows = data.checklist.filter(row => videoCheckStage(row) === stage &&
    (!row.account_id || String(row.account_id) === String(accountId))).sort((a, b) => a.sort - b.sort);
  if (!rows.length) return '';
  return `<fieldset class="checklist"><legend>${stage === 'before' ? '生成前检查' : '审核／发布前检查'}</legend>
    ${rows.map(row => `<label class="row"><input type="checkbox" name="videoChecks" value="${row.id}"${selected.includes(row.id) ? ' checked' : ''}>${h(row.label)}</label>`).join('')}</fieldset>`;
}

actions.videoCheckTemplates = () => detailDialog('视频检查项', list(data.checklist.map(row =>
  `<div class="row">${h(row.label)}${badge(videoCheckStage(row) === 'before' ? '生成前' : '审核／发布前')}${row.account_id ? accountCell(row.account_id) : ''}${editButton('编辑', 'checklist', row.id)}</div>`)),
  editNew('＋ 添加检查项', 'checklist'));
actions.taskCycle = id => {
  const current = data.tasks.find(task => task.id === Number(id));
  if (!current) throw new Error('这条排期已经不存在。');
  const next = { todo: 'in_progress', in_progress: 'done', done: 'todo' }[current.status] || 'todo';
  return updateField('tasks', id, 'status', next, '排期已更新为「' + taskStatuses[next] + '」。');
};

function detailDialog(title, body, footer = '') {
  const dialog = $('editor');
  dialog.innerHTML = `<h2>${h(title)}</h2>${body}<div class="row form-actions">${footer}${button('关闭', 'close')}</div>`;
  if (!dialog.open) dialog.showModal();
}

const platformSyncMethods = { link: '仅保存主页', 'youtube-public': 'YouTube 公开订阅',
  'youtube-official': 'YouTube 官方只读授权', 'tiktok-official': 'TikTok 官方只读授权', 'public-embed': '公开内容检查' };
const isYouTubeAccount = row => ['youtube','yt'].includes(String(row?.platform || '').trim().toLowerCase());
const isTikTokAccount = row => String(row?.platform || '').trim().toLowerCase() === 'tiktok';
function channelAvatar(row, { authorizedOnly = false } = {}) {
  const sync = data.settings?.platformSync?.[row.id];
  const avatar = sync?.profile?.avatar;
  const youtube = isYouTubeAccount(row) && (!authorizedOnly || sync?.method === 'youtube-official') &&
    /^https:\/\/yt3\.(?:googleusercontent\.com|ggpht\.com)\//.test(avatar || '');
  const tiktok = isTikTokAccount(row) && sync?.method === 'tiktok-official' &&
    /^https:\/\/(?:[a-z0-9-]+\.)*tiktokcdn(?:-us|-eu|-sg)?\.com\//i.test(avatar || '');
  if (!youtube && !tiktok) return platformBadge(row.platform, true);
  return `<span class="channel-avatar"><img src="${h(avatar)}" alt="" referrerpolicy="no-referrer" loading="lazy">${platformBadge(row.platform, true)}</span>`;
}
document.addEventListener('error', event => {
  if (event.target.matches?.('.channel-avatar > img')) event.target.remove();
}, true);

async function accountRequest(endpoint, command) {
  const response = await fetch(endpoint, command ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command)
  } : undefined);
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

function accountWizard(title, contents, submit) {
  const dialog = $('editor');
  dialog.innerHTML = `<form><h2>${h(title)}</h2>${contents}<p class="form-error" role="alert" hidden></p></form>`;
  const form = dialog.querySelector('form');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const buttons = [...form.querySelectorAll('button:not([disabled])')];
    const feedback = form.querySelector('.form-error');
    feedback.hidden = true;
    buttons.forEach(control => control.disabled = true);
    try { await submit(form); }
    catch (problem) { feedback.textContent = problem.message; feedback.hidden = false; }
    finally { buttons.forEach(control => control.disabled = false); }
  });
  if (!dialog.open) dialog.showModal();
}

const accountOnboarding = '/api/platform-accounts/add';
const youtubeOnboarding = '/api/youtube/connect/new';
const youtubeConfirmation = '/api/youtube/connect/confirm';

actions.confirmAccountRemoval = id => {
  const row = account(id);
  if (!row) throw new Error('这个账号已经不存在。');
  accountWizard('删除账号', `
    <p>确定从 ORIN 删除「${h(row.name)}」？</p>
    <p class="sub">已录入的视频、排期和收益记录会保留，并解除与此账号的关联。</p>
    <div class="row form-actions">${button('取消', 'close')}
      <button type="submit" class="delete-record">确认删除</button></div>`, async () => {
    if (await removeRecord('accounts', row.id, true)) $('editor').close();
  });
  $('editor').querySelector('[data-action="close"]').focus();
};

function accountFollowers(row) {
  if (row.officialMetrics?.source === 'youtube-official' && row.officialMetrics.followers != null)
    return { followers: row.officialMetrics.followers, source: 'YouTube 官方' };
  const connection = data.settings.platformSync?.[row.id];
  const latest = connection?.latest;
  const profile = connection?.profile;
  const official = ['youtube-official','tiktok-official'].includes(latest?.source);
  const platformFollowers = official && latest.collectedAt >= (profile?.sampledAt || '')
    ? latest.followers : profile?.followers;
  const lastDaily = newest(data.dailyStats.filter(item => item.account_id === row.id && item.followers_total != null))[0];
  const followers = platformFollowers ?? lastDaily?.followers_total ?? row.followers;
  return { followers, source: platformFollowers != null ? row.platform :
    lastDaily ? '运营记录' : row.followers != null ? '历史录入' : '' };
}

const followersLabel = (row, format = compact) => {
  const { followers } = accountFollowers(row);
  return followers == null ? '待同步' : format(followers);
};

actions.addAccount = () => accountWizard('连接平台账号', `
  <p class="sub">选择平台。官方授权会读取所选账号的真实资料；尚未接通授权的平台可以先保存主页。</p>
  <div class="channel-picker">
    <button type="button" data-action="newYoutubeAccount" class="channel-picker-card">
      ${platformBadge('YouTube', true)}<strong>YouTube</strong><small>频道 · Google 官方授权</small></button>
    <button type="button" data-action="newTikTokAccount" class="channel-picker-card">
      ${platformBadge('TikTok', true)}<strong>TikTok</strong><small>账号 · TikTok 官方授权</small></button>
    <button type="button" data-action="accountFromLink" class="channel-picker-card">
      ${platformBadge('Instagram', true)}<strong>Instagram</strong><small>当前支持保存主页</small></button>
    <button type="button" data-action="accountFromLink" class="channel-picker-card">
      ${platformBadge('Facebook', true)}<strong>Facebook</strong><small>当前支持保存主页</small></button>
  </div>
  <div class="row form-actions">${button('粘贴主页链接', 'accountFromLink')}${button('手动新增', 'manualAccount', '', 'text-button')}${button('取消', 'close')}</div>`, () => {});
actions.manualAccount = () => {
  openEditor('accounts', null, { platform: 'YouTube' });
  const input = $('editor').querySelector('[name="platform"]');
  input.setAttribute('list', 'account-platforms');
  input.insertAdjacentHTML('afterend', '<datalist id="account-platforms"><option>YouTube</option><option>TikTok</option><option>Instagram</option><option>Facebook</option></datalist>');
};
actions.newYoutubeAccount = async () => {
  const info = teamUser ? await accountRequest(youtubeOnboarding) : { browserAvailable: false, reason: '请先登录 ORIN，再连接自己的 YouTube 频道。' };
  if (info.browserAvailable) {
    const destination = new URL((await accountRequest(youtubeOnboarding, {})).url);
    if (destination.origin !== 'https://accounts.google.com') throw new Error('Google 授权地址无效');
    location.assign(destination.href);
    return;
  }
  accountWizard('连接 YouTube', `<p class="sub">${h(info.reason)}</p>
    <div class="row form-actions">${button('返回', 'addAccount')}${button('粘贴主页链接', 'accountFromLink', '', 'primary')}</div>`, () => {});
};
actions.newTikTokAccount = async () => {
  const endpoint = '/api/tiktok/connect/new';
  const info = await accountRequest(endpoint);
  if (!info.browserAvailable) {
    accountWizard('连接 TikTok', `<p class="sub">${h(info.reason)}</p>
      <div class="row form-actions">${button('返回', 'addAccount')}${button('粘贴主页链接', 'accountFromLink', '', 'primary')}</div>`, () => {});
    return;
  }
  const destination = new URL((await accountRequest(endpoint, {})).url);
  if (destination.origin !== 'https://www.tiktok.com') throw new Error('TikTok 授权地址无效');
  location.assign(destination.href);
};
actions.connectTikTok = async id => {
  const record = account(id);
  if (!isTikTokAccount(record)) throw new Error('请选择 TikTok 账号');
  const destination = new URL((await accountRequest('/api/tiktok/connect/' + id, {})).url);
  if (destination.origin !== 'https://www.tiktok.com') throw new Error('TikTok 授权地址无效');
  location.assign(destination.href);
};
actions.manageTikTok = async id => {
  const record = account(id);
  if (!isTikTokAccount(record)) throw new Error('请选择 TikTok 账号');
  const response = await fetch('/api/tiktok/connect/' + id);
  if (!response.ok) throw new Error(await response.text());
  const auth = await response.json();
  const sync = data.settings.platformSync?.[id];
  detailDialog('管理 TikTok · ' + record.name,
    `<p class="sub">${h(auth.connected ? '已通过 TikTok 官方授权连接。' : auth.browserAvailable ?
      '尚未授权。连接后可自动读取账号和公开视频数据。' : auth.reason)}</p>` +
    `<p class="sub">${h(sync?.method === 'tiktok-official' ? platformSyncStatus(sync) + ' · 最近采集 ' + platformSyncTime(sync) :
      '当前仅保存主页，尚无官方数据回传。')}</p>` +
    '<p class="sub">当前连接仅用于数据读取；自动发布需要另行取得 TikTok 发布权限和应用审核。</p>',
    (auth.browserAvailable ? button(auth.connected ? '重新授权' : '前往 TikTok 授权', 'connectTikTok', id, 'primary') : '') +
    (auth.connected ? button('立即同步', 'refreshTikTok', id) + button('解除授权', 'disconnectTikTok', id) : ''));
};
actions.refreshTikTok = async id => { await platformSyncRequest(id, { action: 'sync' }); await actions.manageTikTok(id); };
actions.disconnectTikTok = async id => {
  const record = account(id);
  if (!isTikTokAccount(record) || !confirm(`解除「${record.name}」的 TikTok 授权？本机令牌将删除。`)) return;
  const response = await fetch('/api/tiktok/connect/' + id, { method: 'DELETE' });
  if (!response.ok) throw new Error(await response.text());
  const result = await response.json();
  await reloadAccountData();
  status(result.platformRevoked ? 'TikTok 官方授权已撤销，本机令牌已删除。' :
    '本机 TikTok 令牌已删除，平台侧撤销未确认；请在 TikTok 账号设置中检查已连接应用。');
};
async function reloadAccountData() {
  const snapshot = await fetch('/api/data');
  if (!snapshot.ok) throw new Error(await snapshot.text());
  data = normalize(await snapshot.json());
  etag = snapshot.headers.get('ETag');
  render();
}
function trackAccountOnboarding(id) {
  let remaining = 10;
  const timer = setInterval(async () => {
    if (--remaining === 0) clearInterval(timer);
    if (saving || document.hidden) return;
    const before = etag;
    try {
      const response = await fetch('/api/data');
      if (!response.ok) return clearInterval(timer);
      const snapshot = normalize(await response.json());
      if (saving || before !== etag || snapshot.settings.platformSync?.[id]?.status === 'pending') return;
      clearInterval(timer);
      data = snapshot;
      etag = response.headers.get('ETag');
      if (route === 'accounts' || route === 'dashboard') render();
    } catch { /* The next poll can retry. */ }
  }, 4000);
}
actions.accountFromLink = () => accountWizard('粘贴主页链接', `
  <div class="account-add-field"><label>账号主页<input name="url" type="text" inputmode="url" autocomplete="url" required maxlength="500" placeholder="例如 youtube.com/@频道名"></label></div>
  <p class="sub">支持 YouTube、TikTok、Instagram 和 Facebook 的账号主页。</p>
  <div class="row form-actions">${button('返回', 'addAccount')}<button class="primary">识别主页</button></div>`, async form => {
  const profile = await accountRequest(accountOnboarding, { action: 'preview', url: form.elements.url.value });
  accountWizard('确认新增账号', `
    <p>${platformBadge(profile.platform)} <a href="${h(profile.url)}" target="_blank" rel="noopener noreferrer">查看主页 ↗</a></p>
    <div class="account-add-field">${fieldMarkup(required('name', '账号名称'), profile.name)}</div>
    <p class="sub">${h(profile.warning || (profile.method === 'youtube-public' ?
      '将同步公开订阅中的近期视频。粉丝数需连接 YouTube。' :
      profile.platform === 'TikTok' ? '将先保存主页。之后可通过「管理 TikTok」完成官方授权并同步数据。' :
      '将保存主页链接。运营数据可导入，自动采集暂未接通。'))}</p>
    <div class="row form-actions">${button('返回', 'accountFromLink')}<button class="primary">保存账号</button></div>`, async edit => {
    const { id } = await accountRequest(accountOnboarding, { action: 'add', url: profile.url, name: edit.elements.name.value });
    $('editor').close();
    await reloadAccountData();
    if (profile.method === 'youtube-public') trackAccountOnboarding(id);
    status('账号已新增。');
  });
});

async function confirmNewYoutube(key) {
  const profile = await accountRequest(youtubeConfirmation, { action: 'preview', key });
  accountWizard('确认 YouTube 频道', `
    <div class="channel-confirm"><p class="channel-steps">1 选择平台 <span>›</span> 2 Google 授权 <span>›</span> <strong>3 确认频道</strong></p>
      <p class="sub">请核对 Google 返回的频道。确认后，ORIN 才会把授权绑定到你自己的工作区。</p>
      <div class="channel-confirm-card">${profile.avatar ? `<img src="${h(profile.avatar)}" alt="" referrerpolicy="no-referrer">` : platformBadge('YouTube', true)}
        <span><strong>${h(profile.name)}</strong><small>YouTube 频道 · ${h(profile.id)}</small></span><span class="channel-confirm-check" aria-label="已选择">✓</span></div>
      <p class="sub">官方订阅数：${profile.followers == null ? '平台未提供' : exactNumber(profile.followers)}</p></div>
    <div class="row form-actions">${button('取消','cancelNewYoutube',key)}<button class="primary">确认连接</button></div>`, async () => {
    const { id } = await accountRequest(youtubeConfirmation, { action: 'save', key });
    await reloadAccountData();
    trackAccountOnboarding(id);
    channelGoalSetup(id);
  });
}
function channelConnectionDone(id) {
  const row = account(id);
  accountWizard('连接完成', `<div class="channel-connected"><div class="channel-connected-icon">✓</div>
    ${row ? channelAvatar(row) : platformBadge('YouTube', true)}
    <h3>${h(row?.name || 'YouTube 频道')} 已连接</h3>
    <p>频道资料已保存，官方数据将在后台同步。你可以查看这个频道的排期和授权状态。</p></div>
    <div class="row form-actions">${button('查看频道资料', 'connectedChannelDetail', id)}<button class="primary">查看频道排期</button></div>`, async () => {
      $('editor').close(); calendarAccount = String(id); navigate('calendar');
    });
}
actions.connectedChannelDetail = id => { $('editor').close(); navigate('accounts'); actions.accountDetail(id); };
function channelGoalSetup(id) {
  const current = Number(data.settings?.channelPostingGoals?.[id]) || 3;
  accountWizard('设置发布目标', `<div class="channel-goal"><p class="channel-steps">频道已连接 <span>›</span> <strong>设置每周目标</strong></p>
    <p class="sub">选择你希望每周为这个频道安排的视频数量。目标只用于规划，不会自动发布视频。</p>
    <label class="channel-goal-choice"><input type="radio" name="goal" value="1" ${current === 1 ? 'checked' : ''}>每周 1 条 · 稳定更新</label>
    <label class="channel-goal-choice"><input type="radio" name="goal" value="3" ${current === 3 ? 'checked' : ''}>每周 3 条 · 建立节奏</label>
    <label class="channel-goal-choice"><input type="radio" name="goal" value="5" ${current === 5 ? 'checked' : ''}>每周 5 条 · 高频更新</label>
    <label class="channel-goal-choice"><input type="radio" name="goal" value="custom" ${![1,3,5].includes(current) ? 'checked' : ''}>自定义 <input type="number" name="customGoal" min="1" max="21" value="${current}" aria-label="自定义每周条数"></label></div>
    <div class="row form-actions">${button('稍后设置', 'skipChannelGoal', id)}<button class="primary">保存目标</button></div>`, async form => {
      const selected = form.elements.goal.value;
      const goal = selected === 'custom' ? Number(form.elements.customGoal.value) : Number(selected);
      if (!Number.isInteger(goal) || goal < 1 || goal > 21) throw new Error('每周目标须为 1–21 条');
      await persist(next => { (next.settings.channelPostingGoals ||= {})[id] = goal; });
      channelConnectionDone(id);
    });
}
actions.skipChannelGoal = id => channelConnectionDone(Number(id));
actions.channelGoalSetup = id => channelGoalSetup(Number(id));
actions.cancelNewYoutube = async key => {
  await accountRequest(youtubeConfirmation, { action: 'cancel', key });
  $('editor').close();
};

actions.connectYoutube = async id => {
  const record = account(id);
  if (!isYouTubeAccount(record)) throw new Error('请选择这条工作区的 YouTube 账号');
  const endpoint = '/api/youtube/connect/' + record.id;
  const info = await fetch(endpoint);
  if (!info.ok) throw new Error(await info.text());
  const result = await info.json();
  const channel = result.channelId || data.settings.platformSync?.[id]?.channelId || '';
  const summary = result.connected
    ? '已保存上传授权 · ' + [result.channelName, result.channelId].filter(Boolean).join(' · ')
    : '等待连接目标频道';
  const dialog = $('editor');
  if (!result.browserAvailable) {
    detailDialog('连接 YouTube · ' + record.name, '<p>' + h(summary) + '</p><p class="sub">' + h(result.reason) + '</p>');
    return;
  }
  dialog.innerHTML = '<form><h2>连接 YouTube · ' + h(record.name) + '</h2><p class="sub">' + h(summary) + '</p>' +
    '<label>频道 ID（可选）<input name="channel" maxlength="24" value="' + h(channel) + '"' + (channel ? ' readonly' : '') +
    ' placeholder="UC…"></label><p class="sub">在 Google 页面选择这个运营账号对应的频道。每条 ORIN 运营账号可绑定一个频道。</p>' +
    '<p class="form-error" role="alert" hidden></p><div class="row form-actions">' + button('关闭', 'close') +
    '<button type="submit" class="primary">前往 Google 授权</button></div></form>';
  const form = dialog.querySelector('form');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    const feedback = form.querySelector('.form-error');
    submit.disabled = true;
    feedback.hidden = true;
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedChannel: form.elements.channel.value }) });
      if (!response.ok) throw new Error(await response.text());
      const locationUrl = new URL((await response.json()).url);
      if (locationUrl.origin !== 'https://accounts.google.com') throw new Error('Google 授权地址无效');
      location.assign(locationUrl.href);
    } catch (problem) {
      feedback.textContent = problem.message;
      feedback.hidden = false;
      submit.disabled = false;
    }
  });
  if (!dialog.open) dialog.showModal();
};
actions.manageYoutube = async id => {
  const record = account(id);
  if (!isYouTubeAccount(record)) throw new Error('请选择这条工作区的 YouTube 账号');
  const response = await fetch('/api/youtube/connect/' + record.id);
  if (!response.ok) throw new Error(await response.text());
  const authorization = await response.json();
  const sync = data.settings.platformSync?.[record.id];
  detailDialog('管理 YouTube · ' + record.name,
    '<div class="account-connect-panel"><section><h3>账号授权</h3><p class="sub">' + h(authorization.connected
      ? '已授权' + (authorization.channelName ? ' · ' + authorization.channelName : '') + '。可在审核后上传视频，也可读取频道基础数据。'
      : authorization.browserAvailable ? '尚未授权。连接后可在审核后上传视频，也可读取频道基础数据。' : '当前无法授权：' + authorization.reason) +
    '</p><div class="row form-actions">' + button(authorization.connected ? '查看上传授权' : '授权读取与上传', 'connectYoutube', record.id) + '</div></section>' +
    '<section><h3>数据同步</h3><p class="sub">' + h(sync
      ? platformSyncStatus(sync) + ' · ' + (platformSyncMethods[sync.method] || '未设置来源')
      : '尚未设置数据来源。可选择公开订阅、官方只读读取或仅保存主页。') +
    '</p><div class="row form-actions">' + button('设置数据同步', 'platformSync', record.id) + '</div></section>' +
    '<section><h3>Analytics 深度数据</h3><p class="sub">' + h(authorization.analyticsConnected
      ? (sync?.analyticsSync?.status === 'synced' ? '已授权 · 最近同步 ' + sync.analyticsSync.lastSuccessAt : '已授权 · ' + (sync?.analyticsSync?.error || '等待同步'))
      : '未授权。仅申请 yt-analytics.readonly，不申请收益权限。') + '</p><div class="row form-actions">' +
    button(authorization.analyticsConnected ? '重新授权 Analytics' : '授权 Analytics', 'connectAnalytics', record.id) +
    (authorization.analyticsConnected ? button('刷新深度数据', 'refreshAnalytics', record.id) + button('补拉近一年', 'backfillAnalytics', record.id) : '') +
    '</div></section><section><h3>Reach 缩略图数据</h3><p class="sub">' + h(sync?.reachSync?.status === 'synced' || sync?.reachSync?.status === 'up-to-date'
      ? '官方报表最近处理：' + (sync.reachSync.lastSuccessAt || sync.reachSync.attemptedAt) +
        ' · 已发现 ' + (sync.reachSync.availableReportCount ?? sync.reachSync.result?.reports ?? 0) + ' 份报表' +
        (record.reach ? ' · 数据日期 ' + record.reach.startDate + '—' + record.reach.endDate : '')
      : sync?.reachSync?.error || '等待官方报表。Reporting API 首次创建任务后需等待平台生成文件。') +
    '</p><div class="row form-actions">' + (authorization.analyticsConnected ? button('刷新 Reach 报表', 'refreshReach', record.id) +
      button('补拉可用报表', 'backfillReach', record.id) : '') + '</div></section></div>');
};
actions.connectAnalytics = async id => {
  const record = account(id);
  if (!isYouTubeAccount(record)) throw new Error('请选择 YouTube 账号');
  const response = await fetch('/api/youtube/analytics/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!response.ok) throw new Error(await response.text());
  const locationUrl = new URL((await response.json()).url);
  if (locationUrl.origin !== 'https://accounts.google.com') throw new Error('Google 授权地址无效');
  location.assign(locationUrl.href);
};
actions.refreshAnalytics = async id => { await platformSyncRequest(id, { action: 'analytics-sync' }); await reloadAccountData(); actions.accountDetail(id); };
actions.backfillAnalytics = async id => { await platformSyncRequest(id, { action: 'analytics-backfill' }); await reloadAccountData(); actions.accountDetail(id); };
actions.refreshReach = async id => { await platformSyncRequest(id, { action: 'reach-sync' }); await reloadAccountData(); actions.accountDetail(id); };
actions.backfillReach = async id => { await platformSyncRequest(id, { action: 'reach-backfill' }); await reloadAccountData(); actions.accountDetail(id); };
function platformSyncStatus(row) {
  if (row.status === 'link-only') return '已保存主页';
  if (row.status === 'authorization-required') return '授权已失效，需重新连接';
  if (row.status === 'failed') return '最近同步失败';
  if (!row.latest) return '等待首次成功同步';
  return row.method === 'public-embed' ? '公开视频可嵌入' : '已读取平台数据';
}
actions.disconnectYoutube = async id => {
  const record = account(id);
  if (!isYouTubeAccount(record)) throw new Error('请选择这条工作区的 YouTube 账号');
  if (!confirm(`确定取消「${record.name}」的 YouTube 上传授权？\n将撤销 Google 侧授权并删除本机凭据，之后需重新连接才能上传。`)) return;
  const response = await fetch('/api/youtube/connect/' + record.id, { method: 'DELETE' });
  if (!response.ok) throw new Error(await response.text());
  const result = await response.json();
  status(result.revoked
    ? `已取消「${record.name}」的 YouTube 授权：Google 侧已撤销，本机凭据已删除。`
    : `已删除「${record.name}」的本机凭据。Google 侧撤销未确认，可稍后在 Google 账号「安全 → 第三方访问权限」中手动移除。`);
  if (typeof refreshVideoPage === 'function') await refreshVideoPage(); else render();
};
function platformSyncTime(row) {
  return row.latest ? new Date(row.latest.collectedAt).toLocaleString('zh-CN', {timeZone:'Asia/Shanghai'}) : '—';
}
function platformSyncDetails(id) {
  const row = data.settings.platformSync?.[id];
  if (!row) return '';
  const sample = row.latest;
  const value = number => number == null ? '—' : exactNumber(number);
  const videos = sample?.videos || [];
  const history = row.history || [];
  const previousViews = history.at(-2)?.videoViews || {};
  const tiktok = row.method === 'tiktok-official';
  const details = '<p class="sub">' + h([platformSyncStatus(row), platformSyncMethods[row.method], row.automatic ? '定时同步已开启' : '手动同步', '最近成功采集 ' + platformSyncTime(row)].join(' · ')) + '</p>' +
    (row.error ? '<p class="form-error">' + h(row.error) + '</p>' : '') +
    (sample?.availability ? '<p class="sub">此次只验证了公开视频可嵌入，平台未返回运营指标。</p>' : '') +
    (sample && !sample.availability ? statsStrip([['粉丝',value(sample.followers)],['公开视频总数',value(sample.videoCount)],
      ...(tiktok ? [] : [['频道累计播放',value(sample.channelViews)]])]) : '') +
    (videos.length ? table(['近期视频','发布时间','播放','播放较前次','点赞','评论',...(tiktok ? ['分享'] : [])], videos.map(v => [
      '<a href="' + h(safeUrl(v.url)) + '" target="_blank" rel="noopener noreferrer">' + h(v.title) + '</a>',
      h(v.publishedAt?.slice(0,10) || '—'),value(v.views),
      value(v.views != null && previousViews[v.id] != null ? v.views - previousViews[v.id] : null),value(v.likes),value(v.comments),
      ...(tiktok ? [value(v.shares)] : [])])) : '') +
    (history.length && ['youtube-official','tiktok-official'].includes(row.method) ? '<h3>每日快照</h3>' + table(
      ['日期（上海）','粉丝','较上次变化','公开视频总数',...(tiktok ? [] : ['频道累计播放'])],history.map((r,i) =>
      [h(r.date),value(r.followers),value(r.followers != null && history[i-1]?.followers != null ? r.followers-history[i-1].followers : null),
       value(r.videoCount),...(tiktok ? [] : [value(r.channelViews)])]).reverse()) : '');
  return panel('平台同步', details, '', button('管理连接',tiktok ? 'manageTikTok' : 'platformSync',id));
}
async function platformSyncRequest(id, command) {
  if (saving) throw new Error('正在保存，请稍后再试。');
  saving = true;
  try {
    const response = await fetch('/api/platform-accounts/' + id, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(command)
    });
    if (!response.ok) throw new Error(await response.text());
    await reloadAccountData();
  } finally { saving = false; }
}
actions.platformSync = id => {
  const record = account(id);
  if (!record) throw new Error('该账号不存在');
  const youtube = isYouTubeAccount(record);
  const existing = data.settings.platformSync?.[id];
  const options = youtube ? ['youtube-public','youtube-official','link'] : ['public-embed','link'];
  const dialog = $('editor');
  dialog.innerHTML = '<form><h2>' + (youtube ? '数据同步' : '主页与公开内容') + ' · ' + h(record.name) + '</h2><div class="form-grid">' +
    '<label>账号主页<input type="url" required name="url" value="' + h(existing?.url || '') + '" placeholder="' +
    (youtube ? 'https://www.youtube.com/channel/UC…' : 'https://…') + '"></label>' +
    '<label>接入方式<select name="method">' + options.map(key => '<option value="' + key + '"' +
    (key === (existing?.method || options[0]) ? ' selected' : '') + '>' + platformSyncMethods[key] + '</option>').join('') + '</select></label>' +
    (youtube ? '' : '<label data-public-video>公开视频<input type="url" name="videoUrl" value="' + h(existing?.videoUrl || '') + '"></label>') +
    '<label class="row"><input type="checkbox" name="automatic"' + (existing?.automatic ? ' checked' : '') +
    '>启用定时同步</label></div><p class="sub" data-platform-hint></p><p class="form-error" role="alert" hidden></p><div class="row form-actions">' +
    (existing?.method && existing.method !== 'link' ? '<button type="button" data-platform-action="sync">立即刷新</button>' : '') +
    (existing ? '<button type="button" data-platform-action="disconnect">解除关联</button>' : '') +
    button('导入数据','platformImport',id) + button('关闭','close') + '<button class="primary">保存关联</button></div></form>';
  const form = dialog.querySelector('form');
  function showRequirements() {
    const method = form.elements.method.value;
    const video = form.querySelector('[data-public-video]');
    if (video) {
      video.hidden = method !== 'public-embed';
      form.elements.videoUrl.required = !video.hidden;
      form.elements.videoUrl.disabled = video.hidden;
    }
    form.elements.automatic.disabled = method === 'link';
    form.querySelector('[data-platform-hint]').textContent = {
      'youtube-public': '建议先用公开订阅。需要 /channel/UC… 链接，约每 6 小时同步近期公开视频。',
      'youtube-official': '需要工作台成员的频道只读 OAuth 凭据。授权完成后可每小时读取基础数据。',
      'public-embed': '每天可检查一次指定视频是否可嵌入。运营指标可从后台导出并导入，浏览器会话同步待接入。',
      link: '保存账号主页，并继续手动补录或导入运营数据。'
    }[method];
  }
  form.elements.method.addEventListener('change',showRequirements);
  showRequirements();
  const error = form.querySelector('.form-error');
  async function run(command) {
    const controls = [...form.querySelectorAll('button')];
    controls.forEach(control => { control.disabled = true; });
    error.hidden = true;
    try {
      await platformSyncRequest(id,command);
      if (command.action === 'sync') {
        if (dialog.open) dialog.close();
        status('频道数据已刷新。');
      } else actions.accountDetail(id);
    }
    catch (problem) { error.textContent = problem.message; error.hidden = false; }
    finally { controls.forEach(control => { control.disabled = false; }); }
  }
  form.addEventListener('submit',event => {
    event.preventDefault();
    const values = new FormData(form);
    run({action:'configure',url:values.get('url'),method:values.get('method'),
      videoUrl:values.get('videoUrl'),automatic:values.has('automatic')});
  });
  form.querySelectorAll('[data-platform-action]').forEach(control =>
    control.addEventListener('click',() => run({action:control.dataset.platformAction})));
  if (!dialog.open) dialog.showModal();
};

actions.accountDetail = id => {
  const row = account(id);
  if (!row) throw new Error('这个账号已经不存在。');
  const officialTikTok = data.settings.platformSync?.[id]?.method === 'tiktok-official' ?
    data.settings.platformSync[id].latest : null;
  const videos = data.videos.filter(video => video.account_id === row.id);
  const external = (data.externalVideos || []).filter(video => video.account_id === row.id);
  const schedule = newest(data.tasks.filter(task => task.account_id === row.id && task.status !== 'done')).reverse();
  detailDialog(row.name, `<div class="record-meta">${platformBadge(row.platform)}${regionBadge(row.region)}${badge(tierNames[row.tier])}</div>
    ${statsStrip([['粉丝数', followersLabel(row, exactNumber)], ['频道累计播放', row.officialMetrics?.channelViews == null ? '—' : exactNumber(row.officialMetrics.channelViews)],
      ['频道视频数', officialTikTok?.videoCount ?? row.officialMetrics?.videoCount ?? '—'], ['已记录视频播放', exactNumber(sum(videos, 'plays'))]])}
    ${row.analytics ? panel('Analytics 观看表现', statsStrip([['统计周期', h(row.analytics.startDate + ' — ' + row.analytics.endDate)],
      ['观看时长', row.analytics.watchMinutes == null ? '—' : exactNumber(row.analytics.watchMinutes) + ' 分钟'],
      ['平均观看时长', row.analytics.averageViewDurationSec == null ? '—' : Number(row.analytics.averageViewDurationSec).toFixed(1) + ' 秒'],
      ['平均观看百分比', percent(row.analytics.averageViewPercentage, 1)]]), 'YouTube Analytics 官方报告 · ' + h(row.analytics.collectedAt)) :
      isYouTubeAccount(row) ? '<p class="sub">Analytics 未授权或暂无报告数据。</p>' : ''}
    ${row.reach ? panel('Reach 缩略图表现', statsStrip([['报表日期', h(row.reach.startDate + ' — ' + row.reach.endDate)],
      ['展示次数', exactNumber(row.reach.impressions)], ['展示点击率', row.reach.ctrFraction == null ? '—' : percent(row.reach.ctrFraction * 100, 2)]]),
      h(row.reach.source + ' · ' + row.reach.ctrMethod + ' · ' + row.reach.collectedAt)) :
      isYouTubeAccount(row) ? '<p class="sub">Reach 官方报表尚无可用数据；请在「管理 YouTube」查看同步状态。</p>' : ''}
    ${row.note ? '<p class="sub">' + h(row.note) + '</p>' : ''}${row.monetization ? '<p class="sub">变现路径：' + h(row.monetization) + '</p>' : ''}
    ${panel('待完成排期', list(schedule.slice(0, 4).map(task => editButton(shortDate(task.date) + ' · ' + task.title, 'tasks', task.id, 'text-button'))))}
    ${panel('最近回填', list(newest(videos).slice(0, 4).map(video => button(shortDate(video.date) + ' · ' + video.title, 'videoDetail', video.id, 'text-button'))))}
    ${external.length ? panel('未匹配的频道视频', table(['视频', '平台 ID', '官方播放'], external.slice(0, 20).map(video =>
      [h(video.title), h(video.platformVideoId), video.officialMetrics?.views == null ? '—' : exactNumber(video.officialMetrics.views)])),
      '独立记录，未关联任何 ORIN 视频。') : ''}
    ${platformSyncDetails(row.id)}`,
    button('删除账号', 'confirmAccountRemoval', row.id, 'record-delete') + button('查看账号复盘', 'accountReview', row.id) +
    (isYouTubeAccount(row) ? button('管理 Analytics 授权', 'manageYoutube', row.id) : '') +
    (isTikTokAccount(row) ? button('管理 TikTok', 'manageTikTok', row.id) : '') +
    editButton('编辑账号', 'accounts', row.id, 'primary'));
};

actions.accountReview = id => {
  if (scope !== 'all' && account(id)?.region !== scope) scope = 'all';
  reviewAccount = String(id);
  reviewTab = 'videos';
  $('editor').close();
  navigate('dashboard');
  $('dashboard-review')?.scrollIntoView({ block: 'start' });
};

actions.videoDetail = id => {
  const row = data.videos.find(video => video.id === Number(id));
  if (!row) throw new Error('这条视频已经不存在。');
  const videoId = /^[\w-]{11}$/.test(row.youtubeVideoId || '') ? row.youtubeVideoId : '';
  const publication = videoId && data.reviewQueue.find(item => item.account_id === row.account_id &&
    (item.platformVideoId === videoId || item.youtube?.id === videoId));
  detailDialog(row.title,
    `<div class="sub row">${accountCell(row.account_id)}<span>${h(row.date)}${row.duration_sec == null ? '' : ' · ' + h(row.duration_sec) + ' 秒'}</span></div>
    ${videoId ? '<div class="video-screen video-screen-wide video-youtube-player"><iframe title="' + h(row.title) + '" src="https://www.youtube-nocookie.com/embed/' + videoId + '" referrerpolicy="origin" loading="lazy" allowfullscreen></iframe></div><p><a href="https://www.youtube.com/watch?v=' + videoId + '" target="_blank" rel="noopener noreferrer">在 YouTube 播放 / 跳转</a> · 视频 ID ' + h(videoId) + '</p>' : ''}
    ${publication?.description ? '<p class="sub">简介：' + h(publication.description) + '</p>' : ''}
    ${publication?.tags?.length ? '<p class="sub">标签：' + h(publication.tags.join(' · ')) + '</p>' : ''}
    ${statsStrip([['播放', exactNumber(metricValue(row, 'plays'))], ...interactionKeys.map((key, i) => [interactionNames[i], exactNumber(metricValue(row, key))]), ['涨粉', exactNumber(row.new_followers)],
      ['2 秒留存', percent(row.retention_2s, 2)], ['5 秒留存', percent(row.retention_5s, 2)], ['完播率', percent(row.completion_rate, 2)], ['平均观看', row.avg_watch_sec == null ? '—' : Number(row.avg_watch_sec).toFixed(2) + ' 秒'], ['封面点击率', percent(row.ctr, 2)]])}
    ${row.analytics ? panel('Analytics 深度数据', statsStrip([['观看时长', row.analytics.watchMinutes == null ? '—' : exactNumber(row.analytics.watchMinutes) + ' 分钟'],
      ['平均观看时长', row.analytics.averageViewDurationSec == null ? '—' : Number(row.analytics.averageViewDurationSec).toFixed(1) + ' 秒'],
      ['平均观看百分比', percent(row.analytics.averageViewPercentage, 1)]]),
      h(row.analytics.startDate + ' — ' + row.analytics.endDate + ' · ' + row.analytics.source + ' · ' + row.analytics.collectedAt)) :
      account(row.account_id)?.platform === 'YouTube' ? '<p class="sub">Analytics 未授权或该视频暂无报告数据。</p>' : ''}
    ${row.reach ? panel('官方缩略图展示', statsStrip([['报表日期', h(row.reach.startDate + ' — ' + row.reach.endDate)],
      ['展示次数', exactNumber(row.reach.impressions)], ['展示点击率', row.reach.ctrFraction == null ? '—' : percent(row.reach.ctrFraction * 100, 2)]]),
      h(row.reach.source + ' · ' + row.reach.ctrMethod + ' · ' + row.reach.collectedAt)) :
      account(row.account_id)?.platform === 'YouTube' ? '<p class="sub">官方 Reach 报表尚无该视频的展示和点击率数据。</p>' : ''}
    ${row.retentionAnalytics?.points?.length ? panel('观众留存', '<ol>' + row.retentionAnalytics.points.filter((_, i) => i % 10 === 0).map(point =>
      '<li>视频进度 ' + Math.round(point.elapsedRatio * 100) + '% · 观看比例 ' + percent(point.audienceWatchRatio == null ? null : point.audienceWatchRatio * 100, 1) + '</li>').join('') + '</ol>',
      '按视频进度采样，观看比例可能超过 100%；不自动推断流失原因。') : ''}
    ${row.analyticsDaily?.days?.length ? panel('每日观看与互动趋势', '<div class="table-wrap"><table><thead><tr><th>日期</th><th>播放</th><th>点赞</th><th>评论</th><th>观看分钟</th></tr></thead><tbody>' + row.analyticsDaily.days.map(day => '<tr><td>' + h(day.date) + '</td><td>' + exactNumber(day.views) + '</td><td>' + exactNumber(day.likes) + '</td><td>' + exactNumber(day.comments) + '</td><td>' + exactNumber(day.watchMinutes) + '</td></tr>').join('') + '</tbody></table></div>', 'YouTube Analytics 官方日维度报告') : ''}
    ${row.officialMetrics ? '<p class="sub">YouTube 官方同步 · 视频 ID ' + h(row.officialMetrics.platformVideoId) + ' · 采集于 ' + h(row.officialMetrics.collectedAt) + '；原补录值保留在编辑记录中。</p>' : ''}
    ${row.note ? '<p class="sub">' + h(row.note) + '</p>' : ''}`,
    editButton('编辑视频数据', 'videos', row.id, 'primary'));
};

renderers.today = () => {
  const today = currentDate();
  const tasks = todayTasks().sort((a, b) => a.date.localeCompare(b.date));
  const allToday = data.tasks.filter(row => inScope(row) && row.date === today);
  const upcoming = newest(data.tasks.filter(row => inScope(row) && row.date > today && row.status !== 'done')).reverse();
  const taskLine = task => `<article class="task-entry">
    <button class="task-state" type="button" data-tone="${statusTone(task.status)}" data-action="taskCycle" data-value="${task.id}" aria-label="${h('切换状态：' + task.title + '（当前' + taskStatuses[task.status] + '）')}">${{ todo: '□', in_progress: '◐', done: '✓' }[task.status] || '□'} ${h(taskStatuses[task.status] || '待办')}</button>
    <div><b class="task-title">${h(task.title)}</b><div class="row task-meta">${task.date < today ? '<span class="tag state-tag" data-tone="red">逾期</span>' : ''}${badge(taskKinds[task.kind] || task.kind)}<time>${h(task.date)}</time>${accountCell(task.account_id)}</div>${task.note ? '<p class="muted task-note">' + h(task.note) + '</p>' : ''}</div>
    <div class="row task-actions">${editButton('编辑', 'tasks', task.id)}${removeButton('tasks', task)}</div></article>`;
  return heading('今天还有 ' + tasks.length + ' 件要处理', today, editNew('＋ 新增排期', 'tasks')) +
    panel('今日清单', list([...tasks.filter(row => row.date < today), ...allToday].map(taskLine))) +
    panel('后续计划', list(upcoming.map(taskLine)));
};

let accountFilter = 'all';
let recentActivityAccount = '';
actions.recentActivityAccount = value => { recentActivityAccount = value; render(); };
const collapsedAccounts = new Set();
actions.accountFilter = value => { accountFilter = value; render(); };
actions.toggleAccountGroup = value => {
  if (collapsedAccounts.has(value)) collapsedAccounts.delete(value);
  else collapsedAccounts.add(value);
  render();
};
renderers.accounts = () => {
  const records = scopedAccounts();
  const groups = { all: '全部', ...regionNames };
  const visible = records.filter(row => accountFilter === 'all' || row.region === accountFilter);
  if (!visible.some(row => String(row.id) === recentActivityAccount)) recentActivityAccount = '';
  const activityAccounts = new Set(visible.filter(row => !recentActivityAccount || String(row.id) === recentActivityAccount).map(row => row.id));
  const activities = newest(data.videos.filter(row => activityAccounts.has(row.account_id))).slice(0, 6).map(row =>
    `<div class="row activity-row">${accountCell(row.account_id)}${button(row.title, 'videoDetail', row.id, 'text-button')}<span class="muted">${shortDate(row.date)} · 播放 ${exactNumber(metricValue(row, 'plays'))}</span></div>`);
  const grouped = Object.entries({ ...regionNames, other: '未分类' }).map(([key, label]) => {
    const rows = visible.filter(row => (regionNames[row.region] ? row.region : 'other') === key);
    if (!rows.length) return '';
    const collapsed = collapsedAccounts.has(key);
    const shell = `<button type="button" class="group-toggle" data-action="toggleAccountGroup" data-value="${key}" aria-expanded="${!collapsed}">${label}账号 · ${rows.length} ${collapsed ? '▸' : '▾'}</button>`;
    return `<section class="account-group" data-region="${key}">${shell}${collapsed ? '' : '<div class="card-grid account-grid">' + rows.map(row =>
      `<article class="account-card" aria-label="${h(row.name)}" style="${platformStyle(row.platform)}"><header class="account-card-head">${channelAvatar(row)}<div><h2>${h(row.name)}</h2><div class="row">${h(row.platform)}${badge(tierNames[row.tier])}</div></div></header>
      <dl class="account-numbers"><div><dt>粉丝数${accountFollowers(row).source ? '<small>' + h(accountFollowers(row).source) + '</small>' : ''}</dt><dd>${followersLabel(row)}</dd></div></dl>
      ${isYouTubeAccount(row) && data.settings?.platformSync?.[row.id]?.method === 'youtube-official' ? `<p class="channel-posting-goal">${data.settings?.channelPostingGoals?.[row.id] ? `每周发布目标 · ${data.settings.channelPostingGoals[row.id]} 条` : '尚未设置每周目标'} ${button('调整', 'channelGoalSetup', row.id, 'text-button')}</p>` : ''}
      ${row.monetization || row.note ? `<div class="account-note">${row.monetization ? '<p>' + h(row.monetization) + '</p>' : ''}${row.note ? '<p class="muted">' + h(row.note) + '</p>' : ''}</div>` : ''}
      <footer class="account-card-actions">${button('查看详情', 'accountDetail', row.id)}${isYouTubeAccount(row) ? button('管理 YouTube', 'manageYoutube', row.id) : isTikTokAccount(row) ? button('管理 TikTok', 'manageTikTok', row.id) : ['instagram','facebook'].includes(row.platform.toLowerCase()) ? button('关联主页', 'platformSync', row.id) : ''}${button('删除账号', 'confirmAccountRemoval', row.id, 'record-delete')}</footer></article>`).join('') + '</div>'}</section>`;
  }).join('');
  return heading(records.length + ' 个账号', '连接平台账号，查看同步状态和运营数据。', button('＋ 新增账号', 'addAccount', '', 'primary')) +
    `<div class="row filters">${Object.entries(groups).map(([key, name]) => chip(name, 'accountFilter', key, key === accountFilter)).join('')}</div>` +
    (grouped || empty('暂无账号')) +
    panel('最近动态', list(activities), '', select('账号', 'recentActivityAccount',
      accountChoices(visible), recentActivityAccount));
};

let calendarOffset = 0;
let calendarMode = 'week';
let calendarAccount = '';
let calendarTaskStatus = 'all';
actions.calendarOffset = value => { calendarOffset = value === 'reset' ? 0 : calendarOffset + Number(value); render(); };
actions.calendarMode = value => { calendarMode = value; calendarOffset = 0; render(); };
actions.calendarAccount = value => { calendarAccount = value; render(); };
actions.calendarTaskStatus = value => { calendarTaskStatus = value; render(); };
actions.dateTask = date => openEditor('tasks', 0, { date, account_id: calendarAccount ? Number(calendarAccount) : null });
function monday(date) {
  return dayShift(date, -((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7));
}
const calendarIcons = {
  date: 'M7 3v4M17 3v4M4 10h16M4 5h16v16H4z',
  total: 'M9 4V2h6v2M8 4H5v17h14V4h-3M8 4h8v4H8zM8 12h8m-8 4h5',
  pending: 'M12 2v3m0 14v3M2 12h3m14 0h3m-3 7-2-2M7 7 5 5m14 0-2 2M7 17l-2 2M12 9v4l2 1',
  done: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 0 3 3 5-6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l4 2',
  publish: 'M12 15V3m-4 4 4-4 4 4M4 13v7h16v-7',
  produce: 'M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h4',
  review: 'm15 5 4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20Z',
  other: 'M5 9h3v11H5zM11 5h3v15h-3zM17 2h3v18h-3z'
};

function calendarTask(row) {
  const platform = account(row.account_id)?.platform;
  const icon = row.status === 'done' ? lineIcon(calendarIcons.done)
    : platform ? platformIcon(platform) : lineIcon(calendarIcons[row.kind] || calendarIcons.other);
  const time = row.start_time && [row.start_time, row.end_time].filter(Boolean).join(' – ');
  const tone = { done: 'green', in_progress: 'blue', todo: 'amber' }[row.status] || 'neutral';
  return `<button type="button" class="calendar-event" data-action="edit" data-value="tasks:${row.id}" aria-label="${h('编辑排期：' + row.title)}">
    <span class="calendar-task-title">${icon}<strong>${h(row.title)}</strong></span>
    ${time ? `<span class="calendar-task-time">${lineIcon(calendarIcons.clock)}${h(time)}</span>` : ''}
    <span class="tag state-tag" data-tone="${tone}">${h(taskStatuses[row.status] || '未设置')}</span>
  </button>`;
}

renderers.calendar = () => {
  const today = currentDate();
  const week = calendarMode === 'week';
  const firstMonth = new Date(today.slice(0, 8) + '01T12:00:00Z');
  firstMonth.setUTCMonth(firstMonth.getUTCMonth() + calendarOffset);
  const month = firstMonth.toISOString().slice(0, 10);
  const start = week ? dayShift(monday(today), calendarOffset * 7) : monday(month);
  const first = week ? start : month;
  const totalDays = week ? 7 : Math.ceil((new Date(Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + 1, 0)).getUTCDate() + (new Date(month + 'T12:00:00Z').getUTCDay() + 6) % 7) / 7) * 7;
  const rows = data.tasks.filter(row => inScope(row) && (!calendarAccount || String(row.account_id) === calendarAccount));
  const weekEnd = week ? dayShift(first, 6) : '';
  const period = rows.filter(row => week ? row.date >= first && row.date <= weekEnd : row.date?.startsWith(month.slice(0, 7)));
  const open = period.filter(row => row.status !== 'done');
  const soon = dayShift(today, 3);
  const title = week ? shortDate(first) + ' – ' + shortDate(weekEnd) : first.slice(0, 4) + '年' + Number(first.slice(5, 7)) + '月';
  const unit = week ? '周' : '月';
  const stats = [
    [(calendarOffset === 0 ? '本' + unit : '') + '任务数', period.length, 'total', 'blue'],
    ['待完成', open.length, 'pending', 'blue'],
    ['已完成', period.length - open.length, 'done', 'green'],
    ['即将截止', open.filter(row => row.date >= today && row.date <= soon).length, 'clock', 'amber']
  ];
  const cells = Array.from({ length: totalDays }, (_, index) => {
    const date = dayShift(start, index);
    const day = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][index % 7];
    const dayRows = rows.filter(row => row.date === date);
    const done = dayRows.filter(row => row.status === 'done').length;
    const records = dayRows.filter(row => calendarTaskStatus === 'all' || row.status === calendarTaskStatus)
      .sort((a, b) => (a.start_time || '99:99').localeCompare(b.start_time || '99:99'));
    return `<section class="calendar-day${date === today ? ' current' : ''}${index % 7 >= 5 ? ' weekend' : ''}${!week && !date.startsWith(month.slice(0, 7)) ? ' outside-period' : ''}" aria-label="${h(shortDate(date) + ' ' + day)}">
      <div class="calendar-cell-head"><div><b>${shortDate(date)}</b><small>${day}</small></div>${date === today ? '<span class="calendar-today">今天</span>' : ''}</div>
      <p class="calendar-day-count">${calendarTaskStatus === 'all' ? `${dayRows.length} 个任务${done ? ` · ${done} 已完成` : ''}` : `${records.length} 个任务`}</p>
      <div class="calendar-day-tasks">${records.map(calendarTask).join('')}</div>
      <button class="calendar-add" type="button" data-action="dateTask" data-value="${date}" aria-label="${h('在' + shortDate(date) + ' ' + day + '新建任务')}">＋ 新建任务</button>
    </section>`;
  }).join('');
  return `<header class="calendar-overview">
    <div class="calendar-overview-title"><span class="calendar-overview-icon">${lineIcon(calendarIcons.date)}</span><div><h1>${h(title)}</h1><p class="sub">任务安排与进度</p></div></div>
    <dl class="calendar-overview-stats">${stats.map(([label, value, icon, tone]) => `<div class="calendar-metric" data-tone="${tone}"${icon === 'clock' ? ' title="今天至未来 3 天内到期的未完成任务"' : ''}><dt><span class="calendar-metric-icon">${lineIcon(calendarIcons[icon])}</span>${h(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${button('＋ 新建任务', 'dateTask', calendarOffset === 0 ? today : first, 'primary')}
  </header>
  <div class="row calendar-toolbar">
    <div class="row calendar-navigation">${button('‹ 上一' + unit, 'calendarOffset', -1)}${button('回到本' + unit, 'calendarOffset', 'reset')}${button('下一' + unit + ' ›', 'calendarOffset', 1)}</div>
    <div class="row calendar-mode" role="group" aria-label="日历时间范围">${chip('周', 'calendarMode', 'week', week)}${chip('月', 'calendarMode', 'month', !week)}</div>
    <div class="calendar-account">${select('账号', 'calendarAccount', accountChoices(), calendarAccount)}</div>
    <div class="row calendar-status-filters" role="group" aria-label="任务状态">${[['all','全部'],...Object.entries(taskStatuses)].map(([key,label]) => chip(label, 'calendarTaskStatus', key, calendarTaskStatus === key)).join('')}</div>
  </div>
  <div class="calendar" data-mode="${calendarMode}">${cells}</div>`;
};

let materialPlatform = '';
let materialStatus = '';
let materialCategory = '';
let materialView = 'grid';
let materialDateRange = '';
let materialSort = '';
let materialQuery = '';
let sharedSheet;
let sharedSheetError = '';
let sharedSheetLoading = false;
let sharedSheetRequestedAt = 0;
let sharedSheetQuery = '';
let sharedSheetPage = 0;
const materialMetrics = new Map();
const materialMetricsPending = new Set();
const materialCoverResults = new Map();
const materialCoverQueued = new Set();
const materialCoverQueue = [];
let materialCoverScanning = 0;
let materialCoverRedraw;

// 素材标题：去掉播放量、榜单排名等噪声，提炼主要观点用于列表展示（完整标题保留在 tooltip 与编辑表单中）
function materialHeadline(raw) {
  const full = String(raw || '').trim() || '（无标题）';
  let text = full
    .replace(/^@[\w.\-\u4e00-\u9fa5]+\s*/u, '')
    .replace(/#[^\s#，,。！!？?；;]+\s*/gu, '')
    .replace(/[（(【\[]?\s*(?:播放量|播放数|观看量|观看次数|次播放|播放|views?)\s*[:：]?\s*\d+(?:\.\d+)?\s*(?:亿|万|w|W|k|K)?\s*[)）】\]]?/giu, '')
    .replace(/[，,、；;\s]*\d+(?:\.\d+)?\s*(?:亿|万|w|W|k|K)?\s*(?:播放量|播放数|次播放|播放|观看量|观看次数|views?)/giu, '')
    .replace(/[（(【\[][^）)】\]]{0,24}(?:总榜|热榜|榜第|排行榜|第\d+位|榜单|热搜)[^）)】\]]{0,12}[）)】\]]?/gu, '')
    .replace(/[，,、；;\s]*(?:抖音|快手|微博|B站|小红书)?(?:总榜|热榜|排行榜)?第?\d+位\s*$/u, '')
    .replace(/[\s，,、；;：:！!？?。.·\-—_|]+$/u, '')
    .trim();
  if (!text) text = full;
  const parts = text.split(/[，,。！!？?；;、]+|\s{2,}/u).map(s => s.trim()).filter(Boolean);
  let short = '';
  for (const part of parts) {
    if (short && short.length + part.length + 1 > 26) break;
    short += (short ? '，' : '') + part;
    if (short.length >= 14) break;
  }
  short = short || text;
  if (short.length > 26) short = short.slice(0, 26) + '…';
  return { short, full };
}

function materialViewCount(value) {
  const text = String(value ?? '').normalize('NFKC').replace(/[,\s]/g, '');
  const match = /^(\d+(?:\.\d+)?)(亿|万|千|[wk])?(?:播放量?|次|views?)?$/i.exec(text);
  if (!match) return null;
  const unit = { 亿: 1e8, 万: 1e4, 千: 1e3, w: 1e4, k: 1e3 }[match[2]?.toLowerCase()] ?? 1;
  const count = Number(match[1]) * unit;
  return Number.isFinite(count) ? count : null;
}

function compactMaterialViews(value) {
  const count = materialViewCount(value);
  if (count === null) return '—';
  if (count < 1e3) return String(Math.round(count));
  if (count >= 9950) return (Math.round(count / 1e3) / 10) + 'w';
  return (Math.round(count / 100) / 10) + 'k';
}

function materialPublishedDay(value) {
  const text = String(value ?? '').trim();
  const date = /^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})(?:$|[日T\s])/.exec(text);
  if (!date) return '—';
  return [date[1], date[2].padStart(2, '0'), date[3].padStart(2, '0')].join('-');
}

function youtubeVideoId(url) {
  if (!url) return '';
  let parsed;
  try { parsed = new URL(url); } catch { return ''; }
  const host = parsed.hostname.replace(/^www\./, '');
  let id = '';
  if (host === 'youtu.be') id = parsed.pathname.slice(1).split('/')[0];
  else if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    if (parsed.pathname === '/watch') id = parsed.searchParams.get('v') || '';
    else id = (parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/) || [])[1] || '';
  }
  return /^[\w-]{11}$/.test(id) ? id : '';
}

function tiktokVideoId(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (!['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'].includes(parsed.hostname)) return '';
    return /^\/@[\w.]+\/video\/(\d+)(?:\/|$)/.exec(parsed.pathname)?.[1] || '';
  } catch { return ''; }
}

function syncedTikTokMaterial(url) {
  const id = tiktokVideoId(url);
  if (!id) return null;
  for (const connection of Object.values(data.settings?.platformSync || {})) {
    const sample = connection.latest;
    if (connection.method !== 'tiktok-official' || !connection.openId || sample?.source !== 'tiktok-official' || sample.openId !== connection.openId) continue;
    const video = sample.videos?.find(row => String(row.id) === id);
    if (video) return video;
  }
  return null;
}

function materialPlayerSource(url) {
  const source = safeUrl(url);
  if (!source) return null;
  const youtubeId = youtubeVideoId(source);
  if (youtubeId) return { source, platform: 'YouTube', kind: 'iframe', embed: `https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0` };
  const parsed = new URL(source);
  const host = parsed.hostname.replace(/^www\./, '');
  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    const id = (parsed.pathname.match(/\/(?:video|player\/v1)\/(\d+)(?:\/|$)/) || [])[1];
    if (id) return { source, platform: 'TikTok', kind: 'iframe', portrait: true, embed: `https://www.tiktok.com/player/v1/${id}?autoplay=1` };
  }
  if (/\.mp4$/i.test(parsed.pathname)) return { source, platform: '原视频', kind: 'video' };
  return null;
}

function materialDurationLabel(value) {
  const seconds = Math.floor(Number(value));
  return Number.isFinite(seconds) && seconds > 0
    ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '';
}

function materialPreview(row) {
  const source = safeUrl(row.url);
  const player = materialPlayerSource(source);
  const platform = row.platform || '素材';
  const placeholder = `<span class="material-thumb-ph" aria-hidden="true">${platformIcon(platform)}<span>${h(platform)}</span></span>`;
  const durationLabel = materialDurationLabel(row.duration);
  const videoId = youtubeVideoId(source);
  const body = placeholder + materialCoverImage(row) +
    (source ? `<span class="material-thumb-play-overlay" aria-hidden="true">${lineIcon(player ? 'm8 5 12 7-12 7V5Z' : 'M6 18 18 6M9 6h9v9')}</span>` : '') +
    `<span class="material-thumb-duration"${durationLabel ? '' : ' hidden'}${videoId ? ` data-material-duration="${videoId}"` : ''}>${durationLabel}</span>`;
  const label = (player ? '播放视频：' : '打开原网页：') + (row.title || '');
  if (player) return `<button type="button" class="material-preview" data-action="playMaterial" data-value="${h(source)}" data-platform="${h(row.platform || '')}" aria-label="${h(label)}">${body}</button>`;
  if (source) return `<a class="material-preview" href="${h(source)}" target="_blank" rel="noopener noreferrer" data-platform="${h(row.platform || '')}" aria-label="${h(label)}">${body}</a>`;
  return `<span class="material-preview material-preview-static">${body}</span>`;
}

function materialCoverSource(row) {
  const source = safeUrl(row?.url);
  if (!source) return '';
  const id = youtubeVideoId(source);
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : `/api/cover?u=${encodeURIComponent(source)}`;
}

function materialCoverImage(row) {
  const source = materialCoverSource(row);
  return source && materialCoverResults.get(source) !== 'unavailable'
    ? `<img class="material-thumb" src="${h(source)}" alt="" loading="lazy" data-thumb-fallback="1">` : '';
}

function materialDisplayRow(item) {
  const sheet = item.sheet || {};
  const local = item.local || {};
  const url = local.url || sheet.url;
  const metrics = materialMetrics.get(youtubeVideoId(url))?.value || syncedTikTokMaterial(url);
  const imported = String(local.hook || '');
  const importedDate = /(?:^| · )发布时间[：:\s]+(\d{4}-\d{2}-\d{2})(?: · |$)/.exec(imported)?.[1];
  const importedViews = /(?:^| · )播放量[：:\s]+([\d,.]+(?:[wk万亿])?)(?: · |$)/i.exec(imported)?.[1];
  return { ...sheet, ...local, url, platform: local.platform || sheet.platform,
    duration: metrics?.duration ?? local.duration ?? sheet.duration,
    publishedAt: [metrics?.publishedAt, local.publishedAt, sheet.publishedAt, importedDate].find(value => materialPublishedDay(value) !== '—'),
    views: [metrics?.views, local.views, sheet.views, importedViews].find(value => compactMaterialViews(value) !== '—') };
}

function materialCoverRank(item) {
  const row = materialDisplayRow(item);
  const source = materialCoverSource(row);
  const state = materialCoverResults.get(source);
  if (state === 'available') return 2;
  if (state === 'unavailable' || !source) return 0;
  return youtubeVideoId(safeUrl(row.url)) ? 1 : 0;
}

function scheduleMaterialCoverRedraw() {
  if (materialCoverRedraw) clearTimeout(materialCoverRedraw);
  materialCoverRedraw = setTimeout(() => {
    materialCoverRedraw = null;
    if (document.hidden) return;
    if (route === 'materials') updateSharedLibraryTable();
    if (route === 'home') updateHomeMaterialCovers();
  }, 800);
}

function scanMaterialCovers(items = mergedLibraryItems()) {
  if (typeof Image !== 'function') return;
  for (const item of items) {
    const source = materialCoverSource(materialDisplayRow(item));
    if (!source || materialCoverResults.has(source) || materialCoverQueued.has(source)) continue;
    materialCoverQueued.add(source);
    materialCoverQueue.push(source);
  }
  materialCoverQueue.sort((a, b) => Number(b.startsWith('https://i.ytimg.com/')) - Number(a.startsWith('https://i.ytimg.com/')));
  pumpMaterialCovers();
}

function pumpMaterialCovers() {
  while (materialCoverScanning < 6 && materialCoverQueue.length) {
    const source = materialCoverQueue.shift();
    if (materialCoverResults.has(source)) { materialCoverQueued.delete(source); continue; }
    materialCoverScanning++;
    const image = new Image();
    const finish = available => {
      materialCoverResults.set(source, available ? 'available' : 'unavailable');
      materialCoverQueued.delete(source);
      materialCoverScanning--;
      scheduleMaterialCoverRedraw();
      pumpMaterialCovers();
    };
    image.onload = () => finish(image.naturalWidth > (source.startsWith('https://i.ytimg.com/') ? 120 : 0));
    image.onerror = () => finish(false);
    image.src = source;
  }
}

function materialUrlKey(url) {
  const source = safeUrl(url);
  if (!source) return '';
  try {
    const id = youtubeVideoId(source);
    if (id) return 'youtube:' + id;
    const parsed = new URL(source);
    return parsed.hostname.replace(/^www\./, '') + parsed.pathname.replace(/\/+$/, '');
  } catch { return source.toLowerCase(); }
}

function mergedLibraryItems() {
  const localByUrl = new Map();
  const localBySheetKey = new Map();
  for (const row of data.materials) {
    const key = materialUrlKey(row.url);
    if (key && !localByUrl.has(key)) localByUrl.set(key, row);
    if (row.source_sheet_key && !localBySheetKey.has(row.source_sheet_key)) localBySheetKey.set(row.source_sheet_key, row);
  }
  const matched = new Set();
  const merged = (sharedSheet?.items || []).map((sheet, sheetIndex) => {
    const key = materialUrlKey(sheet.url);
    const local = (key && localByUrl.get(key)) || localBySheetKey.get(materialSheetKey(sheet)) || null;
    if (local) matched.add(local.id);
    return { sheet, local, sheetIndex };
  });
  const localOnly = data.materials.filter(row => !matched.has(row.id)).map(row => ({ sheet: null, local: row }));
  return [...localOnly, ...merged];
}

function materialSheetKey(sheet) {
  return [sheet.platform, sheet.channel, sheet.title, sheet.date, sheet.url].map(value => String(value || '').trim()).join('\u001f');
}

function materialSheetDraft(sheet, status = 'pool') {
  return { title: sheet.title || sheet.originalTitle || '（无标题）', type: 'benchmark',
    platform: sheet.platform || '', direction: sheet.category || '', url: safeUrl(sheet.url) || '',
    status, source_sheet_key: materialSheetKey(sheet) };
}

function sheetMaterial(index) {
  const sheet = sharedSheet?.items?.[Number(index)];
  if (!sheet) throw new Error('这条表格素材已更新，请刷新列表后重试。');
  return sheet;
}

async function ensureSheetMaterial(index, status = 'pool') {
  const sheet = sheetMaterial(index);
  const key = materialSheetKey(sheet);
  const urlKey = materialUrlKey(sheet.url);
  const existing = data.materials.find(row => row.source_sheet_key === key || (urlKey && materialUrlKey(row.url) === urlKey));
  if (existing) return existing;
  let newId;
  await persist(next => {
    const found = next.materials.find(row => row.source_sheet_key === key || (urlKey && materialUrlKey(row.url) === urlKey));
    if (found) { newId = found.id; return; }
    newId = next.seq++;
    next.materials.push({ ...materialSheetDraft(sheet, status), id: newId });
  });
  return data.materials.find(row => row.id === newId);
}

function materialActionButton(label, action, value, icon) {
  return `<button type="button" class="material-action-icon" data-action="${action}" data-value="${h(value)}" aria-label="${h(label)}" title="${h(label)}">${lineIcon(icon)}</button>`;
}

function materialEntry(item, row, plan = null) {
  const local = item.local || {};
  const source = safeUrl(row.url);
  const headline = materialHeadline(row.title);
  const title = source
    ? `<a href="${h(source)}" target="_blank" rel="noopener noreferrer" title="${h(headline.full)}">${h(headline.short)}</a>`
    : `<span title="${h(headline.full)}">${h(headline.short)}</span>`;
  const videoId = youtubeVideoId(source);
  const date = `<span class="material-date-cell"${videoId ? ` data-material-date="${videoId}"` : ''}>${materialPublishedDay(row.publishedAt)}</span>`;
  const views = `<span class="material-views"${videoId ? ` data-material-views="${videoId}"` : ''}>${compactMaterialViews(row.views)}</span>`;
  const currentStatus = local.status || 'pool';
  const state = `<select class="state-select" data-tone="${statusTone(currentStatus)}" data-change="materialQuickStatus" ${local.id ? `data-id="${local.id}"` : `data-sheet-index="${item.sheetIndex}"`} aria-label="${h('修改状态：' + headline.full)}">${Object.entries(materialStatuses).map(([key, name]) => `<option value="${h(key)}"${currentStatus === key ? ' selected' : ''}>${h(name)}</option>`).join('')}</select>`;
  const edit = materialActionButton('编辑', local.id ? 'edit' : 'editSharedMaterial',
    local.id ? 'materials:' + local.id : item.sheetIndex, 'm15 5 4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20Z');
  const calendar = 'M7 3v4M17 3v4M4 10h16M4 5h16v16H4z';
  const schedule = materialActionButton('加入排期', local.id ? 'scheduleMaterial' : 'scheduleSharedMaterial',
    local.id || item.sheetIndex, calendar + 'M9 15.5h6m-3-3v6');
  const platform = platformBadge(row.platform);
  const category = h(row.direction || item.sheet?.category || '—');
  const preview = materialPreview(row);
  if (materialView === 'list') {
    return [`<div class="material-title-cell">${preview}<div class="material-title-text">${title}</div></div>`, platform, category,
      state, date, views, `<div class="material-card-actions">${edit}${schedule}</div>`];
  }
  const play = lineIcon('m8 5 12 7-12 7V5Z');
  return `<article class="material-grid-card">${preview}
    <div class="material-card-body">
      <h2 class="material-title-text">${title}</h2>
      <div class="material-card-meta">${platform}<span class="material-card-category">${category}</span><span class="material-card-views" title="播放量">${play}${views}</span></div>
      <div class="material-card-footer">${date}${state}<div class="material-card-actions">${edit}${schedule}${plan
        ? materialActionButton('查看计划', 'edit', 'tasks:' + plan.id, calendar + 'm9 15.5 2 2 4-4') : ''}</div></div>
    </div>
  </article>`;
}

function mergedLibraryTable() {
  const query = sharedSheetQuery.trim().toLowerCase();
  const today = materialDateRange ? currentDate() : '';
  const since = today ? dayShift(today, 1 - Number(materialDateRange)) : '';
  const items = mergedLibraryItems().map(item => ({ item, row: materialDisplayRow(item) })).filter(({ item, row }) => {
    const sheet = item.sheet || {};
    const local = item.local || {};
    const category = local.direction || sheet.category || '';
    const published = materialPublishedDay(row.publishedAt);
    return (!materialPlatform || row.platform === materialPlatform) &&
      (!materialStatus || (materialStatus === 'not_imported' ? !local.id : (local.status || 'pool') === materialStatus)) &&
      (!materialCategory || category === materialCategory) &&
      (!since || (published !== '—' && published >= since && published <= today)) &&
      [local.title, sheet.title, sheet.originalTitle, category, local.hook, row.platform, sheet.channel, row.publishedAt, sheet.date, local.date]
        .some(value => String(value || '').toLowerCase().includes(query));
  }).sort((a, b) => {
    if (materialSort === 'views') return (materialViewCount(b.row.views) ?? -1) - (materialViewCount(a.row.views) ?? -1);
    if (materialSort === 'date') {
      const dateKey = row => row.publishedAt ? materialPublishedDay(row.publishedAt) : '';
      return dateKey(b.row).localeCompare(dateKey(a.row));
    }
    return materialCoverRank(b.item) - materialCoverRank(a.item);
  });
  if (!items.length) return empty(query || materialPlatform || materialStatus || materialCategory || since ? '没有匹配的素材。' : '还没有素材。');
  const limit = materialView === 'grid' ? 8 : 25;
  const pageCount = Math.max(1, Math.ceil(items.length / limit));
  sharedSheetPage = Math.min(sharedSheetPage, pageCount - 1);
  const plans = new Map();
  if (materialView === 'grid') {
    for (const task of newest(data.tasks.filter(task => task.material_id && task.status !== 'done'))) {
      if (!plans.has(task.material_id)) plans.set(task.material_id, task);
    }
  }
  const rows = items.slice(sharedSheetPage * limit, (sharedSheetPage + 1) * limit)
    .map(({ item, row }) => materialEntry(item, row, plans.get(item.local?.id)));
  const content = materialView === 'grid' ? `<div class="material-grid">${rows.join('')}</div>`
    : table(['素材', '平台', '分类', '状态', '发布日期', '播放量', '操作'], rows);
  return content + `<div class="row material-pagination"><span class="muted">${items.length} 条 · 第 ${sharedSheetPage + 1} / ${pageCount} 页</span>
    ${sharedSheetPage ? button('上一页', 'sharedMaterialPage', sharedSheetPage - 1) : ''}
    ${sharedSheetPage + 1 < pageCount ? button('下一页', 'sharedMaterialPage', sharedSheetPage + 1) : ''}</div>`;
}

function sharedLibraryStatus() {
  const checkedAt = Date.parse(sharedSheet?.checkedAt);
  const checked = Number.isFinite(checkedAt) ? new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short'
  }).format(checkedAt) : '—';
  const overview = sharedSheet
    ? `已入库 ${data.materials.length} 条 · 表格 ${sharedSheet.items.length} 条 · 今日新增 ${sharedSheet.todayCount ?? '—'} 条 · 最近读取 ${checked}`
    : '正在读取 Google 表格…';
  return sharedSheetError ? (sharedSheet ? overview + ' · ' : '') + sharedSheetError : overview;
}

function updateSharedLibraryTable() {
  const table = $('shared-material-table');
  if (table) {
    table.innerHTML = mergedLibraryTable();
    refreshVisibleMaterialMetrics();
  }
}

async function refreshVisibleMaterialMetrics(force = false) {
  const table = $('shared-material-table');
  if (route !== 'materials' || !table?.querySelectorAll) return;
  const ids = [...new Set([...table.querySelectorAll('[data-material-views]')].map(node => node.dataset.materialViews))]
    .filter(id => !materialMetricsPending.has(id) && (force || (materialMetrics.get(id)?.expires ?? 0) <= Date.now()));
  if (!ids.length) return;
  for (const id of ids) materialMetricsPending.add(id);
  try {
    const params = new URLSearchParams({ ids: ids.join(',') });
    if (force) params.set('refresh', '1');
    const reply = await fetch('/api/video/materials/metrics?' + params);
    if (!reply.ok) return;
    const result = await reply.json();
    for (const id of ids) {
      const value = result[id] || materialMetrics.get(id)?.value;
      materialMetrics.set(id, { value, expires: Date.now() + (result[id] ? 30 : 5) * 60_000 });
    }
    if (route !== 'materials') return;
    if (materialSort || materialDateRange) {
      updateSharedLibraryTable();
      return;
    }
    $('shared-material-table')?.querySelectorAll('[data-material-date], [data-material-views], [data-material-duration]').forEach(cell => {
      const id = cell.dataset.materialDate || cell.dataset.materialViews || cell.dataset.materialDuration;
      const metrics = materialMetrics.get(id)?.value;
      if (cell.dataset.materialDate && metrics?.publishedAt) cell.textContent = materialPublishedDay(metrics.publishedAt);
      if (cell.dataset.materialViews && metrics?.views != null) cell.textContent = compactMaterialViews(metrics.views);
      if (cell.dataset.materialDuration && metrics?.duration > 0) {
        cell.textContent = materialDurationLabel(metrics.duration);
        cell.hidden = false;
      }
    });
  } catch {
    // The table remains usable with source records when the network is unavailable.
  } finally {
    for (const id of ids) materialMetricsPending.delete(id);
  }
}

async function refreshSharedLibrary(force = false) {
  if (!data || route !== 'materials' || sharedSheetLoading ||
      (!force && (document.hidden || Date.now() - sharedSheetRequestedAt < 30_000))) return;
  sharedSheetLoading = true;
  sharedSheetRequestedAt = Date.now();
  try {
    const reply = await fetch('/api/video/materials?scope=all' + (force ? '&refresh=1' : ''));
    if (reply.status === 401 && teamMode) { expireTeamSession(); return; }
    if (!reply.ok) throw new Error(await reply.text());
    const next = await reply.json();
    if (!Array.isArray(next?.items) || next.items.some(item => !item || typeof item !== 'object')) {
      throw new Error('Google 表格返回格式异常，请稍后重试。');
    }
    const changed = !sharedSheet || sharedSheet.today !== next.today || JSON.stringify(sharedSheet.items) !== JSON.stringify(next.items) || JSON.stringify(sharedSheet.coverStates) !== JSON.stringify(next.coverStates);
    sharedSheet = next;
    for (const [source, state] of Object.entries(next.coverStates || {})) {
      if (state === 'available' || state === 'unavailable') materialCoverResults.set(materialCoverSource({ url: source }), state);
    }
    sharedSheetError = next.warning || '';
    if (changed) {
      $('material-category-filters').innerHTML = materialCategoryChips();
      $('material-platform-filter').innerHTML = materialPlatformSelect();
      updateSharedLibraryTable();
    }
    scanMaterialCovers();
  } catch (error) {
    sharedSheetError = error.message;
  } finally {
    sharedSheetLoading = false;
    const status = $('shared-material-status');
    if (status) status.textContent = sharedLibraryStatus();
  }
}

function ensureMaterialPlayer() {
  let dialog = $('material-player');
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.id = 'material-player';
  dialog.className = 'material-player';
  dialog.setAttribute('aria-labelledby', 'material-preview-title');
  dialog.addEventListener('close', () => { dialog.innerHTML = ''; });
  document.body.appendChild(dialog);
  return dialog;
}

function showMaterialPreview(item, player) {
  const row = item ? materialDisplayRow(item) : {};
  const source = player?.source || safeUrl(row.url);
  const cover = player ? '' : materialCoverImage(row);
  const sheet = item?.sheet || {};
  const local = item?.local || {};
  const fields = [
    ['平台', row.platform], ['频道', sheet.channel], ['分类', row.direction || sheet.category],
    ['发布时间', materialPublishedDay(row.publishedAt)], ['收录日期', row.date], ['播放量', compactMaterialViews(row.views)],
    ['素材状态', local.id ? materialStatuses[local.status || 'pool'] : '未入库']
  ].filter(([, value]) => value && value !== '—' && value !== '未知');
  const dialog = ensureMaterialPlayer();
  dialog.classList.toggle('is-portrait', !!player?.portrait);
  dialog.classList.toggle('is-details-only', !player && !cover);
  const content = player?.kind === 'video'
    ? `<video src="${h(player.source)}" controls autoplay playsinline preload="metadata"></video>`
    : player ? `<iframe src="${h(player.embed)}" title="${h(player.platform)} 视频预览" referrerpolicy="origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>` : cover;
  const media = content ? `<div class="material-player-main"><div class="material-player-frame${player ? '' : ' material-player-still'}">${content}</div>${player ? '<p class="material-player-hint">若播放器空白或连接超时，请使用右上角入口在原平台观看；站内播放受平台和当前网络限制。</p>' : ''}</div>` : '';
  const details = `<aside class="material-player-info"><span class="material-player-eyebrow">素材信息</span><h2>${h(row.title || '视频素材')}</h2>${sheet.originalTitle && sheet.originalTitle !== row.title ? `<p class="material-player-original">${h(sheet.originalTitle)}</p>` : ''}<dl>${fields.map(([name, value]) => `<div><dt>${h(name)}</dt><dd>${h(value)}</dd></div>`).join('')}</dl>${[['素材备注', local.hook], ['内容结构', local.structure], ['可复用的地方', local.reusable]].filter(([, value]) => value).map(([label, value]) => `<div class="material-player-note"><strong>${label}</strong><p>${h(value)}</p></div>`).join('')}${player ? '<div class="material-analysis-note"><strong>视频拆解</strong><p>现有引擎支持对已取得的视频文件进行拆解。素材库链接与付费结账尚未接通，此处暂不提供付费操作。</p></div>' : ''}</aside>`;
  const previewTitle = player ? '视频预览' : '素材预览';
  const original = source ? `<a class="text-button" href="${h(source)}" target="_blank" rel="noopener noreferrer">${player ? `在${h(player.platform)}打开` : '打开原始链接'} ↗</a>` : '';
  dialog.innerHTML = `<header class="material-player-head"><strong id="material-preview-title">${previewTitle}</strong><div class="row">${original}<button type="button" class="material-player-close" data-action="closeMaterialPlayer" aria-label="关闭${previewTitle}">×</button></div></header><div class="material-player-layout">${media}${details}</div>`;
  dialog.showModal();
}

actions.playMaterial = url => {
  const player = materialPlayerSource(url);
  if (!player) return;
  const item = mergedLibraryItems().find(entry => safeUrl(materialDisplayRow(entry).url) === player.source);
  showMaterialPreview(item, player);
};
actions.previewHomeMaterial = id => {
  const item = mergedLibraryItems().find(entry => entry.local && String(entry.local.id) === String(id));
  if (!item) throw new Error('这条素材已不在素材库中。');
  showMaterialPreview(item, materialPlayerSource(materialDisplayRow(item).url));
};
actions.closeMaterialPlayer = () => $('material-player')?.close();
document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.dataset.thumbFallback) return;
  image.remove();
}, true);

actions.editSharedMaterial = index => openEditor('materials', 0, materialSheetDraft(sheetMaterial(index)));
actions.scheduleSharedMaterial = async index => {
  const row = await ensureSheetMaterial(index);
  actions.scheduleMaterial(row.id);
};
actions.refreshSharedLibrary = async (_value, control) => {
  if (control) {
    control.disabled = true;
    control.setAttribute('aria-busy', 'true');
  }
  try {
    await Promise.all([refreshSharedLibrary(true), refreshVisibleMaterialMetrics(true)]);
  } finally {
    if (control) {
      control.disabled = false;
      control.removeAttribute('aria-busy');
    }
  }
};
actions.sharedMaterialPage = value => { sharedSheetPage = Number(value); updateSharedLibraryTable(); };
setInterval(refreshSharedLibrary, 30_000);

actions.materialView = value => {
  if (value === materialView) return;
  materialView = value === 'list' ? 'list' : 'grid';
  sharedSheetPage = 0;
  render();
};
actions.materialDateRange = value => { materialDateRange = value; sharedSheetPage = 0; render(); };
actions.materialSort = value => { materialSort = value; sharedSheetPage = 0; render(); };
actions.materialPlatform = value => { materialPlatform = value; sharedSheetPage = 0; render(); };
actions.materialStatus = value => { materialStatus = value; sharedSheetPage = 0; render(); };
actions.materialCategory = value => { materialCategory = materialCategory === value ? '' : value; sharedSheetPage = 0; render(); };
actions.materialQuickStatus = (value, control) => {
  if (!Object.hasOwn(materialStatuses, value)) return;
  const row = data.materials.find(item => item.id === Number(control.dataset.id));
  if (row) {
    control.value = row.status || 'pool';
    return updateField('materials', row.id, 'status', value, '素材状态已更新为「' + materialStatuses[value] + '」。');
  }
  if (control.dataset.sheetIndex === undefined) return;
  control.value = 'pool';
  return ensureSheetMaterial(control.dataset.sheetIndex, value).then(() => status('素材已入库，状态已更新为「' + materialStatuses[value] + '」。'));
};
actions.scheduleMaterial = id => {
  const row = data.materials.find(item => item.id === Number(id));
  if (!row) return;
  openEditor('tasks', 0, { title: row.title, kind: 'produce', note: row.url || row.hook || '', material_id: row.id });
};
function filterMaterials(input) {
  if (input.id === 'shared-material-search') {
    sharedSheetQuery = input.value;
    sharedSheetPage = 0;
    updateSharedLibraryTable();
    return;
  }
  if (input.id !== 'material-search') return;
  materialQuery = input.value;
  const { selectionStart, selectionEnd } = input;
  render();
  const replacement = $('material-search');
  replacement.focus({ preventScroll: true });
  replacement.setSelectionRange(selectionStart, selectionEnd);
}
document.addEventListener('input', event => {
  if (!event.isComposing) filterMaterials(event.target);
});
document.addEventListener('compositionend', event => filterMaterials(event.target));
const lineIcon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

function materialPlatformSelect() {
  const names = [...new Set(mergedLibraryItems().map(item => materialDisplayRow(item).platform).filter(Boolean))].sort();
  return select('平台', 'materialPlatform', { '': '全部平台', ...Object.fromEntries(names.map(name => [name, name])) }, materialPlatform);
}

function materialCategoryChips() {
  const categories = [...new Set(mergedLibraryItems().map(({ sheet, local }) =>
    String(local?.direction || sheet?.category || '').trim()).filter(Boolean))].sort();
  return `<span class="group-label">分类</span>${chip('全部', 'materialCategory', '', !materialCategory)}${categories.map(name => chip(name, 'materialCategory', name, materialCategory === name)).join('')}`;
}

renderers.materials = () => {
  scanMaterialCovers();
  const layers = lineIcon('m12 2 10 5.5L12 13 2 7.5 12 2ZM2 12l10 5.5L22 12M2 16.5 12 22l10-5.5');
  const search = lineIcon('M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z');
  const grid = lineIcon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z');
  const list = lineIcon('M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1');
  const refresh = lineIcon('M20 7v5h-5M20 12a8 8 0 1 0-2.3 5.7');
  const statusOptions = { '': '全部状态', ...materialStatuses, not_imported: '未入库（表格新素材）' };
  return `<header class="material-hero">
    <div class="material-hero-icon">${layers}</div>
    <div class="material-hero-copy"><h1>内容灵感</h1><p class="sub">集中管理选题、参考内容和素材文件。</p></div>
    ${editNew('＋ 新增素材', 'materials')}
  </header>
  <div class="material-view-bar">
    <div id="material-category-filters" class="row material-category-chips">${materialCategoryChips()}</div>
    <div class="material-view-switch" role="group" aria-label="素材视图">${[['grid', '网格', grid], ['list', '列表', list]].map(([value, label, icon]) =>
      `<button type="button" data-action="materialView" data-value="${value}" aria-pressed="${materialView === value}">${icon}<span>${label}</span></button>`).join('')}</div>
  </div>
  <div class="material-toolbar">
    <div class="material-search-field">${search}<input id="shared-material-search" type="search" aria-label="搜索素材" placeholder="搜索标题、平台、分类" value="${h(sharedSheetQuery)}"></div>
    <div class="material-filter" id="material-platform-filter">${materialPlatformSelect()}</div>
    <div class="material-filter">${select('状态', 'materialStatus', statusOptions, materialStatus)}</div>
    <div class="material-filter">${select('日期', 'materialDateRange', { '': '不限时间', 7: '近 7 天', 30: '近 30 天', 90: '近 90 天' }, materialDateRange)}</div>
    <div class="material-filter material-sort">${select('排序', 'materialSort', { '': '封面优先', views: '播放量从高到低', date: '最新发布' }, materialSort)}</div>
    <button type="button" class="material-refresh" data-action="refreshSharedLibrary">${refresh}<span>立即刷新</span></button>
  </div>
  <div id="shared-material-table" class="material-board" data-view="${materialView}">${mergedLibraryTable()}</div>
  <p class="sub" id="shared-material-status" role="status">${h(sharedLibraryStatus())}</p>`;
};

function statsStrip(cards) {
  return '<div class="stats-strip">' + cards.map(([label, value, tone]) => `<div${tone ? ' data-tone="' + h(tone) + '"' : ''}><strong>${h(value)}</strong><span>${h(label)}</span></div>`).join('') + '</div>';
}

let reviewAccount = '';
let reviewSort = 'date';
let reviewTab = 'videos';
let reviewDraftId = null;
actions.reviewAccount = value => { reviewAccount = value; render(); };
actions.reviewSort = value => { reviewSort = value; render(); };
actions.reviewTab = value => { reviewTab = value; render(); };
actions.dailyDetail = () => {
  reviewAccount = '';
  actions.openDashboardReview('dailyStats');
};
actions.openDashboardReview = value => {
  reviewTab = value || 'videos';
  if (route === 'dashboard') render();
  else navigate('dashboard');
  $('dashboard-review')?.scrollIntoView({ block: 'start' });
};
actions.loadWeeklyReview = value => {
  reviewDraftId = Number(value) || null;
  reviewTab = 'reviews';
  render();
  $('weekly-review')?.scrollIntoView({ block: 'center' });
  $('weekly-review')?.querySelector('input')?.focus({ preventScroll: true });
};

function weeklyReview() {
  const weekStart = monday(currentDate());
  const saved = newest(data.reviews.filter(row => row.weekly && (row.scope || 'all') === scope));
  const draft = saved.find(row => row.id === reviewDraftId) || saved.find(row => row.date === weekStart);
  const inputs = [required('title', '哪一周'), field('best', '本周最好的一条，为什么好', 'textarea'),
    field('worst', '本周最差的一条，卡在哪', 'textarea'), field('next', '下周只改 1 个点', 'textarea')];
  return panel('周复盘', `<form id="weekly-review" data-week="${h(draft?.date || weekStart)}" data-id="${draft?.id || ''}">
    <div class="form-grid">${inputs.map(spec => fieldMarkup(spec, draft?.[spec.name] ?? (spec.name === 'title' ? shortDate(weekStart) + ' 那周' : ''))).join('')}</div>
    <p class="form-error" role="alert" hidden></p><button type="submit" class="primary">存这周复盘</button></form>` +
    (saved.length ? '<div class="filters">' + button('本周', 'loadWeeklyReview', 'current') + list(saved.map(row => button(row.title, 'loadWeeklyReview', row.id, 'text-button'))) + '</div>' : ''), regionNames[scope] || '全部账号');
}

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id !== 'weekly-review') return;
  event.preventDefault();
  const values = new FormData(form);
  const record = Object.fromEntries(['title', 'best', 'worst', 'next'].map(key => [key, String(values.get(key) ?? '').trim()]));
  const submit = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.form-error');
  submit.disabled = true;
  try {
    if (!record.title) throw new Error('请填哪一周。');
    if (!record.best && !record.worst && !record.next) throw new Error('请至少填写一项复盘内容。');
    await persist(next => {
      const existing = next.reviews.find(row => row.weekly && (row.scope || 'all') === scope && (row.id === Number(form.dataset.id) || row.date === form.dataset.week));
      const fields = { ...record, weekly: true, date: form.dataset.week, scope };
      if (existing) Object.assign(existing, fields);
      else next.reviews.push({ ...fields, id: next.seq++ });
    });
    status('已保存周复盘。');
  } catch (error) { errorBox.hidden = false; errorBox.textContent = error.message; }
  finally { submit.disabled = false; }
});

function accountReviewOverview() {
  const selected = account(reviewAccount);
  if (!selected) return '';
  const sync = data.settings.platformSync?.[selected.id];
  const sample = sync?.latest;
  const recorded = data.videos.filter(row => row.account_id === selected.id);
  const measured = recorded.filter(row => metricValue(row, 'plays') != null && Number(metricValue(row, 'plays')) > 0)
    .sort((left, right) => Number(metricValue(right, 'plays')) - Number(metricValue(left, 'plays')));
  const top = measured[0];
  const completion = recorded.filter(row => row.completion_rate != null);
  const observations = [];
  if (top) observations.push(`已记录视频中，《${top.title}》播放最高（${exactNumber(metricValue(top, 'plays'))}）。可用相近选题再做一条，比较实际表现。`);
  else observations.push('尚无可比较的单条播放数据；先同步平台数据或回填已发布视频的数据。');
  if (completion.length) observations.push(`${completion.length} 条视频有完播率记录，平均 ${percent(mean(completion, 'completion_rate'))}。`);
  else observations.push('暂无完播率记录，暂不能判断观众在哪段流失。');
  const captured = Array.isArray(sample?.videos) ? sample.videos : [];
  const captures = captured.slice(0, 8).map(video => {
    const url = safeUrl(video.url);
    const title = url ? `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(video.title || video.id)}</a>` : h(video.title || video.id);
    return [title, h(video.publishedAt?.slice(0, 10) || '—'), video.views == null ? '—' : exactNumber(video.views),
      video.likes == null ? '—' : exactNumber(video.likes), video.comments == null ? '—' : exactNumber(video.comments)];
  });
  const source = sync ? (platformSyncMethods[sync.method] || '已关联主页') + ' · ' + platformSyncStatus(sync) : '尚未关联平台';
  const captureNote = sample ? '最近采集 ' + platformSyncTime(sync) : sync?.error ? '最近采集失败：' + sync.error : '尚无成功采集结果';
  return `<div class="account-review-overview">
    <div class="account-review-head"><h3>${h(selected.name)} · 账号复盘</h3><span class="sub">${h(source)} · ${h(captureNote)}</span></div>
    <div class="two-col">${panel('已记录数据', statsStrip([
      ['粉丝数', followersLabel(selected, exactNumber)], ['视频记录', recorded.length],
      ['记录内播放', recorded.some(row => metricValue(row, 'plays') != null) ? exactNumber(sum(recorded, 'plays')) : '—']
    ]), '视频记录来自补录或手动回填；不等于平台累计播放。')}
    ${panel('复盘结论', list(observations.map(h)), '依据此账号现有记录生成，缺失指标不作推断。')}</div>
    ${panel('平台最近采集的视频', captures.length ? table(['视频', '发布时间', '播放', '点赞', '评论'], captures) :
      empty(sample?.availability ? '当前只验证了公开视频可嵌入，未取得播放与互动数据。' :
        '尚无平台视频列表。可在账号管理中设置数据同步，或使用下方「回填一条」。'),
      sample ? '官方同步按同账号视频 ID 写入下方已发布记录；未匹配视频保存在独立外部视频记录中。' : '平台数据需先成功同步。')}
  </div>`;
}

function dashboardReviewDetails() {
  const applies = row => inScope(row) && (!reviewAccount || String(row.account_id) === reviewAccount);
  const videos = newest(data.videos.filter(applies));
  if (reviewSort !== 'date') videos.sort((a, b) => (metricValue(b, reviewSort) ?? -Infinity) - (metricValue(a, reviewSort) ?? -Infinity));
  const daily = newest(data.dailyStats.filter(applies));
  const content = {
    videos: () => panel('单条视频数据', table(['视频', '账号', '日期', '播放', '互动', '2 秒留存', '完播率', '涨粉', ''], videos.map(row =>
      [button(row.title, 'videoDetail', row.id, 'text-button'), accountCell(row.account_id), h(row.date), exactNumber(metricValue(row, 'plays')), exactNumber(interactionKeys.reduce((n, key) => n + (Number(metricValue(row, key)) || 0), 0)), percent(row.retention_2s, 2), percent(row.completion_rate, 2), h(row.new_followers ?? '—'), '<div class="row">' + editButton('编辑', 'videos', row.id) + removeButton('videos', row) + '</div>'])), '', editNew('＋ 回填一条', 'videos')),
    dailyStats: () => panel('每日数据', table(['日期', '账号', '当天播放', '观看分钟', '互动', '展示次数', '展示点击率', '频道累计播放', '投稿', '粉丝总数', '粉丝净增', '来源', ''], daily.map(row =>
      [h(row.date), accountCell(row.account_id), row.total_plays == null ? '—' : h(row.total_plays),
        row.analytics?.watchMinutes == null ? '—' : Number(row.analytics.watchMinutes).toFixed(1),
        row.analytics ? exactNumber((row.analytics.likes || 0) + (row.analytics.comments || 0) + (row.analytics.shares || 0)) : '—',
        row.reach ? exactNumber(row.reach.impressions) : '—', row.reach?.ctrFraction == null ? '—' : percent(row.reach.ctrFraction * 100, 2),
        row.officialSnapshot?.channel_views_cumulative == null ? '—' : exactNumber(row.officialSnapshot.channel_views_cumulative),
        h(row.posts_count ?? '—'), h(row.officialSnapshot?.followers_total ?? row.followers_total ?? '—'), h(row.followers_net ?? '—'),
        h(row.analytics ? 'YouTube Analytics' : row.reach ? 'YouTube Reporting' : row.source === 'youtube-official' ? 'YouTube 官方' : row.source || '人工/导入'), editButton('编辑', 'dailyStats', row.id)])),
      'Analytics 按官方报告日期统计；频道累计播放来自 Data API。', editNew('＋ 记一天', 'dailyStats')),
    reviews: () => {
      const prior = newest(data.reviews.filter(row => !row.weekly && applies(row)));
      return prior.length ? panel('已有复盘记录', list(prior.map(row => `<b>${h(row.title)}</b> · ${shortDate(row.date)}<p>${h(row.note)}</p>${editButton('编辑', 'reviews', row.id)}`)), '', editNew('＋ 新增复盘', 'reviews')) : '';
    }
  };
  return '<section id="dashboard-review" aria-label="数据明细与复盘"><h2>数据明细与复盘</h2>' + accountReviewOverview() +
    `<div class="row filters">${Object.entries({ videos: '单条视频', dailyStats: '每日数据', reviews: '周复盘' }).map(([key, label]) => chip(label, 'reviewTab', key, reviewTab === key)).join('')}${reviewTab !== 'reviews' ? select('账号', 'reviewAccount', accountChoices(), reviewAccount) : ''}${reviewTab === 'videos' ? select('排序', 'reviewSort', { date: '日期最新', plays: '播放最多', completion_rate: '完播率最高', new_followers: '涨粉最多' }, reviewSort) : ''}</div>` +
    content[reviewTab]() + (reviewTab === 'reviews' ? weeklyReview() : '') + '</section>';
}

let revenueAccount = '';
let revenueCategory = '';
let revenuePlatform = '';
actions.revenueAccount = value => { revenueAccount = value; revenueCategory = ''; revenuePlatform = ''; render(); };
actions.revenueCategory = value => { revenueCategory = value === revenueCategory ? '' : value; render(); };
actions.revenuePlatform = value => { revenuePlatform = value === revenuePlatform ? '' : value; render(); };
actions.revenueGoal = () => {
  const dialog = $('editor');
  dialog.innerHTML = `<form><h2>月收益目标（人民币）</h2><div class="form-grid">${fieldMarkup(number('goal', '目标金额', '0.01'), data.settings.revenueGoalCny || 0)}</div><p class="form-error" role="alert" hidden></p><div class="row form-actions">${button('取消', 'close')}<button class="primary">保存</button></div></form>`;
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get('goal'));
    try {
      await persist(next => { next.settings.revenueGoalCny = value; });
      dialog.close();
      status('已保存月收益目标。');
    } catch (error) {
      const box = dialog.querySelector('.form-error');
      box.hidden = false;
      box.textContent = error.message;
    }
  });
  dialog.showModal();
};
renderers.revenue = () => {
  const base = newest(data.revenues.filter(row => inScope(row) && (!revenueAccount || String(row.account_id) === revenueAccount)));
  const platformOf = row => account(row.account_id)?.platform || '未关联';
  const entries = base.filter(row => (!revenuePlatform || platformOf(row) === revenuePlatform) && (!revenueCategory || row.category === revenueCategory));
  const cny = base.filter(row => row.currency === 'CNY');
  const month = sum(cny.filter(row => row.date?.startsWith(currentDate().slice(0, 7))), 'amount');
  const goal = Number(data.settings.revenueGoalCny || 0);
  const categories = [...new Set(base.map(row => row.category))].map(key => [key, revenueCategories[key] || key || '未分类', sum(cny.filter(row => row.category === key), 'amount')]).sort((a, b) => b[2] - a[2]);
  const platforms = [...new Set(base.map(platformOf))].map(name => [name, name, sum(cny.filter(row => platformOf(row) === name), 'amount')]).sort((a, b) => b[2] - a[2]);
  const breakdown = (items, action, selected, usePlatform = false) => {
    const max = Math.max(1, ...items.map(([, , amount]) => Math.abs(amount)));
    return list(items.map(([key, label, amount]) => `<div class="revenue-line"${usePlatform ? ' style="' + platformStyle(label) + '"' : ''}>
      <div class="row breakdown-row">${chip(label, action, key, selected === key, usePlatform ? platformIcon(label) : '')}<b>${money(amount)}</b></div>${dataBar(label, '人民币累计 ' + money(amount), Math.abs(amount) / max * 100)}</div>`));
  };
  const records = table(['平台', '账号', '收益类别', '金额', '明细', ''], entries.map(row => {
    const name = accountName(row.account_id);
    const category = revenueCategories[row.category] || row.category || '未分类';
    const amount = row.currency === 'CNY' ? money(row.amount) : h([row.currency, row.amount].filter(value => value != null && value !== '').join(' '));
    const remark = String(row.note ?? '').trim();
    return [
      platformBadge(platformOf(row)),
      `<span class="revenue-account" title="${h(name)}">${h(name)}</span>`,
      `<span class="revenue-category" data-category="${h(row.category || '')}">${h(category)}</span>`,
      `<strong class="revenue-amount">${amount}</strong>`,
      row.date || remark ? `<details class="revenue-detail"><summary>查看明细</summary>${row.date ? `<p>记账日期 <time datetime="${h(row.date)}">${h(row.date)}</time></p>` : ''}${remark ? `<p class="revenue-remark">${h(remark)}</p>` : ''}</details>` : '—',
      editButton('编辑', 'revenues', row.id)
    ];
  }));
  return heading('变现', '查看各平台累计收益、记账明细和月目标。', editNew('＋ 记一笔收益', 'revenues')) +
    `<div class="row filters">${select('账号', 'revenueAccount', accountChoices(), revenueAccount)}</div><div class="revenue-summary">
      <section class="revenue-total"><h2>累计总收益</h2><strong>${money(sum(cny, 'amount'))}</strong><p>本月记账 ${money(month)}</p></section>
      ${panel('月收益目标（人民币）', goal ? '<p>' + money(goal) + ' · 完成 ' + percent(month / goal * 100) + '</p>' + dataBar('月收益目标', money(month) + ' / ' + money(goal), month / goal * 100) : empty('还没设月收益目标'), '', button('设置目标', 'revenueGoal'))}</div>` +
    '<div class="revenue-breakdowns">' + panel('各平台累计收益', breakdown(platforms, 'revenuePlatform', revenuePlatform, true), '人民币记账合计 · 点击平台筛选明细') +
    panel('按类别汇总', breakdown(categories, 'revenueCategory', revenueCategory)) + '</div>' +
    panel('收益明细', '<div class="revenue-records">' + records + '</div>',
      '当前显示 ' + entries.length + ' / ' + base.length + ' 笔' + (revenueCategory ? ' · ' + (revenueCategories[revenueCategory] || revenueCategory) : '') + (revenuePlatform ? ' · ' + revenuePlatform : ''));
};

const productionFormats = [
  ['trends', '趋势爆款改写', { source: '趋势爆款素材表。参考原观点，重写表达、例子和比喻。', style: '钩子 → 承诺 → 生活比喻 → 三步递进 → 反例 → 数字验证 → 口诀。', language: '中英文按期确定，横屏 16:9', voice: '随当期语言定', target: '' }],
  ['course', '课程改写', { source: '课程图片、大纲和文字稿。以文字稿为内容依据。', style: 'PPT 加火柴人。固定主角，按期调整配色和版式。', language: '英文，横屏 16:9', voice: 'Aria 女声', target: '' }],
  ['landlord', '科普改写', { source: '公开资料、事实核对和教学示例。', style: '白板手写，搭配卡片和关键步骤。', language: '英文，横屏 16:9', voice: '男声', target: '' }],
  ['news', '热点视频', { source: '具体公司或人物热点。素材对应内容。', style: '配音、字幕和画面逐句对应，呈现关键观点和数字。', language: '语言随选题定，横屏 16:9', voice: '随选题定', target: '' }]
];
const productionFields = { source: '来源', style: '形式', language: '语言与画幅', voice: '配音', target: '目标账号', schedule: '制作时间或频率' };
actions.queueStatus = value => {
  const [id, next] = value.split(':');
  if (!Object.hasOwn(queueStatuses, next)) return;
  const row = data.reviewQueue.find(item => item.id === Number(id));
  if (row) return reviewLocalVideo(row, next);
};
actions.editProduction = key => {
  const format = productionFormats.find(row => row[0] === key);
  if (!format) return;
  const [, name, defaults] = format;
  const values = { ...defaults, ...data.settings.productionFormats?.[key] };
  const dialog = $('editor');
  dialog.innerHTML = `<form><h2>${h(name)}</h2>
    <div class="form-grid">${Object.entries(productionFields).map(([fieldKey, label]) => fieldMarkup(field(fieldKey, label, ['source', 'style'].includes(fieldKey) ? 'textarea' : 'text'), values[fieldKey])).join('')}</div>
    <p class="form-error" role="alert" hidden></p><div class="row form-actions">${button('取消', 'close')}<button type="submit" class="primary">保存制作方案</button></div></form>`;
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    const values = new FormData(form);
    const plan = Object.fromEntries(Object.keys(productionFields).map(fieldKey => [fieldKey, String(values.get(fieldKey) || '').trim()]));
    submit.disabled = true;
    try {
      await persist(next => { (next.settings.productionFormats ||= {})[key] = plan; });
      dialog.close();
      status('已保存本地制作方案。');
    } catch (error) {
      const box = form.querySelector('.form-error');
      box.hidden = false;
      box.textContent = error.message;
    } finally { submit.disabled = false; }
  });
  dialog.showModal();
};
actions.previewVideo = id => {
  document.querySelector('.video-inline-player')?.pause();
  const row = data.reviewQueue.find(video => video.id === Number(id));
  if (!row) throw new Error('这条成片记录已经不存在。');
  if (row.digest && row.output) return previewLocalVideo(row);
  detailDialog('预览成片 · ' + row.title, `<p class="sub">选择这条记录对应的本机视频文件，在此窗口播放。</p>
    ${row.file_path ? '<p class="muted local-path">原记录：' + h(row.file_path) + '</p>' : ''}
    <div class="form-grid"><label>选择本机视频<input id="preview-file" type="file" accept="video/*,.mp4,.mov,.m4v,.webm"></label></div>
    <p id="preview-error" class="form-error" role="alert" hidden></p><video id="preview-player" class="preview-player" controls playsinline hidden></video>`);
  const dialog = $('editor');
  const player = $('preview-player');
  const message = $('preview-error');
  let objectUrl = '';
  function release() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
  }
  dialog.addEventListener('close', release, { once: true });
  player.addEventListener('error', () => {
    message.textContent = '无法播放此文件。可尝试使用浏览器支持的 MP4 或 WebM。';
    message.hidden = false;
  });
  $('preview-file').addEventListener('change', event => {
    const file = event.target.files[0];
    if (!file) return;
    release();
    message.hidden = true;
    objectUrl = URL.createObjectURL(file);
    player.src = objectUrl;
    player.hidden = false;
    player.load();
  });
};
renderers.automation = () => renderVideoDesk();
