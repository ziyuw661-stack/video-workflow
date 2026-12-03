'use strict';

const importLabels = {
  accounts: ['账号名称', '平台', '地区', '账号分级', '粉丝数', '本周发布', '变现路径', '备注'],
  videos: ['标题', '账号', '日期', '时长秒', '播放', '点赞', '评论', '分享', '收藏', '涨粉', '2秒留存%', '5秒留存%', '完播率%', '平均观看秒', '封面点击率%', '备注'],
  dailyStats: ['账号', '日期', '当天总播放', '投稿数', '粉丝总数', '粉丝净增', '备注'],
  revenues: ['账号', '日期', '收益类别', '到账金额', '币种', '备注'],
  tasks: ['标题', '账号', '日期', '类型', '状态', '备注'],
  materials: ['标题', '类型', '平台', '方向', '原始链接', '状态', '开头钩子', '内容结构', '可复用的地方']
};
const columnAliases = {
  name: ['账号名', '账号', '频道'], title: ['视频标题', '内容标题', '选题', '任务'], date: ['发布日期', '发布时间', '记账日期', '排期日期', '统计日期'],
  account_id: ['账号名', '账号名称', '账号ID'], plays: ['播放量', '观看次数', '总播放', '观看量'], likes: ['赞', '点赞数'],
  comments: ['评论数'], shares: ['分享数'], saves: ['收藏数'], new_followers: ['新增粉丝', '涨粉数'], total_plays: ['总播放', '播放', '播放量'],
  completion_rate: ['完播率'], avg_watch_sec: ['平均观看时长'], ctr: ['点击率', '封面点击率'], amount: ['金额', '收入'],
  category: ['类别', '分类'], status: ['处理状态'], url: ['链接', '视频链接'], direction: ['选题方向']
};
Object.assign(columnAliases, {
  title: [...columnAliases.title, 'Title', 'Video title'],
  date: [...columnAliases.date, 'Date', 'Published', 'Video publish time'],
  account_id: [...columnAliases.account_id, 'Account', 'Channel'],
  plays: [...columnAliases.plays, 'Views', 'Video views'],
  total_plays: [...columnAliases.total_plays, 'Views', 'Total views'],
  likes: [...columnAliases.likes, 'Likes'],
  comments: [...columnAliases.comments, 'Comments'],
  shares: [...columnAliases.shares, 'Shares']
});
const importOrder = ['videos', 'revenues', 'accounts', 'tasks', 'materials', 'dailyStats'];
const columnKey = value => String(value).normalize('NFKC').toLowerCase().replace(/[\s%]/g, '');

function parseTable(text) {
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) return [];
  const delimiter = clean.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (char === '"' && quoted && clean[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"' && (quoted || cell === '')) quoted = !quoted;
    else if (!quoted && char === delimiter) { row.push(cell); cell = ''; }
    else if (!quoted && (char === '\r' || char === '\n')) {
      if (char === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('表格里有未闭合的双引号。');
  row.push(cell);
  rows.push(row);
  return rows.filter(cells => cells.some(value => value.trim()));
}

function importDate(text) {
  const match = text.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?:日|\s.*|T.*)?$/);
  if (!match) throw new Error('日期格式应为 2026-11-26 或 2026/11/26');
  const value = [match[1], match[2].padStart(2, '0'), match[3].padStart(2, '0')].join('-');
  const instant = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== value) throw new Error('日期无效');
  return value;
}

function importNumber(value, spec) {
  const compactNumber = value.normalize('NFKC').replace(/[\s,¥￥%]/g, '');
  const match = compactNumber.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))([万亿]?)$/);
  if (!match) throw new Error(spec.label + '不是有效数字');
  const amount = Number(match[1]) * ({ 万: 10000, 亿: 100000000 }[match[2]] || 1);
  if (!Number.isFinite(amount) || (spec.min != null && amount < spec.min) || (spec.max != null && amount > spec.max)) throw new Error(spec.label + '超出范围');
  return amount;
}

function importAccount(value, idColumn) {
  if (idColumn || /^\d+$/.test(value) && !data.accounts.some(a => a.name === value)) {
    const byId = account(value);
    if (byId) return byId.id;
  }
  const names = data.accounts.filter(a => a.name === value || a.name + ' · ' + a.platform === value);
  if (names.length === 1) return names[0].id;
  if (names.length > 1) throw new Error('账号重名，请写成「账号名 · 平台」，或使用账号 ID');
  throw new Error('找不到账号「' + value + '」');
}

