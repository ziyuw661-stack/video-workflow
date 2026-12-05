'use strict';
let operationsAccount = '';
let operationsDays = 90;
let operationsReport = '';
const operationsDate = delta => dayShift(currentDate(), delta);
const opsList = values => values?.length ? '<ul>' + values.map(value => '<li>' + h(value) + '</li>').join('') + '</ul>' : empty('数据不足，暂无结论');
const opsNumber = value => value == null ? '—' : exactNumber(value);

renderers.operations = () => {
  const accounts = data.accounts.filter(row => String(row.platform).toLowerCase() === 'youtube');
  if (!operationsAccount || !accounts.some(row => String(row.id) === String(operationsAccount))) operationsAccount = String(accounts[0]?.id || '');
  const reports = (data.operationsReports || []).filter(row => !operationsAccount || String(row.accountId) === operationsAccount)
    .slice().sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  if (!reports.some(row => String(row.id) === operationsReport)) operationsReport = String(reports[0]?.id || '');
  const report = reports.find(row => String(row.id) === operationsReport);
  const account = accounts.find(row => String(row.id) === operationsAccount);
  const sync = data.settings?.platformSync?.[operationsAccount];
  return heading('AI 运营分析', '基于 YouTube 官方同步数据。事实、AI 推断和创作建议分开展示。') +
    panel('统计范围', `<div class="row form-actions"><label>账号 <select id="operations-account">${accounts.map(row => '<option value="' + row.id + '"' + (String(row.id) === operationsAccount ? ' selected' : '') + '>' + h(row.name) + '</option>').join('')}</select></label>
      <label>范围 <select id="operations-days">${[30,90,180,365].map(days => '<option value="' + days + '"' + (days === operationsDays ? ' selected' : '') + '>近 ' + days + ' 天</option>').join('')}</select></label>
      ${button('生成本期报告', 'generateOperations', '', 'primary')}
      ${button(data.settings?.operationsAnalysis?.[operationsAccount]?.enabled ? '关闭每周分析' : '开启每周分析', 'toggleOperationsSchedule')}</div>
      <p class="sub">${h(account ? '账号：' + account.name : '暂无 YouTube 账号')} · ${h(sync?.analyticsSync?.status === 'synced' ? 'Analytics 最近同步：' + sync.analyticsSync.lastSuccessAt : 'Analytics 未授权或暂无深度数据；报告将明确标注缺口')}</p>`)
    + panel('历史报告', reports.length ? '<div class="row form-actions">' + reports.map(row => button(row.period.startDate + ' — ' + row.period.endDate + ' · ' + row.createdAt.slice(0,10), 'selectOperationsReport', row.id, String(row.id) === operationsReport ? 'primary' : '')).join('') + '</div>' : empty('尚无报告'))
    + (report ? operationsReportHtml(report) : '');
};

