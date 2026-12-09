'use strict';

let videoSetup;
let videoLoading = false;
let pendingVideoUpdate = false;
const jobLabels = { scheduled: '等待生成', running: '正在生成', done: '已入队', failed: '生成失败', cancelled: '已取消' };
const privacyLabels = { private: '私享', unlisted: '不公开列出', public: '公开' };
const localVideoJobs = () => data.settings.localVideo?.jobs || [];
const videoTime = text => {
  if (!text) return '—';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const part = type => parts.find(item => item.type === type)?.value || '00';
  return `${part('year')}/${part('month')}/${part('day')} ${part('hour')}:${part('minute')}`;
};
const toDateInput = ms => new Date(Date.now() + ms + 8 * 3600000).toISOString().slice(0, 16);
const dateValue = value => value ? new Date(value + ':00+08:00').toISOString() : '';
const dateInput = (label, name, value) => `<label>${label}<input type="datetime-local" name="${name}" value="${value}"></label>`;
const videoAccountLabel = row => row.name + ' · ' + row.platform;

async function reloadVideoData() {
  const startingTag = etag;
  const response = await fetch('/api/data');
  if (response.status === 401 && teamMode) { expireTeamSession(); return false; }
  if (!response.ok) throw new Error(await response.text());
  const nextTag = response.headers.get('ETag');
  if (nextTag === etag) return false;
  const next = normalize(await response.json());
  if (saving || etag !== startingTag || (teamMode && route === 'materials' && $('editor').open)) return false;
  data = next;
  etag = nextTag;
  return true;
}

async function loadVideoSetup() {
  const response = await fetch('/api/video/setup');
  if (response.status === 401 && teamMode) { expireTeamSession(); return null; }
  if (!response.ok) throw new Error('本机视频服务未启动或需要重新启动工作台。');
  return response.json();
}

async function refreshVideoPage() {
  if (!data || (teamMode && !teamUser) || document.hidden) return;
  if (route === 'home') {
    const mark = document.querySelector('.home-welcome-mark');
    const emoji = homeWelcomeEmoji();
    if (mark && mark.textContent !== emoji) mark.textContent = emoji;
  }
  if (teamMode && route === 'materials' && materialLibraryView === 'seed' && !videoLoading && !saving && !$('editor').open && document.activeElement?.id !== 'material-search') {
    videoLoading = true;
    try {
      if (await reloadVideoData() && route === 'materials' && !$('editor').open) render();
    } catch (error) { status(error.message, true); }
    finally { videoLoading = false; }
    return;
  }
  if (!['home','create','automation'].includes(route) || videoLoading || pendingVideoUpdate || saving || $('editor').open) return;
  videoLoading = true;
  try {
    const changed = await reloadVideoData();
    if (!data) return;
    if (route === 'home') {
      const setup = await loadVideoSetup().catch(() => null);
      const setupChanged = JSON.stringify(setup?.connection || {}) !== JSON.stringify(videoSetup?.connection || {});
      if (setup) videoSetup = setup;
      if ((changed || setupChanged) && route === 'home') render();
      return;
    }
    if (route === 'create') {
      const recent = document.querySelector('.create-side-section');
      if (changed && recent && !recent.contains(document.activeElement)) recent.outerHTML = homeRecentCompact();
      notifyPackageReady();
      return;
    }
    if (route !== 'automation') return;
    const setup = await loadVideoSetup();
    if (!setup) return;
    const setupChanged = JSON.stringify(setup) !== JSON.stringify(videoSetup);
    videoSetup = setup;
    if ((changed || setupChanged || videoNeedsRender) && route === 'automation' && !$('editor').open) {
      videoNeedsRender = false;
      const player = document.querySelector('.video-inline-player');
      render();
      const replacement = document.querySelector('.video-inline-player');
      if (player && replacement && player.getAttribute('src') === replacement.getAttribute('src')) replacement.replaceWith(player);
    }
    await refreshVisibleVideoProgress();
  } catch (err) {
    if (!videoSetup && route === 'automation') status(err.message, true);
  } finally { videoLoading = false; }
}

setInterval(refreshVideoPage, 3500);

const knownDoneJobs = new Set();
function notifyPackageReady() {
  for (const job of localVideoJobs()) {
    if (job.state !== 'done' || !job.queueId || knownDoneJobs.has(job.id)) continue;
    knownDoneJobs.add(job.id);
    const fresh = !job.finishedAt || Date.now() - Date.parse(job.finishedAt) < 600000;
    const row = videoRow(job.queueId);
    if (fresh && row) status(`📦 发布包已就绪：《${row.title}》。审核锁定后可在视频管理发布，下方「最近生成」可查看发布包。`);
  }
}