function importChoice(value, spec) {
  const synonym = {
    region: { 中国: 'domestic', 国外: 'overseas' }, tier: { 主力: 'lead', 分发: 'dist', 测试: 'test' },
    status: { 在池中: 'pool', 已归档: 'archived', 完成: 'done' }, category: { 平台激励: 'incentive', 带货: 'commerce', 广告分成: 'ad_share' }
  };
  const own = spec.choices;
  if (Object.hasOwn(own, value)) return value;
  if (spec.name === 'currency' && /^[A-Za-z]{3}$/.test(value)) return value.toUpperCase();
  const key = Object.keys(own).find(key => own[key] === value) || synonym[spec.name]?.[value];
  if (key && Object.hasOwn(own, key)) return key;
  throw new Error(spec.label + '不在可用选项中');
}

function recordKey(key, row) {
  const dedupeFields = {
    accounts: ['name', 'platform'], videos: ['title', 'account_id', 'date'], dailyStats: ['account_id', 'date'],
    revenues: ['account_id', 'date', 'category', 'amount', 'currency', 'note'],
    tasks: ['title', 'account_id', 'date'], materials: ['title', 'platform', 'url']
  };
  return JSON.stringify(dedupeFields[key].map(field => String(row[field] ?? '').trim().toLowerCase()));
}

function previewTable(key, text, accountId = null) {
  const rows = parseTable(text);
  if (!rows.length) return { additions: [], updates: [], errors: [], duplicates: 0 };
  const columns = rows.shift().map(columnKey);
  const [, fields, defaults] = editorDefinitions[key];
  const mapping = fields.map((field, index) => {
    const aliases = [field.name, field.label, importLabels[key][index], ...(columnAliases[field.name] || [])].map(columnKey);
    return { field, column: columns.findIndex(cell => aliases.includes(cell)) };
  });
  const missing = mapping.filter(({field, column}) => field.required && column < 0);
  if (missing.length) throw new Error('缺少列：' + missing.map(({field}) => field.label).join('、'));
  const existing = new Map();
  for (const row of data[key]) {
    const identity = recordKey(key, row);
    existing.set(identity, existing.has(identity) ? null : row);
  }
  const additions = [], errors = [];
  const updates = new Map();
  const seen = new Set();
  let duplicates = 0;
  for (const [index, cells] of rows.entries()) {
    try {
      const record = defaults();
      const supplied = {};
      if (accountId && ['videos', 'dailyStats', 'revenues'].includes(key)) record.account_id = accountId;
      for (const {field: spec, column} of mapping) {
        const value = (cells[column] || '').trim();
        if (!value && spec.required) throw new Error('缺少' + spec.label);
        if (!value) continue;
        const converters = {
          date: () => importDate(value), number: () => importNumber(value, spec), select: () => importChoice(value, spec),
          account: () => importAccount(value, columns[column] === 'account_id' || columns[column] === '账号id')
        };
        record[spec.name] = converters[spec.type] ? converters[spec.type]() : value;
        supplied[spec.name] = record[spec.name];
      }
      if (key === 'materials' && record.url && !safeUrl(record.url)) throw new Error('素材链接须为 http 或 https');
      const identity = recordKey(key, record);
      if (existing.has(identity)) {
        const previous = existing.get(identity);
        if (previous && ['videos','dailyStats'].includes(key)) {
          const extras = updates.get(previous.id) || {};
          const fill = Object.entries(supplied).filter(([column,value]) =>
            typeof value === 'number' && column !== 'account_id' && previous[column] == null && extras[column] == null);
          if (fill.length) {
            updates.set(previous.id, { ...extras, ...Object.fromEntries(fill) });
            continue;
          }
        }
        duplicates++;
        continue;
      }
      if (seen.has(identity)) { duplicates++; continue; }
      seen.add(identity);
      additions.push(record);
    } catch (error) { errors.push('第 ' + (index + 2) + ' 行：' + error.message); }
  }
  return { additions, updates: [...updates], errors, duplicates };
}

function excelText(bytes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/excel-import-worker.js');
    function finish(error, text) {
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(new Error(error)); else resolve(text);
    }
    const timer = setTimeout(() => finish('Excel 文件读取超时，请拆分表格或使用 CSV。'), 12000);
    worker.onmessage = event => finish(event.data.error, event.data.text);
    worker.onerror = () => finish('无法启动 Excel 读取器，请使用 CSV。');
    worker.postMessage(bytes, [bytes]);
  });
}

