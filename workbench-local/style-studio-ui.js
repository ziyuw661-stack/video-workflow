'use strict';
let styleStudioState = null;
let styleStudioLoading = null;
let styleStudioView = 'home';
let styleStudioId = '';
let styleStudioDraft = null;
let styleStudioPreviewId = '';
let styleStudioAnalysisId = '';
let styleStudioAssetId = '';
let styleStudioReplaceAssetId = '';
let styleStudioTab = 'preview';
let styleStudioMessages = [];
let styleStudioBusy = false;
let styleStudioTimer = null;
let styleStudioTopic = '';
let styleStudioMessageDraft = '';
let styleStudioUrlDraft = '';
let styleStudioModel = 'auto';
let styleStudioShowAllAssets = false;

async function studioRequest(path, body, raw = false, replaceAssetId = '') {
  const response = await fetch('/api/style/' + path, { method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': raw ? body.type : 'application/json',
      ...(raw ? { 'X-Asset-Name': encodeURIComponent(body.name || ''), ...(replaceAssetId ? { 'X-Replace-Asset-Id': replaceAssetId } : {}) } : {}) },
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
    ['stickman_story','基础火柴人动作','简单姿势切换与原创旁白','stickman-story'],
    ['pet_cartoon','基础二维宠物动作','几何角色与简单动作','pet-cartoon']];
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
const studioCanAnalyzeLink = asset => asset?.kind === 'link' && styleStudioState?.ai?.gemini?.youtubeUrlAnalysisAvailable &&
  /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/|youtu\.be\/)/i.test(asset.sourceUrl || '');

function studioReferences() {
  const references = [...(styleStudioState?.assets || [])].reverse();
  const visible = styleStudioShowAllAssets ? references : references.slice(0, 6);
  const cards = visible.map(asset => {
    const title = asset.name || `${asset.kind === 'video' ? '参考视频' : asset.kind === 'link' ? '视频链接' : '参考图片'} · ${asset.createdAt?.slice(0,10) || '未标注日期'}`;
    const analyzed = styleStudioState?.analyses?.some(x => x.assetId === asset.id);
    const linkAnalysisAvailable = studioCanAnalyzeLink(asset);
    const media = asset.kind === 'link' ? `<div class="studio-reference-link">视频链接已保存<br><small>视频文件待补充</small></div>` : asset.kind === 'video'
      ? `<video controls preload="metadata" playsinline src="/api/style/asset/${h(asset.id)}"></video>`
      : `<img src="/api/style/asset/${h(asset.id)}" alt="${h(title)}" loading="lazy">`;
    const details = asset.kind === 'link' ? `<p class="studio-limit">${h(asset.importError || '尚未获取到视频文件')}${analyzed ? ' · 已做模型分析，尚无本地逐帧证据' : ''}</p><p><a href="${h(asset.sourceUrl)}" target="_blank" rel="noopener noreferrer">查看原链接</a></p>`
      : `<p>${analyzed ? '已拆解' : '待拆解'} · ${asset.kind === 'video' ? '视频' : '图片'} · ${(asset.bytes / 1024 / 1024).toFixed(1)} MB</p>`;
    const primary = asset.kind === 'link' ? `${linkAnalysisAvailable ? button('分析公开链接','studioUseReference',asset.id) : ''}${button('补充 MP4','studioAttachReference',asset.id,'primary')}${button('重试导入','studioRetryReference',asset.id)}`
      : button('用于新风格','studioUseReference',asset.id,'primary');
    return `<article class="studio-card studio-reference"><div class="studio-card-art studio-reference-art">${media}</div><h3 title="${h(title)}">${h(title)}</h3>${details}<div class="studio-card-actions">${primary}${button('改名','studioAssetMutate','rename|'+asset.id)}${button('删除','studioAssetMutate','delete|'+asset.id)}</div></article>`;
  }).join('');
  return `<div class="studio-section-head studio-reference-head"><div><h2 id="studio-references-title">已参考</h2><span>${references.length} 个 · 仅显示建风格时导入的参考作品</span></div>${button('＋ 导入参考','homeImportStyleReference','','text-button')}</div>${references.length
    ? `<div class="studio-card-grid">${cards}</div>${references.length > 6 ? button(styleStudioShowAllAssets ? '收起参考' : `查看全部 ${references.length} 个参考`,'studioToggleReferences') : ''}`
    : '<p class="studio-empty">还没有参考作品。新建风格时可上传视频或图片，也可导入合法可访问的链接。</p>'}`;
}
function studioHome() {
  const saved = studioStyles();
  return `<section class="studio-home"><header class="studio-home-heading">
      <div><h1>风格工作室</h1><p>导入参考、生成样片，保存可重复使用的视频风格。</p></div>
      ${button('新建风格','studioNew','','primary')}
    </header>
    <section class="studio-section" aria-labelledby="studio-formats-title"><div class="studio-section-head"><h2 id="studio-formats-title">内置制作形式</h2><span>这些样片仅验证生成链路，请先预览效果</span></div><div class="studio-card-grid">${studioCards()}</div></section>
    <section class="studio-section" aria-labelledby="studio-styles-title"><div class="studio-section-head"><h2 id="studio-styles-title">我的风格</h2><span>${saved.length} 个已保存</span></div>
      ${saved.length ? `<div class="studio-card-grid">${saved.map(x => `<article class="studio-card studio-owned"><div class="studio-card-art ${h(x.config.module)}">${x.previewId ? studioVideo(x.previewId) : ''}</div><h3>${h(x.name)}${styleStudioState?.defaultId === x.id ? ' <small>默认</small>' : ''}</h3><p>${h(styleStudioState?.modules?.[x.config.module] || x.config.module)} · ${h(x.config.ratio)}${x.production?.referenceValidation === 'trial' ? ' · 参考试制，待对照验收' : ''}${x.accountId ? ' · 已绑定账号' : ''}</p><div class="studio-card-actions">${button('使用此风格','studioUseSaved',x.id,'primary')}${button('编辑','studioOpen',x.id)}${button('复制','studioMutate','copy|'+x.id)}${button('设默认','studioMutate','default|'+x.id)}${button('删除','studioMutate','delete|'+x.id)}</div></article>`).join('')}</div>` : '<p class="studio-empty">还没有保存的风格。创建样片后即可保存并在首页复用。</p>'}</section><section class="studio-section" aria-labelledby="studio-references-title">${studioReferences()}</section></section>`;
}
const studioModelNames = { gemini:'Gemini', groq:'Groq' };
function studioChatModelStatus() {
  const ai = styleStudioState?.ai;
  if (!ai) return '正在读取模型状态';
  const ids = styleStudioModel === 'auto' ? Object.keys(studioModelNames) : [styleStudioModel];
  const configured = ids.filter(id => ai[id]?.configured);
  if (!configured.length) return styleStudioModel === 'auto' ? '未配置 AI 模型' : `${studioModelNames[styleStudioModel]} 未配置`;
  return configured.map(id => `${studioModelNames[id]} ${ai[id].remaining > 0 ? `余 ${ai[id].remaining} 次` : '今日工作台额度已用完'}`).join(' · ');
}