async function videoRequest(endpoint, body) {
  if (pendingVideoUpdate || saving) throw new Error('已有保存操作，请稍后再试');
  pendingVideoUpdate = true;
  try {
    const response = await fetch('/api/video/' + endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(await response.text());
    const receipt = await response.json();
    await reloadVideoData();
    if (!data) throw new Error('登录已过期，请重新登录。');
    if (document.querySelector('#video-create-dialog')?.open && typeof flowRender === 'function') flowRender();
    else render();
    return receipt;
  } finally { pendingVideoUpdate = false; }
}

function youtubeConnectionPanel() {
  const accounts = scopedAccounts();
  const byPlatform = name => accounts.filter(row => knownPlatform(row.platform) === name);
  const channels = byPlatform('YouTube');
  const connected = id => Boolean(videoSetup?.connection[id]);
  const check = '<svg class="conn-check" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const state = (tone, label) => `<span class="tag state-tag conn-state" data-tone="${tone}">${tone === 'green' ? check : ''}${h(label)}</span>`;
  const caret = '<svg class="conn-caret" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 8l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const okCount = channels.filter(row => connected(row.id)).length;
  const ytStatus = !channels.length ? state('neutral', '暂无账号') :
    okCount === channels.length ? state('green', '已连接') :
    okCount ? state('amber', '部分连接') : state('neutral', '未连接');
  const accountList = (rows, rowBody) => rows.length
    ? '<ul class="conn-accounts">' + rows.map(rowBody).join('') + '</ul>'
    : '<p class="conn-empty muted">暂无账号</p>';
  const youtubeRow = row => {
    const on = connected(row.id);
    const action = on
      ? button('取消授权', 'disconnectYoutube', row.id, 'conn-danger')
      : button('连接', 'connectYoutube', row.id, 'conn-action');
    return `<li class="conn-account"><span class="conn-name">${h(row.name)}</span>${state(on ? 'green' : 'neutral', on ? '已授权' : '未授权')}<span class="conn-slot">${action}</span></li>`;
  };
  const plainRow = row => `<li class="conn-account"><span class="conn-name">${h(row.name)}</span></li>`;
  const brand = name => `<span class="conn-brand">${platformBadge(name, true)}<span class="conn-name">${h(name)}</span></span>`;
  const expandable = (name, status, body) => `<details class="conn-item">
      <summary class="conn-head">${brand(name)}${status}${caret}</summary>
      <div class="conn-body">${body}</div>
    </details>`;
  const noCaret = '<span class="conn-caret-ph" aria-hidden="true"></span>';
  const simple = (name, status) => `<div class="conn-item"><div class="conn-head">${brand(name)}${status}${noCaret}</div></div>`;
  const tiktokRows = byPlatform('TikTok');
  const tiktokBody = accountList(tiktokRows, plainRow) +
    '<p class="conn-empty muted">发布方式在成片的「人工发布包」里选择，也可从下方直接跳转上传。</p>' +
    `<div class="row conn-links">${deskLink(publishingStudios.TikTok[1], '跳转 TikTok Studio')}</div>`;
  return panel('平台上传', '<div class="conn-list">' +
    expandable('YouTube', ytStatus, accountList(channels, youtubeRow)) +
    expandable('TikTok', `<span class="conn-count">${tiktokRows.length ? tiktokRows.length + ' 个账号' : '暂无账号'}</span>`, tiktokBody) +
    simple('Instagram', state('neutral', '未接入')) +
    simple('Facebook', state('neutral', '未接入')) +
    '</div>', '', button('授权设置', 'youtubeHelp'));
}

function videoForm(title, content, submitTitle, run, formClass = '') {
  const dialog = $('editor');
  dialog.innerHTML = `<form${formClass ? ' class="' + formClass + '"' : ''}><h2>${h(title)}</h2>${content}<p class="form-error" role="alert" hidden></p>
    <div class="row form-actions">${button('取消', 'close')}<button class="primary" type="submit">${h(submitTitle)}</button></div></form>`;
  const form = dialog.querySelector('form');
  form.addEventListener('change', event => {
    const prep = form.querySelector('[data-video-prep]');
    if (event.target.name === 'account' && prep) {
      prep.innerHTML = videoCheckForm('before', event.target.value, new FormData(form).getAll('videoChecks').map(Number));
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    const feedback = form.querySelector('.form-error');
    submit.disabled = true;
    feedback.hidden = true;
    try {
      const message = await run(new FormData(form));
      dialog.close();
      status(message);
    } catch (err) {
      feedback.textContent = err.message;
      feedback.hidden = false;
    } finally { submit.disabled = false; }
  });
  if (!dialog.open) dialog.showModal();
}

const contentFields = `<label>面向儿童<select name="kids" required><option value="">请选择</option><option value="yes">是</option><option value="no">否</option></select></label>
  <label>需要申报真实感合成内容<select name="synthetic" required><option value="">请选择</option><option value="yes">是</option><option value="no">否</option></select></label>`;

function topicReference(topic, withLabel = true) {
  if (!topic) return '';
  const url = safeUrl(topic.url);
  return `<p class="sub">${withLabel ? '参考选题 · ' : ''}${h(topic.title)}${url ? ` · <a href="${h(url)}" target="_blank" rel="noopener noreferrer">打开来源</a>` : ''}</p>`;
}
function materialCover(url) {
  const value = safeUrl(url);
  if (!value) return '';
  const yt = value.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (yt) return 'https://i.ytimg.com/vi/' + yt[1] + '/hqdefault.jpg';
  return /\.(?:jpe?g|png|webp|gif)(?:[?#].*)?$/i.test(value) ? value : '';
}

let materialsPanel;

async function refreshMaterialChoices(panel, force = false) {
  if (!panel || panel.loading || !panel.element.isConnected) return;
  panel.loading = true;
  const refresh = panel.element.querySelector('[data-material-refresh]');
  if (refresh) refresh.disabled = true;
  try {
    const res = await fetch('/api/video/materials' + (force ? '?refresh=1' : ''));
    if (!res.ok) throw new Error(await res.text());
    const sheet = await res.json();
    const lastRead = `${sheet.today} · ${sheet.items.length} 条 · 最近读取 ${videoTime(sheet.checkedAt)}`;
    const status = panel.element.querySelector('[role=status]');
    if (status) status.textContent = sheet.warning ? lastRead + ' · 本次刷新失败，显示上次结果。' + sheet.warning : lastRead;
    const items = sheet.items.slice().sort((a, b) => Number(!materialCover(b.url)) - Number(!materialCover(a.url)));
    if (panel.rows && JSON.stringify(panel.rows) === JSON.stringify(items)) return;
    panel.rows = items;
    panel.element.querySelector('ul').innerHTML = items.map((row, i) => `<li>
      <b>${h(row.title)}</b>
      <p class="sub">${[row.category, row.platform, row.channel, row.views && '播放 ' + row.views].filter(Boolean).map(h).join(' · ')}</p>
      ${topicReference({ ...row, title: row.originalTitle && row.originalTitle !== row.title ? row.originalTitle : '原视频' })}
      ${button('选用此题', panel.pick ? 'useComposerTopic' : 'useMaterialTopic', i, 'primary')}
      </li>`).join('');
    if (!items.length) panel.element.querySelector('ul').innerHTML = '<li>表格里暂无今天的素材。</li>';
  } catch (err) {
    panel.rows = undefined;
    panel.element.querySelector('ul').replaceChildren();
    const status = panel.element.querySelector('[role=status]');
    if (status) status.textContent = err.message;
  } finally {
    panel.loading = false;
    if (refresh) refresh.disabled = false;
  }
}

let composerDraftSnapshot;
function captureTaskFormDraft() {
  const form = $('editor')?.querySelector('form.task-form');
  if (!form) return {};
  const values = new FormData(form);
  return {
    accountId: values.get('account') || '',
    cadence: values.get('cadence'),
    runAt: values.get('runAt') || '',
    repeatDays: values.get('repeatDays'),
    publishClock: values.get('publishClock') || '',
    madeForKids: values.get('kids') === 'yes' ? true : values.get('kids') === 'no' ? false : undefined,
    containsSyntheticMedia: values.get('synthetic') === 'yes' ? true : values.get('synthetic') === 'no' ? false : undefined,
    confirmPublish: values.has('confirmPublish'),
    autoTopic: values.has('autoTopic'),
    direction: values.get('direction'),
    spec: values.get('spec') || '',
    title: String(values.get('title') || ''),
    narration: String(values.get('narration') || ''),
    module: values.get('module'),
    styleId: values.get('styleId') || '',
    duration: values.get('targetSeconds'),
    ratio: values.get('ratio') || '',
    language: values.get('language') || '',
    preparationChecks: values.getAll('videoChecks').map(Number),
  };
}
function openMaterialsDialog(pick = false) {
  detailDialog(pick ? '选用已有选题' : '从今日素材选题', `<section id="today-materials">
    <div class="today-materials-head"><span>今日可用选题</span></div>
    <ul class="dash-list"></ul>
    </section>`);
  const panel = { element: $('today-materials'), pick };
  materialsPanel = panel;
  const dialog = $('editor');
  const timer = setInterval(() => {
    if (!dialog.open || !panel.element.isConnected) { clearInterval(timer); return; }
    refreshMaterialChoices(panel);
  }, 60_000);
  refreshMaterialChoices(panel);
};

actions.todayMaterials = () => openMaterialsDialog(false);
actions.refreshMaterialChoices = () => refreshMaterialChoices(materialsPanel, true);
actions.videoJob = async value => {
  const [id, action] = value.split(':');
  await videoRequest('job/' + id, { action });
  status(action === 'cancel' ? '已取消排程。' : '已重新排队。');
};

actions.youtubeHelp = () => detailDialog('YouTube 授权',
  '<p class="sub">登录自己的 ORIN 成员账号，在账号管理找到对应的 YouTube 运营账号，点击「连接 YouTube」并选择频道。</p>' +
  '<p class="sub">可以分别绑定多个频道。若提示部署端未配置网页 OAuth，请联系管理员。</p>', button('去账号管理','nav','accounts'));

function localPlayer(row) {
  return `<video class="preview-player" controls playsinline preload="metadata" src="/api/video/media/${h(row.output)}"></video>`;
}

function previewLocalVideo(row) {
  detailDialog('预览成片 · ' + row.title, localPlayer(row) + '<p class="sub">播放确认内容、声音和字幕后再进行审核。</p>',
    row.status === 'pending' ? button('进入审核', 'queueStatus', row.id + ':approved', 'primary') : '');
}

async function reviewLocalVideo(row, next) {
  if (next === 'rejected') {
    return videoForm('打回修改 · ' + row.title,
      '<div class="form-grid"><label>打回原因<textarea name="reason" rows="4" required maxlength="500"></textarea></label></div>', '确认打回', async values => {
        await videoRequest('review/' + row.id, { status: 'rejected', reason: values.get('reason') });
        return '已打回，原因已保存。';
      });
  }
  if (next === 'pending') {
    await videoRequest('review/' + row.id, { status: next });
    selectVideoLane('review', 'video:' + row.id);
    status('成片状态已更新。');
    return;
  }
  const target = account(row.account_id);
  if (!target) throw new Error('请先选择目标账号。');
  if (!row.digest) throw new Error('请先关联成片文件。');
  videoForm('人工审核 · ' + row.title, localPlayer(row) +
    '<p class="sub">审核将锁定 v' + h(row.mediaVersion || 1) + ' · ' + h(videoAccountLabel(target)) + '。</p>' +
    videoCheckForm('publish', target.id, row.publishChecks) +
    '<label class="row"><input type="checkbox" name="confirmed" required>我已观看成片，核对画面、配音、字幕与内容，可以通过审核。</label>' +
    (row.publishState === 'waiting' ? '<div class="form-grid">' + contentFields + '</div>' : ''), '确认通过', async values => {
      await videoRequest('review/' + row.id, { status: 'approved', accountId: target.id, digest: row.digest, version: row.mediaVersion || 1,
        confirm: values.has('confirmed'), publishChecks: values.getAll('videoChecks').map(Number), madeForKids: values.get('kids') === 'yes', containsSyntheticMedia: values.get('synthetic') === 'yes' });
      selectVideoLane('publish', 'video:' + row.id);
      return '审核已通过，成片版本和目标账号已锁定。';
    });
}

actions.scheduleVideoUpload = id => {
  const row = data.reviewQueue.find(item => item.id === Number(id));
  const target = row && account(row.account_id);
  if (!target || !videoSetup?.connection[target.id]) throw new Error('请先为这个 YouTube 频道绑定上传授权。');
  const plan = publishPlan(row);
  videoForm('安排 YouTube 上传', `<p class="sub">目标频道：${h(target.name)}。原生排期会提前上传私享视频，经过平台确认后由 YouTube 到时公开。</p><div class="form-grid">
    <label>上传方式<select name="mode">${taskOptions([['now','立即上传'],['scheduled','ORIN 到点上传'],['native','提前上传，由 YouTube 定时公开']],plan?.nativePublishAt ? 'native' : plan ? 'scheduled' : 'now')}</select></label>
    ${dateInput('上传或公开时间（北京时间）', 'at', plan ? shanghaiInput(plan.nativePublishAt || plan.at) : toDateInput(45 * 60000))}
    <label>可见性<select name="privacy">${taskOptions(Object.entries(privacyLabels),plan?.privacy || 'private')}</select></label>
    <label>标题<input name="title" maxlength="100" required value="${h(Array.from(row.publishTitle || row.title).slice(0,100).join(''))}"></label>
    <label>发布文案<textarea name="description" maxlength="4800" rows="4">${h(row.description || '')}</textarea></label>
    <label>标签（逗号分隔）<input name="tags" value="${h((row.tags || []).join(', '))}"></label>
    ${contentFields}</div><label class="row"><input type="checkbox" name="confirm" required>授权向该频道上传此审核版本，并按所选可见性发布。</label>`, '确认上传安排', async values => {
      const mode = values.get('mode');
      if (mode === 'native' && values.get('privacy') !== 'public') throw new Error('YouTube 原生排期到时公开，请选择「公开」并确认。');
      await videoRequest('publish/' + row.id, { now:mode === 'now', native:mode === 'native',
        publishAt:mode === 'now' ? '' : dateValue(values.get('at')), privacy:values.get('privacy'),
        title:values.get('title'), description:values.get('description'), tags:String(values.get('tags') || '').split(/[,，]/),
        confirm:values.has('confirm'), madeForKids:values.get('kids') === 'yes', containsSyntheticMedia:values.get('synthetic') === 'yes' });
      return mode === 'native' ? '已进入提前上传队列，等待 YouTube 排期确认。' :
        mode === 'now' ? '已进入 YouTube 上传队列。' : '已保存 ORIN 定时上传安排。';
    });
};

actions.verifyYoutubeUpload = async id => {
  await videoRequest('verify-youtube/' + id, {});
  status('已查询 YouTube，结果见平台回执。');
};

const publishingStudios = {
  YouTube:['YouTube Studio','https://studio.youtube.com/'],
  TikTok:['TikTok Studio','https://www.tiktok.com/tiktokstudio/upload'],
  Instagram:['Meta Business Suite','https://business.facebook.com/latest/'],
  Facebook:['Meta Business Suite','https://business.facebook.com/latest/']
};

const asHashtag = tag => '#' + String(tag).replace(/^#+/, '').trim();

function loadVideoMetaOnce(id) {
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return Promise.resolve(null);
  if (Object.hasOwn(videoMeta, id)) return Promise.resolve(videoMeta[id]);
  if (!videoMetaLoading.has(id)) {
    videoMetaLoading.add(id);
    fetch('/api/video/meta/' + id).then(res => res.ok ? res.json() : null).then(meta => {
      videoMeta[id] = meta;
      videoMetaLoading.delete(id);
    }).catch(() => { videoMeta[id] = null; videoMetaLoading.delete(id); });
  }
  return new Promise(resolve => {
    const timer = setInterval(() => {
      if (!videoMetaLoading.has(id)) { clearInterval(timer); resolve(videoMeta[id] ?? null); }
    }, 200);
  });
}

function platformPackage(platform, row, meta) {
  const title = String(row.publishTitle || meta?.title || row.title || '');
  const description = String(row.description || meta?.description || '');
  const tags = (Array.isArray(row.tags) && row.tags.length ? row.tags : Array.isArray(meta?.tags) ? meta.tags : [])
    .map(tag => String(tag).trim()).filter(Boolean);
  const titleLen = Array.from(title).length;
  const descLen = Array.from(description).length;
  const warnings = [];
  if (!row.output) warnings.push('尚未关联本机成片，发布包不完整。');
  if (!title) warnings.push('标题为空，请先在审核或任务编辑中补齐。');
  if (!description) warnings.push('简介为空：成片 publish.json 未产出发布文案，请在审核或任务编辑中补齐。');
  if (!tags.length) warnings.push('标签为空：成片 publish.json 未产出标签，请在审核或任务编辑中补齐。');
  if (platform === 'YouTube') {
    if (titleLen > 100) warnings.push(`标题超出 YouTube 上限（${titleLen}/100 个字符），上传时会被截断。`);
    if (descLen > 4800) warnings.push(`简介超出上限（${descLen}/4800），上传时会被截断。`);
    if (tags.length > 8) warnings.push(`标签共 ${tags.length} 个，超出 8 个，上传时仅取前 8 个。`);
  } else if (platform === 'TikTok') {
    const captionLen = Array.from([title, description, tags.map(asHashtag).join(' ')].filter(Boolean).join('\n\n')).length;
    if (captionLen > 2200) warnings.push(`TikTok 文案超出建议上限（${captionLen}/2200），请精简。`);
  } else if (platform === 'Instagram') {
    if (tags.length > 30) warnings.push(`标签共 ${tags.length} 个，Instagram 建议不超过 30 个，下方文案取前 30 个。`);
  }
  const revised = Boolean(meta?.title) && Boolean(row.publishTitle) && row.publishTitle !== meta.title;
  return { platform, studio: publishingStudios[platform], title, description, tags, titleLen, descLen, warnings, revised };
}

function parseSrtCues(text) {
  if (!text) return [];
  const cues = [];
  for (const block of String(text).replace(/\r/g, '').split('\n\n')) {
    const lines = block.split('\n').filter(Boolean);
    const m = lines[1] && lines[1].match(/(\d{1,2}):(\d{2}):(\d{2})[,.]\d+\s*-->/);
    if (!m) continue;
    cues.push({ at: (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]), text: lines.slice(2).join(' ') });
  }
  return cues;
}

const chapterStamp = at => {
  const t = Math.round(at), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(s).padStart(2, '0');
};

function chaptersFromSrt(cues, scenes) {
  if (!cues.length || !Array.isArray(scenes) || scenes.length < 3) return null;
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const chapters = [];
  let ci = 0;
  for (const scene of scenes) {
    const target = norm(scene.narration || '').slice(0, 30);
    if (!target) continue;
    let j = ci;
    while (j < cues.length && !norm(cues[j].text).includes(target)) j++;
    if (j >= cues.length) break;
    chapters.push({ at: cues[j].at, title: scene.heading || scene.title || ('Chapter ' + (chapters.length + 1)) });
    ci = j + 1;
  }
  if (chapters.length < 3) return null;
  chapters[0].at = 0;
  const out = [chapters[0]];
  for (const ch of chapters.slice(1)) if (ch.at - out.at(-1).at >= 10) out.push(ch);
  return out.length >= 3 ? out : null;
}

function publishPackageBody(row, meta, pack, mode, extras = {}) {
  const cues = parseSrtCues(extras.srtText);
  const chapters = pack.platform === 'YouTube' ? chaptersFromSrt(cues, extras.scriptSpec?.scenes) : null;
  const tagLine = pack.tags.map(asHashtag).join(' ');
  const youtubeTags = pack.tags.slice(0, 8).map(tag => tag.slice(0, 45)).join(', ');
  const igCaption = [pack.title, pack.description, pack.tags.slice(0, 30).map(asHashtag).join(' ')].filter(Boolean).join('\n\n');
  const tiktokCaption = [pack.title, pack.description, tagLine].filter(Boolean).join('\n\n');
  const facebookCaption = [pack.description, tagLine].filter(Boolean).join('\n\n');
  const sources = (meta?.sources || []).map(url => { const safe = safeUrl(url); return safe ? deskLink(safe, new URL(safe).hostname) : ''; }).filter(Boolean).join(' · ');
  const head = `<div class="video-meta-strip">
    <span class="video-target">${pack.platform ? platformBadge(pack.platform, true) : ''}<strong>${h(account(row.account_id)?.name || '—')}</strong></span>
    <span class="video-chips">${videoChip('版本', 'v' + (row.mediaVersion || 1))}${videoChip('时长', meta?.duration != null ? Number(meta.duration).toFixed(1) + ' 秒' : '')}${cues.length ? videoChip('字幕', cues.length + ' 条') : ''}${mode === 'preview' ? videoChip('模式', '预览') : ''}</span>
  </div>
  ${pack.warnings.map(text => videoBanner(text, 'amber')).join('')}${pack.revised ? videoBanner('发布文案已在审核中人工修订，以上传版本为准。', 'blue') : ''}`;
  const downloads = `<div class="row video-actions video-actions-main"><a href="/api/video/media/${h(row.output)}" download>下载成片</a>${meta?.cover ? `<a href="/api/video/cover/${h(row.output)}" download>下载封面</a>` : ''}${cues.length ? `<a href="/api/video/artifact/${h(row.output)}/final.srt" download>下载字幕 SRT</a>` : ''}${pack.studio ? deskLink(pack.studio[1],'打开 ' + pack.studio[0]) : ''}</div>`;
  let body;
  if (pack.platform === 'TikTok') {
    body = `<label>发布文案（标签并入文案）<textarea rows="8" readonly>${h(tiktokCaption)}</textarea></label>`;
  } else if (pack.platform === 'Instagram') {
    body = `<label>Reels 文案（标签 ≤30 个）<textarea rows="8" readonly>${h(igCaption)}</textarea></label>`;
  } else if (pack.platform === 'Facebook') {
    body = `<label>标题<input readonly value="${h(pack.title)}"></label><label>文案（标签转为话题）<textarea rows="6" readonly>${h(facebookCaption)}</textarea></label>`;
  } else {
    const fullDesc = pack.description + (chapters ? '\n\n' + chapters.map(ch => chapterStamp(ch.at) + ' ' + ch.title).join('\n') : '');
    const fullDescLen = Array.from(fullDesc).length;
    body = `<label>标题（${pack.titleLen}/100）<input readonly value="${h(pack.title)}"></label>
    <label>简介（${fullDescLen}/4800）${chapters ? '<span class="section-note">已附章节时间戳（SRT 自动生成）</span>' : ''}<textarea rows="${chapters ? 10 : 6}" readonly>${h(fullDesc)}</textarea></label>
    <label>标签（取前 8 个 · 每个 ≤45 字符）<textarea rows="2" readonly>${h(youtubeTags)}</textarea></label>`;
  }
  const checks = (meta?.qc?.technical_checks || meta?.publishStatus || sources)
    ? videoSection('成片核对', '', `<dl class="video-evidence">
    ${meta?.qc?.technical_checks ? videoEvidence('技术检查', h(meta.qc.technical_checks)) : ''}
    ${meta?.publishStatus ? videoEvidence('发布状态', h(meta.publishStatus)) : ''}
    ${sources ? videoEvidence('参考来源', sources) : ''}
  </dl>`) : '';
  return `<div class="pack-body">${head + downloads + videoSection('发布内容', '', body) + checks}</div>`;
}

const loadVideoArtifacts = async output => Promise.all([
  fetch('/api/video/artifact/' + output + '/final.srt').then(r => r.ok ? r.text() : '').catch(() => ''),
  fetch('/api/video/artifact/' + output + '/script.json').then(r => r.ok ? r.json() : null).catch(() => null)
]);

actions.videoPublishPackage = async id => {
  const row = videoRow(id);
  if (!row?.reviewLock || !row.output) throw new Error('先审核并锁定成片版本');
  const [meta, srtText, scriptSpec] = await Promise.all([loadVideoMetaOnce(row.output), loadVideoArtifacts(row.output)]).then(([m, a]) => [m, ...a]);
  const target = account(row.account_id);
  const platform = Object.keys(publishingStudios).find(name => name.toLowerCase() === target?.platform?.toLowerCase());
  detailDialog('人工发布包', publishPackageBody(row, meta, platformPackage(platform, row, meta), 'formal', { srtText, scriptSpec }),
    button('回填发布结果','writeVideoReceipt',row.id));
};

actions.previewVideoPublishPackage = async id => {
  const row = videoRow(id);
  if (!row?.output) throw new Error('该记录尚未关联本机成片。');
  const [meta, srtText, scriptSpec] = await Promise.all([loadVideoMetaOnce(row.output), loadVideoArtifacts(row.output)]).then(([m, a]) => [m, ...a]);
  const target = account(row.account_id);
  const platform = Object.keys(publishingStudios).find(name => name.toLowerCase() === target?.platform?.toLowerCase());
  detailDialog('发布包预览', publishPackageBody(row, meta, platformPackage(platform, row, meta), 'preview', { srtText, scriptSpec }));
};

actions.openVideoDispatch = () => {
  const rows = data.reviewQueue.filter(inScope).filter(row => row.status === 'approved' || row.youtube?.state === 'scheduled');
  const dialog = $('editor');
  dialog.innerHTML = '<form class="dispatch-form">' +
    '<div class="dispatch-head"><h2>任务调度</h2>' +
      '<p class="sub">用一句话描述选题、制作与发布节奏，AI 会解析成可预览的定时任务。</p></div>' +
    '<section class="form-section">' +
      '<h3 class="form-section-title">AI 制作与发布指令<span class="section-note">支持自然语言</span></h3>' +
      '<div class="dispatch-input">' +
        '<label class="visually-hidden" for="dispatch-command">AI 制作与发布指令</label>' +
        '<textarea id="dispatch-command" name="command" rows="4" maxlength="1200" required placeholder="每天上午 8 点，为我的频道自动选题，生成英文竖屏视频，审核通过后晚上 9 点发布"></textarea>' +
        '<p class="dispatch-hint">可写明时间、语言、画幅、审核与发布条件；提交前会先生成任务预览。</p>' +
      '</div>' +
    '</section>' +
    '<div class="dispatch-plans">' + panel('发布计划及待安排成片', list(rows.map(row => h(row.title) + ' · ' + h(deskVideoState(row)[0]) + ' ' +
      button('查看','selectVideo','video:' + row.id)))) + '</div>' +
    '<p class="form-error" role="alert" hidden></p><div class="row form-actions">' +
    button('关闭','close') + '<button class="primary" type="submit">解析并预览任务</button></div></form>';
  if (!dialog.open) dialog.showModal();
  const preview = dialog.querySelector('form');
  preview.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = preview.querySelector('[type="submit"]');
    const feedback = preview.querySelector('.form-error');
    submit.disabled = true;
    feedback.hidden = true;
    try {
      const response = await fetch('/api/video/prompt', {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text:preview.elements.command.value})});
      if (!response.ok) throw new Error(await response.text());
      const draft = await response.json();
      if (!draft.autoTopic && !draft.spec && draft.language !== 'zh-CN' && draft.topic) {
        const response = await fetch('/api/video/draft', {method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({text:draft.text})});
        if (!response.ok) throw new Error(await response.text());
        Object.assign(draft, await response.json());
      }
      const style = (data.settings?.orinStyles?.styles || []).filter(item => item.name && draft.text.includes(item.name));
      if (style.length === 1) draft.styleId = style[0].id;
      if (draft.language === 'zh-CN') draft.scriptOnly = true;
      await openTaskComposer(draft);
    } catch (problem) {
      feedback.textContent = problem.message;
      feedback.hidden = false;
    } finally { submit.disabled = false; }
  });
};

actions.pauseVideoUpload = async id => {
  await videoRequest('pause/' + id, {});
  status('已取消上传计划。');
};
actions.removeLocalVideo = async id => {
  if (!confirm('确认从待审核工作台移除成片？本地输出文件会保留。')) return;
  await videoRequest('remove/' + id, {});
  status('已从队列移除。');
};

actions.videoTarget = id => {
  const row = videoRow(id);
  if (!row) return;
  videoForm('设置目标账号', '<div class="form-grid">' + fieldMarkup(field('accountId','目标账号','account',{required:true}), row.account_id) + '</div>',
    '保存目标账号', async values => {
      await videoRequest('target/' + row.id, { accountId: Number(values.get('accountId')) });
      return '目标账号已更新。';
    });
};