function importDialog(accountId = null) {
  const dialog = $('editor');
  dialog.innerHTML = `<form><h2>导入数据</h2><p class="sub">选择 Excel、CSV 或 TSV 文件，或粘贴数据。预览后可补充历史记录的空白指标。</p>
    <div class="row filters"><label>导入哪种数据 <select name="kind">${importOrder.map(key => `<option value="${key}">${exportNames[key]}</option>`).join('')}</select></label><button type="button" data-import="template">下载导入模板</button><button type="button" data-import="existing">下载现有数据当底稿</button></div>
    <div class="form-grid"><label>粘贴表格<textarea name="table" rows="6" placeholder="第一行是列名，可从 Excel 直接复制"></textarea></label><label>选择表格文件<input type="file" name="csv" accept=".xlsx,.csv,.tsv,text/csv,text/tab-separated-values"></label></div>
    <p class="muted" data-import="columns"></p><div class="filters" aria-live="polite" data-import="preview"></div>
    <div class="row form-actions"><button type="button" data-import="restore">恢复 JSON 备份</button>${button('取消', 'close')}<button class="primary" disabled>确认导入</button></div></form>`;
  const form = dialog.querySelector('form');
  const kind = form.elements.kind;
  const input = form.elements.table;
  const previewBox = form.querySelector('[data-import="preview"]');
  const submit = form.querySelector('button.primary');
  let ready = [], updates = [];
  function update() {
    form.querySelector('[data-import="columns"]').textContent = '支持列：' + importLabels[kind.value].join('、');
    submit.disabled = true;
    ready = [];
    updates = [];
    if (!input.value.trim()) { previewBox.replaceChildren(); return; }
    try {
      const result = previewTable(kind.value, input.value, accountId);
      ready = result.additions;
      updates = result.updates;
      previewBox.innerHTML = `<p>将新增 <b>${ready.length}</b> 条，跳过 <b>${result.duplicates}</b> 条重复记录，<b>${result.errors.length}</b> 条有问题。</p>` +
        (result.errors.length ? '<div class="form-error">' + list(result.errors.slice(0, 8).map(h)) + '</div>' : '');
      if (updates.length) previewBox.insertAdjacentHTML('afterbegin', '<p>将补充现有记录 ' + updates.length + ' 条的空白数字字段。</p>');
      submit.disabled = !ready.length && !updates.length;
    } catch (error) { previewBox.innerHTML = '<p class="form-error">' + h(error.message) + '</p>'; }
  }
  kind.addEventListener('change', update);
  input.addEventListener('input', update);
  form.elements.csv.addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('单份表格请控制在 10 MB 以内。');
      const bytes = await file.arrayBuffer();
      if (/\.xlsx$/i.test(file.name)) input.value = await excelText(bytes);
      else {
        try { input.value = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
        catch { input.value = new TextDecoder('gb18030').decode(bytes); }
      }
      update();
    } catch (error) { previewBox.textContent = error.message; }
  });
  form.querySelector('[data-import="template"]').addEventListener('click', () => {
    download(exportNames[kind.value] + '-模板.csv', '\uFEFF' + importLabels[kind.value].join(',') + '\r\n', 'text/csv;charset=utf-8');
  });
  form.querySelector('[data-import="existing"]').addEventListener('click', () => exportData(kind.value));
  form.querySelector('[data-import="restore"]').addEventListener('click', () => { dialog.close(); $('import-file').click(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!ready.length && !updates.length) return;
    const key = kind.value;
    const additions = ready;
    const changes = updates;
    submit.disabled = true;
    try {
      const importedAt = new Date().toISOString();
      await persist(next => {
        next[key].push(...additions.map(row => ({ ...row, id: next.seq++, source: 'file-import', importedAt })));
        for (const [id, fields] of changes) {
          const row = next[key].find(item => item.id === id);
          if (row) Object.assign(row, fields, { importedAt });
        }
      });
      dialog.close();
      status('新增 ' + additions.length + ' 条，补充 ' + changes.length + ' 条。');
    } catch (error) { previewBox.textContent = error.message; submit.disabled = false; }
  });
  update();
  dialog.showModal();
}

actions.import = () => importDialog();
actions.platformImport = id => importDialog(Number(id));