function operationsReportHtml(report) {
  const facts = report.facts || {};
  const videos = facts.videos || [];
  const daily = facts.daily || [];
  return panel('客观数据', `<p class="sub">${h(report.period.startDate + ' — ' + report.period.endDate)} · 来源 ${h((report.source || []).join('、'))} · 采集/生成 ${h(report.createdAt)}</p>
    ${statsStrip([['正式视频样本', opsNumber(facts.baseline?.videoCount)], ['累计播放中位数', opsNumber(facts.baseline?.medianViews)],
      ['频道观看时长', facts.account?.analytics?.watchMinutes == null ? '—' : opsNumber(facts.account.analytics.watchMinutes) + ' 分钟'],
      ['平均观看时长', facts.account?.analytics?.averageViewDurationSec == null ? '—' : Number(facts.account.analytics.averageViewDurationSec).toFixed(1) + ' 秒'],
      ['平均观看百分比', percent(facts.account?.analytics?.averageViewPercentage, 1)], ['Reach 展示次数', opsNumber(facts.account?.reach?.impressions)],
      ['Reach 展示点击率', facts.account?.reach?.ctrFraction == null ? '—' : percent(facts.account.reach.ctrFraction * 100, 2)],
      ['有效日期', daily.length]])}
    ${facts.gaps?.length ? '<p class="sub">数据限制：' + h(facts.gaps.join('；')) + '</p>' : ''}
    <div class="ops-video-grid">${videos.map(video => `<article class="panel"><h3>${h(video.title)}</h3><div class="video-screen video-youtube-player"><iframe title="${h(video.title)}" src="https://www.youtube-nocookie.com/embed/${h(video.platformVideoId)}" referrerpolicy="origin" loading="lazy" allowfullscreen></iframe></div>
      <p><a href="https://www.youtube.com/watch?v=${h(video.platformVideoId)}" target="_blank" rel="noopener noreferrer">播放 / 直接跳转</a> · ${h(video.date)} · ${h(video.durationSec == null ? '时长未知' : video.durationSec + ' 秒')}</p>
      <p>累计播放 ${opsNumber(video.views)} · 累计点赞 ${opsNumber(video.likes)} · 累计评论 ${opsNumber(video.comments)} · 周期观看 ${video.analytics?.watchMinutes == null ? '暂无 Analytics' : opsNumber(video.analytics.watchMinutes) + ' 分钟'} · Reach 展示 ${opsNumber(video.reach?.impressions)} · 点击率 ${video.reach?.ctrFraction == null ? '—' : percent(video.reach.ctrFraction * 100, 2)}</p>
      ${video.description ? '<p class="sub">简介：' + h(video.description) + '</p>' : ''}${video.tags?.length ? '<p class="sub">标签：' + h(video.tags.join(' · ')) + '</p>' : ''}
      ${button('查看视频详情', 'videoDetail', video.id)}</article>`).join('')}</div>
    ${daily.length ? '<h3>每日趋势</h3><div class="table-wrap"><table><thead><tr><th>日期</th><th>播放</th><th>点赞</th><th>评论</th><th>观看分钟</th><th>Reach 展示</th><th>展示点击率</th></tr></thead><tbody>' + daily.map(day => '<tr><td>' + h(day.date) + '</td><td>' + opsNumber(day.views) + '</td><td>' + opsNumber(day.likes) + '</td><td>' + opsNumber(day.comments) + '</td><td>' + opsNumber(day.watchMinutes) + '</td><td>' + opsNumber(day.reach?.impressions) + '</td><td>' + (day.reach?.ctrFraction == null ? '—' : percent(day.reach.ctrFraction * 100, 2)) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="sub">每日 Analytics / Reach 趋势暂无数据。</p>'}`)
    + panel('AI 推断', '<p>' + h(report.inference?.summary || '无有效总结') + '</p><h3>表现亮点</h3>' + opsList(report.inference?.highlights) +
      '<h3>待改进视频</h3>' + opsList(report.inference?.improvements) + '<h3>主题与风格</h3>' + opsList(report.inference?.themes) +
      '<h3>观众行为（官方数据）</h3>' + opsList(report.inference?.audience), h((report.provider || 'AI') + ' · ' + (report.model || '')))
    + panel('下一阶段创作建议', report.suggestions?.length ? report.suggestions.map((item,index) => `<div class="ops-suggestion"><h3>${h(item.title)} ${badge(item.state === 'adopted' ? '已采用' : item.state === 'ignored' ? '已忽略' : '待决定')}</h3><p>${h(item.reason)}</p><label>可修改创作需求<textarea id="ops-prompt-${index}" rows="4" maxlength="3600">${h(item.adoptedPrompt || item.prompt)}</textarea></label><div class="row form-actions">${button('采用并进入视频创作中心', 'adoptOperations', report.id + ':' + index, 'primary')}${button('忽略', 'ignoreOperations', report.id + ':' + index)}</div></div>`).join('') : empty('暂无可执行建议'),
      '采用前可编辑，已有创作风格不会自动更改。');
}

async function operationsReload() {
  const response = await fetch('/api/data');
  if (!response.ok) throw new Error(await response.text());
  data = normalize(await response.json());
  etag = response.headers.get('ETag');
  render();
}
actions.selectOperationsReport = id => { operationsReport = String(id); render(); };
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
  const enabled = !data.settings?.operationsAnalysis?.[operationsAccount]?.enabled;
  const response = await fetch('/api/operations-analysis/schedule', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: Number(operationsAccount), enabled }) });
  if (!response.ok) throw new Error(await response.text());
  await operationsReload();
  status(enabled ? '已开启每周分析' : '已关闭每周分析');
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