const videoTabs = { all: '全部', generating: '生成中', review: '待审核', publish: '待发布', published: '已发布', failed: '失败任务' };
const channelDraftTabs = { all: '全部草稿', scheduled: '待生成', generating: '生成中', review: '待审核', publish: '待发布', ready: '已入队', failed: '失败', cancelled: '已取消' };
const savedChannelDraftTab = typeof sessionStorage === 'undefined' ? '' : sessionStorage.getItem('orin-channel-draft-tab');
let channelDraftTab = Object.hasOwn(channelDraftTabs, savedChannelDraftTab) ? savedChannelDraftTab : 'all';
let videoTab = 'all';
let videoDrawerKey = '';
let nlDraft = '';
let nlBusy = false;
const homeVideoOptions = { ratio: '16:9', language: 'en-US', direction: 'auto', module: 'slideshow', duration: '60', styleId: null };
let homePromptSource = 'idea';
const homePromptOptimization = { busy:false, original:'', provider:'', error:'' };
const videoModuleNames = { slideshow: '图文轻动效', whiteboard_basic: '基础白板', stickman_story: '火柴人动作故事', pet_cartoon: '二维宠物动作', media_montage: '授权素材混剪' };
let videoNeedsRender = false;
let videoSelected = new Set();
let videoBatchMode = false;
let videoSort = 'updated';
let videoSearchQuery = '';
let videoAccountFilter = '';
let videoView = 'list';
let videoPage = 1;

const videoMeta = {};
const videoMetaLoading = new Set();
const linkDomains = { github: ['github.com'], drive: ['drive.google.com', 'docs.google.com'] };
const defaultLinks = { github: 'https://github.com/ziyuw661-stack/video-workflow', drive: '' };
const videoRow = id => data.reviewQueue.find(row => row.id === Number(id));
const publishPlan = row => row.uploadPlan || localVideoJobs().find(job => job.id === row.localJobId)?.publish;
const deskLink = (href, label) => `<a href="${h(href)}" target="_blank" rel="noopener noreferrer">${h(label)}</a>`;
const videoEvidence = (term, body) => `<div><dt>${h(term)}</dt><dd>${body}</dd></div>`;
const publishedYoutubeId = row => row?.status === 'published' ? youtubeVideoId(row.receipt?.url || row.youtube_url || '') : '';

function selectVideoLane(lane, id = '') {
  if (route === 'channelPublish') {
    channelPublishTab = 'drafts';
    channelDraftTab = Object.hasOwn(channelDraftTabs, lane) ? lane : 'all';
    videoDrawerKey = videoTaskEntries('all', selectedChannelId, true).some(entry => entry.key === id) ? id : '';
    render();
    return;
  }
  videoTab = Object.hasOwn(videoTabs, lane) ? lane : 'all';
  videoDrawerKey = id;
  render();
}

function validServiceLink(text, key) {
  if (!text) return '';
  try {
    const url = new URL(text);
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password && linkDomains[key].includes(url.hostname)) return url.href;
  } catch { /* The caller displays the validation error. */ }
  throw new Error('请填写 ' + (key === 'github' ? 'GitHub' : 'Google Drive') + ' 的 HTTPS 链接。');
}
function storedServiceLink(value, key) {
  try { return validServiceLink(value, key); } catch { return ''; }
}

function linkEditor(title, values, save) {
  videoForm(title, `<div class="form-grid"><label>GitHub 仓库或文件链接<input type="url" name="github" maxlength="2048" value="${h(values.github)}" placeholder="https://github.com/…"></label>
    <label>Google Drive 文件夹或文件链接<input type="url" name="drive" maxlength="2048" value="${h(values.drive)}" placeholder="https://drive.google.com/…"></label></div>`,
    '保存链接', async fields => {
      await save(Object.fromEntries(Object.keys(linkDomains).map(key => [key, validServiceLink(String(fields.get(key) || '').trim(), key)])));
      return '链接已保存。';
    });
}

const globalIntegrationLinks = () => ({ ...defaultLinks, ...data.settings.videoLinks });
actions.editVideoIntegrations = () => linkEditor('项目链接', globalIntegrationLinks(), links => persist(next => { next.settings.videoLinks = links; }));
actions.editVideoLinks = id => {
  const row = videoRow(id);
  if (row) linkEditor('任务关联链接', row.links || {}, links => videoRequest('links/' + row.id, links));
};
function integrationPanel() {
  const links = Object.fromEntries(Object.entries(globalIntegrationLinks()).filter(([key]) => Object.hasOwn(linkDomains,key)).map(([key,value]) => [key,storedServiceLink(value,key)]));
  return panel('项目链接', '<div class="row">' +
    (links.github ? deskLink(links.github, '打开 GitHub 仓库') : 'GitHub 未配置') +
    (links.drive ? deskLink(links.drive, '打开 Google Drive') : 'Google Drive 未配置') +
    '</div>', '工作台保存链接，文件与代码在其原位置管理。', button('编辑项目链接', 'editVideoIntegrations'));
}

actions.attachVideo = id => {
  const row = videoRow(id);
  if (!row) return;
  videoForm('关联 MP4 · ' + row.title,
    '<div class="form-grid"><label>本机 MP4 文件<input type="file" name="file" accept=".mp4,video/mp4" required></label></div>' +
    '<p class="sub">工作台会保存本机副本。替换成片会撤销原审核和上传安排。</p>', '保存成片', async values => {
      const file = values.get('file');
      if (!file?.size || !/\.mp4$/i.test(file.name)) throw new Error('请选择有效的 MP4。');
      pendingVideoUpdate = true;
      try {
        const response = await fetch('/api/video/attach/' + row.id, { method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: file });
        if (!response.ok) throw new Error(await response.text());
        await reloadVideoData();
        if (!data) throw new Error('登录已过期，请重新登录。');
        selectVideoLane('review', 'video:' + row.id);
        return '已保存成片，等待审核。';
      } finally { pendingVideoUpdate = false; }
    });
};

actions.writeVideoReceipt = id => {
  const row = videoRow(id);
  const target = row?.reviewLock;
  if (!target) throw new Error('请先完成成片与目标账号审核。');
  videoForm('回填发布结果', `<p class="sub">${h(row.title)} · ${h(target.platform)} · ${h(target.accountName)}</p><div class="form-grid">
    <label>视频链接<input type="url" name="url" required maxlength="2048"></label><label>平台视频 ID（可选）<input name="platformId" maxlength="100"></label>
    ${dateInput('实际发布时间（北京时间）', 'at', toDateInput(0))}
    <label>实际可见性<select name="privacy">${Object.entries(privacyLabels).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label></div>
    <label class="row"><input type="checkbox" name="confirm" required>已在该频道核实发布结果</label>`, '保存发布结果', async values => {
      await videoRequest('receipt/' + row.id, { url: values.get('url'), platformId: values.get('platformId'),
        publishedAt: dateValue(values.get('at')), privacy: values.get('privacy'), confirm: values.has('confirm') });
      selectVideoLane('history', 'video:' + row.id);
      return '发布结果已回写。';
    });
};
actions.recordVideoMetrics = id => {
  const row = videoRow(id);
  if (row?.status !== 'published') throw new Error('仅已发布视频可记录运营数据。');
  const latest = row.performance?.at(-1) || {};
  const fields = [
    ['views','播放量','1'], ['likes','点赞','1'], ['comments','评论','1'], ['shares','分享','1'],
    ['ctr','点击率 %','0.1'], ['retention','平均留存 %','0.1'], ['completion','完播率 %','0.1']
  ];
  videoForm('回填运营复盘 · ' + row.title, `<p class="sub">填写平台实际数据；留空的指标不会记入本次快照。</p><div class="form-grid">${fields.map(([key,label,step]) =>
    `<label>${label}<input type="number" name="${key}" min="0"${step !== '1' ? ' max="100"' : ''} step="${step}" value="${latest[key] ?? ''}"></label>`).join('')}</div>`,
    '保存复盘快照', async values => {
      await videoRequest('metrics/' + row.id, Object.fromEntries(fields.map(([key]) => [key, values.get(key)])));
      selectVideoLane('published', 'video:' + row.id);
      return '运营数据已记录。';
    });
};

function deskVideoState(row) {
  if (row.publishState === 'uploaded') {
    const states = { public:['已确认公开','green'], private:['已确认私享','green'], unlisted:['已确认不公开列出','green'], scheduled:['YouTube 已排期','blue'], processing:['平台处理中','blue'], needs_check:['平台回执待核实','red'], failed:['平台处理失败','red'] };
    return states[row.youtube?.state] || ['平台已接收 · 状态待核实','blue'];
  }
  if (row.publishState === 'auth_required') return ['授权失效 · 上传已暂停','red'];
  if (row.publishState === 'manual' && row.receipt?.privacy === 'private') return ['已人工回填私享','green'];
  if (row.publishState === 'needs_check') return ['上传结果待核实', 'red'];
  if (row.publishState === 'failed') return ['上传失败', 'red'];
  if (row.status === 'published') return [row.receipt ? '已回填发布' : '历史已发布', 'green'];
  if (row.status === 'rejected') return ['打回待修改', 'red'];
  if (row.status === 'approved') {
    if (!row.reviewLock) return ['历史审核 · 待锁定', 'amber'];
    if (row.publishState === 'waiting') return [row.approvalMode === 'automatic' ? '自动发布已排期' : row.uploadPlan?.nativePublishAt ? '等待提前上传' : '等待上传', 'blue'];
    if (row.publishState === 'uploading') return ['正在上传', 'blue'];
    return [knownPlatform(account(row.account_id)?.platform) === 'YouTube' ? '待排期' : '等待人工发布', 'blue'];
  }
  return ['待人工审核', 'amber'];
}

const deskBadge = (label, tone) => `<span class="tag state-tag" data-tone="${tone}">${h(label)}</span>`;

const videoChip = (label, value) => value ? `<span class="video-chip"><small>${h(label)}</small><b>${h(value)}</b></span>` : '';
const videoBanner = (text, tone) => text ? `<p class="video-banner" data-tone="${tone}">${h(text)}</p>` : '';

function videoSection(title, note, inner) {
  if (!inner) return '';
  return `<section class="video-section"><h3 class="video-section-title">${h(title)}${note ? '<span class="section-note">' + h(note) + '</span>' : ''}</h3>${inner}</section>`;
}

function deskVideoDetail(row) {
  const target = account(row.account_id);
  const lock = row.reviewLock;
  const plan = publishPlan(row);
  const [label, tone] = deskVideoState(row);
  const issued = ['uploading', 'needs_check', 'uploaded','manual'].includes(row.publishState);
  let primary = '';
  let secondary = '';
  const more = [];
  const hasMedia = Boolean(row.digest && row.output);
  if (!issued && row.status !== 'published' && hasMedia) more.push(button('替换成片', 'attachVideo', row.id));
  if (!row.localJobId && !row.localMedia && !lock && row.status !== 'published') more.push(editButton('编辑任务', 'reviewQueue', row.id));
  if (['pending','rejected'].includes(row.status) && (row.localMedia || row.localJobId)) {
    if (hasMedia && !target && row.status === 'pending') primary = button('设置目标账号', 'videoTarget', row.id, 'primary');
    else more.push(button('设置目标账号', 'videoTarget', row.id));
    if (hasMedia) more.push(button('发布包预览', 'previewVideoPublishPackage', row.id));
  }
  if (row.status === 'pending') {
    if (hasMedia && target) primary = button('审核通过', 'queueStatus', row.id + ':approved', 'primary');
    secondary = button('打回修改', 'queueStatus', row.id + ':rejected');
  } else if (row.status === 'rejected') {
    primary = button('重新提交审核', 'queueStatus', row.id + ':pending', 'primary');
  } else if (row.status === 'approved' && !['uploaded','manual'].includes(row.publishState)) {
    if (!issued && row.approvalMode !== 'automatic') more.push(button('撤回审核', 'queueStatus', row.id + ':pending'));
    if (!lock && hasMedia && target) primary = button('补做版本审核', 'queueStatus', row.id + ':approved', 'primary');
    if (lock && !issued && knownPlatform(target?.platform) === 'YouTube') primary = button(plan ? '修改上传安排' : '安排 YouTube 上传', 'scheduleVideoUpload', row.id, 'primary');
    if (lock && !['uploading','uploaded'].includes(row.publishState)) {
      if (primary) more.push(button('回填发布结果', 'writeVideoReceipt', row.id));
      else primary = button('回填发布结果', 'writeVideoReceipt', row.id, 'primary');
    }
    if (lock && hasMedia && !issued) more.push(button('人工发布包','videoPublishPackage',row.id));
    if (row.publishState === 'waiting') more.push(button('取消上传安排', 'pauseVideoUpload', row.id));
  } else if (row.status === 'published' || ['uploaded','manual'].includes(row.publishState)) {
    if (row.status === 'published') primary = button('回填复盘数据', 'recordVideoMetrics', row.id, 'primary');
    if (row.youtube?.id) more.push(button('核实 YouTube 状态','verifyYoutubeUpload',row.id));
  }
  more.push(button('关联项目资料', 'editVideoLinks', row.id));
  if (!issued && row.status !== 'published') more.push(button('移出队列', 'removeLocalVideo', row.id, 'record-delete'));
  const github = storedServiceLink(row.links?.github, 'github');
  const drive = storedServiceLink(row.links?.drive, 'drive');
  const youtubeUrl = /^[\w-]{11}$/.test(row.youtube?.id || '') ? 'https://studio.youtube.com/video/' + row.youtube.id + '/edit' : '';
  const receipt = row.receipt;
  const metrics = row.performance || [];
  const importedMetrics = !metrics.length && row.status === 'published' ? data.videos.find(item =>
    item.account_id === row.account_id && item.title === row.title && item.date === row.generated_date) : null;
  const metricText = item => [item.views != null && '播放 ' + item.views, item.likes != null && '点赞 ' + item.likes,
    item.comments != null && '评论 ' + item.comments, item.shares != null && '分享 ' + item.shares,
    item.ctr != null && '点击率 ' + item.ctr + '%', item.retention != null && '留存 ' + item.retention + '%',
    item.completion != null && '完播 ' + item.completion + '%'].filter(Boolean).join(' · ');
  const publicId = publishedYoutubeId(row);
  const media = hasMedia
    ? `<div class="video-screen video-screen-wide"><video class="video-inline-player" aria-label="成片预览" controls playsinline preload="metadata" src="/api/video/media/${h(row.output)}"></video></div>${button('放大预览', 'previewVideo', row.id, 'video-expand')}`
    : publicId ? `<div class="video-screen video-screen-wide video-youtube-player"><iframe title="${h(row.title)}" src="https://www.youtube-nocookie.com/embed/${h(publicId)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>${deskLink('https://www.youtube.com/watch?v=' + publicId, '在 YouTube 打开')}`
    : `<div class="video-screen video-screen-empty"><span class="muted">尚未关联成片</span>${!issued && row.status !== 'published' ? button('关联 MP4', 'attachVideo', row.id) : ''}</div>`;
  const ratio = ratioText(videoMeta[row.output]?.dimensions);
  return `<header class="video-detail-header"><h2>${h(row.title)}</h2>${deskBadge(label,tone)}</header>
    <div class="video-meta-strip">
      <span class="video-target">${target ? platformBadge(target.platform, true) : ''}<strong>${h(lock?.accountName || target?.name || '未关联账号')}</strong></span>
      <span class="video-chips">${videoChip('版本', hasMedia ? 'v' + (row.mediaVersion || 1) + (lock ? ' · 已锁定' : '') : '')}${videoChip('时长', row.duration_sec ? clockLabel(row.duration_sec) : '')}${videoChip('画幅', ratio !== '—' ? ratio : '')}${videoChip('公开时间', row.receipt?.publishedAt || row.publishedAt ? videoTime(row.receipt?.publishedAt || row.publishedAt) : '')}${videoChip('生成日期', row.generated_date)}</span>
    </div>
    <div class="video-media video-media-full">${media}</div>
    ${videoBanner(row.reviewReason ? '打回原因：' + row.reviewReason : '', 'amber')}${videoBanner(row.publishError, 'red')}${row.note && row.note !== '技术检查通过，等待人工审核。' ? videoBanner(row.note, 'blue') : ''}
    <div class="row video-actions video-actions-main">${primary}${secondary}
      <details class="video-more"><summary>更多操作</summary><div>${more.join('')}</div></details>
    </div>
    ${videoSection('选题与脚本', [row.preparationChecks?.length ? '生成前勾选 ' + row.preparationChecks.length + ' 项' : '', row.publishChecks?.length ? '审核勾选 ' + row.publishChecks.length + ' 项' : ''].filter(Boolean).join(' · '), row.topic || row.source_form
      ? `<dl class="video-evidence">${row.source_form ? videoEvidence('生成方式', h(row.source_form)) : ''}${row.topic ? videoEvidence('参考选题', topicReference(row.topic, false)) : ''}</dl>`
      : '<p class="sub">暂无选题信息。</p>')}
    ${videoSection('审核与发布', '', row.reviewedAt || row.automaticAuthorizedAt || plan || row.youtube || receipt || publicId
      ? `<dl class="video-evidence">
      ${row.reviewedAt ? videoEvidence('审核时间', h(videoTime(row.reviewedAt))) : ''}
      ${row.automaticAuthorizedAt ? videoEvidence('发布方式', '按工作台设置自动发布 · ' + h(videoTime(row.automaticAuthorizedAt))) : ''}
      ${plan ? videoEvidence('上传计划', h(videoTime(plan.at) + ' · ' + privacyLabels[plan.privacy])) : ''}
      ${row.youtube?.publishAt ? videoEvidence('平台公开排期', h(videoTime(row.youtube.publishAt))) : ''}
      ${row.youtube ? videoEvidence('平台回执', (youtubeUrl ? deskLink(youtubeUrl,'打开 YouTube Studio') + ' · ' : '') + h(privacyLabels[row.youtube.privacy] + ' · ' + deskVideoState(row)[0]) + (row.youtube.state === 'public' ? ' · ' + deskLink('https://www.youtube.com/watch?v=' + row.youtube.id,'打开公开视频') : '')) : ''}
      ${receipt ? videoEvidence('发布结果', deskLink(receipt.url,'打开已发布视频') + ' · ' + h(videoTime(receipt.publishedAt) + ' · ' + privacyLabels[receipt.privacy])) : ''}
      ${!receipt && publicId ? videoEvidence('补录公开时间', h(videoTime(row.publishedAt)) + ' · ' + deskLink('https://www.youtube.com/watch?v=' + publicId,'打开已发布视频')) : ''}
      ${receipt?.platformId || row.youtube?.id ? videoEvidence('平台视频 ID', h(receipt?.platformId || row.youtube.id)) : ''}
      </dl>`
      : '<p class="sub">尚未进入审核与发布流程。</p>')}
    ${videoSection('复盘数据', metrics.length ? metrics.length + ' 次记录' : importedMetrics ? '补录快照' : row.officialMetrics ? '官方同步' : '', metrics.length
      ? `<dl class="video-evidence">${videoEvidence('最近复盘', h(videoTime(metrics.at(-1).at) + ' · ' + metricText(metrics.at(-1))))}</dl>${metrics.length > 1 ? `<details class="video-prod"><summary>复盘历史（${metrics.length} 次）</summary><ol>${metrics.slice().reverse().map(item => `<li>${h(videoTime(item.at) + ' · ' + metricText(item))}</li>`).join('')}</ol></details>` : ''}`
      : importedMetrics ? `<dl class="video-evidence">${videoEvidence('补录数据', h(`播放 ${importedMetrics.plays ?? '—'} · 点赞 ${importedMetrics.likes ?? '—'} · 评论 ${importedMetrics.comments ?? '—'}`))}</dl><p class="sub">${h(importedMetrics.note || '来自补录资料，未连接自动数据同步。')}</p>`
      : row.officialMetrics ? `<dl class="video-evidence">${videoEvidence('YouTube 官方', h(`播放 ${row.officialMetrics.views ?? '—'} · 点赞 ${row.officialMetrics.likes ?? '—'} · 评论 ${row.officialMetrics.comments ?? '—'}`))}</dl><p class="sub">采集时间 ${h(videoTime(row.officialMetrics.collectedAt))} · 视频 ID ${h(row.officialMetrics.platformVideoId)}</p>`
      : '<p class="sub">发布后可通过「回填复盘数据」记录播放与互动表现。</p>')}
    ${videoSection('关联资料', '', github || drive
      ? `<dl class="video-evidence">${github ? videoEvidence('GitHub', deskLink(github,'打开关联代码')) : ''}${drive ? videoEvidence('Drive', deskLink(drive,'打开关联素材')) : ''}</dl>`
      : '<p class="sub">暂无关联资料，可在「更多操作 → 关联项目资料」补充。</p>')}`;
}