function studioChatHistory() {
  if (styleStudioMessages.length) queueMicrotask(() => {
    const log = $('studio-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  });
  return `<div id="studio-chat-log" class="studio-chat-log" role="log" aria-label="对话记录">
    ${styleStudioMessages.length ? styleStudioMessages.map(m => `<div class="studio-message ${m.role}">${h(m.text)}</div>`).join('') :
      '<p class="studio-message assistant">你可以描述想要的风格，也可以上传参考一起看。</p>'}
    ${styleStudioBusy ? '<p class="studio-message assistant" role="status">正在处理…</p>' : ''}
  </div>`;
}

function studioEdit() {
  const current = studioStyle(); const config = studioConfig(); const preview = studioPreview();
  const analysis = styleStudioState?.analyses?.find(x => x.id === styleStudioAnalysisId);
  const samples = analysis?.result?.sampleFrames || [];
  return `<section class="studio-editor"><header class="studio-editor-head"><h1>${h(current?.name || styleStudioDraft?.name || '新建风格')}</h1><div class="studio-editor-tools">${button('← 创建视频','studioBack','','text-button')}${button('已参考','studioShowReferences','','text-button')}${current?.history?.length ? `<label class="studio-version-picker">历史版本<select data-change="studioVersion"><option value="">当前版本</option>${current.history.slice(-4).reverse().map((v,i) => `<option value="${i}">版本 ${current.history.length-i} · ${h(v.updatedAt?.slice(0,10))}</option>`).join('')}</select></label>` : ''}</div></header>
  <div class="studio-columns">
    <section class="studio-chat" aria-labelledby="studio-chat-title">
      <div class="studio-chat-head"><h2 id="studio-chat-title">风格对话</h2>
        <div class="studio-model-tools"><select aria-label="AI 模型" data-change="studioModel">
          <option value="auto"${styleStudioModel === 'auto' ? ' selected' : ''}>自动选择</option>
          ${Object.entries(studioModelNames).filter(([id]) => styleStudioState?.ai?.[id]?.configured || id === styleStudioModel).map(([id,name]) => `<option value="${id}"${styleStudioModel === id ? ' selected' : ''}>${name}</option>`).join('')}
        </select><span class="studio-model-status">${h(studioChatModelStatus())}</span></div>
      </div>
      ${studioChatHistory()}
      <div class="studio-chat-compose">
        <label for="studio-message" class="visually-hidden">输入消息</label>
        <textarea id="studio-message" rows="3" placeholder="例如：帮我拆解这个参考，看看镜头和字幕怎么做的。">${h(styleStudioMessageDraft)}</textarea>
        <div class="studio-chat-tools">
          <button type="button" class="primary studio-chat-send" data-action="studioSend"${styleStudioBusy ? ' disabled' : ''}>${styleStudioBusy ? '处理中…' : '发送'}</button>
        </div>
      </div>
      <section class="studio-reference-tools" aria-labelledby="studio-reference-tools-title">
        <h3 id="studio-reference-tools-title">参考素材</h3>
        <div class="studio-reference-upload">
          <button type="button" data-action="studioUpload">${styleStudioAssetId ? '更换参考' : '上传参考'}</button>
          <span>MP4 / PNG / JPEG</span>
        </div>
        <input id="studio-file" type="file" accept="video/mp4,image/png,image/jpeg" hidden>
        <label for="studio-url">参考视频链接</label>
        <div class="studio-url-row">
          <input id="studio-url" type="url" value="${h(styleStudioUrlDraft)}" placeholder="公开 HTTPS MP4 或视频网页链接">
          ${button('导入链接','studioImportUrl')}
        </div>
        <details class="studio-link-help"><summary>支持哪些链接？</summary><p>可导入公开 HTTPS MP4 直链。YouTube、B站等公开网页会尝试获取视频，失败时只保存链接，可到「已参考」补充 MP4。${styleStudioState?.ai?.gemini?.youtubeUrlAnalysisAvailable ? '当前已启用 YouTube 公开链接分析。' : styleStudioState?.ai?.gemini?.configured ? 'YouTube 直读还需核验 Gemini 免费层。' : 'YouTube 直读需要先配置 Gemini。'}</p></details>
      </section>
    </section><section class="studio-right"><div class="studio-tabs">${[['preview','视频预览'],['analysis','视频拆解'],['plan','制作方案'],['config','风格配置']].map(([key,label]) => `<button data-action="studioTab" data-value="${key}"${styleStudioTab === key ? ' aria-current="page"' : ''}>${label}</button>`).join('')}</div>
      <div class="studio-stage">${styleStudioTab === 'preview' ? preview?.status === 'done' ? `${studioVideo(preview.id)}<p class="studio-result">${h(preview.title)} · ${Number(preview.duration).toFixed(1)} 秒 · 技术检查通过</p>` : `<div class="studio-placeholder"><span>▶</span><strong>${preview ? ({queued:'排队中',writing:'AI 正在撰稿',voicing:'正在配音',rendering:'正在合成',failed:'生成失败'}[preview.status] || preview.status) : '样片将在这里播放'}</strong>${preview?.error ? `<p>${h(preview.error)}</p>` : ''}</div>` :
      styleStudioTab === 'analysis' ? analysis ? `<div class="studio-report"><h3>${h(analysis.result.findings.summary)}</h3><p>镜头：${analysis.result.shots.map(s => `${s.start}–${s.end} 秒`).join('、') || '静态图片'}</p><p>画面：${h(analysis.result.findings.visualStyle)}</p><p>人物与动作：${h(analysis.result.findings.peopleAndActions)}</p><p>声音：${h(analysis.result.findings.speechAndSubtitles)}</p><p>能力结论：${analysis.result.trialPlan ? '可试制手写白板样片，参考效果待对照验收' : h(({direct:'可直接实现',composite:'需要组合制作能力',research_required:'需要研发或接入新技术',blocked:'当前条件下暂无法实现'})[analysis.result.capabilityAssessment?.status] || '待评估')}</p><p>实际可用：${h(analysis.result.matchedProduction?.label || '待匹配')}。${h(analysis.result.matchedProduction?.gap || '')}</p><p class="studio-limit">${h(Object.values(analysis.result.evidenceMap || {}).join('；') || '视频细节来自抽样关键帧和模型推断，请复核原片。')}</p>${samples.length ? `<div class="studio-thumbs">${samples.map(s => `<img src="/api/style/frame/${h(analysis.result.assetId || styleStudioAssetId)}/${h(s.name)}" alt="${s.time} 秒关键帧">`).join('')}</div>` : ''}</div>` : '<p class="studio-empty">上传参考作品并发送“分析这个视频”。</p>' :
      styleStudioTab === 'plan' ? `<div class="studio-report"><h3>${h(styleStudioDraft?.name || current?.name || '尚未制定方案')}</h3><p>${h(styleStudioDraft?.explanation || '描述需求后，AI 会选择当前实际可用的制作形式。')}</p><p>执行状态：${styleStudioDraft?.productionPlan?.referenceValidation === 'trial' ? '可试制，尚未与原片逐帧验收' : h(({direct:'可直接执行',composite:'组合执行',research_required:'等待新技术验证',blocked:'当前阻止执行'})[styleStudioDraft?.productionPlan?.status] || '待确认')}</p><p>制作链路：${h((styleStudioDraft?.productionPlan?.stages || []).map(x => x.label).join(' → ') || styleStudioState?.modules?.[config?.module] || '待选择')}</p>${styleStudioDraft?.productionPlan?.missingCapabilities?.length ? `<p class="studio-limit">缺口：${h(styleStudioDraft.productionPlan.missingCapabilities.join('；'))}</p>` : ''}<p>画幅：${h(config?.ratio || '—')}</p><p>配音：${h(studioVoiceLabel(config?.voice))} · 字幕：画面内嵌</p><p>动画：${h(config?.animation || (config?.module === 'whiteboard_basic' ? '分区渐进展示' : '图文卡片轻动效'))}</p><p>创作规则：${h(config?.prompt || '—')}</p></div>` :
      studioConfigPanel(config, current)}</div>
      <div class="studio-stage-actions"><label>样片选题<input id="studio-topic" type="text" maxlength="300" value="${h(styleStudioTopic)}" placeholder="输入这条样片要讲的内容"></label>${analysis ? button('按拆解生成方案','studioPlanFromAnalysis') : ''}${!config ? button('选择制作形式','studioChooseModule') : ''}${button('生成样片','studioMakePreview','','primary')}${preview?.status === 'done' ? button('保存风格','studioSave') : ''}${current ? button('使用此风格','studioUseSaved',current.id) : ''}</div>
    </section></div></section>`;
}
renderers.styleStudio = () => styleStudioView === 'home' ? studioHome() : studioEdit();

actions.studioBack = () => navigate('create');
actions.studioShowReferences = () => { styleStudioView = 'home'; render(); };
actions.studioToggleReferences = () => { styleStudioShowAllAssets = !styleStudioShowAllAssets; render(); };
actions.studioUseReference = id => {
  const asset = styleStudioState?.assets?.find(x => x.id === id);
  if (!asset) throw new Error('参考素材不存在');
  if (asset.kind === 'link' && !studioCanAnalyzeLink(asset))
    throw new Error('该链接尚未取得视频文件，请先补充 MP4 或重试导入');
  if (route === 'create') { homeCapturePrompt(); navigate('styleStudio'); }
  actions.studioNew();
  styleStudioAssetId = id;
  const analysis = [...(styleStudioState?.analyses || [])].reverse().find(x => x.assetId === id);
  styleStudioAnalysisId = analysis?.id || '';
  if (analysis?.result?.trialPlan && styleStudioState?.defaults?.whiteboard_handwrite) {
    styleStudioDraft = { name:'手写白板试制', config:{...structuredClone(styleStudioState.defaults.whiteboard_handwrite),
      ratio:analysis.result.trialPlan.suggestedRatio, accent:analysis.result.trialPlan.suggestedAccent,
      pipeline:['whiteboard_handwrite']},
      productionPlan:analysis.result.trialPlan, explanation:analysis.result.trialPlan.note };
  }
  styleStudioTab = analysis ? 'analysis' : 'preview';
  styleStudioMessages.push({role:'assistant',text:analysis ? asset.kind === 'link'
    ? analysis.result.trialPlan ? '已载入链接分析，可先生成手写白板试制样片并保存复用；参考效果仍需原片对照验收。'
      : '已载入公开链接的模型分析。现有制作能力不匹配，不能按此参考生成样片。'
    : '已载入参考作品和已有拆解。可直接生成制作方案，也可发送要求重新分析。'
    : asset.kind === 'link' ? '已载入公开链接。发送“分析这个视频”后，匹配手写白板的参考可先试制样片。'
    : '已载入参考作品。发送“分析这个视频”开始拆解。'});
  render();
};
actions.studioAssetMutate = async value => {
  const [action,assetId] = value.split('|');
  const asset = styleStudioState?.assets?.find(x => x.id === assetId);
  if (!asset) throw new Error('参考素材不存在');
  if (action === 'delete' && !confirm('删除这个参考素材及其拆解结果？已保存风格使用的素材不能删除。')) return;
  const name = action === 'rename' ? prompt('参考素材名称',asset.name || '') : '';
  if (action === 'rename' && !name?.trim()) return;
  await studioRequest('asset-mutate',{action,assetId,name});
  if (action === 'delete' && styleStudioAssetId === assetId) { styleStudioAssetId = ''; styleStudioAnalysisId = ''; }
  await loadStyleStudio(true);
  render();
};
actions.studioNew = () => { styleStudioView = 'edit'; styleStudioId = ''; styleStudioDraft = null; styleStudioPreviewId = ''; styleStudioAnalysisId = ''; styleStudioAssetId = ''; styleStudioMessages = []; styleStudioTopic = ''; styleStudioMessageDraft = ''; styleStudioUrlDraft = ''; styleStudioTab = 'preview'; render(); };
actions.studioOpen = id => { const x = studioStyles().find(s => s.id === id); if (!x) return; styleStudioView = 'edit'; styleStudioId = id; styleStudioDraft = { name:x.name, config:structuredClone(x.config), accountId:x.accountId, productionPlan:structuredClone(x.production?.capabilityPlan || null) }; styleStudioPreviewId = x.previewId; styleStudioAnalysisId = x.analysisId; styleStudioAssetId = x.config.sourceAssetId || styleStudioState?.analyses?.find(a => a.id === x.analysisId)?.assetId || ''; styleStudioMessages = []; styleStudioTab = 'preview'; render(); };
actions.studioUseModule = key => { if (!styleStudioState?.defaults?.[key]) throw new Error('制作形式尚未通过验收'); useVideoStyle('preset:' + key); };
actions.studioUseSaved = id => { if (!studioStyles().some(style => style.id === id)) throw new Error('风格不存在'); useVideoStyle(id); };
document.addEventListener('input', event => {
  if (event.target.id === 'studio-message') styleStudioMessageDraft = event.target.value;
  if (event.target.id === 'studio-url') styleStudioUrlDraft = event.target.value;
  if (event.target.id === 'studio-topic') styleStudioTopic = event.target.value;
});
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
actions.studioUpload = () => { styleStudioReplaceAssetId = ''; $('studio-file')?.click(); };
actions.studioAttachReference = id => {
  if (!styleStudioState?.assets?.some(x => x.id === id && x.kind === 'link')) throw new Error('待补视频链接不存在');
  if (route === 'create') { homeCapturePrompt(); navigate('styleStudio'); }
  if (styleStudioView !== 'edit') actions.studioNew();
  styleStudioReplaceAssetId = id;
  render();
  $('studio-file')?.click();
};
actions.studioRetryReference = async id => { const asset = styleStudioState?.assets?.find(x => x.id === id && x.kind === 'link');
  if (!asset) throw new Error('待补视频链接不存在');
  styleStudioBusy = true; render();
  try { const result = await studioRequest('import-page',{url:asset.sourceUrl});
    if (result.pending) status(result.importError + '；链接仍保存在「已参考」，可补充 MP4。', true);
    else { styleStudioAssetId = result.id; status('视频已导入，可以开始拆解。'); }
    await loadStyleStudio(true); }
  finally { styleStudioBusy = false; render(); } };
actions.studioImportUrl = async () => {
  if (styleStudioBusy) return;
  const url = $('studio-url')?.value.trim();
  if (!url) throw new Error('请先粘贴参考视频链接。');
  styleStudioBusy = true;
  render();
  try {
    const asset = /\.mp4(\?|$)/i.test(url)
      ? await studioRequest('import-url',{url}) : await studioRequest('import-page',{url});
    styleStudioUrlDraft = '';
    const canReadLink = studioCanAnalyzeLink(asset);
    styleStudioAssetId = asset.pending && !canReadLink ? '' : asset.id;
    const text = asset.pending
      ? `链接已保存，视频文件还没导进来。
${asset.importError}${canReadLink ? '\n可以先让我拆解这条公开链接。' : '\n可以到「已参考」补充有使用权的 MP4。'}`
      : '视频已导入。你可以让我拆解它，也可以聊聊想保留哪些画面或节奏。';
    styleStudioMessages.push({role:'assistant',text});
    await loadStyleStudio(true);
  } finally { styleStudioBusy = false; render(); }
};
document.addEventListener('change', async event => {
  if (event.target.id !== 'studio-file') return;
  const file = event.target.files?.[0]; if (!file) return;
  const replaceAssetId = styleStudioReplaceAssetId; styleStudioReplaceAssetId = '';
  if (replaceAssetId && file.type !== 'video/mp4') { status('请为视频链接补充 MP4 文件', true); return; }
  try { styleStudioBusy = true; render(); const asset = await studioRequest('upload', file, true, replaceAssetId); styleStudioAssetId = asset.id;
    styleStudioMessages.push({role:'assistant',text:'参考传好了。你想让我先看画面、节奏，还是配音和字幕？'}); await loadStyleStudio(true); }
  catch (error) { status(error.message, true); } finally { event.target.value = ''; styleStudioBusy = false; render(); }
});
actions.studioSend = async () => {
  if (styleStudioBusy) return;
  const message = $('studio-message')?.value.trim(); if (!message) throw new Error('请输入创作需求');
  styleStudioTopic = $('studio-topic')?.value.trim() || styleStudioTopic;
  styleStudioMessageDraft = '';
  styleStudioMessages.push({role:'user',text:message}); styleStudioBusy = true; render();
  try {
    if (styleStudioAssetId && /分析|拆解|参考|看[看下]|analy/i.test(message) && !/方案|复刻|样片|生成|制作|调整|修改/.test(message)) {
      const result = await studioRequest('analyze',{assetId:styleStudioAssetId,description:message});
      styleStudioAnalysisId = result.id; styleStudioTab = 'analysis';
      const matched = result.matchedProduction;
      const trialPlan = result.trialPlan;
      const baseline = styleStudioState?.defaults?.[trialPlan?.pipeline?.[0] || matched?.module];
      if (baseline && (result.capabilityAssessment?.executable || trialPlan) && !studioConfig()) styleStudioDraft = {
        name:trialPlan ? '手写白板试制' : matched.label,
        config:{...structuredClone(baseline),...(trialPlan ? {ratio:trialPlan.suggestedRatio,accent:trialPlan.suggestedAccent} : {}),
          pipeline:trialPlan?.pipeline || result.capabilityAssessment?.pipeline || [baseline.module]},
        productionPlan:trialPlan || result.capabilityAssessment,
        explanation:trialPlan?.note || '根据参考视频，已匹配当前可执行的'+matched.label+'。'+(matched.gap || '')};
      styleStudioMessages.push({role:'assistant',text:result.source === 'youtube_url'
        ? `已完成公开链接的模型分析，列出 ${result.shots.length} 个估计段落。${trialPlan ? '已匹配手写白板试制方案；填写样片选题即可生成，满意后可保存复用。样片尚未与原片逐帧验收。' : '当前制作能力不匹配；请查看右侧缺口或补充 MP4。'}`
        : '已完成参考素材拆解，共检测 '+result.shots.length+' 个镜头。'+(result.capabilityAssessment?.executable ? '已匹配'+(matched?.label || '可用形式')+'；可填写样片选题或细化方案。' : '发现制作能力缺口，请查看右侧结论。')+(matched?.gap || '')});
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
      const reply = result.ai === 'deterministic-fallback'
        ? '我先给你一份可用的基础方案。右侧可以查看方案，再调整配色、画幅和配音。'
        : result.explanation;
      styleStudioMessages.push({role:'assistant',text:reply});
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
  await studioRequest('mutate',{action,styleId,name}); await loadStyleStudio(true); if (route === 'create') render();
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
actions.studioModel = value => { styleStudioModel = value; render(); };
