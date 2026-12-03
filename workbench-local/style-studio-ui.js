'use strict';
let styleStudioState = null;
let styleStudioLoading = null;
let styleStudioView = 'home';
let styleStudioId = '';
let styleStudioDraft = null;
let styleStudioPreviewId = '';
let styleStudioAnalysisId = '';
let styleStudioAssetId = '';
let styleStudioTab = 'preview';
let styleStudioMessages = [];
let styleStudioBusy = false;
let styleStudioTimer = null;
let styleStudioTopic = '';
let styleStudioModel = 'auto';

async function studioRequest(path, body, raw = false) {
  const response = await fetch('/api/style/' + path, { method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': raw ? body.type : 'application/json' },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}
async function loadStyleStudio(force = false) {
  if (styleStudioState && !force) return styleStudioState;
  if (styleStudioLoading) return styleStudioLoading;
  styleStudioLoading = studioRequest('status').then(result => { styleStudioState = result;
    if (data?.settings) data.settings.orinStyles = { styles: result.styles, assets: result.assets, analyses: result.analyses, previews: result.previews, defaultId: result.defaultId };
    if (route === 'styleStudio') render(); return result; }).finally(() => { styleStudioLoading = null; });
  return styleStudioLoading;
}
const studioStyles = () => styleStudioState?.styles || data?.settings?.orinStyles?.styles || [];
const studioStyle = () => studioStyles().find(x => x.id === styleStudioId);
const studioPreview = () => styleStudioState?.previews?.find(x => x.id === styleStudioPreviewId);
const studioConfig = () => styleStudioDraft?.config || studioStyle()?.config || null;
const studioDisplay = value => h(value || '');
const studioVoices = { 'en_US-mike-medium':'英语男声 · Mike', 'en_US-ljspeech-medium':'英语女声 · LJSpeech', 'en_US-amy-low':'英语女声 · Amy', 'en_US-lessac-medium':'英语男声 · Lessac', 'en_US-ryan-high':'英语男声 · Ryan', 'en_GB-alan-medium':'英式男声 · Alan', 'en_GB-alba-medium':'英式女声 · Alba', 'en_GB-cori-high':'英式女声 · Cori', 'ko_KR-kss-medium':'韩语女声 · KSS', 'ja_JP-hi_fi_captain-medium':'日语男声 · Captain', 'zh_CN-huayan-medium':'中文女声 · Huayan', 'zh_CN-chaowen-medium':'中文男声 · Chaowen', 'es_ES-sharvard-medium':'西语男声 · Sharvard', 'fr_FR-siwis-medium':'法语女声 · Siwis', 'de_DE-thorsten-medium':'德语男声 · Thorsten' };
const studioVoiceAliases = { 'en_US-mike-warm':'en_US-mike-medium', 'en_US-mike-deep':'en_US-mike-medium', 'en_US-ljspeech-bright':'en_US-ljspeech-medium', 'en_US-ljspeech-calm':'en_US-ljspeech-medium' };
const studioVoiceLabel = id => studioVoices[studioVoiceAliases[id] || id] || '英语男声 · Mike';
const studioVideo = id => id ? `<video controls preload="metadata" playsinline src="/api/style/preview/${h(id)}"></video>` : '';
function studioCards() {
  const modules = [['slideshow','动态图文解说','图文、配音、字幕','slideshow'],
    ['whiteboard_handwrite','白板讲解','可选分区展示或持笔书写','whiteboard-handwrite'],
    ['stickman_story','火柴人动作故事','逐帧动作与原创旁白','stickman-story'],
    ['pet_cartoon','二维宠物动作','固定角色配色与逐帧动作','pet-cartoon']];
  return modules.map(([key, name, note, slug]) => `<article class="studio-card"><div class="studio-card-art ${key}"><video controls muted playsinline preload="metadata" poster="/style-demos/${slug}.jpg" src="/style-demos/${slug}.mp4"></video></div>
    <h3>${name}</h3><p>${note}</p>${button('使用此风格','studioUseModule',key,'primary')}</article>`).join('');
}
function studioConfigPanel(config, current) {
  const asset = styleStudioState?.assets?.find(x => x.id === styleStudioAssetId);
  const whiteboard = ['whiteboard_basic','whiteboard_handwrite'].includes(config?.module);
  const palette = config?.background?.toLowerCase() === '#ffffff' && config?.foreground?.toLowerCase() === '#20252a' ? 'light'
    : config?.background?.toLowerCase() === '#eef2fa' && config?.foreground?.toLowerCase() === '#0f172a' ? 'pale'
    : config?.background?.toLowerCase() === '#0f172a' && config?.foreground?.toLowerCase() === '#f8fafc' ? 'dark' : 'custom';
  return `<div class="studio-config"><label>制作形式<select data-change="studioConfig" data-id="module">${Object.entries(styleStudioState?.modules || {}).filter(([key]) => key !== 'whiteboard_basic').map(([key,label]) => `<option value="${key}"${(whiteboard ? key === 'whiteboard_handwrite' : config?.module === key) ? ' selected' : ''}>${h(key === 'whiteboard_handwrite' ? '白板讲解' : label)}</option>`).join('')}</select></label>
    ${whiteboard ? `<label>呈现方式<select data-change="studioWhiteboardMode"><option value="whiteboard_handwrite"${config.module === 'whiteboard_handwrite' ? ' selected' : ''}>持笔书写</option><option value="whiteboard_basic"${config.module === 'whiteboard_basic' ? ' selected' : ''}>分区渐进展示</option></select></label>` : ''}
    <label>背景方案<select data-change="studioPalette">${[['custom','自定义配色'],['light','纯白浅色'],['pale','浅蓝灰'],['dark','深色']].map(([key,label]) => `<option value="${key}"${palette === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
    <label>画幅<select data-change="studioConfig" data-id="ratio"><option value="9:16"${config?.ratio !== '16:9' ? ' selected' : ''}>9:16 竖屏</option><option value="16:9"${config?.ratio === '16:9' ? ' selected' : ''}>16:9 横屏</option></select></label>
    ${[['background','背景'],['foreground','文字'],['accent','强调色']].map(([key,label]) => `<label>${label}<input type="color" data-change="studioConfig" data-id="${key}" value="${h(config?.[key] || (key === 'background' ? '#ffffff' : '#20252a'))}"></label>`).join('')}
    ${config?.module === 'stickman_story' ? `<label>动作<select data-change="studioConfig" data-id="action">${[['wave','挥手'],['walk','行走'],['jump','跳跃'],['dance','舞动']].map(([key,label]) => `<option value="${key}"${config.action === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>` : ''}
    ${config?.module === 'pet_cartoon' ? `<label>宠物名字<input type="text" maxlength="40" data-change="studioConfig" data-id="petName" value="${h(config.petName || 'Milo')}"></label><label>种类<select data-change="studioConfig" data-id="petSpecies"><option value="cat"${config.petSpecies !== 'dog' ? ' selected' : ''}>猫</option><option value="dog"${config.petSpecies === 'dog' ? ' selected' : ''}>狗</option></select></label><label>毛色<input type="color" data-change="studioConfig" data-id="petColor" value="${h(config.petColor || '#DE9C5A')}"></label><p class="studio-limit">当前是原创二维动作动画，尚不支持 AI 写实宠物、唱歌或口型同步。</p>` : ''}
    ${config?.module === 'media_montage' ? `<label class="studio-rights"><input type="checkbox" data-change="studioRights"${config.sourceRightsConfirmed ? ' checked' : ''}>确认我拥有所选视频素材的使用权</label><p class="studio-limit">${asset?.kind === 'video' ? '已选上传视频，可用于自动剪辑' : '请先在左侧上传 MP4 视频素材'}</p>` : ''}
    <label>配音<select data-change="studioConfig" data-id="voice">${Object.entries(studioVoices).map(([id,label]) => `<option value="${h(id)}"${(studioVoiceAliases[config?.voice] || config?.voice) === id ? ' selected' : ''}>${h(label)}</option>`).join('')}</select></label>
    <label>账号绑定<select data-change="studioAccount"><option value="">不绑定</option>${data.accounts.map(a => `<option value="${a.id}"${current?.accountId === a.id ? ' selected' : ''}>${h(a.name)}</option>`).join('')}</select></label></div>`;
}
function studioHome() {
  const saved = studioStyles();
  return `<section class="studio-home">${heading('风格工作室','用参考作品或一句想法建立可反复使用的视频风格。')}
    <section class="studio-lead"><div><span class="studio-eyebrow">ORIN STYLE STUDIO</span><h2>把你的创作习惯，变成可执行的制作规则</h2><p>从分析、样片到保存，结果都留在你的工作台。</p></div>${button('＋ 新建风格','studioNew','','primary')}</section>
    <section class="studio-section"><div class="studio-section-head"><h2>已验证的制作风格</h2><span>选择风格，直接开始制作视频</span></div><div class="studio-card-grid">${studioCards()}</div></section>
    <section class="studio-section"><div class="studio-section-head"><h2>我的风格</h2><span>${saved.length} 个已保存</span></div>
      ${saved.length ? `<div class="studio-card-grid">${saved.map(x => `<article class="studio-card studio-owned"><div class="studio-card-art ${h(x.config.module)}">${x.previewId ? studioVideo(x.previewId) : ''}</div><h3>${h(x.name)}${styleStudioState?.defaultId === x.id ? ' <small>默认</small>' : ''}</h3><p>${h(styleStudioState?.modules?.[x.config.module] || x.config.module)} · ${h(x.config.ratio)}${x.accountId ? ' · 已绑定账号' : ''}</p><div class="studio-card-actions">${button('使用此风格','studioUseSaved',x.id,'primary')}${button('编辑','studioOpen',x.id)}${button('复制','studioMutate','copy|'+x.id)}${button('设默认','studioMutate','default|'+x.id)}${button('删除','studioMutate','delete|'+x.id)}</div></article>`).join('')}</div>` : '<p class="studio-empty">还没有保存的风格。创建样片后即可保存并在首页复用。</p>'}</section></section>`;
}
function studioEdit() {
  const current = studioStyle(); const config = studioConfig(); const preview = studioPreview();
  const analysis = styleStudioState?.analyses?.find(x => x.id === styleStudioAnalysisId);
  const samples = analysis?.result?.sampleFrames || [];
  return `<section class="studio-editor"><header class="studio-editor-head">${button('← 风格工作室','studioBack')}<div><h1>${h(current?.name || styleStudioDraft?.name || '新建风格')}</h1><p>分析参考 · 生成样片 · 调整并保存</p></div></header>
  <div class="studio-columns"><aside class="studio-left"><h2>我的风格</h2><button class="studio-side-item${!styleStudioId ? ' active' : ''}" data-action="studioNew">＋ 新建风格</button>
    ${studioStyles().map(x => `<button class="studio-side-item${styleStudioId === x.id ? ' active' : ''}" data-action="studioOpen" data-value="${h(x.id)}">${h(x.name)}<small>${h(x.config.ratio)} · ${h(styleStudioState?.modules?.[x.config.module] || x.config.module)}</small></button>`).join('')}
    ${current?.history?.length ? `<h3>历史版本</h3>${current.history.slice(-4).reverse().map((v,i) => `<button class="studio-side-item" data-action="studioVersion" data-value="${i}">版本 ${current.history.length - i}<small>${h(v.updatedAt?.slice(0,10))}</small></button>`).join('')}` : ''}</aside>
    <section class="studio-chat"><div class="studio-chat-head"><h2>AI 创作助手</h2><div><select aria-label="免费 AI 模型" data-change="studioModel"><option value="auto">自动切换</option><option value="gemini"${styleStudioModel === 'gemini' ? ' selected' : ''}>Gemini</option>${styleStudioState?.ai?.groq?.configured ? `<option value="groq"${styleStudioModel === 'groq' ? ' selected' : ''}>Groq</option>` : ''}</select><span>${styleStudioBusy ? '正在调用后台工具' : ` 工作台今日上限余 ${styleStudioState?.ai?.gemini?.remaining ?? '—'} 次`}</span></div></div>
      <div class="studio-chat-log" aria-live="polite">${styleStudioMessages.length ? styleStudioMessages.map(m => `<div class="studio-message ${m.role}">${h(m.text)}</div>`).join('') : '<div class="studio-message assistant">上传参考视频或图片，或描述想要的画面。我会先分析，再生成一条可播放的样片。</div>'}</div>
      <div class="studio-chat-compose"><textarea id="studio-message" rows="3" placeholder="例如：分析这个视频；做一条关于小习惯的样片；把背景改成浅蓝色…"></textarea><div class="studio-url-row"><input id="studio-url" type="url" placeholder="或粘贴视频网页链接（YouTube / B站 / 抖音等公开页面，需有使用权）">${button('导入链接','studioImportUrl')}</div><div class="studio-chat-tools"><button type="button" data-action="studioUpload">＋ 上传参考</button><span>${styleStudioAssetId ? '参考素材已上传' : 'MP4 / PNG / JPEG'}</span>${button(styleStudioBusy ? '处理中…' : '发送','studioSend','','primary')}</div><input id="studio-file" type="file" accept="video/mp4,image/png,image/jpeg" hidden></div>
    </section><section class="studio-right"><div class="studio-tabs">${[['preview','视频预览'],['analysis','视频拆解'],['plan','制作方案'],['config','风格配置']].map(([key,label]) => `<button data-action="studioTab" data-value="${key}"${styleStudioTab === key ? ' aria-current="page"' : ''}>${label}</button>`).join('')}</div>
      <div class="studio-stage">${styleStudioTab === 'preview' ? preview?.status === 'done' ? `${studioVideo(preview.id)}<p class="studio-result">${h(preview.title)} · ${Number(preview.duration).toFixed(1)} 秒 · 技术检查通过</p>` : `<div class="studio-placeholder"><span>▶</span><strong>${preview ? ({queued:'排队中',writing:'AI 正在撰稿',voicing:'正在配音',rendering:'正在合成',failed:'生成失败'}[preview.status] || preview.status) : '样片将在这里播放'}</strong>${preview?.error ? `<p>${h(preview.error)}</p>` : ''}</div>` :
      styleStudioTab === 'analysis' ? analysis ? `<div class="studio-report"><h3>${h(analysis.result.findings.summary)}</h3><p>镜头：${analysis.result.shots.map(s => `${s.start}–${s.end} 秒`).join('、') || '静态图片'}</p><p>画面：${h(analysis.result.findings.visualStyle)}</p><p>人物与动作：${h(analysis.result.findings.peopleAndActions)}</p><p>声音：${h(analysis.result.findings.speechAndSubtitles)}</p><p>能力结论：${h(({direct:'可直接实现',composite:'需要组合制作能力',research_required:'需要研发或接入新技术',blocked:'当前条件下暂无法实现'})[analysis.result.capabilityAssessment?.status] || '待评估')}</p><p>实际可用：${h(analysis.result.matchedProduction?.label || '待匹配')}。${h(analysis.result.matchedProduction?.gap || '')}</p><p class="studio-limit">${h(Object.values(analysis.result.evidenceMap || {}).join('；') || '视频细节来自抽样关键帧和模型推断，请复核原片。')}</p>${samples.length ? `<div class="studio-thumbs">${samples.map(s => `<img src="/api/style/frame/${h(analysis.result.assetId || styleStudioAssetId)}/${h(s.name)}" alt="${s.time} 秒关键帧">`).join('')}</div>` : ''}</div>` : '<p class="studio-empty">上传参考作品并发送“分析这个视频”。</p>' :
      styleStudioTab === 'plan' ? `<div class="studio-report"><h3>${h(styleStudioDraft?.name || current?.name || '尚未制定方案')}</h3><p>${h(styleStudioDraft?.explanation || '描述需求后，AI 会选择当前实际可用的制作形式。')}</p><p>执行状态：${h(({direct:'可直接执行',composite:'组合执行',research_required:'等待新技术验证',blocked:'当前阻止执行'})[styleStudioDraft?.productionPlan?.status] || '待确认')}</p><p>制作链路：${h((styleStudioDraft?.productionPlan?.stages || []).map(x => x.label).join(' → ') || styleStudioState?.modules?.[config?.module] || '待选择')}</p>${styleStudioDraft?.productionPlan?.missingCapabilities?.length ? `<p class="studio-limit">缺口：${h(styleStudioDraft.productionPlan.missingCapabilities.join('；'))}</p>` : ''}<p>画幅：${h(config?.ratio || '—')}</p><p>配音：${h(studioVoiceLabel(config?.voice))} · 字幕：画面内嵌</p><p>动画：${h(config?.animation || (config?.module === 'whiteboard_basic' ? '分区渐进展示' : '图文卡片轻动效'))}</p><p>创作规则：${h(config?.prompt || '—')}</p></div>` :
      studioConfigPanel(config, current)}</div>
      <div class="studio-stage-actions">${analysis ? button('按拆解生成方案','studioPlanFromAnalysis') : ''}${!config ? button('选择制作形式','studioChooseModule') : ''}<label>样片选题<input id="studio-topic" type="text" maxlength="300" value="${h(styleStudioTopic)}" placeholder="输入这条样片要讲的内容"></label>${button('生成样片','studioMakePreview','','primary')}${preview?.status === 'done' ? button('保存风格','studioSave') : ''}${current ? button('使用此风格','studioUseSaved',current.id) : ''}</div></section></div></section>`;
}
renderers.styleStudio = () => styleStudioView === 'home' ? studioHome() : studioEdit();

actions.studioBack = () => { styleStudioView = 'home'; render(); };
actions.studioNew = () => { styleStudioView = 'edit'; styleStudioId = ''; styleStudioDraft = null; styleStudioPreviewId = ''; styleStudioAnalysisId = ''; styleStudioAssetId = ''; styleStudioMessages = []; styleStudioTopic = ''; styleStudioTab = 'preview'; render(); };
actions.studioOpen = id => { const x = studioStyles().find(s => s.id === id); if (!x) return; styleStudioView = 'edit'; styleStudioId = id; styleStudioDraft = { name:x.name, config:structuredClone(x.config), accountId:x.accountId, productionPlan:structuredClone(x.production?.capabilityPlan || null) }; styleStudioPreviewId = x.previewId; styleStudioAnalysisId = x.analysisId; styleStudioAssetId = x.config.sourceAssetId || styleStudioState?.analyses?.find(a => a.id === x.analysisId)?.assetId || ''; styleStudioMessages = []; styleStudioTab = 'preview'; render(); };
actions.studioUseModule = key => { if (!styleStudioState?.defaults?.[key]) throw new Error('制作形式尚未通过验收'); useVideoStyle('preset:' + key); };
actions.studioUseSaved = id => { if (!studioStyles().some(style => style.id === id)) throw new Error('风格不存在'); useVideoStyle(id); };
actions.studioTab = key => { styleStudioTab = key; render(); };
actions.studioChooseModule = () => { styleStudioTab = 'config'; render(); };
actions.studioPlanFromAnalysis = async () => {
  if (!styleStudioAnalysisId) throw new Error('请先分析参考素材');
  styleStudioTopic = $('studio-topic')?.value.trim() || styleStudioTopic;
  styleStudioBusy = true; render();
  try {
    const result = await studioRequest('plan',{message:'依据参考素材的拆解结果制定可执行方案，明确无法复刻的部分',analysisId:styleStudioAnalysisId,styleId:styleStudioId,currentConfig:studioConfig(),model:styleStudioModel});
    styleStudioDraft = result; styleStudioTab = 'plan';
    styleStudioMessages.push({role:'assistant',text:result.explanation});
    await loadStyleStudio(true);
  } finally { styleStudioBusy = false; render(); }
};
actions.studioUpload = () => $('studio-file')?.click();
actions.studioImportUrl = async () => { const url = $('studio-url')?.value.trim(); if (!url) throw new Error('请输入视频网页链接或 MP4 直链');
  styleStudioBusy = true; try { const asset = /\.mp4(\?|$)/i.test(url)
    ? await studioRequest('import-url',{url}) : await studioRequest('import-page',{url});
    styleStudioAssetId = asset.id;
    styleStudioMessages.push({role:'assistant',text:'视频链接已导入。发送“分析这个视频”开始拆解。'}); await loadStyleStudio(true); }
  finally { styleStudioBusy = false; render(); } };
document.addEventListener('change', async event => {
  if (event.target.id !== 'studio-file') return;
  const file = event.target.files?.[0]; if (!file) return;
  try { styleStudioBusy = true; render(); const asset = await studioRequest('upload', file, true); styleStudioAssetId = asset.id;
    styleStudioMessages.push({role:'assistant',text:'参考素材已保存。发送“分析这个视频”即可开始拆解。'}); await loadStyleStudio(true); }
  catch (error) { status(error.message, true); } finally { styleStudioBusy = false; render(); }
});
actions.studioSend = async () => {
  if (styleStudioBusy) return;
  const message = $('studio-message')?.value.trim(); if (!message) throw new Error('请输入创作需求');
  styleStudioTopic = $('studio-topic')?.value.trim() || styleStudioTopic;
  styleStudioMessages.push({role:'user',text:message}); styleStudioBusy = true; render();
  try {
    if (styleStudioAssetId && /分析|拆解|参考|看[看下]|analy/i.test(message) && !/方案|复刻|样片|生成|制作|调整|修改/.test(message)) {
      const result = await studioRequest('analyze',{assetId:styleStudioAssetId,description:message});
      styleStudioAnalysisId = result.id; styleStudioTab = 'analysis';
      const matched = result.matchedProduction;
      const baseline = styleStudioState?.defaults?.[matched?.module];
      if (baseline && !studioConfig()) styleStudioDraft = {name:matched.label,config:{...structuredClone(baseline),pipeline:result.capabilityAssessment?.pipeline || [baseline.module]},productionPlan:result.capabilityAssessment,explanation:'根据参考视频，已匹配当前可执行的'+matched.label+'。'+(matched.gap || '')};
      styleStudioMessages.push({role:'assistant',text:'已完成参考素材拆解，共检测 '+result.shots.length+' 个镜头。已匹配'+(matched?.label || '可用形式')+'；在右侧填写样片选题，或点击“按拆解生成方案”细化规则。'+(matched?.gap || '')});
    } else if (/修改|调整|改成|换成|颜色|字体|布局|配音|动作/.test(message) && studioConfig()) {
      const result = await studioRequest('plan',{message,analysisId:styleStudioAnalysisId,styleId:styleStudioId,model:styleStudioModel,
        currentConfig:studioConfig()});
      styleStudioDraft = result;
      styleStudioMessages.push({role:'assistant',text:result.explanation + ' 正在按新配置重新生成样片。'});
      if (!styleStudioTopic) throw new Error('请先在右侧填写样片选题');
      const job = await studioRequest('preview',{config:result.config,productionPlan:result.productionPlan,topic:styleStudioTopic,model:styleStudioModel,analysisId:styleStudioAnalysisId});
      styleStudioPreviewId = job.id; styleStudioTab = 'preview'; studioPoll();
    } else if (/样片|生成|重做|再做|制作|预览/.test(message) && studioConfig() && !/方案|复刻/.test(message)) {
      if (!/^(生成|重做|再做|制作)(一条|一个|样片|视频)?$/.test(message)) styleStudioTopic = message;
      const result = await studioRequest('preview',{config:studioConfig(),productionPlan:styleStudioDraft?.productionPlan,topic:styleStudioTopic,model:styleStudioModel,analysisId:styleStudioAnalysisId});
      styleStudioPreviewId = result.id; styleStudioTab = 'preview';
      styleStudioMessages.push({role:'assistant',text:'样片任务已创建。进度会显示在右侧，完成后可以播放。'}); studioPoll();
    } else {
      if (!/方案|复刻/.test(message)) styleStudioTopic = message;
      const result = await studioRequest('plan',{message,analysisId:styleStudioAnalysisId,styleId:styleStudioId,currentConfig:studioConfig(),model:styleStudioModel});
      styleStudioDraft = result; styleStudioTab = 'plan';
      styleStudioMessages.push({role:'assistant',text:result.explanation});
    }
    await loadStyleStudio(true);
  } finally { styleStudioBusy = false; render(); }
};
actions.studioMakePreview = async () => {
  if (!studioConfig()) { styleStudioTab = 'config'; render(); throw new Error('请先在右侧“风格配置”选择制作形式，或先拆解参考素材'); }
  const topic = $('studio-topic')?.value.trim() || styleStudioTopic;
  if (!topic) throw new Error('请先填写右侧的“样片选题”');
  styleStudioTopic = topic;
  const result = await studioRequest('preview',{config:studioConfig(),productionPlan:styleStudioDraft?.productionPlan,topic,model:styleStudioModel,analysisId:styleStudioAnalysisId});
  styleStudioPreviewId = result.id; styleStudioTab = 'preview'; await loadStyleStudio(true); studioPoll();
};
function studioPoll() {
  if (styleStudioTimer) clearInterval(styleStudioTimer);
  styleStudioTimer = setInterval(async () => { try { await loadStyleStudio(true); if (['done','failed'].includes(studioPreview()?.status)) { clearInterval(styleStudioTimer); styleStudioTimer = null; } } catch {} }, 1800);
}
actions.studioSave = async () => {
  const config = studioConfig(); if (!config) throw new Error('没有可保存的制作规则');
  const name = prompt('风格名称',styleStudioDraft?.name || studioStyle()?.name || '我的视频风格'); if (!name) return;
  const result = await studioRequest('save',{styleId:styleStudioId, name, config, previewId:styleStudioPreviewId,
    analysisId:styleStudioAnalysisId, accountId:styleStudioDraft?.accountId || studioStyle()?.accountId || null});
  styleStudioId = result.id; await loadStyleStudio(true); status('风格已保存，可在首页生成视频时使用。');
};
actions.studioMutate = async value => { const [action,styleId]=value.split('|');
  if (action === 'delete' && !confirm('删除这个个人风格？已生成的样片文件会保留。')) return;
  const name = action === 'rename' ? prompt('新名称',studioStyles().find(x => x.id === styleId)?.name || '') : '';
  if (action === 'rename' && !name) return;
  await studioRequest('mutate',{action,styleId,name}); await loadStyleStudio(true);
};
actions.studioVersion = index => { const history=studioStyle()?.history || []; const old=history.slice().reverse()[Number(index)]; if (!old) return; styleStudioDraft={name:studioStyle().name,config:structuredClone(old.config),explanation:'已载入历史制作参数。生成新样片后可保存为当前版本。'}; styleStudioPreviewId=old.previewId; render(); };
actions.studioConfig = (value, node) => {
  styleStudioTopic = $('studio-topic')?.value.trim() || styleStudioTopic;
  if (node.dataset.id === 'module') {
    const baseline = styleStudioState?.defaults?.[value];
    if (!baseline) throw new Error('该制作形式尚未通过验收');
    styleStudioDraft = {name:styleStudioDraft?.name || studioStyle()?.name || styleStudioState.modules[value],config:structuredClone(baseline),accountId:styleStudioDraft?.accountId || studioStyle()?.accountId};
  } else {
    styleStudioDraft ||= {name:studioStyle()?.name || '我的风格',config:structuredClone(studioStyle()?.config || styleStudioState?.defaults?.slideshow)};
    styleStudioDraft.config[node.dataset.id]=value;
  }
  styleStudioPreviewId = '';
  render();
};
actions.studioWhiteboardMode = value => {
  if (!['whiteboard_basic','whiteboard_handwrite'].includes(value)) throw new Error('不支持的白板呈现方式');
  styleStudioTopic = $('studio-topic')?.value.trim() || styleStudioTopic;
  const old = studioConfig() || styleStudioState?.defaults?.whiteboard_handwrite;
  const baseline = styleStudioState?.defaults?.[value];
  if (!baseline) throw new Error('该白板形式尚未通过验收');
  styleStudioDraft = {name:styleStudioDraft?.name || studioStyle()?.name || '我的白板风格',accountId:styleStudioDraft?.accountId || studioStyle()?.accountId,
    config:{...structuredClone(baseline),ratio:old.ratio,background:old.background,foreground:old.foreground,accent:old.accent}};
  styleStudioPreviewId = '';
  render();
};
actions.studioPalette = value => {
  const palettes = {light:{background:'#FFFFFF',foreground:'#20252A',accent:'#156B58'},
    pale:{background:'#EEF2FA',foreground:'#0F172A',accent:'#1D4FB8'},
    dark:{background:'#0F172A',foreground:'#F8FAFC',accent:'#8CE5DE'}};
  if (value === 'custom') return;
  if (!palettes[value]) throw new Error('不支持的背景方案');
  styleStudioTopic = $('studio-topic')?.value.trim() || styleStudioTopic;
  styleStudioDraft ||= {name:studioStyle()?.name || '我的风格',config:structuredClone(studioConfig() || styleStudioState?.defaults?.whiteboard_handwrite)};
  Object.assign(styleStudioDraft.config,palettes[value]);
  styleStudioPreviewId = '';
  render();
};
actions.studioRights = (_value, node) => { const asset = styleStudioState?.assets?.find(x => x.id === styleStudioAssetId && x.kind === 'video');
  if (node.checked && !asset) throw new Error('请先上传可用的 MP4 视频');
  styleStudioDraft ||= { name:studioStyle()?.name || '授权素材混剪', config:structuredClone(studioConfig() || styleStudioState?.defaults?.media_montage) };
  styleStudioDraft.config.sourceRightsConfirmed = node.checked;
  styleStudioDraft.config.sourceAssetId = node.checked ? asset.id : '';
  render(); };
actions.studioAccount = value => { styleStudioDraft ||= { name:studioStyle()?.name || '我的风格',config:structuredClone(studioConfig()) }; styleStudioDraft.accountId = value ? Number(value) : null; };
actions.studioModel = value => { styleStudioModel = value; };