function videoQueueLane(row) {
  if (row.status === 'published' || ['uploaded','manual'].includes(row.publishState)) return 'published';
  if (['failed', 'needs_check','auth_required'].includes(row.publishState)) return 'failed';
  return row.status === 'approved' ? 'publish' : 'review';
}

function videoJobEntry(job) {
  const tone = { failed: 'red', cancelled: 'neutral', scheduled: 'blue', running: 'amber', done: 'green' }[job.state] || 'neutral';
  return { key: 'job:' + job.id, kind: 'job', title: job.title, target: account(job.accountId), state: [jobLabels[job.state] || job.state, tone], job };
}

function videoTaskEntries(tab, accountId = '', draftsOnly = false) {
  const matchesAccount = id => !accountId || String(id) === String(accountId);
  const allQueue = data.reviewQueue.filter(row => matchesAccount(row.account_id) && (accountId || inScope(row)));
  const queue = newest(allQueue.filter(row => !draftsOnly || videoQueueLane(row) !== 'published'), 'generated_date').map(row =>
    ({ key: 'video:' + row.id, kind: 'video', title: row.title, target: account(row.account_id), state: deskVideoState(row), row }));
  const linked = new Set(allQueue.map(row => String(row.localJobId || '')).filter(Boolean));
  const jobs = localVideoJobs().filter(job => matchesAccount(job.accountId) &&
    (accountId || scope === 'all' || account(job.accountId)?.region === scope) && !linked.has(String(job.id)) &&
    !allQueue.some(row => job.queueId && String(row.id) === String(job.queueId)))
    .slice().reverse().map(videoJobEntry);
  const groups = {
    all: [...queue, ...jobs],
    scheduled: jobs.filter(entry => entry.job.state === 'scheduled'),
    generating: jobs.filter(entry => entry.job.state === 'running'),
    review: queue.filter(entry => ['pending', 'rejected'].includes(entry.row.status)),
    publish: queue.filter(entry => videoQueueLane(entry.row) === 'publish'),
    ready: jobs.filter(entry => entry.job.state === 'done'),
    published: queue.filter(entry => videoQueueLane(entry.row) === 'published'),
    failed: [...jobs.filter(entry => entry.job.state === 'failed'), ...queue.filter(entry => videoQueueLane(entry.row) === 'failed')],
    cancelled: jobs.filter(entry => entry.job.state === 'cancelled')
  };
  return groups[tab] || groups.all;
}

function homeProductionPreview(onHome = false) {
  const recent = newest(data.reviewQueue.filter(row => inScope(row) && row.output && (row.localMedia || row.digest)), 'generated_date').slice(0, onHome ? 6 : 4);
  const ready = recent.find(row => row.output && row.status === 'pending');
  return `<section class="home-production${onHome ? ' orin-recent' : ''}" aria-label="最近作品">
    <header><h2>最近作品</h2>${button('查看全部','nav','automation','text-button')}</header>
    ${!onHome && ready ? `<p class="home-package-hint"><span aria-hidden="true">📦</span><span><b>${h(ready.title)}</b> 的发布包已就绪 · ${h(account(ready.account_id)?.platform || '目标平台')}</span>${button('查看','openHomeVideo',ready.id,'text-button')}</p>` : ''}
    ${recent.length ? `<div class="home-recent-grid${onHome ? ` orin-recent-grid orin-recent-count-${Math.min(recent.length, 6)}` : ''}">${recent.map(row => `<article class="home-recent-card">
      <button type="button" class="home-recent-cover" data-action="openHomeVideo" data-value="${row.id}" aria-label="查看 ${h(row.title)}">
        <span class="home-cover-empty" aria-hidden="true">▶</span><img src="/api/video/cover/${h(row.output)}" alt="" loading="lazy">
      </button>
      <strong title="${h(row.title)}">${h(row.title)}</strong>
      <div class="home-recent-meta"><time>${h(row.generated_date || '—')}</time><span>${row.duration_sec ? clockLabel(row.duration_sec) : '时长待确认'}</span>${deskBadge(...deskVideoState(row))}</div>
    </article>`).join('')}</div>` : '<p class="home-production-empty muted">完成生成后，视频会显示在这里。</p>'}
  </section>`;
}
function homeReviewPreview() {
  const pending = newest(data.reviewQueue.filter(row => inScope(row) && row.output && row.status === 'pending'), 'generated_date').slice(0, 2);
  if (!pending.length) return '';
  return `<section class="orin-side-panel orin-review-panel" aria-label="待审核视频"><div class="orin-panel-heading"><h2>待审核视频</h2>${button('查看全部','nav','automation','text-button')}</div>
    <div class="orin-review-list">${pending.map(row => `<button type="button" data-action="openHomeVideo" data-value="${row.id}" title="${h(row.title)}"><span>${h(row.title)}</span><small>${h(row.generated_date || '—')} · 待审核</small></button>`).join('')}</div></section>`;
}

const homeVideoSelect = (name, label, icon, options) => `<details class="home-video-select" name="home-video-options"><summary aria-label="${label}：${h(options.find(([value]) => value === homeVideoOptions[name])?.[1] || '')}"><span class="home-select-icon" aria-hidden="true">${icon}</span><span class="home-select-label">${label}</span><strong class="home-select-value">${h((options.find(([value]) => value === homeVideoOptions[name]) || [])[2] || options.find(([value]) => value === homeVideoOptions[name])?.[1] || '')}</strong><span class="home-select-chevron" aria-hidden="true">⌄</span></summary><div class="home-select-menu" role="group" aria-label="${label}">${options.map(([value, text, short]) => `<button type="button" data-action="homeVideoChoice" data-value="${name}|${h(value)}"${short ? ` data-short="${h(short)}"` : ''} aria-pressed="${homeVideoOptions[name] === value}">${h(text)}</button>`).join('')}</div></details>`;
function homeAuthorizedChannels() {
  return data.accounts.filter(row => {
    const platform = knownPlatform(row.platform);
    if (platform === 'YouTube') return Boolean(videoSetup?.connection?.[row.id]);
    if (platform === 'TikTok') return data.settings?.platformSync?.[row.id]?.method === 'tiktok-official';
    return false;
  });
}
let homeGuideStep = '';
let homeGuideExpanded = false;
actions.homeGuideSelect = value => { homeGuideStep = value; render(); };
actions.homeGuideToggle = () => {
  homeGuideExpanded = !homeGuideExpanded;
  render();
  document.querySelector('.home-collapse')?.focus({ preventScroll: true });
};
actions.homeNewTask = () => openEditor('tasks', 0, { date: currentDate(), kind: 'other', status: 'todo' });
function homeGuide() {
  const t = ORIN_I18N.t;
  const steps = [
    { key: 'connect', label: t('Connect a channel','连接频道'), done: homeAuthorizedChannels().length > 0, description: t('Authorize YouTube or TikTok to bring your channel into this workspace.','授权 YouTube 或 TikTok，将频道接入工作台。'), action: 'nav', value: 'accounts', cta: t('Manage channels','管理频道') },
    { key: 'create', label: t('Create a video','制作一条视频'), done: data.reviewQueue.some(row => inScope(row) && row.output), description: t('Start with an idea, then choose a production style.','从选题出发，选择风格并制作视频。'), action: 'nav', value: 'create', cta: t('Create video','创建视频') },
    { key: 'plan', label: t('Plan your work','安排下一步'), done: data.tasks.some(row => inScope(row)), description: t('Add a task so it appears in Next up every day until it is done.','新建待办后，它会持续出现在首页「接下来」，直到完成。'), action: 'homeNewTask', value: '', cta: t('New task','新建待办') },
    { key: 'materials', label: t('Collect inspiration','收集内容灵感'), done: data.materials.length > 0, description: t('Keep reference clips, ideas and source material together.','集中保存参考视频、选题和可用素材。'), action: 'nav', value: 'materials', cta: t('Open inspiration','查看内容灵感') },
    { key: 'analysis', label: t('Review performance','查看频道表现'), done: data.dailyStats.length > 0, description: t('See the channel data already available in your workspace.','查看已同步或记录的频道数据。'), action: 'nav', value: 'accounts', cta: t('View channels','查看频道') }
  ];
  const selected = steps.find(step => step.key === homeGuideStep) || steps.find(step => !step.done) || steps[0];
  const done = steps.filter(step => step.done).length;
  return `<section class="home-guide home-card" aria-label="${t('Get started with ORIN','开始使用 ORIN')}">
    <div class="home-card-head"><div><h2>${t('Get started with ORIN','开始使用 ORIN')}</h2></div>
      <span class="home-guide-progress">${t('Completed','已完成')} ${done}/${steps.length}</span>
      <button type="button" class="home-collapse" data-action="homeGuideToggle" aria-controls="home-guide-body" aria-expanded="${homeGuideExpanded}" aria-label="${homeGuideExpanded ? t('Collapse guide','收起步骤') : t('Expand guide','展开步骤')}"><span aria-hidden="true"></span></button></div>
    <div id="home-guide-body" class="home-guide-body"${homeGuideExpanded ? '' : ' hidden'}><div class="home-guide-steps" role="tablist" aria-label="${t('Get started','开始使用')}">${steps.map(step => `<button type="button" role="tab" aria-selected="${selected.key === step.key}" data-action="homeGuideSelect" data-value="${step.key}" class="home-guide-step${selected.key === step.key ? ' active' : ''}"><span class="home-step-check${step.done ? ' done' : ''}" aria-hidden="true">${step.done ? '✓' : ''}</span><span>${step.label}</span><span class="home-step-arrow" aria-hidden="true">›</span></button>`).join('')}</div>
      <div class="home-guide-detail" role="tabpanel"><h3>${selected.label}</h3><p>${selected.description}</p>${button(selected.cta, selected.action, selected.value, 'primary')}</div></div>
  </section>`;
}
function homeNextUp() {
  const t = ORIN_I18N.t;
  const today = currentDate();
  const pending = data.tasks.filter(row => inScope(row) && row.status !== 'done');
  const byDate = (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || a.id - b.id;
  const dueToday = pending.filter(row => row.date === today).sort(byDate).slice(0, 3);
  const future = pending.filter(row => row.date > today).sort(byDate).slice(0, 6 - dueToday.length);
  const overdue = pending.filter(row => row.date < today).sort((a, b) => byDate(b, a));
  const tasks = [...dueToday, ...future, ...overdue.slice(0, Math.min(2, 6 - dueToday.length - future.length))];
  return `<section class="home-next home-card" aria-label="${t('Next up','接下来')}"><div class="home-card-head"><div><h2>${t('Next up','接下来')}</h2></div>
    <div class="home-head-actions">${button(t('New task','新建待办'),'homeNewTask','','primary')}${button(t('View calendar','查看日历'),'nav','calendar','text-button')}</div></div>
    ${overdue.length ? `<p class="home-overdue-note">${t(`Overdue tasks: ${overdue.length}`, `逾期待办 ${overdue.length} 件`)}</p>` : ''}
    ${tasks.length ? `<div class="home-task-list">${tasks.map(task => `<article class="home-task-row"><button type="button" class="home-task-check" data-action="taskCycle" data-value="${task.id}" aria-label="${h(t('Update task status: ','切换任务状态：') + task.title)}">${task.status === 'in_progress' ? '◐' : ''}</button><div class="home-task-copy"><strong>${h(task.title)}</strong><span>${h(task.date || today)}${task.date < today ? ' · ' + t('Overdue','已逾期') : ''}${task.account_id ? ' · ' + h(accountName(task.account_id)) : ''}</span></div><span class="home-task-status">${h(taskStatuses[task.status] || taskStatuses.todo)}</span><button type="button" class="home-task-open" data-action="edit" data-value="tasks:${task.id}" aria-label="${h(t('Edit task: ','编辑任务：') + task.title)}">›</button></article>`).join('')}</div>` : `<div class="home-empty"><strong>${t('Nothing planned yet','还没有待办')}</strong><p>${t('Add a task to keep your next step visible here.','新建待办后，每次打开首页都能看到下一步。')}</p></div>`}
  </section>`;
}
function homeMaterials() {
  const t = ORIN_I18N.t;
  const items = newest(data.materials).map(local => ({ local }));
  items.sort((a, b) => materialCoverRank(b) - materialCoverRank(a));
  const shown = items.slice(0, 4);
  const missing = shown.filter(item => materialCoverRank(item) < 2).length;
  if (missing) {
    const unchecked = items.filter(({ local }) => {
      const source = materialCoverSource(local);
      return source && !materialCoverResults.has(source);
    });
    scanMaterialCovers(unchecked.slice(0, missing));
  }
  const rows = shown.map(item => item.local);
  return `<section class="home-materials home-card" aria-label="${t('Content inspiration','内容灵感')}"><div class="home-card-head"><div><h2>${t('Content inspiration','内容灵感')}</h2></div>
    ${button(t('View library','查看全部'),'nav','materials','text-button')}</div>
    ${rows.length ? `<div class="home-material-grid">${rows.map(row => {
      const cover = materialCoverImage(row);
      return `<button type="button" class="home-material" data-action="previewHomeMaterial" data-value="${h(row.id)}">${cover ? `<span class="home-material-cover">${cover}</span>` : ''}<strong title="${h(row.title || '素材')}">${h(row.title || t('Untitled material','未命名素材'))}</strong><small>${h(row.platform || t('Material','素材'))}</small></button>`;
    }).join('')}</div>` : `<div class="home-empty"><strong>${t('Your library is empty','还没有内容灵感')}</strong><p>${t('Save an idea or a reference to start your library.','保存一个选题或参考内容，就能从这里快速进入。')}</p>${button(t('Add material','新增素材'),'homeImportMaterial','','primary')}</div>`}
  </section>`;
}
function updateHomeMaterialCovers() {
  const section = document.querySelector('.home-materials');
  if (section && !section.contains(document.activeElement)) section.outerHTML = homeMaterials();
}

function homeWelcomeEmoji(now = new Date()) {
  const hour = now.getHours();
  return hour >= 6 && hour < 18 ? '☀️' : '🌙';
}

renderers.home = () => {
  const name = teamUser?.name || operator;
  const t = ORIN_I18N.t;
  const date = new Intl.DateTimeFormat(ORIN_I18N.language === 'en' ? 'en-US' : 'zh-CN',
    { timeZone: 'Asia/Shanghai', year:'numeric', month:'long', day:'numeric', weekday:'long' }).format(new Date());
  return `<div class="home-dashboard"><header class="home-welcome"><div class="home-welcome-copy"><h1><span class="home-welcome-mark" aria-hidden="true">${homeWelcomeEmoji()}</span>${t('Welcome back, ','欢迎回来，')}${h(name)}</h1>
    <p class="home-welcome-tagline">${t('Create with ease, publish automatically, and keep growing with ORIN.','用ORIN，轻松创作、自动发布、持续增长。')}</p></div>
    <p class="home-welcome-date">${h(date)}</p></header>
    ${homeGuide()}
    ${homeNextUp()}
    ${homeMaterials()}
  </div>`;
};
actions.homeNewAutomation = async () => { navigate('automation'); await openTaskComposer({ cadence:'daily' }); };
actions.homeImportMaterial = () => { navigate('materials'); actions.edit('materials'); };
const homeStyleDescription = style => ({
  slideshow:'图文、配音与字幕轻动效', whiteboard_handwrite:'持笔书写与白板讲解', whiteboard_basic:'分区渐进式白板讲解',
  stickman_story:'火柴人角色与逐帧动作', pet_cartoon:'固定宠物角色与二维动作', media_montage:'使用已授权素材自动剪辑'
})[style?.config?.module] || '已保存的个人制作风格';
const homeOptimizedText = optimized => {
  const labels = { theme:'主题与核心观点', audience:'目标受众与定位', structure:'视频结构', visual:'画面表现', voiceAndPace:'语言与节奏', execution:'制作要求' };
  return Object.entries(labels).map(([key,label]) => optimized?.[key] ? `${label}：${optimized[key]}` : '').filter(Boolean).join('\n');
};
const createIcons = {
  write: '<path d="m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/><path d="M12 20h8"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15 9-2 4-4 2 2-4 4-2Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  spark: '<path d="m15 4 1.2 3.8L20 9l-3.8 1.2L15 14l-1.2-3.8L10 9l3.8-1.2L15 4ZM7 12l.9 2.1L10 15l-2.1.9L7 18l-.9-2.1L4 15l2.1-.9L7 12Z"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.3"/><path d="m4 17 5-4 3 2 4-4 4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  play: '<path d="m9 6 10 6-10 6V6Z" fill="currentColor" stroke="none"/>',
  send: '<path d="m3 11 18-8-5 18-4-7-9-3Zm9 3 9-11"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  chart: '<path d="M4 20h16M7 16v-5m5 5V7m5 9V4"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  filter: '<path d="M3 5h18l-7 8v5l-4 2v-7l-7-8Z"/>',
  tiles: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
};
const createIcon = name => `<svg class="create-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${createIcons[name]}</svg>`;
const homePromptLimit = () => homePromptSource === 'manuscript' ? 12000 : 3600;
function homeStylePreviews(styles) {
  return styles.map(style => `<article class="create-style-card">
    <button type="button" class="create-style-cover" data-action="homePreviewStyle" data-value="${h(style.id)}" aria-label="播放 ${h(style.name)} 样片">
      <img src="${h(style.poster)}" alt="" loading="lazy"><span class="create-style-play">${createIcon('play')}</span>
    </button>
    <div class="create-style-copy"><strong>${h(style.name)}</strong><small>${h(homeStyleDescription(style))}</small></div>
  </article>`).join('');
}
function homeRecentCompact() {
  const recent = newest(data.reviewQueue.filter(row => inScope(row) && row.output && (row.localMedia || row.digest)), 'generated_date').slice(0, 3);
  return `<section class="create-side-section" aria-labelledby="create-recent-title">
    <div class="create-side-head"><h2 id="create-recent-title">${createIcon('clock')}最近作品</h2>
      <button type="button" class="text-button create-all" data-action="nav" data-value="automation" aria-label="查看全部作品">查看全部${createIcon('chevron')}</button>
    </div>
    ${recent.length ? `<div class="create-recent-list">${recent.map(row => `<button type="button" data-action="openHomeVideo" data-value="${h(row.id)}">
      <span class="create-recent-cover">${createIcon('play')}<img src="/api/video/cover/${h(row.output)}" alt="" loading="lazy">${row.duration_sec ? `<b>${clockLabel(row.duration_sec)}</b>` : ''}</span>
      <span class="create-recent-copy"><strong title="${h(row.title)}">${h(row.title)}</strong><time>${h(row.generated_date || '—')}</time></span>
      ${deskBadge(...deskVideoState(row))}
      ${createIcon('chevron')}
    </button>`).join('')}</div>` : '<p class="muted">完成生成后，作品会显示在这里。</p>'}
  </section>`;
}
renderers.create = () => {
  if (!styleStudioState && !styleStudioLoading && typeof loadStyleStudio === 'function') loadStyleStudio().then(() => { if (route === 'create') render(); }).catch(error => status(error.message, true));
  const recommended = flowStyles().filter(style => ['preset:slideshow', 'preset:whiteboard_handwrite'].includes(style.id) && style.sample);
  return `<section class="video-create-home video-create-home-v2" aria-labelledby="video-create-title">
    <header class="create-page-heading">
      <h1 id="video-create-title">创建视频</h1>
      <p>输入选题、文稿或素材，开始制作视频。</p>
    </header>
    <section class="create-prompt" aria-labelledby="create-prompt-title">
      <div class="create-prompt-heading">
        <h2 id="create-prompt-title">${createIcon('write')}创作描述</h2>
        <label class="create-direction" for="create-direction">${createIcon('compass')}内容方向 <select id="create-direction">${flowOptions(flowDirections, homeVideoOptions.direction)}</select></label>
      </div>
      <label for="nl-input" class="visually-hidden">创作需求</label>
      <div class="create-brief">
        <textarea id="nl-input" rows="5" aria-describedby="create-brief-help" maxlength="${homePromptLimit()}" placeholder="输入视频主题、核心内容，或粘贴完整文稿。例如：用白板讲清楚 Put 和 Call 的区别。">${h(nlDraft)}</textarea>
        <span class="create-brief-count" id="create-brief-count" aria-hidden="true">${nlDraft.length}/${homePromptLimit()}</span>
      </div>
      <p class="create-brief-help" id="create-brief-help">${createIcon('info')}可以写明主题、受众、重点内容，或附上参考案例。</p>
      ${homePromptOptimization.error ? `<p class="create-prompt-error" role="alert">${h(homePromptOptimization.error)}</p>` : homePromptOptimization.original ? `<p class="create-prompt-success" role="status">创作需求已优化 · ${h(homePromptOptimization.provider)}</p>` : ''}
      <div class="create-prompt-tools">
        <button type="button" class="create-optimize" data-action="homeOptimizePrompt"${homePromptOptimization.busy ? ' disabled' : ''}>${createIcon('spark')}${homePromptOptimization.busy ? '正在优化…' : 'AI 优化需求'}</button>
        ${homePromptOptimization.original ? button('恢复原文','homeRestorePrompt','','text-button') : ''}
        <button type="button" data-action="homeUploadScript">${createIcon('upload')}上传文稿</button>
        <button type="button" data-action="homeImportAssets">${createIcon('image')}导入素材</button>
        <button type="button" class="primary create-continue" data-action="homeContinueCreate"${homePromptOptimization.busy ? ' disabled' : ''}>继续制作${createIcon('arrow')}</button>
      </div>
      <input id="create-script-file" type="file" accept=".txt,.md,text/plain,text/markdown" hidden>
    </section>
    <div class="create-page-library">
      <section class="create-styles" aria-labelledby="create-style-title">
        <div class="create-section-heading">
          <div><h2 id="create-style-title">${createIcon('layers')}推荐风格</h2><p>点击封面播放样片。</p></div>
          <div class="create-section-actions">
            <button type="button" class="create-new-style" data-action="homeNewStyle">${createIcon('plus')}新建风格</button>
            <button type="button" class="text-button create-all" data-action="homeBrowseStyles" aria-label="查看全部风格">查看全部${createIcon('chevron')}</button>
          </div>
        </div>
        ${recommended.length ? `<div class="create-style-grid">${homeStylePreviews(recommended)}</div>` : '<p class="muted">暂时没有可预览的风格。</p>'}
      </section>
      ${homeRecentCompact()}
    </div>
  </section>`;
};
const homeCapturePrompt = () => { if ($('nl-input')) nlDraft = $('nl-input').value; };
actions.homeNewStyle = () => { homeCapturePrompt(); navigate('styleStudio'); actions.studioNew(); };
actions.homeBrowseStyles = () => {
  homeCapturePrompt();
  styleStudioView = 'home';
  navigate('styleStudio');
};
actions.homePreviewStyle = id => {
  const style = flowStyles().find(row => row.id === id);
  if (!style?.sample) throw new Error('这项风格暂无可播放样片。');
  let dialog = $('create-style-preview');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'create-style-preview';
    dialog.className = 'create-style-preview';
    dialog.setAttribute('aria-labelledby', 'create-style-preview-title');
    dialog.addEventListener('close', () => { dialog.replaceChildren(); });
    document.body.appendChild(dialog);
  }
  dialog.innerHTML = `<header><h2 id="create-style-preview-title">${h(style.name)}</h2><form method="dialog"><button>关闭</button></form></header>
    <video controls playsinline autoplay poster="${h(style.poster)}" src="${h(style.sample)}"></video>`;
  dialog.showModal();
};

actions.homeImportStyleReference = () => { homeCapturePrompt(); navigate('styleStudio'); actions.studioNew(); actions.studioUpload(); };
actions.homeUploadScript = () => $('create-script-file')?.click();
actions.homeImportAssets = () => { navigate('materials'); actions.edit?.('materials'); };
actions.homeRestorePrompt = () => { if (!homePromptOptimization.original) return; nlDraft = homePromptOptimization.original; homePromptOptimization.original = ''; homePromptOptimization.provider = ''; homePromptOptimization.error = ''; render(); };
actions.homeOptimizePrompt = async () => {
  const text = $('nl-input')?.value.trim() || '';
  nlDraft = text;
  if (!text) throw new Error('请先输入创作需求或文稿。');
  const styles = flowStyles();
  const defaultId = styleStudioState?.defaultId || data.settings?.orinStyles?.defaultId;
  const referenceStyle = styles.find(style => style.id === defaultId) || styles.find(style => style.id.startsWith('preset:'));
  if (!referenceStyle) throw new Error('制作风格正在加载，请稍后再试。');
  homePromptOptimization.busy = true; homePromptOptimization.error = ''; render();
  try {
    const result = await videoRequest('optimize',{ text, manuscript:homePromptSource === 'manuscript', styleId:referenceStyle.id, platform:'', targetSeconds:Number(homeVideoOptions.duration) });
    const optimized = homeOptimizedText(result.optimized);
    if (!optimized) throw new Error('优化结果为空，请重试或直接使用原文。');
    homePromptOptimization.original = text; homePromptOptimization.provider = `${result.provider || 'AI'} · ${result.model || '自动模型'}`; nlDraft = optimized;
  } catch (error) { homePromptOptimization.error = error.message || 'AI 优化失败，请稍后重试。'; }
  finally { homePromptOptimization.busy = false; if (route === 'create') render(); }
};
actions.homeContinueCreate = () => {
  const text = $('nl-input')?.value.trim() || '';
  if (!text) throw new Error('请先输入创作需求或上传文稿。');
  if (text.length > homePromptLimit()) throw new Error('输入内容过长，请拆分文稿后再制作。');
  nlDraft = text; flow.text = text; flow.original = text; flow.source = homePromptSource; flow.optimized = null; flow.useOptimized = false; flow.title = ''; flow.narration = ''; flow.narrationEdited = false; flow.cadence = 'once'; flow.duration = homeVideoOptions.duration; flow.direction = homeVideoOptions.direction; flow.error = '';
  openCreateStylePicker();
};
document.addEventListener('change', async event => {
  if (event.target?.id === 'create-direction') { homeVideoOptions.direction = event.target.value; return; }
  if (event.target?.id !== 'create-script-file') return;
  const file = event.target.files?.[0];
  if (!file) return;
  if (!/\.(txt|md)$/i.test(file.name) && !['text/plain','text/markdown'].includes(file.type)) { event.target.value = ''; status('当前支持上传 TXT 或 Markdown 文稿。', true); return; }
  const text = await file.text();
  if (!text.trim()) { event.target.value = ''; status('文稿内容为空。', true); return; }
  if (text.length > 12000) { event.target.value = ''; status(`文稿共 ${text.length} 字，单次最多 12000 字；请拆成多条视频后导入，原文件未被修改。`, true); return; }
  nlDraft = text; homePromptSource = 'manuscript'; homePromptOptimization.original = ''; homePromptOptimization.error = ''; event.target.value = ''; render();
  setTimeout(() => $('nl-input')?.focus(), 0);
});
document.addEventListener('input', event => {
  if (event.target?.id !== 'nl-input') return;
  nlDraft = event.target.value;
  const count = $('create-brief-count');
  if (count) count.textContent = `${nlDraft.length}/${homePromptLimit()}`;
});
actions.homeVideoChoice = (value, node) => {
  const separator = value.indexOf('|');
  const name = value.slice(0, separator);
  const choice = value.slice(separator + 1);
  if (!Object.hasOwn(homeVideoOptions, name)) return;
  homeVideoOptions[name] = choice;
  if (name === 'styleId') {
    const style = data.settings?.orinStyles?.styles?.find(s => s.id === choice);
    if (style) { homeVideoOptions.module = style.config.module; homeVideoOptions.ratio = style.config.ratio; }
  }
  const detail = node.closest('.home-video-select');
  detail.querySelector('.home-select-value').textContent = node.dataset.short || node.textContent;
  detail.querySelector('summary').setAttribute('aria-label', `${detail.querySelector('.home-select-label').textContent}：${node.textContent}`);
  detail.querySelectorAll('.home-select-menu button').forEach(button => button.setAttribute('aria-pressed', String(button === node)));
  detail.open = false;
};
document.addEventListener('click', event => {
  if (!event.target.closest('.home-video-select')) document.querySelectorAll('.home-video-select[open]').forEach(detail => { detail.open = false; });
});
actions.promptTopic = value => {
  const field = $('nl-input');
  if (!field) return;
  field.value = `制作一条关于${value}的短视频，用通俗语言讲清核心概念和一个实用例子。`;
  nlDraft = field.value;
  const direction = { '期权策略': '期权', '投资理财': '期权', 'AI 工具': 'AI', 'AI 宠物': 'AI宠物' }[value];
  if (direction) {
    homeVideoOptions.direction = direction;
    const selected = document.querySelector(`.home-video-select .home-select-menu button[data-value="direction|${direction}"]`);
    if (selected) actions.homeVideoChoice(`direction|${direction}`, selected);
  }
  field.focus();
  field.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
};
document.addEventListener('error', event => {
  if (event.target.matches?.('.home-recent-cover img, .create-recent-cover img')) event.target.remove();
}, true);
actions.openHomeVideo = id => {
  const row = videoRow(id);
  if (!row) return;
  navigate('automation');
  selectVideoLane(videoQueueLane(row), 'video:' + row.id);
};
actions.nlPreviewTask = async (_value, trigger) => {
  if (nlBusy) return;
  const text = $('nl-input')?.value.trim();
  if (!text) throw new Error('请填写任务指令。');
  const { language, direction, duration } = homeVideoOptions;
  const selectedStyle = data.settings?.orinStyles?.styles?.find(s => s.id === homeVideoOptions.styleId);
  const module = selectedStyle?.config.module || homeVideoOptions.module;
  const ratio = selectedStyle?.config.ratio || homeVideoOptions.ratio;
  if (language === 'zh-CN') {
    await openTaskComposer({ scriptOnly: true, language, ratio, text, warnings: ['中文成片使用现有中文制作脚本；脚本决定风格和时长。'] });
    return;
  }
  const directionText = direction === 'auto' ? '根据输入内容自动匹配选题方向' : `选题方向为${direction}`;
  const durationText = { '30': '约30秒', '60': '约1分钟', '120': '约2分钟', '240': '约3至5分钟' }[duration];
  const brief = `${text}\n制作要求：英文配音；${ratio}画幅；${directionText}；${videoModuleNames[module]}形式；目标时长${durationText}。${selectedStyle ? '个人风格规则：' + selectedStyle.config.prompt : ''}`;
  if (brief.length > 1200) throw new Error('输入内容过长，请缩短后再生成。');
  nlBusy = true;
  if (trigger) { trigger.disabled = true; trigger.textContent = '正在撰稿…'; }
  try {
    const res = await fetch('/api/video/draft', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:brief}) });
    if (!res.ok) throw new Error(await res.text());
    const draft = await res.json();
    if (route === 'create') await openTaskComposer({ ...draft, ratio, language, direction, module, duration, styleId:selectedStyle?.id || '' });
  } finally {
    nlBusy = false;
    if (trigger) { trigger.disabled = false; trigger.textContent = '生成视频'; }
  }
};

const cadenceNames = { once:'一次', daily:'每日', weekly:'每周', custom:'自定义间隔' };
const scheduleList = () => (data.settings.localVideo?.schedules || []).filter(plan => scope === 'all' || account(plan.task.accountId)?.region === scope);
const shanghaiInput = value => value ? new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0,16) : '';
const taskOptions = (rows, current) => rows.map(([key,value]) => `<option value="${h(key)}"${String(key) === String(current) ? ' selected' : ''}>${h(value)}</option>`).join('');
const ratioText = dims => {
  if (!Array.isArray(dims) || !dims[0] || !dims[1]) return '—';
  const divisor = gcd(dims[0],dims[1]);
  return dims[0] / divisor + ':' + dims[1] / divisor;
};

async function openTaskComposer(draft = {}, plan) {
  videoSetup = await loadVideoSetup();
  const accounts = scopedAccounts();
  if (!videoSetup.worker || videoSetup.python === false) throw new Error('本机生成引擎未就绪。');
  if (!accounts.length) throw new Error('当前范围没有可选账号。');
  const specs = videoSetup.specs.filter(spec => !draft.scriptOnly ||
    (!draft.language || String(spec.language || '').toLowerCase().startsWith(draft.language.slice(0, 2))) &&
    (!draft.ratio || ratioText(spec.dimensions) === draft.ratio));
  if (draft.scriptOnly && !specs.length) throw new Error(draft.language === 'zh-CN'
    ? '当前没有符合所选比例的中文制作模板，请直接粘贴你的文字稿继续。' : '当前没有可直接套用的制作模板，请直接粘贴你的文字稿继续。');
  const ref = draft.reference;
  const automaticPublishing = data.settings?.videoReviewMode === 'automatic';
  videoForm(plan ? '编辑定时计划' : draft.autoDraft ? '预览并编辑脚本' : '新建生成任务', `${draft.text ? '<p class="sub">' + h(draft.text) + '</p>' : ''}${topicReference(ref)}
    ${(draft.warnings || []).map(message => '<p class="sub">' + h(message) + '</p>').join('')}
    ${!plan && route === 'automation' ? `<div class="video-composer-links">${button('按描述创建','openVideoDispatch','','text-button')}${button('已有计划与执行记录','videoSchedules','','text-button')}</div>` : ''}
    <section class="form-section">
      <h3 class="form-section-title">任务与排期<span class="section-note">时间均为北京时间 UTC+8</span></h3>
      <div class="form-grid">
        <label>目标账号<select name="account" required>${taskOptions([['','请选择'],...accounts.map(row => [row.id,videoAccountLabel(row)])],draft.accountId || '')}</select></label>
        <label>执行周期<select name="cadence">${taskOptions(Object.entries(cadenceNames).filter(([key]) => !plan || key !== 'once'),draft.cadence || 'once')}</select></label>
        ${dateInput('执行时间（北京时间）','runAt',draft.runAt || (draft.text ? '' : toDateInput(2 * 60000)))}
        <label>自定义间隔（天）<input name="repeatDays" type="number" min="2" max="90" placeholder="仅自定义周期生效，2–90 天" value="${h(draft.repeatDays || 2)}"></label>
        <label>定时公开时刻（北京时间）<input name="publishClock" type="time" value="${h(draft.publishClock || '')}"></label>
        <p class="field-hint full">可选。设置后由 YouTube 在此时刻公开；留空则不自动发布。当前默认：${automaticPublishing ? '技术检查通过后自动发布' : '先人工审核'}。</p>
        <label class="row full"><input type="checkbox" name="confirmPublish">授权按该时刻在目标 YouTube 频道公开</label>
        <label>面向儿童<select name="kids"><option value="">自动发布时请选择</option><option value="yes"${draft.madeForKids === true ? ' selected' : ''}>是</option><option value="no"${draft.madeForKids === false ? ' selected' : ''}>否</option></select></label>
        <label>需要申报真实感合成内容<select name="synthetic"><option value="">自动发布时请选择</option><option value="yes"${draft.containsSyntheticMedia === true ? ' selected' : ''}>是</option><option value="no"${draft.containsSyntheticMedia === false ? ' selected' : ''}>否</option></select></label>
      </div>
    </section>
    <section class="form-section">
      <h3 class="form-section-title">选题与脚本</h3>
      <div class="form-grid">
        ${draft.scriptOnly ? '' : '<label class="row full"><input type="checkbox" name="autoTopic"' + (draft.autoTopic ? ' checked' : '') + '>从共享素材表选新题，并在执行时撰稿</label>'}
        ${draft.scriptOnly ? '' : '<div class="row full">' + button('选用已有选题','pickComposerTopic') + '</div>'}
        <label>选题方向<select name="direction">${taskOptions([['auto','自动匹配'],['期权','期权'],['AI','AI'],['AI宠物','AI宠物'],['平台热门','平台热门']],draft.direction || 'auto')}</select></label>
        ${draft.autoDraft ? '<label class="row full"><input type="checkbox" name="startNow"' + (draft.cadence === 'once' && !draft.explicitTime ? ' checked' : '') + '>一次性任务立即生成</label>' :
          `<label>可选制作模板<select name="spec"${draft.scriptOnly ? ' required' : ''}>${taskOptions([['',draft.scriptOnly ? '请选择模板' : '不选择，使用下方文字稿'],...specs.map(item => [item.name,item.title + ' · ' + ratioText(item.dimensions)])],draft.spec || '')}</select></label>`}
        ${draft.scriptOnly ? '' : `<label>片名<input name="title" maxlength="130" value="${h(draft.title || draft.topic || '')}"></label>`}
        ${draft.scriptOnly ? '' : `<label class="full">旁白<textarea name="narration" maxlength="3600" rows="${draft.autoDraft ? 10 : 4}" placeholder="每个空行分隔一组画面。选用现有脚本时留空。">${h(draft.narration || '')}</textarea></label>`}
      </div>
    </section>
    <section class="form-section">
      <h3 class="form-section-title">制作设置</h3>
      <div class="form-grid">
        <label>制作形式<select name="module">${taskOptions(Object.entries(videoModuleNames),draft.module || 'slideshow')}</select></label>
        <label>个人风格<select name="styleId">${taskOptions([['','不使用'],...(data.settings?.orinStyles?.styles || []).map(s => [s.id,s.name])],draft.styleId || '')}</select></label>
        <label>目标时长<select name="targetSeconds">${taskOptions([['30','约 30 秒'],['60','约 1 分钟'],['120','约 2 分钟'],['240','约 3–5 分钟']],draft.duration || '60')}</select></label>
        ${draft.scriptOnly ? '' : `<label>画幅<select name="ratio">${taskOptions([['','沿用脚本 / 默认竖屏'],['9:16','9:16 竖屏'],['16:9','16:9 横屏']],draft.ratio || '')}</select></label>
        <label>语言<select name="language">${taskOptions([['','沿用脚本'],['en-US','英文'],['zh-CN','中文（限现有脚本）']],draft.language || '')}</select></label>`}
      </div>
    </section>
    <section class="form-section">
      <div data-video-prep>${videoCheckForm('before', draft.accountId, draft.preparationChecks)}</div>
    </section>
    <p class="sub">${draft.scriptOnly ? '沿用所选脚本的语言、画幅和配音。' : '旁白可编辑，每段配一组画面。'}${automaticPublishing ? '已授权且声明完整的 YouTube 定时任务通过技术检查后自动发布；其他成片仍进入待审核。' : '成片先进入人工审核。'}</p>`,
    plan ? '保存计划' : draft.autoDraft ? '确认生成视频' : '确认创建', async values => {
      const spec = specs.find(item => item.name === values.get('spec'));
      const ratio = values.get('ratio');
      const language = values.get('language');
      const cadence = values.get('cadence');
      const runAt = cadence === 'once' && values.has('startNow') ? new Date().toISOString() : dateValue(values.get('runAt'));
      const title = String(values.get('title') || '').trim();
      const narration = String(values.get('narration') || '').trim();
      if (!runAt) throw new Error('请填写执行时间。');
      const autoTopic = values.has('autoTopic');
      if (automaticPublishing && values.get('publishClock') && (!['yes','no'].includes(values.get('kids')) || !['yes','no'].includes(values.get('synthetic')))) throw new Error('自动发布请先填写 YouTube 内容声明。');
      if (autoTopic && spec) throw new Error('自动选题与现有脚本请选择其一。');
      if (!autoTopic && !spec && (!title || !narration)) throw new Error('请选现有脚本，或填写片名和旁白。');
      if (spec && narration) throw new Error('现有脚本和新旁白任选其一。');
      if (spec && ratio && ratioText(spec.dimensions) !== ratio) throw new Error('所选脚本的画幅与要求不一致。');
      if (spec && language && !String(spec.language || '').toLowerCase().startsWith(language.slice(0,2))) throw new Error('所选脚本的语言与要求不一致。');
      const body = { accountId:values.get('account'), runAt, cadence, action:'update',
        repeatDays:Number(values.get('repeatDays')), publishClock:values.get('publishClock'), confirmPublish:values.has('confirmPublish'),
        madeForKids:values.get('kids') === 'yes' ? true : values.get('kids') === 'no' ? false : undefined,
        containsSyntheticMedia:values.get('synthetic') === 'yes' ? true : values.get('synthetic') === 'no' ? false : undefined,
        preparationChecks:values.getAll('videoChecks').map(Number), module:values.get('module'),
        styleId:values.get('styleId') || undefined,
        direction:values.get('direction'), targetSeconds:Number(values.get('targetSeconds')),
        ...(autoTopic ? {autoTopic:true,ratio:ratio || '9:16',language:language || 'en-US'} : spec ? {spec:spec.name} : {brief:{title,narration,ratio:ratio || '9:16',language:language || 'en-US'}}),
        topic:ref || (title && spec ? {title,date:toDateInput(0).slice(0,10),url:''} : undefined) };
      const result = await videoRequest(plan ? 'schedules/' + plan.id : cadence === 'once' ? 'jobs' : 'schedules',body);
      if (draft.text) nlDraft = '';
      if (route === 'create') navigate('automation');
      if (cadence === 'once') selectVideoLane('all','job:' + result.id);
      else render();
      return cadence === 'once' ? '生成任务已保存。' : '周期计划已保存。';
    }, 'task-form');
}
actions.newVideoJob = () => openTaskComposer();
actions.createFromScript = async () => { await openTaskComposer({ text: '使用我的文字稿制作视频', language: 'en-US', direction: 'auto', duration: '60' }); setTimeout(() => $('textarea[name="narration"]')?.focus(), 0); };
actions.useMaterialTopic = value => {
  const topic = materialsPanel?.rows?.[Number(value)];
  if (topic) return openTaskComposer({ topic:topic.title.slice(0,130), reference:topic });
};
actions.pickComposerTopic = () => {
  composerDraftSnapshot = captureTaskFormDraft();
  openMaterialsDialog(true);
};
actions.useComposerTopic = value => {
  const topic = materialsPanel?.rows?.[Number(value)];
  if (!topic) return;
  const captured = composerDraftSnapshot || {};
  composerDraftSnapshot = undefined;
  return openTaskComposer({ ...captured, topic:topic.title.slice(0,130), reference:topic });
};
actions.videoSchedules = () => {
  detailDialog('已有计划与执行记录', renderVideoSchedules(), button('新建生成任务','newVideoJob','','primary'));
  refreshVisibleVideoProgress();
};
actions.manageVideoSchedule = id => {
  const plan = scheduleList().find(item => item.id === id);
  if (!plan) return;
  const history = (plan.runs || []).map(run => '<li>' + h(videoTime(run.at)) + ' · ' + h(run.message || '已创建生成任务') +
    (run.jobId ? button('查看执行','selectVideo','job:' + run.jobId) : '') + '</li>').join('');
  detailDialog('周期计划 · ' + plan.task.title,'<p class="sub">' + h(cadenceNames[plan.cadence]) + ' · ' +
    (plan.nextAt ? '下次 ' + h(videoTime(plan.nextAt)) : plan.state === 'archived' ? '已归档' : '已暂停') + '</p>' +
    (history ? '<ul class="dash-list">' + history + '</ul>' : empty('暂无执行记录')),
    plan.state === 'archived' ? '' : button('编辑计划','editVideoSchedule',id) +
    button(plan.state === 'active' ? '暂停' : '恢复','changeVideoSchedule',id + ':' + (plan.state === 'active' ? 'pause' : 'resume')) +
    button('归档计划','changeVideoSchedule',id + ':archive'));
};
actions.editVideoSchedule = id => {
  const plan = scheduleList().find(item => item.id === id);
  if (!plan) return;
  const {task} = plan;
  return openTaskComposer({spec:task.spec,accountId:task.accountId,cadence:plan.cadence,runAt:shanghaiInput(plan.nextAt || plan.startAt), repeatDays:plan.repeatDays, publishClock:plan.publishRule?.clock,
    madeForKids:plan.publishRule?.madeForKids, containsSyntheticMedia:plan.publishRule?.containsSyntheticMedia,
    autoTopic:task.autoTopic,
    reference:task.topic,preparationChecks:task.preparationChecks,topic:task.brief ? task.title : task.topic?.title,narration:task.brief?.narration,
    language:task.brief?.language || (task.autoTopic ? 'en-US' : ''), ratio:ratioText(task.dimensions),styleId:task.styleId,module:task.module,direction:task.direction,duration:task.targetSeconds},plan);
};
actions.changeVideoSchedule = async value => {
  const [id,action] = value.split(':');
  await videoRequest('schedules/' + id,{action});
  actions.manageVideoSchedule(id);
};
actions.rescheduleVideoJob = id => {
  const job = localVideoJobs().find(item => item.id === id);
  if (!job) return;
  videoForm('修改一次性执行时间',dateInput('执行时间（北京时间）','runAt',shanghaiInput(job.runAt)),'保存',async values => {
    await videoRequest('job/' + id,{action:'reschedule',runAt:dateValue(values.get('runAt'))});
    return '执行时间已更新。';
  });
};


function recentVideoPlays() {
  const today = currentDate();
  const dates = Array.from({length: 7}, (_, index) => dayShift(today, index - 6));
  const totals = new Map();
  for (const row of data.dailyStats) {
    if (!inScope(row) || row.date < dates[0] || row.date > today || row.total_plays == null || row.total_plays === '') continue;
    const value = Number(row.total_plays);
    if (Number.isFinite(value) && value >= 0) totals.set(row.date, (totals.get(row.date) || 0) + value);
  }
  return dates.map(date => totals.get(date) ?? null);
}

function videoPlaySparkline(values) {
  const valid = values.filter(value => value !== null);
  if (valid.length < 2) return '';
  const maximum = Math.max(1, ...valid);
  const points = values.map((value, index) => value === null ? null : [3 + index * 12, 24 - value / maximum * 21]);
  return `<svg class="video-stat-trend" viewBox="0 0 78 27" aria-hidden="true">${points.map((point, index) => {
    if (!point) return '';
    const next = points[index + 1];
    return `<circle cx="${point[0]}" cy="${point[1]}" r="1.5"/>${next ? `<path d="M${point.join(' ')} L${next.join(' ')}"/>` : ''}`;
  }).join('')}</svg>`;
}

function renderVideoStats() {
  const entries = videoTaskEntries('all');
  const videos = entries.filter(entry => entry.row);
  const completed = entries.filter(entry => entry.job?.state === 'done' || entry.row?.output || entry.row?.status === 'published').length;
  const plays = recentVideoPlays();
  const daysWithData = plays.filter(value => value !== null).length;
  const playTotal = plays.reduce((total, value) => total + (value ?? 0), 0);
  const stats = [
    ['play', '总视频数', videos.length],
    ['send', '已发布', videos.filter(entry => entry.row.status === 'published' &&
      (entry.row.receipt?.privacy ? entry.row.receipt.privacy === 'public' : !entry.row.youtube?.state || entry.row.youtube.state === 'public')).length],
    ['clock', '待发布', videos.filter(entry => videoQueueLane(entry.row) === 'publish').length],
    ['check', '已完成', completed],
    ['chart', '近 7 天播放量', daysWithData ? compact(playTotal) : '—'],
  ];
  return `<section class="video-stats video-manager-stats" aria-label="数据概览">${stats.map(([icon, label, value]) =>
    `<div class="video-stat"><span class="video-stat-icon">${createIcon(icon)}</span><div class="video-stat-copy"><span>${h(label)}</span><b>${h(value)}</b>
      ${icon === 'chart' && daysWithData < 7 ? `<small>${daysWithData ? `有 ${daysWithData} 天记录` : '暂无按天数据'}</small>` : ''}</div>
      ${icon === 'chart' ? videoPlaySparkline(plays) : ''}</div>`).join('')}</section>`;
}

const videoOutputId = entry => entry.row?.output || entry.job?.output || '';
function ensureVideoMeta(entries) {
  const finished = entries.filter(entry => entry.row || entry.job?.state === 'done');
  for (const id of new Set(finished.map(videoOutputId).filter(id => /^[0-9a-f-]{36}$/.test(id || '')))) {
    if (Object.hasOwn(videoMeta, id) || videoMetaLoading.has(id)) continue;
    videoMetaLoading.add(id);
    fetch('/api/video/meta/' + id).then(res => res.ok ? res.json() : null).then(meta => {
      videoMeta[id] = meta;
      videoMetaLoading.delete(id);
      if (route === 'automation' && !$('editor').open) refreshVideoManagerBoard();
    }).catch(() => { videoMeta[id] = null; videoMetaLoading.delete(id); });
  }
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const clockLabel = sec => { const s = Math.floor(Number(sec) || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const ratioLabel = (w, h) => { const g = gcd(w, h) || 1; return w / g + ':' + h / g; };

// 列表状态统一为三字三类；详情抽屉仍保留 deskVideoState 的细分文案
function videoListState(entry) {
  const job = entry.job;
  if (job) return ['failed', 'cancelled'].includes(job.state) ? ['待审核', 'amber'] : ['待排期', 'blue'];
  const row = entry.row;
  if (!row) return ['待审核', 'amber'];
  if (['pending', 'rejected'].includes(row.status) || ['failed', 'auth_required', 'needs_check'].includes(row.publishState) ||
    ['failed', 'needs_check'].includes(row.youtube?.state)) return ['待审核', 'amber'];
  if (['waiting', 'uploading'].includes(row.publishState) || ['scheduled', 'processing'].includes(row.youtube?.state)) return ['待排期', 'blue'];
  if (row.status === 'published' || ['uploaded', 'manual'].includes(row.publishState)) return ['已发布', 'green'];
  return ['待排期', 'blue'];
}

function videoRatio(entry) {
  const row = entry.row;
  const candidates = [videoMeta[videoOutputId(entry)]?.dimensions, row?.dimensions, row?.ratio, row?.aspect_ratio, row?.aspectRatio,
    row?.width && row?.height ? [row.width, row.height] : null];
  for (const dims of candidates) {
    if (Array.isArray(dims) && Number(dims[0]) > 0 && Number(dims[1]) > 0) return ratioLabel(Number(dims[0]), Number(dims[1]));
  }
  // 只在显式字段与备注里找画幅；标题、简介里的 "16:9" 或备注里的时间戳不能当比例
  const declared = [row?.ratio, row?.aspect_ratio, row?.aspectRatio, row?.note].filter(x => typeof x === 'string').join(' ');
  const dims = /(\d{3,4})\s*[×xX*]\s*(\d{3,4})/.exec(declared);
  if (dims) return ratioLabel(Number(dims[1]), Number(dims[2]));
  const aspect = /(?<!\d)(9\s*[:：]\s*16|16\s*[:：]\s*9)(?!\d)/.exec(declared);
  if (aspect) return aspect[1].replace(/\s+/g, '').replace('：', ':');
  if (/竖屏|portrait|shorts/i.test(declared)) return '9:16';
  if (/横屏|landscape/i.test(declared)) return '16:9';
  // 补录 / 历史记录没有本机渲染元数据时，按制作形式兜底，比例列不再留空
  if (/白板|whiteboard/i.test(row?.source_form || '')) return '16:9';
  if (/动态图文|图文|slideshow/i.test(row?.source_form || '')) return '9:16';
  return '16:9';
}
function videoUpdated(entry) {
  const stamps = entry.row
    ? [entry.row.receipt?.publishedAt, entry.row.publishedAt, entry.row.reviewedAt, entry.row.youtube?.uploadedAt, publishPlan(entry.row)?.at]
    : [entry.job?.finishedAt, entry.job?.startedAt, entry.job?.runAt];
  const stamp = stamps.find(Boolean);
  const date = entry.row?.generated_date;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '');
  // 无精确时间戳时，用生成日期补齐为 YYYY/MM/DD 00:00，整列格式保持一致
  const label = stamp ? videoTime(stamp) : match ? `${match[1]}/${match[2]}/${match[3]} 00:00` : date ? videoTime(date) : '—';
  const value = (stamp ? new Date(stamp).getTime() : date ? new Date(date + 'T00:00:00+08:00').getTime() : 0) || 0;
  return { label, value };
}
function videoThumb(entry) {
  const id = videoOutputId(entry);
  const meta = videoMeta[id];
  const clock = clockLabel(entry.row?.duration_sec);
  if (id && meta?.cover) return `<span class="video-thumb"><img src="/api/video/cover/${h(id)}" alt="" loading="lazy"><span class="video-thumb-clock">${clock}</span></span>`;
  const publicId = publishedYoutubeId(entry.row);
  if (publicId) return `<span class="video-thumb"><img src="https://i.ytimg.com/vi/${h(publicId)}/mqdefault.jpg" alt="${h(entry.title)} 的 YouTube 缩略图" loading="lazy"><span class="video-thumb-clock">${clock}</span></span>`;
  const label = entry.job ? '等待生成' : entry.row?.file_path ? '封面待接入' : '无封面';
  return `<span class="video-thumb video-thumb-empty"><span class="video-thumb-empty-label">${label}</span>${entry.row?.duration_sec ? `<span class="video-thumb-clock">${clock}</span>` : ''}</span>`;
}
function videoProductionDetail(entry) {
  const row = entry.row;
  if (!row) return '';
  const id = row.output;
  const meta = id ? videoMeta[id] : null;
  const head = '<h3 class="video-prod-title video-section-title">脚本 / 发布文案 / 质量检查</h3>';
  if (!meta) {
    if (id && videoMetaLoading.has(id)) return `<section class="video-prod video-section">${head}<p class="sub">正在读取本机渲染产物…</p></section>`;
    const publicId = publishedYoutubeId(row);
    if (publicId && row.description) return `<section class="video-prod video-section">${head}<p class="sub">以下发布包来自补录资料；未关联本机 MP4、封面原图或制作脚本。</p><dl class="video-evidence">
      ${videoEvidence('发布标题', h(row.title))}${videoEvidence('公开时间', h(videoTime(row.receipt?.publishedAt || row.publishedAt)))}
      ${videoEvidence('简介全文', `<span class="video-published-description">${h(row.description)}</span>`)}
      ${row.tags ? videoEvidence('标签', h(row.tags.split(/[、,，]/).map(tag => tag.trim()).filter(Boolean).join(' · '))) : ''}
      ${row.cover ? videoEvidence('封面说明', h(row.cover)) : ''}
      ${row.playlist ? videoEvidence('播放列表', h(row.playlist)) : ''}
      ${row.subtitles ? videoEvidence('字幕', h(row.subtitles)) : ''}
      ${videoEvidence('公开视频', deskLink('https://www.youtube.com/watch?v=' + publicId, '在 YouTube 打开'))}
    </dl></section>`;
    return `<section class="video-prod video-section">${head}<p class="sub">此记录未关联本地渲染产物，脚本、发布文案与质量检查<strong>待接入</strong>。</p></section>`;
  }
  const qc = meta.qc || {};
  const qcMap = { technical_checks: '技术检查', visual_audio_content_review: '画面与配音复核', publication: '发布放行' };
  const qcText = { passed: '通过', pending: '待复核', pending_human_review: '待人工审核', blocked_until_review: '审核通过前不放行', pending_automatic_policy: '等待自动发布条件检查' };
  const qcRows = Object.entries(qcMap).map(([key, label]) => videoEvidence(label, qc[key] ? h(qcText[qc[key]] || qc[key]) : '<span class="muted">无记录</span>')).join('') +
    (qc.av_difference_seconds != null ? videoEvidence('音画时差', h(Number(qc.av_difference_seconds).toFixed(3) + ' 秒')) : '') +
    (qc.subtitle_end_seconds != null ? videoEvidence('字幕结束', h(Number(qc.subtitle_end_seconds).toFixed(2) + ' 秒')) : '');
  const scenes = (meta.scenes || []).map((scene, i) => `<li><b>${h(scene.heading || '分镜 ' + (i + 1))}</b><p class="sub">${h(scene.narration)}</p></li>`).join('');
  const sources = (meta.sources || []).map(url => { const safe = safeUrl(url); return safe ? deskLink(safe, new URL(safe).hostname) : ''; }).filter(Boolean).join(' · ');
  const files = [meta.media ? `<a href="/api/video/media/${h(id)}" download="final.mp4">final.mp4</a>` : '',
    ...(meta.artifacts || []).map(name => `<a href="/api/video/artifact/${h(id)}/${h(name)}" download="${h(name)}">${h(name)}</a>`)]
    .filter(Boolean).join(' · ');
  return `<section class="video-prod video-section">${head}
    <p class="sub">${[meta.module && '形式 ' + h(videoModuleNames[meta.module] || meta.module), meta.language && '语言 ' + h(meta.language), meta.dimensions && h(meta.dimensions.join('×')), meta.duration != null && h(Number(meta.duration).toFixed(1) + ' 秒')].filter(Boolean).join(' · ')}</p>
    <h4>脚本分镜</h4>${scenes ? '<ol class="video-scenes">' + scenes + '</ol>' : '<p class="sub">脚本分镜待接入。</p>'}
    <h4>发布文案</h4><dl class="video-evidence">
      ${videoEvidence('标题', h(meta.title || row.publishTitle || row.title))}
      ${meta.description ? videoEvidence('描述', h(meta.description)) : ''}
      ${(meta.tags || []).length ? videoEvidence('标签', h(meta.tags.join(' · '))) : ''}
      ${meta.publishStatus ? videoEvidence('发布状态', h(qcText[meta.publishStatus] || meta.publishStatus)) : ''}
      ${sources ? videoEvidence('参考来源', sources) : ''}
    </dl>
    <h4>制作档案</h4><p class="sub">${files || '此记录暂无附加档案。'}</p>
    <h4>质量检查</h4><dl class="video-evidence">${qcRows}</dl>
  </section>`;
}

function videoDrawer(accountId = '', draftsOnly = false, activeTab = videoTab) {
  const entries = videoTaskEntries(activeTab, accountId, draftsOnly);
  const selected = entries.find(entry => entry.key === videoDrawerKey) || (videoDrawerKey.startsWith('job:') &&
    localVideoJobs().filter(job => accountId ? String(job.accountId) === String(accountId) :
      scope === 'all' || account(job.accountId)?.region === scope).map(videoJobEntry).find(entry => entry.key === videoDrawerKey));
  if (!selected) return '';
  let body = '';
  if (selected.row) body = deskVideoDetail(selected.row);
  if (selected.job) {
    const { job } = selected;
    body = `<header class="video-detail-header"><h2>${h(job.title)}</h2>${deskBadge(...selected.state)}</header>
      <div class="video-meta-strip">
        <span class="video-target">${selected.target ? platformBadge(selected.target.platform, true) : ''}<strong>${h(selected.target?.name || '未关联账号')}</strong></span>
        <span class="video-chips">${videoChip('形式', videoModuleNames[job.module || 'slideshow'])}${videoChip('目标时长', (job.targetSeconds || 60) + ' 秒')}${videoChip('选题方向', job.direction === 'auto' || !job.direction ? '自动匹配' : job.direction)}</span>
      </div>
      <div class="row video-actions video-actions-main">${job.queueId && videoRow(job.queueId) ? button('查看成片记录', 'videoJobOutput', job.queueId, 'primary') : ''}
      ${job.output ? deskLink('/api/video/log/' + job.output, '渲染日志') : ''}
      ${job.state === 'scheduled' ? button('取消排程', 'videoJob', job.id + ':cancel') : ''}
      ${job.state === 'scheduled' && !job.scheduleId ? button('修改时间','rescheduleVideoJob',job.id) : ''}
      ${['failed', 'cancelled'].includes(job.state) ? button('立即重试', 'videoJob', job.id + ':retry') : ''}</div>
      ${job.state === 'running' ? `<p class="sub" data-job-progress="${h(job.id)}" aria-live="polite">等待后台输出进度…</p>` : ''}${videoBanner(job.message, 'red')}
      ${videoSection('制作配置', '', `<dl class="video-evidence">${videoEvidence('生产脚本', h(job.spec || '自填英文旁白'))}${job.topic ? videoEvidence('参考选题', topicReference(job.topic, false)) : ''}${videoEvidence('计划生成', h(videoTime(job.runAt)))}</dl>`)}
      ${videoSection('执行记录', '', `<dl class="video-evidence">${job.preparationChecks?.length ? videoEvidence('生成前已勾选', h(job.preparationChecks.length + ' 项')) : ''}${job.startedAt ? videoEvidence('开始执行', h(videoTime(job.startedAt))) : ''}${job.finishedAt ? videoEvidence('结束时间', h(videoTime(job.finishedAt))) : ''}</dl>${(job.attempts || []).map(attempt => '<p class="sub">' + h(videoTime(attempt.at)) + ' · ' + h(attempt.message || jobLabels[attempt.state]) +
        (attempt.output ? ' · ' + deskLink('/api/video/log/' + attempt.output,'历史日志') : '') + '</p>').join('')}`)}
      ${job.brief ? '<details class="video-prod"><summary>旁白脚本</summary><p class="video-narration">' + h(job.brief.narration) + '</p></details>' : ''}`;
  }
  return `<div class="video-drawer-backdrop" data-action="closeVideoDrawer" aria-hidden="true"></div>
    <aside class="video-drawer" role="dialog" aria-label="任务详情">
      <button type="button" class="video-drawer-close" data-action="closeVideoDrawer" aria-label="关闭详情">×</button>
      ${body}
      ${videoProductionDetail(selected)}
    </aside>`;
}

actions.closeVideoDrawer = () => {
  const key = videoDrawerKey;
  videoDrawerKey = '';
  render();
  [...document.querySelectorAll('button[data-action="selectVideo"]')].find(node => node.dataset.value === key)?.focus({preventScroll:true});
};

async function refreshVisibleVideoProgress() {
  const nodes = [...document.querySelectorAll('[data-job-progress]')];
  const ids = new Set(nodes.map(node => node.dataset.jobProgress));
  await Promise.all([...ids].map(async id => {
    const res = await fetch('/api/video/progress/' + encodeURIComponent(id)).catch(() => null);
    if (!res?.ok) return;
    const progress = await res.json();
    if (!progress) return;
    const label = progress.stage + ' ' + progress.current + ' / ' + progress.total;
    for (const node of nodes) if (node.dataset.jobProgress === id && node.textContent !== label) node.textContent = label;
  }));
}

function videoManagerPage() {
  const query = videoSearchQuery.trim().toLowerCase();
  const filtered = videoTaskEntries(videoTab, videoAccountFilter).filter(entry =>
    !query || [entry.title, entry.row?.tags, entry.row?.topic?.title, entry.row?.source_form, entry.target?.name, entry.target?.platform]
      .some(value => String(value || '').toLowerCase().includes(query)));
  filtered.sort((a,b) => (videoSort === 'updated' ? -1 : 1) * (videoUpdated(a).value - videoUpdated(b).value));
  const pageSize = videoView === 'cards' ? 8 : 5;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.max(1, Math.min(videoPage, pages));
  return { total: filtered.length, pages, current, entries:filtered.slice((current - 1) * pageSize, current * pageSize) };
}

function videoManagerPageControls(page) {
  if (page.pages === 1) return `<div class="video-pagination"><span>共 ${page.total} 条</span></div>`;
  const neighbors = new Set([1, page.pages, page.current-1, page.current, page.current+1]);
  const positions = [...neighbors].filter(n => n >= 1 && n <= page.pages).sort((a,b) => a-b);
  return `<nav class="video-pagination" aria-label="视频列表分页"><span>共 ${page.total} 条</span>
    <button type="button" data-action="videoPage" data-value="${page.current-1}" aria-label="上一页"${page.current === 1 ? ' disabled' : ''}>‹</button>
    ${positions.map((n,i) => `${i && n-positions[i-1]>1 ? '<span aria-hidden="true">…</span>' : ''}<button type="button" data-action="videoPage" data-value="${n}"${n === page.current ? ' aria-current="page"' : ''}>${n}</button>`).join('')}
    <button type="button" data-action="videoPage" data-value="${page.current+1}" aria-label="下一页"${page.current === page.pages ? ' disabled' : ''}>›</button>
  </nav>`;
}

function videoManagerViews(row) {
  if (!row) return null;
  const publicId = publishedYoutubeId(row) || row.youtube?.id;
  const metrics = data.videos.find(item => item.account_id === row.account_id &&
    (publicId ? item.platformVideoId === publicId || youtubeVideoId(item.url || '') === publicId : item.title === row.title && item.date === row.generated_date));
  return row.officialMetrics?.views ?? row.performance?.at(-1)?.views ?? (metrics ? metricValue(metrics, 'plays') : null);
}

function videoManagerIconButton(label, action, value, icon) {
  return `<button type="button" class="video-row-btn video-manager-icon-button" data-action="${action}" data-value="${h(value)}" aria-label="${h(label)}" title="${h(label)}">${createIcon(icon)}</button>`;
}

function renderVideoTasks(accountId = '', draftsOnly = false) {
  const management = !accountId && !draftsOnly;
  const tabs = draftsOnly ? channelDraftTabs : videoTabs;
  const activeTab = draftsOnly ? channelDraftTab : videoTab;
  const showChecks = !management || videoBatchMode;
  const counts = Object.fromEntries(Object.keys(tabs).map(key => [key, videoTaskEntries(key, accountId, draftsOnly).length]));
  const page = management ? videoManagerPage() : null;
  const entries = page?.entries || videoTaskEntries(activeTab, accountId, draftsOnly).sort((a,b) =>
    (videoSort === 'updated' ? -1 : 1) * (videoUpdated(a).value - videoUpdated(b).value));
  ensureVideoMeta(entries);
  const removable = entries.filter(videoCanRemove);
  const selectedEntries = videoTaskEntries('all', accountId, draftsOnly).filter(entry => videoSelected.has(entry.key));
  const allChecked = removable.length > 0 && removable.every(entry => videoSelected.has(entry.key));
  const rows = entries.map(entry => {
    const row = entry.row;
    const duration = row?.duration_sec || videoMeta[videoOutputId(entry)]?.duration;
    const tags = management && row?.tags
      ? String(row.tags).split(/[、,，]/).map(tag => tag.trim()).filter(Boolean).slice(0,3) : [];
    const publicId = publishedYoutubeId(row);
    let ops = '';
    if (management) {
      const canPlayLocal = row?.output && (row.localMedia || row.digest);
      if (canPlayLocal || publicId) ops += videoManagerIconButton('播放', publicId ? 'selectVideo' : 'previewVideo',
        publicId ? entry.key : row.id,'play');
      if (row?.status === 'published') ops += videoManagerIconButton('回填复盘数据','recordVideoMetrics',row.id,'chart');
      ops += videoManagerIconButton('详情','selectVideo',entry.key,'more');
    } else {
      if (row) ops += publicId ? button('播放','selectVideo',entry.key,'video-row-btn') : button('播放','previewVideo',row.id,'video-row-btn');
      ops += button('详情','selectVideo',entry.key,'video-row-btn');
    }
    const planned = management && row
      ? row.youtube?.state === 'scheduled' ? row.youtube.publishAt : row.publishState === 'waiting' ? publishPlan(row)?.at : ''
      : '';
    const views = management ? videoManagerViews(row) : null;
    return `<div class="video-trow${videoDrawerKey === entry.key ? ' is-open' : ''}" role="row" data-action="selectVideo" data-value="${h(entry.key)}">
      ${showChecks ? `<span class="video-tcell video-tcheck" role="cell"><input type="checkbox" data-action="noop" data-change="videoCheck" value="${h(entry.key)}"${videoSelected.has(entry.key) ? ' checked' : ''}${videoCanRemove(entry) ? '' : ' disabled title="发布记录或执行中的任务不能移除"'} aria-label="选择 ${h(entry.title)}"></span>` : ''}
      <span class="video-tcell video-tinfo" role="cell">${videoThumb(entry)}<span class="video-ttitle"><strong title="${h(entry.title)}">${h(entry.title)}</strong>${tags.length ? `<span class="video-row-tags">${tags.map(tag => `<span>${h(tag)}</span>`).join('')}</span>` : `<small>${h(row?.source_form || entry.job?.spec || (entry.target?.name || '未关联账号'))}</small>`}</span></span>
      <span class="video-tcell video-taccount" role="cell">${entry.target ? `${management ? channelAvatar(entry.target, { authorizedOnly:true }) : platformBadge(entry.target.platform, true)}<span class="video-account-name" title="${h(entry.target.name)}">${h(entry.target.name)}</span>` : '<span class="muted">未关联</span>'}</span>
      <span class="video-tcell video-tduration" role="cell">${management ? '<small class="video-card-metric">时长</small>' : ''}${duration ? clockLabel(duration) : '—'}</span>
      <span class="video-tcell video-tratio" role="cell">${management ? '<small class="video-card-metric">画幅</small>' : ''}${videoRatio(entry)}</span>
      <span class="video-tcell video-tstate" role="cell">${deskBadge(...videoListState(entry))}</span>
      ${management ? `<span class="video-tcell video-tviews" role="cell"><small class="video-card-metric">播放量</small>${views == null ? '—' : h(compact(views))}</span>
      <span class="video-tcell video-tupdated video-tplan" role="cell">${planned ? h(videoTime(planned)) : '—'}</span>` :
      `<span class="video-tcell video-tupdated" role="cell">${h(videoUpdated(entry).label)}</span>`}
      <span class="video-tcell video-tops" role="cell">${ops}</span>
    </div>`;
  }).join('');
  const lanes = `<nav class="video-lanes" aria-label="任务分类">${Object.entries(tabs).map(([key, label]) =>
    `<button type="button" data-action="${draftsOnly ? 'channelDraftTab' : 'videoTab'}" data-value="${key}" aria-pressed="${activeTab === key}">${label}<span>${counts[key]}</span></button>`).join('')}</nav>`;
  return `<section class="video-board${management ? ' video-manager-board' + (videoView === 'cards' ? ' is-cards' : '') + (videoBatchMode ? ' is-batch' : '') : ''}" aria-label="任务列表">
    ${management ? `<div class="video-board-toolbar">${lanes}<div class="video-view-actions">
      <button type="button" data-action="videoView" data-value="cards" aria-label="卡片视图" aria-pressed="${videoView === 'cards'}">${createIcon('tiles')}</button>
      <button type="button" data-action="videoView" data-value="list" aria-label="列表视图" aria-pressed="${videoView === 'list'}">${createIcon('list')}</button>
      ${button(videoSort === 'updated' ? '更新近到远 ↓' : '更新远到近 ↑','videoSort')}
      <button type="button" data-action="videoBatchToggle" aria-pressed="${videoBatchMode}">${videoBatchMode ? '退出批量选择' : '批量选择'}</button>
    </div></div>` : lanes}
    ${showChecks && (management || selectedEntries.length) ? `<div class="video-bulk">已选 ${selectedEntries.length} 项
      ${management && removable.length ? button(allChecked ? '取消本页全选' : '全选本页','videoSelectPage',allChecked ? 'off' : 'on') : ''}
      ${selectedEntries.length ? button('批量移除','videoBulkRemove','','record-delete') + button('取消选择','videoClearSelection') : ''}
    </div>` : ''}
    <div class="video-table" role="table">
      <div class="video-thead" role="row">
        ${showChecks ? `<span class="video-tcell video-tcheck" role="columnheader"><input type="checkbox" data-action="noop" data-change="videoCheckAll"${allChecked ? ' checked' : ''}${removable.length ? '' : ' disabled'} aria-label="${management ? '选择本页可移除条目' : '选择当前分类中可移除的任务'}"></span>` : ''}
        <span class="video-tcell video-tinfo" role="columnheader">视频信息</span><span class="video-tcell video-taccount" role="columnheader">账号 / 平台</span>
        <span class="video-tcell video-tduration" role="columnheader">时长</span><span class="video-tcell video-tratio" role="columnheader">比例</span><span class="video-tcell video-tstate" role="columnheader">状态</span>
        ${management ? '<span class="video-tcell video-tviews" role="columnheader">播放量</span><span class="video-tcell video-tplan" role="columnheader">发布计划</span>' :
        `<span class="video-tcell video-tsort" role="columnheader"><button type="button" data-action="videoSort">更新时间 ${videoSort === 'updated' ? '↓' : '↑'}</button></span>`}
        <span class="video-tcell video-tops" role="columnheader">操作</span>
      </div>
      ${rows || `<div class="video-tempty">${empty(management ? '没有符合条件的视频或任务。' : '当前没有' + tabs[activeTab] + '记录。')}</div>`}
    </div>
    ${management ? videoManagerPageControls(page) : ''}
    ${videoDrawer(accountId, draftsOnly, activeTab)}
  </section>`;
}

function refreshVideoManagerBoard() {
  const board = document.querySelector('.video-manager-board');
  if (!board) return;
  board.outerHTML = renderVideoTasks();
  if (typeof ORIN_I18N !== 'undefined') ORIN_I18N.apply(document.querySelector('.video-manager-board'));
}

function videoCanRemove(entry) {
  if (entry.job) return ['done', 'failed', 'cancelled'].includes(entry.job.state);
  const row = entry.row;
  return Boolean(row && row.status !== 'published' && !['uploading', 'needs_check', 'uploaded', 'manual'].includes(row.publishState));
}
actions.videoCheck = (value, node) => { node.checked ? videoSelected.add(value) : videoSelected.delete(value); render(); };
actions.videoCheckAll = (_value, node) => {
  const draftsOnly = route === 'channelPublish' && channelPublishTab === 'drafts';
  const entries = draftsOnly ? videoTaskEntries(channelDraftTab, selectedChannelId, true) : videoManagerPage().entries;
  if (draftsOnly) videoSelected.clear();
  entries.filter(videoCanRemove).forEach(entry => node.checked ? videoSelected.add(entry.key) : videoSelected.delete(entry.key));
  render();
};
actions.videoClearSelection = () => { videoSelected.clear(); render(); };
actions.videoBatchToggle = () => {
  videoBatchMode = !videoBatchMode;
  videoSelected.clear();
  render();
};
actions.videoSelectPage = value => actions.videoCheckAll('', { checked:value === 'on' });

actions.videoSort = () => { videoSort = videoSort === 'updated' ? 'oldest' : 'updated'; videoPage = 1; render(); };
actions.videoPage = value => { videoPage = Number(value) || 1; render(); };
actions.videoView = value => {
  const nextView = value === 'cards' ? 'cards' : 'list';
  if (nextView === videoView) return;
  videoView = nextView;
  videoPage = 1;
  render();
};
actions.videoFilterAccount = value => { videoAccountFilter = value; videoPage = 1; refreshVideoManagerBoard(); };
actions.videoBulkRemove = async () => {
  const draftsOnly = route === 'channelPublish' && channelPublishTab === 'drafts';
  const entries = videoTaskEntries('all', draftsOnly ? selectedChannelId : '', draftsOnly)
    .filter(entry => videoSelected.has(entry.key) && videoCanRemove(entry));
  if (!entries.length) { status('所选任务当前不能移除。', true); return; }
  if (!confirm('确认移除这 ' + entries.length + ' 条任务或成片记录？本地视频文件会保留。')) return;
  let done = 0;
  const errors = [];
  for (const entry of entries) {
    try {
      await videoRequest(entry.job ? 'job/' + entry.job.id : 'remove/' + entry.row.id, entry.job ? { action: 'remove' } : {});
      videoSelected.delete(entry.key);
      done++;
    } catch (error) { errors.push(error.message); }
  }
  render();
  status('已移除 ' + done + ' / ' + entries.length + ' 条。' + (errors.length ? ' 失败原因：' + errors[0] : ''), Boolean(errors.length));
};

function renderVideoSchedules() {
  const jobs = localVideoJobs().filter(job => scope === 'all' || account(job.accountId)?.region === scope);
  const active = jobs.filter(job => ['scheduled', 'running'].includes(job.state)).slice().reverse();
  const recent = jobs.filter(job => ['done', 'failed', 'cancelled'].includes(job.state)).slice(-8).reverse();
  const plans = scheduleList().filter(plan => plan.state !== 'archived').map(plan => `<li><b>${h(plan.task.title)}</b>
    <span class="muted">${h(cadenceNames[plan.cadence])} · ${plan.nextAt ? h(videoTime(plan.nextAt)) : '已暂停'}</span>
    ${button('管理计划','manageVideoSchedule',plan.id)}</li>`).join('');
  const activeRows = active.map(job => `<li class="row"><b>${h(job.title)}</b>
    <span class="muted">${h(jobLabels[job.state])} · 计划 ${h(videoTime(job.runAt))}${job.startedAt ? ' · 开始 ' + h(videoTime(job.startedAt)) : ''}</span>
    ${job.state === 'running' ? `<span class="sub" data-job-progress="${h(job.id)}">后台执行中</span>` : ''}
    ${button('查看','selectVideo','job:' + job.id)}</li>`).join('');
  const recentRows = recent.map(job => `<li class="row"><b>${h(job.title)}</b>
    <span class="muted">${h(jobLabels[job.state])} · ${h(videoTime(job.finishedAt || job.startedAt || job.runAt))}</span>
    ${job.message ? `<span class="muted">${h(job.message)}</span>` : ''}
    ${job.output ? deskLink('/api/video/log/' + job.output, '日志') : ''}
    ${['failed', 'cancelled'].includes(job.state) ? button('重试', 'videoJob', job.id + ':retry') : ''}</li>`).join('');
  return `<section class="video-ops" aria-label="定时任务与执行动态">
    <div class="video-ops-col">
      <h2 class="video-ops-title">周期计划与待执行任务</h2>
      <p class="sub">北京时间 · 新版服务运行时执行</p>
      ${plans || activeRows ? '<ul class="dash-list">' + plans + activeRows + '</ul>' : empty('暂无排队或执行中的定时任务。')}</div>
    <div class="video-ops-col"><h2 class="video-ops-title">执行动态与历史</h2>${recentRows ? '<ul class="dash-list">' + recentRows + '</ul>' : empty('暂无历史执行记录。')}</div>
  </section>`;
}

function renderVideoDesk() {
  const accounts = scopedAccounts();
  if (videoAccountFilter && !accounts.some(row => String(row.id) === videoAccountFilter)) videoAccountFilter = '';
  return `<div class="video-manager">
    <header class="video-manager-head"><div><h1>视频管理</h1><p>查看生成进度、审核成片并跟踪发布结果。</p></div>
      <div class="video-manager-actions">
        <label class="video-manager-search">${createIcon('search')}<input id="video-manager-search" type="search" aria-label="搜索视频标题或关键词" placeholder="搜索视频标题 / 关键词" value="${h(videoSearchQuery)}"></label>
        <details class="video-manager-filter"><summary>${createIcon('filter')}筛选</summary>
          <label>账号<select data-change="videoFilterAccount">${flowOptions([['','全部账号'],...accounts.map(row => [row.id,row.name])],videoAccountFilter)}</select></label>
        </details>
        ${button('检查项','videoCheckTemplates')}
        <button type="button" class="primary" data-action="newVideoJob">${createIcon('plus')}新建生成任务</button>
        ${editButton('添加成片','reviewQueue')}
      </div>
    </header>
    ${renderVideoStats()}
    ${renderVideoTasks()}
  </div>`;
}

actions.noop = () => {};
actions.videoTab = value => { videoTab = Object.hasOwn(videoTabs, value) ? value : 'all'; videoPage = 1; videoDrawerKey = ''; render(); };
actions.channelDraftTab = value => {
  channelDraftTab = Object.hasOwn(channelDraftTabs, value) ? value : 'all';
  sessionStorage.setItem('orin-channel-draft-tab', channelDraftTab);
  videoDrawerKey = '';
  render();
};
actions.selectVideo = value => {
  if ($('editor').open) $('editor').close();
  videoDrawerKey = value;
  render();
  document.querySelector('.video-drawer-close')?.focus();
  refreshVisibleVideoProgress();
};
document.addEventListener('input', event => {
  if (event.target.id !== 'video-manager-search') return;
  videoSearchQuery = event.target.value;
  videoPage = 1;
  refreshVideoManagerBoard();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && ['automation','channelPublish'].includes(route) && videoDrawerKey && !$('editor').open) actions.closeVideoDrawer();
});
actions.videoJobOutput = id => {
  const row = videoRow(id);
  if (!row) return;
  selectVideoLane(videoQueueLane(row), 'video:' + row.id);
};
