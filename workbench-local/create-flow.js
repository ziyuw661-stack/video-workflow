'use strict';

// Video creation shares style IDs and production endpoints with Style Studio.
const flow = { step:1, source:'idea', materialId:'', text:'', original:'', optimized:null, useOptimized:false,
  styleId:null, lockStyle:false, fromCreatePage:false, accountId:'', direction:'auto', language:'en-US', ratio:'9:16', duration:'60', recognition:'',
  cadence:'once', runAt:'', repeatDays:'2', publishClock:'', autoTopic:true, voice:'en_US-mike-medium',
  title:'', narration:'', narrationEdited:false, manualRatio:false, manualDuration:false,
  jobId:'', scheduleId:'', busy:false, error:'', progress:null };
let flowSetupLoading = false;
const presetNames = { slideshow:'动态图文解说', whiteboard_handwrite:'白板讲解', stickman_story:'基础火柴人动作', pet_cartoon:'基础二维宠物动作' };
const presetSlugs = { slideshow:'slideshow', whiteboard_handwrite:'whiteboard-handwrite', stickman_story:'stickman-story', pet_cartoon:'pet-cartoon' };
const flowStyles = () => {
  const presets = Object.entries(presetNames).map(([key,name]) => ({ id:'preset:'+key, name, config:styleStudioState?.defaults?.[key],
    poster:'/style-demos/'+presetSlugs[key]+'.jpg', sample:'/style-demos/'+presetSlugs[key]+'.mp4', version:1 }));
  const saved = (styleStudioState?.styles || data.settings?.orinStyles?.styles || []).map(style => ({...style,
    poster:style.previewId ? '' : '/style-demos/'+(presetSlugs[style.config.module] || 'slideshow')+'.jpg',
    sample:style.previewId ? '/api/style/preview/'+style.previewId : '', version:(style.history?.length || 0)+1 }));
  return [...presets.filter(style => style.config),...saved];
};
const flowStyle = () => flowStyles().find(style => style.id === flow.styleId);
const flowEffective = () => flow.useOptimized && flow.optimized ? Object.entries(flow.optimized).map(([key,value]) => value).join('\n') : flow.text;
const flowOptimizedText = () => {
  if (!flow.optimized) return '';
  const labels = { theme:'主题与核心观点', audience:'目标受众与定位', structure:'视频结构', visual:'画面与视觉表现', voiceAndPace:'语言、配音与节奏', execution:'制作引擎执行建议' };
  return Object.entries(labels).map(([key,label]) => flow.optimized[key] ? `${label}：${flow.optimized[key]}` : '').filter(Boolean).join('\n');
};
const flowAccount = () => scopedAccounts().find(row => String(row.id) === String(flow.accountId));
const flowOptions = (rows,current) => rows.map(([id,label]) => `<option value="${h(id)}"${String(id) === String(current) ? ' selected' : ''}>${h(label)}</option>`).join('');
const flowDirections = [['auto','自动匹配'],['期权','期权'],['AI','AI'],['AI宠物','AI 宠物'],['平台热门','平台热门'],['娱乐搞笑','娱乐搞笑']];
const flowStatus = () => flow.error ? `<p class="flow-error" role="alert">${h(flow.error)}</p>` : '';
// ---- 创作语言 × 配音音色目录 ----
// 音色取自 Piper 官方开源音色库 rhasspy/piper-voices（MIT，178 个模型 / 53 种语言）。
// 每个音色绑定一个独立模型，试听与成片都不再复用同一段录音。
const FLOW_LANGUAGES = [
  { id:'en-US', label:'英语 · 美国', native:'English' },
  { id:'en-GB', label:'英语 · 英国', native:'English' },
  { id:'ko-KR', label:'韩语', native:'한국어' },
  { id:'ja-JP', label:'日语', native:'日本語' },
  { id:'zh-CN', label:'中文 · 普通话', native:'中文' },
  { id:'es-ES', label:'西班牙语', native:'Español' },
  { id:'fr-FR', label:'法语', native:'Français' },
  { id:'de-DE', label:'德语', native:'Deutsch' }
];
const FLOW_VOICES = [
  { id:'en_US-mike-medium',          name:'Mike',     lang:'en-US', desc:'Male, American, Warm',       model:'en_US-mike-medium.onnx' },
  { id:'en_US-ljspeech-medium',      name:'LJSpeech', lang:'en-US', desc:'Female, American, Clear',   model:'en_US-ljspeech-medium.onnx' },
  { id:'en_US-amy-low',              name:'Amy',      lang:'en-US', desc:'Female, American, Bright',  model:'en_US-amy-low.onnx' },
  { id:'en_US-lessac-medium',        name:'Lessac',   lang:'en-US', desc:'Male, American, Steady',    model:'en_US-lessac-medium.onnx' },
  { id:'en_US-ryan-high',            name:'Ryan',     lang:'en-US', desc:'Male, American, Energetic', model:'en_US-ryan-high.onnx' },
  { id:'en_GB-alan-medium',          name:'Alan',     lang:'en-GB', desc:'Male, British, Calm',       model:'en_GB-alan-medium.onnx' },
  { id:'en_GB-alba-medium',          name:'Alba',     lang:'en-GB', desc:'Female, British, Soft',     model:'en_GB-alba-medium.onnx' },
  { id:'en_GB-cori-high',            name:'Cori',     lang:'en-GB', desc:'Female, British, Crisp',    model:'en_GB-cori-high.onnx' },
  { id:'ko_KR-kss-medium',           name:'KSS',      lang:'ko-KR', desc:'Female, Korean, Clear',     model:'ko_KR-kss-medium.onnx' },
  { id:'ja_JP-hi_fi_captain-medium', name:'Captain',  lang:'ja-JP', desc:'Male, Japanese, Deep',      model:'ja_JP-hi_fi_captain-medium.onnx' },
  { id:'zh_CN-huayan-medium',        name:'Huayan',   lang:'zh-CN', desc:'Female, Chinese, Warm',     model:'zh_CN-huayan-medium.onnx' },
  { id:'zh_CN-chaowen-medium',       name:'Chaowen',  lang:'zh-CN', desc:'Male, Chinese, Steady',     model:'zh_CN-chaowen-medium.onnx' },
  { id:'es_ES-sharvard-medium',      name:'Sharvard', lang:'es-ES', desc:'Male, Spanish, Warm',       model:'es_ES-sharvard-medium.onnx' },
  { id:'fr_FR-siwis-medium',         name:'Siwis',    lang:'fr-FR', desc:'Female, French, Clear',     model:'fr_FR-siwis-medium.onnx' },
  { id:'de_DE-thorsten-medium',      name:'Thorsten', lang:'de-DE', desc:'Male, German, Deep',        model:'de_DE-thorsten-medium.onnx' }
];
// 旧风格快照里保存过的复合音色名，兼容映射到真实模型 id。
const FLOW_VOICE_ALIASES = {
  'en_US-mike-warm':'en_US-mike-medium', 'en_US-mike-deep':'en_US-mike-medium',
  'en_US-ljspeech-bright':'en_US-ljspeech-medium', 'en_US-ljspeech-calm':'en_US-ljspeech-medium'
};
const flowLanguageById = id => FLOW_LANGUAGES.find(item => item.id === id) || FLOW_LANGUAGES[0];
const flowPersonalVoices = () => (videoSetup?.personalVoices || []).map(item => ({ id:'clone:'+item.id, name:item.name, lang:item.language, desc:'我的声音 · 可跨语言配音', personal:true }));
const flowVoiceById = id => [...FLOW_VOICES,...flowPersonalVoices()].find(item => item.id === (FLOW_VOICE_ALIASES[id] || id)) || FLOW_VOICES[0];
const flowVoicesFor = lang => [...FLOW_VOICES.filter(item => item.lang === lang),...flowPersonalVoices()];
const flowInstalledVoices = () => new Set([...(videoSetup?.voices || []).map(item => item.id),...(videoSetup?.voiceClone?.available ? flowPersonalVoices().map(item => item.id) : [])]);
// flowVoicePlayingId 是试听状态的唯一真值源，UI 全部由 syncVoiceUI 反推，避免重绘后状态错位。
let flowVoiceOpen = false, flowVoicePlayingId = null;
let flowVoiceRecording = null, flowVoiceDraftBlob = null, flowVoicePreviewAudio = null;

// ---- 目标平台目录 ----
// 与 app.js 的 platformIdentity 对齐；品牌图标由 platformIcon 提供，锁标记表示平台由账号绑定决定。
const FLOW_PLATFORMS = ['TikTok','YouTube','Instagram','Facebook','抖音','视频号','小红书','公众号'];
const FLOW_PLATFORM_HINT = '平台随所选运营账号自动确定；带锁图标的平台需先在账号管理中绑定。';
const FLOW_LOCK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.6 7V5.2a3.4 3.4 0 0 1 6.8 0V7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><rect x="3" y="7" width="10" height="7" rx="1.7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="10.3" r="1" fill="currentColor"/></svg>';
const flowPlatformName = value => {
  const label = String(value || '').trim();
  if (typeof knownPlatform === 'function') return knownPlatform(label);
  const aliases = { douyin:'抖音','wechat channels':'视频号',微信视频号:'视频号',xiaohongshu:'小红书',rednote:'小红书',微信公众号:'公众号',tiktok:'TikTok','tik tok':'TikTok',youtube:'YouTube',yt:'YouTube',instagram:'Instagram',ig:'Instagram',facebook:'Facebook',fb:'Facebook' };
  return aliases[label.toLowerCase()] || label;
};
const flowPlatformIcon = name => typeof platformIcon === 'function'
  ? platformIcon(name)
  : `<span class="flow-platform-fallback">${h(String(name || '·').slice(0,1))}</span>`;
let flowPlatformOpen = false, flowPlatformNote = '';

function applyPromptHints(text) {
  const raw = String(text || ''), hints = [];
  const ratioHint = /(?:竖屏|portrait|9\s*[:：]\s*16)/i.test(raw) ? '9:16' : /(?:横屏|landscape|16\s*[:：]\s*9)/i.test(raw) ? '16:9' : '';
  const fixedRatio = flowStyle()?.config?.ratio;
  if (ratioHint) {
    if (flow.lockStyle && fixedRatio && ratioHint !== fixedRatio) hints.push(`画幅 ${ratioHint}（风格默认 ${fixedRatio}，已按提示切换）`);
    else hints.push(`画幅 ${ratioHint}`);
    if (!flow.manualRatio) flow.ratio = ratioHint;
  }
  const durationMatch = raw.match(/(\d{1,3})\s*(秒|分钟|分)/i);
  if (durationMatch) {
    const seconds = Number(durationMatch[1]) * (/分钟|分/i.test(durationMatch[2]) ? 60 : 1);
    const closest = [30,60,120,240].sort((a,b) => Math.abs(a-seconds)-Math.abs(b-seconds))[0];
    if (!flow.manualDuration) flow.duration = String(closest);
    hints.push(`时长约 ${closest} 秒`);
  }
  if (flow.direction === 'auto' || !flow.fromCreatePage) {
    const direction = /期权|金融|交易|投资/i.test(raw) ? '期权'
      : /宠物|猫|狗/i.test(raw) ? 'AI宠物'
      : /\bAI\b|人工智能|大模型/i.test(raw) ? 'AI' : '';
    if (direction) {
      flow.direction = direction;
      hints.push(`内容方向：${direction === 'AI宠物' ? 'AI 宠物' : direction}`);
    }
  }
  flow.recognition = hints.length ? `已自动识别：${hints.join(' · ')}` : '';
}

function flowInit() {
  if (!styleStudioState) loadStyleStudio().then(() => flowRender()).catch(error => { flow.error = error.message; flowRender(); });
  if (flow.fromCreatePage && flow.step === 1) return;
  if (!videoSetup && !flowSetupLoading) { flowSetupLoading = true; loadVideoSetup().then(setup => { videoSetup = setup; flowRender(); }).catch(() => {}).finally(() => { flowSetupLoading = false; }); }
  if (flow.styleId === null) { flow.styleId = data.settings?.orinStyles?.defaultId || 'preset:slideshow'; flow.ratio = flowStyles().find(style => style.id === flow.styleId)?.config?.ratio || '9:16'; }
  if (!flowStyles().some(style => style.id === flow.styleId) && flowStyles().length) flow.styleId = flowStyles()[0].id;
  const style = flowStyle();
  if (!flow.accountId) flow.accountId = String(style?.accountId || scopedAccounts()[0]?.id || '');
  if (style?.config?.voice && flow.voice === 'en_US-mike-medium') flow.voice = style.config.voice;
}
function flowStylePicker() {
  return `<div class="flow-style-grid">${flowStyles().map(style => `<button type="button" class="flow-style${flow.styleId === style.id ? ' selected' : ''}" data-action="flowStyle" data-value="${h(style.id)}" aria-pressed="${flow.styleId === style.id}">
    ${style.sample ? `<video muted playsinline preload="metadata" poster="${h(style.poster)}" src="${h(style.sample)}"></video>` : `<img src="${h(style.poster)}" alt="">`}
    <strong>${h(style.name)}</strong><small>${h(style.config?.ratio || '')} · v${h(style.version)}</small></button>`).join('')}</div>`;
}
function createStyleSample(style) {
  return style.sample ? `<video class="create-style-media" controls playsinline preload="none" poster="${h(style.poster || '')}" src="${h(style.sample)}" aria-label="${h(style.name)}样片"></video>`
    : '<div class="create-style-media create-style-no-sample">暂无样片</div>';
}

function flowCreateStyleStep() {
  const styles = flowStyles();
  return `<section class="flow-main flow-create-style"><h1>选择制作风格</h1>
    ${flowStatus()}
    ${styles.length ? `<div class="create-style-grid">${styles.map(style => `<article class="create-style-card">
      ${createStyleSample(style)}
      <div class="create-style-copy"><strong>${h(style.name)}</strong>
        <button type="button" data-action="flowChooseCreateStyle" data-value="${h(style.id)}" aria-label="使用风格：${h(style.name)}">使用此风格</button>
      </div></article>`).join('')}</div>` : `<p>${flow.error ? '风格加载失败，请返回重试。' : '正在加载制作风格…'}</p>`}
    <div class="flow-foot">${button('返回创作描述','flowClose')}</div>
  </section>`;
}

function flowIdea() {
  const style = flowStyle();
  const primaryFlowAction = flow.optimized
    ? flow.useOptimized ? button('下一步：制作设置','flowNext','','primary') : button('采用优化结果，继续制作','flowAdoptNext','','primary')
    : button('跳过优化，继续制作','flowNext','','primary');
  return `<div class="flow-main"><h1>为这个固定风格输入创作需求</h1><p>这里与首页创作输入一致；提示词优化会保留原意，并自动识别可执行的画幅、时长和内容方向。</p>
    <div class="flow-source"><label><input type="radio" name="flowSource" value="idea" data-change="flowSource"${flow.source === 'idea' ? ' checked' : ''}> 创作需求</label><label><input type="radio" name="flowSource" value="manuscript" data-change="flowSource"${flow.source === 'manuscript' ? ' checked' : ''}> 完整文稿</label><label><input type="radio" name="flowSource" value="material" data-change="flowSource"${flow.source === 'material' ? ' checked' : ''}> 已有素材选题</label></div>
    ${flow.source === 'material' ? `<label class="flow-field">选择已有选题<select id="flow-material" data-change="flowMaterial"><option value=""${flow.materialId ? '' : ' selected'}>请选择</option>${data.materials.map(item => `<option value="${item.id}"${String(item.id) === flow.materialId ? ' selected' : ''}>${h(item.title)}</option>`).join('')}</select></label><p class="flow-material-hint">选中后自动填入下方提示词，可继续修改。</p>` : ''}
    <label class="visually-hidden" for="flow-input">创作输入</label><textarea id="flow-input" rows="8" maxlength="${flow.source === 'manuscript' ? 12000 : 3600}" placeholder="${flow.source === 'manuscript' ? '粘贴完整英文旁白。原文会保留，只有你确认后才会制作。' : '例如：用白板讲清楚 Put 和 Call 的区别，面向期权初学者，给出一个生活化例子。'}">${h(flow.text)}</textarea>
    ${flow.recognition ? `<p class="flow-field-note">${h(flow.recognition)}</p>` : ''}${flow.busy ? '<p class="flow-progress" role="status">正在调用 AI 优化服务，请稍候…</p>' : ''}${flow.error ? flowStatus() : ''}<div class="flow-input-actions">${button(flow.busy ? '正在优化…' : '✨ 优化创作需求','flowOptimize','','secondary')}${primaryFlowAction}${flow.optimized && !flow.useOptimized ? button('跳过优化','flowSkipNext') : ''}</div>
    ${flow.optimized ? `<div class="flow-compare"><h3>原始输入与 AI 建议</h3><div class="flow-compare-columns"><div><strong>原始输入</strong><p>${h(flow.original)}</p></div><div><strong>优化结果 · ${h(flow.optimizedProvider || 'AI')}</strong>${Object.entries({theme:'主题与观点',audience:'受众定位',structure:'视频结构',visual:'画面表现',voiceAndPace:'语言与节奏',execution:'引擎执行建议'}).map(([key,label]) => `<p><b>${label}</b> ${h(flow.optimized[key] || '')}</p>`).join('')}</div></div><div class="flow-input-actions">${button('采用优化结果','flowAdopt','','primary')}${button('继续修改','flowModify')}${button('恢复原始输入','flowRestore')}${button('跳过优化','flowSkip')}</div></div>` : ''}
    ${flowStatus()}</div><aside class="flow-aside"><h2>当前风格</h2>${style ? `<div class="flow-current-style"><img src="${h(style.poster || '/style-demos/'+(presetSlugs[style.config.module] || 'slideshow')+'.jpg')}" alt="${h(style.name)}样片"><strong>${h(style.name)}</strong><small>${h(style.config.module)} · ${h(style.config.ratio)} · v${h(style.version)}</small></div>` : ''}<details><summary>更换风格</summary>${flowStylePicker()}</details><p>实际引擎：${h(style?.config?.module || '待加载')}。当前支持多语言旁白，配音音色随创作语言自动切换。</p></aside>`;
}
function flowPromptPanel() {
  return `<section class="flow-prompt-panel"><h2>创作内容</h2><p>输入一句想法、完整文稿或选题；提示词优化只处理内容表达，不改变已固定的风格。</p><textarea id="flow-input" rows="7" maxlength="${flow.source === 'manuscript' ? 12000 : 3600}" placeholder="例如：用这个风格讲清楚 Put 和 Call 的区别，面向期权初学者。">${h(flow.text)}</textarea>${flow.recognition ? `<p class="flow-field-note">${h(flow.recognition)}</p>` : ''}${flow.busy ? '<p class="flow-progress" role="status">正在调用 AI 优化服务，请稍候…</p>' : ''}<div class="flow-input-actions">${button(flow.busy ? '正在优化…' : '✨ 优化创作需求','flowOptimize','','secondary')}${flow.optimized && !flow.useOptimized ? button('采用优化结果','flowAdopt','','primary') : ''}${flow.optimized && flow.useOptimized ? button('已采用优化结果','flowAdopt','','secondary') : ''}</div>${flow.optimized ? `<div class="flow-compare"><h3>原始输入与 AI 建议</h3><div class="flow-compare-columns"><div><strong>原始输入</strong><p>${h(flow.original)}</p></div><div><strong>优化结果 · ${h(flow.optimizedProvider || 'AI')}</strong>${Object.entries({theme:'主题与观点',audience:'受众定位',structure:'视频结构',visual:'画面表现',voiceAndPace:'语言与节奏',execution:'引擎执行建议'}).map(([key,label]) => `<p><b>${label}</b> ${h(flow.optimized[key] || '')}</p>`).join('')}</div></div><div class="flow-input-actions">${button('采用优化结果','flowAdopt','','primary')}${button('继续修改','flowModify')}${button('恢复原始输入','flowRestore')}${button('跳过优化','flowSkip')}</div></div>` : ''}</section>`;
}
function flowSettings() {
  const style = flowStyle();
  const accounts = scopedAccounts();
  return `<div class="flow-main"><h1>制作设置</h1><p>${flow.fromCreatePage ? '确认目标账号和输出设置。' : '风格已固定，下面只确认账号、内容和实际输出设置。'}</p>${flow.lockStyle && !flow.fromCreatePage ? flowPromptPanel() : ''}
    <div class="flow-fields"><label>目标运营账号<select id="flow-account" data-change="flowField">${flowOptions(accounts.map(a => [a.id,a.name+' · '+a.platform]),flow.accountId)}</select></label>
    ${flow.fromCreatePage ? '' : `<label>内容方向<select id="flow-direction" data-change="flowField">${flowOptions(flowDirections,flow.direction)}</select></label>`}
    <label>创作语言<select id="flow-language" data-change="flowLanguage">${flowOptions(FLOW_LANGUAGES.map(item => [item.id,item.label]),flow.language)}</select></label>
    <div class="flow-field flow-platform-field"><span>目标平台</span>${flowPlatformPicker()}</div>
    <label>画幅<select id="flow-ratio" data-change="flowField">${flowOptions([['9:16','9:16 竖屏'],['16:9','16:9 横屏']],flow.ratio)}</select></label>
    <label>目标时长<select id="flow-duration" data-change="flowField">${flowOptions([['30','约 30 秒'],['60','约 1 分钟'],['120','约 2 分钟'],['240','约 3–5 分钟']],flow.duration)}</select></label>
    <div class="flow-field flow-voice-field"><span>配音</span>${flowVoicePicker()}</div>
    <label>创作方式<select id="flow-cadence" data-change="flowField">${flowOptions([['once','单次视频'],['daily','持续创作 · 每日'],['weekly','持续创作 · 每周'],['custom','持续创作 · 自定义间隔']],flow.cadence)}</select></label></div>
    ${flow.cadence !== 'once' ? `<details class="flow-more" open><summary>系列任务设置</summary><div class="flow-fields"><label>自动选题来源<select disabled><option>现有共享素材表</option></select></label><label>首次制作时间（北京时间）<input id="flow-runAt" data-change="flowField" type="datetime-local" value="${h(flow.runAt || toDateInput(3600000))}"></label>${flow.cadence === 'custom' ? `<label>制作间隔（天）<input id="flow-repeatDays" data-change="flowField" type="number" min="2" max="90" value="${h(flow.repeatDays)}"></label>` : ''}<label>审核要求<input value="每条成片进入人工审核" readonly></label>${videoSetup?.connection?.[flow.accountId] ? `<label>审核后公开时间（北京时间）<input id="flow-publishClock" data-change="flowField" type="time" value="${h(flow.publishClock)}"></label><label><input id="flow-confirmPublish" data-change="flowField" type="checkbox"${flow.confirmPublish ? ' checked' : ''}> 授权审核后按所选时间公开</label>` : `<label>发布时间<input value="审核后在视频管理安排；当前账号未接入自动发布" readonly></label>`}</div><p>系列任务复用当前风格快照及制作参数。只有共享素材表有符合方向的新选题时才执行。</p></details>` : ''}
    ${flowStatus()}<div class="flow-foot">${flow.fromCreatePage ? button('返回选风格','flowBack') : flow.lockStyle ? '' : button('返回创作需求','flowBack')}${button('确认制作设置','flowNext','','primary')}</div></div><aside class="flow-aside"><h2>选用风格</h2>${flow.lockStyle ? `<div class="flow-current-style"><img src="${h(style?.poster || '')}" alt=""><strong>${h(style?.name || '')}</strong><small>${h(style?.config?.module || '')} · ${h(style?.config?.ratio || '')} · v${h(style?.version || 1)}</small></div><p>风格已固定，制作引擎随风格执行；画幅可在左侧设置中自由切换。</p>` : `${flowStylePicker()}<p>风格中的画幅和制作引擎会写入任务快照。</p>`}</aside>`;
}
function flowConfirm() {
  const style = flowStyle();
  const series = flow.cadence !== 'once';
  return `<div class="flow-main"><h1>确认并生成</h1><p>${flow.fromCreatePage ? '生成的视频会先进入人工审核。' : '核对内容和输出设置。生成的视频会先进入人工审核。'}</p>
    <div class="flow-summary">${flow.fromCreatePage ? '' : `<div><span>内容</span><strong>${h(flow.text.slice(0,180))}</strong></div>`}<div><span>风格</span><strong>${h(style?.name || '')} · v${h(style?.version || 1)} · ${h(style?.config?.module || '')}</strong></div><div><span>账号与平台</span><strong>${h(flowAccount()?.name || '')} · ${h(flowAccount()?.platform || '')}</strong></div><div><span>输出</span><strong>${h(flowLanguageById(flow.language).label)} · ${h(flow.ratio)} · 约 ${h(flow.duration)} 秒 · ${h(flowVoiceById(flow.voice).name)}</strong></div><div><span>方式</span><strong>${series ? '持续创作系列 · '+h(flow.cadence) : '单次视频'}</strong></div></div>
    ${series ? `<p>系列从共享素材表自动选题，每条成片进入人工审核。当前需求将保存为系列方向。</p>` : `<label class="flow-field">片名<input id="flow-title" data-change="flowField" maxlength="130" value="${h(flow.title)}"></label><label class="flow-field">${h(flowLanguageById(flow.language).native)}旁白（可修改）<textarea id="flow-narration" data-change="flowField" rows="9" maxlength="12000">${h(flow.narration)}</textarea></label>`}
    ${flowStatus()}<div class="flow-foot">${button('返回制作设置','flowBack')}${button(flow.busy ? '处理中…' : series ? '保存系列任务' : '开始生成','flowSubmit','','primary')}</div></div><aside class="flow-aside"><h2>输出预览</h2>${style?.sample ? `<video controls playsinline preload="metadata" poster="${h(style.poster)}" src="${h(style.sample)}"></video>` : ''}<p>这是所选风格的真实样片。新视频完成后将在此页面播放。</p></aside>`;
}
function flowResult() {
  const job = localVideoJobs().find(item => item.id === flow.jobId);
  const series = (data.settings.localVideo?.schedules || []).find(item => item.id === flow.scheduleId);
  const row = job && data.reviewQueue.find(item => item.localJobId === job.id);
  return `<div class="flow-main"><h1>${series ? '系列任务已保存' : job?.state === 'done' ? '视频已生成' : job?.state === 'failed' ? '生成失败' : '正在生成视频'}</h1>
    ${series ? `<p>计划 ${h(series.id)} · 下次 ${h(videoTime(series.nextAt))}。每次执行继承风格 ${h(series.task.styleId)} 和版本 ${h(series.task.styleVersion)}。</p>` : `<p>任务 ${h(job?.id || '')} · ${h(job?.state || '等待启动')}</p>${flow.progress && job?.state === 'running' ? `<p>当前步骤：${h(flow.progress.stage)} · ${h(flow.progress.current)}/${h(flow.progress.total)}</p>` : ''}${job?.message ? `<p class="flow-error">${h(job.message)}</p>` : ''}${job?.state === 'done' && job.output ? `<video class="flow-result-video" controls playsinline preload="metadata" src="/api/video/media/${h(job.output)}"></video>` : ''}`}
    <div class="flow-foot">${job?.state === 'failed' ? button('重试生成','flowRetry','','primary') : ''}${row ? button('进入审核与发布','flowReview','','primary') : ''}${button('查看视频管理','flowManage')}${button('用此风格再做一条','flowAgain')}</div></div>`;
}
function flowRender() {
  const dialog = $('video-create-dialog');
  if (!dialog?.open) return;
  flowInit();
  const lockedSteps = ['制作设置','确认并生成'];
  const openSteps = ['创作需求','制作设置','确认并生成'];
  const choosingStyle = flow.fromCreatePage && flow.step === 1;
  const steps = flow.fromCreatePage ? ['选择风格', ...lockedSteps] : flow.lockStyle ? lockedSteps : openSteps;
  const activeIndex = flow.lockStyle && !flow.fromCreatePage ? flow.step - 2 : flow.step - 1;
  dialog.innerHTML = `<div class="flow-modal-head"><strong>视频生成</strong>${button('关闭','flowClose')}</div><section class="flow-page"><nav class="flow-steps" aria-label="视频创建阶段">${steps.map((label,index) => `<span class="${activeIndex === index ? 'active' : activeIndex > index ? 'done' : ''}">${index+1}　${label}</span>`).join('')}</nav><div class="flow-layout${choosingStyle ? ' flow-layout-single' : ''}">${choosingStyle ? flowCreateStyleStep() : flow.step === 1 ? flowIdea() : flow.step === 2 ? flowSettings() : flow.step === 3 ? flowConfirm() : flowResult()}</div></section>`;
  syncVoiceUI();
  syncPlatformUI();
}
function openCreateStylePicker() {
  flow.fromCreatePage = true;
  flow.lockStyle = true;
  flow.step = 1;
  flow.styleId = null;
  flow.recognition = '';
  const dialog = $('video-create-dialog');
  if (!dialog.open) dialog.showModal();
  flowRender();
}

actions.flowChooseCreateStyle = id => {
  if (!flow.fromCreatePage || flow.step !== 1) return;
  if (flow.styleId !== id && !flow.narrationEdited) {
    flow.title = '';
    flow.narration = '';
  }
  useVideoStyle(id, { fromCreatePage: true });
};

function useVideoStyle(id, { fromCreatePage = false } = {}) {
  const style = flowStyles().find(item => item.id === id);
  if (!style) throw new Error('风格尚未加载');
  flow.styleId = id; flow.lockStyle = true; flow.ratio = style.config.ratio; flow.step = 2; flow.error = '';
  flow.jobId = ''; flow.scheduleId = ''; flow.progress = null;
  flow.manualRatio = false; flow.manualDuration = false;
  flow.fromCreatePage = fromCreatePage;
  if (fromCreatePage) applyPromptHints(flow.text);
  if (style.accountId) flow.accountId = String(style.accountId);
  if (style.config.voice) {
    flow.voice = FLOW_VOICE_ALIASES[style.config.voice] || style.config.voice;
    flow.language = flowVoiceById(flow.voice).lang;
  }
  const dialog = $('video-create-dialog');
  if (!dialog.open) dialog.showModal();
  flowRender();
}
actions.flowClose = () => { flowCapture(); $('video-create-dialog').close(); };
$('video-create-dialog')?.addEventListener?.('close', () => flowVoiceStop());
actions.flowStyle = id => { if (flow.lockStyle) return; const style = flowStyles().find(item => item.id === id); if (!style) return; flow.styleId = id; flow.ratio = style.config.ratio; flow.error = ''; flowRender(); };
actions.flowSource = value => { flow.text = $('flow-input')?.value || flow.text; flow.source = value; flow.optimized = null; flow.useOptimized = false; flowRender(); };
actions.flowMaterial = value => {
  flow.materialId = value;
  const item = data.materials.find(row => String(row.id) === value);
  if (!item) return;
  flow.text = item.title;
  flow.title = '';
  flow.narration = '';
  flow.optimized = null;
  flow.useOptimized = false;
  flowRender();
  $('flow-input')?.focus();
};
actions.flowField = (_value,node) => { const field = node.id.replace(/^flow-/,''); flow[field] = node.type === 'checkbox' ? node.checked : node.value;
  if (field === 'ratio') flow.manualRatio = true;
  if (field === 'duration') flow.manualDuration = true;
  if (field === 'cadence' || field === 'account') { if (field === 'account') flow.accountId = node.value; flowRender(); } };
function flowCapture() { if ($('flow-input')) flow.text = $('flow-input').value; if ($('flow-title')) flow.title = $('flow-title').value; if ($('flow-narration')) flow.narration = $('flow-narration').value; }
actions.flowOptimize = async () => {
  flowCapture(); flow.original = flow.text; flow.error = '';
  if (!flow.text.trim()) throw new Error('请先填写创作需求');
  flow.busy = true; flowRender();
  try { const result = await videoRequest('optimize',{text:flow.text,manuscript:flow.source === 'manuscript',styleId:flow.styleId,
    platform:flowAccount()?.platform || '',targetSeconds:Number(flow.duration)});
    flow.optimized = result.optimized; flow.optimizedProvider = result.provider+' · '+result.model; flow.useOptimized = false;
  } catch (error) { flow.error = error.message || 'AI 优化请求失败，请重试'; } finally { flow.busy = false; flowRender(); }
};
function applyOptimized() {
  const optimizedText = flowOptimizedText();
  if (!optimizedText) { flow.error = '优化结果为空，无法采用，请重试'; return false; }
  // Keep flow.original for “恢复原始输入”, while replacing the editable prompt immediately.
  flow.text = optimizedText;
  flow.useOptimized = true;
  flow.error = '';
  return true;
}
actions.flowAdopt = () => {
  if (!applyOptimized()) { flowRender(); return; }
  flowRender();
  $('flow-input')?.focus();
};
actions.flowAdoptNext = () => {
  if (!applyOptimized()) { flowRender(); return; }
  applyPromptHints(flow.text);
  flow.step = 2;
  flowRender();
};
actions.flowModify = () => { flow.useOptimized = false; $('flow-input')?.focus(); };
actions.flowRestore = () => { flow.text = flow.original; flow.useOptimized = false; flow.optimized = null; flowRender(); };
actions.flowSkip = () => { flow.useOptimized = false; flow.optimized = null; flowRender(); };
actions.flowSkipNext = () => { flow.useOptimized = false; flow.optimized = null; applyPromptHints(flow.text); flow.step = 2; flow.error = ''; flowRender(); };
actions.flowBack = () => { flowCapture(); flow.step = Math.max(1,flow.step-1); flow.error = ''; flowRender(); };
actions.flowNext = async () => {
  flowCapture(); flow.error = '';
  if (flow.step === 1) applyPromptHints(flow.text);
  if (flow.step === 1 && !flow.text.trim()) throw new Error('请填写创作需求');
  if (flow.step === 2) {
    if (!flow.accountId) throw new Error('请选择目标账号');
    if (!flowStyle()) throw new Error('请选择风格');
    if (flow.cadence !== 'once' && !flow.runAt) flow.runAt = toDateInput(3600000);
  }
  if (flow.step === 2 && flow.cadence === 'once' && flow.source !== 'manuscript' && !flow.narration) {
    flow.busy = true; flowRender();
    try { const draft = await videoRequest('compose-draft',{text:flowEffective()+'\n风格：'+flowStyle().config.prompt+'\n目标时长约 '+flow.duration+' 秒。',language:flow.language});
      flow.title = draft.title; flow.narration = draft.narration;
    } catch (error) { flow.error = error.message; flow.busy = false; flowRender(); return; }
    flow.busy = false;
  }
  if (flow.step === 2 && flow.cadence === 'once' && flow.source === 'manuscript') {
    flow.title ||= flow.text.split(/\n/)[0].slice(0,100) || '原创视频';
    if (!flow.narrationEdited) flow.narration = flow.text;
  }
  flow.step = Math.min(3,flow.step+1); flowRender();
};
actions.flowSubmit = async () => {
  flowCapture(); flow.error = '';
  if (flow.busy) return;
  const series = flow.cadence !== 'once';
  const body = { accountId:Number(flow.accountId), styleId:flow.styleId, voice:flow.voice, module:flowStyle().config.module,
    direction:flow.direction, targetSeconds:Number(flow.duration), preparationChecks:[],
    runAt:series ? dateValue(flow.runAt) : new Date().toISOString(), cadence:flow.cadence,
    ...(series && flow.publishClock ? {publishClock:flow.publishClock,confirmPublish:flow.confirmPublish === true} : {}),
    ...(series ? {autoTopic:true,seriesBrief:flowEffective(),ratio:flow.ratio,language:flow.language,repeatDays:Number(flow.repeatDays)} :
      {brief:{title:flow.title.trim(),narration:flow.narration.trim(),ratio:flow.ratio,language:flow.language}}) };
  flow.jobId = ''; flow.scheduleId = ''; flow.progress = null;
  flow.busy = true; flowRender();
  try { const receipt = await videoRequest(series ? 'schedules' : 'jobs',body);
    if (series) flow.scheduleId = receipt.id; else flow.jobId = receipt.id;
    flow.step = 4;
  } catch (error) { flow.error = error.message; } finally { flow.busy = false; flowRender(); }
};
actions.flowRetry = async () => { if (!flow.jobId) return; try { await videoRequest('job/'+flow.jobId,{action:'retry'}); flow.error = ''; } catch(error) { flow.error = error.message; } flowRender(); };
actions.flowReview = () => { const job = localVideoJobs().find(item => item.id === flow.jobId); const row = data.reviewQueue.find(item => item.localJobId === job?.id); $('video-create-dialog').close(); navigate('automation'); if (row) selectVideoLane('review','video:'+row.id); };
actions.flowManage = () => { $('video-create-dialog').close(); navigate('automation'); };
actions.flowAgain = () => { flow.fromCreatePage = false; flow.step = flow.lockStyle ? 2 : 1; flow.text = ''; flow.original = ''; flow.optimized = null; flow.useOptimized = false; flow.title = ''; flow.narration = ''; flow.narrationEdited = false; flow.manualRatio = false; flow.manualDuration = false; flow.jobId = ''; flow.scheduleId = ''; flow.error = ''; flow.recognition = ''; flowRender(); };
document.addEventListener('input',event => { if (event.target.id === 'flow-input') { if (flow.text !== event.target.value && flow.source !== 'manuscript') { flow.title = ''; flow.narration = ''; flow.narrationEdited = false; } flow.text = event.target.value; } if (event.target.id === 'flow-title') flow.title = event.target.value; if (event.target.id === 'flow-narration') { flow.narration = event.target.value; flow.narrationEdited = true; } });
setInterval(async () => { if (!$('video-create-dialog')?.open || flow.step !== 4 || !flow.jobId || document.hidden) return;
  const before = localVideoJobs().find(job => job.id === flow.jobId)?.state;
  await reloadVideoData().catch(() => {});
  const after = localVideoJobs().find(job => job.id === flow.jobId)?.state;
  if (after === 'running') { try { const response = await fetch('/api/video/progress/'+flow.jobId); if (response.ok) flow.progress = await response.json(); } catch {} }
  if (before !== after || after === 'running') flowRender();
},3500);

// ---- 目标平台下拉 ----
// 与配音选择器同一套自定义下拉模式：trigger + list + 事件委托。
// 平台本身由运营账号派生：点选已绑定平台 = 切换到该平台的账号；未绑定平台仅提示。
function flowPlatformPicker() {
  const current = flowPlatformName(flowAccount()?.platform || '');
  const rows = FLOW_PLATFORMS.map(name => {
    const hit = scopedAccounts().find(row => flowPlatformName(row.platform) === name);
    const selected = hit && String(hit.id) === String(flow.accountId);
    return `<div class="flow-platform-item${selected ? ' selected' : ''}${hit ? '' : ' unbound'}" data-action="flowPlatformSelect" data-value="${h(name)}" role="option" aria-selected="${selected}" title="${hit ? '切换到 ' + h(name) + ' 账号' : '需先在账号管理绑定 ' + h(name)}">
      ${flowPlatformIcon(name)}
      <span class="flow-platform-meta"><strong>${h(name)}</strong><small>${hit ? '已绑定 · ' + h(hit.name) : '未绑定账号'}</small></span>
      <span class="flow-platform-lock${hit ? ' bound' : ''}" title="${hit ? '已绑定账号' : '需先绑定账号'}">${FLOW_LOCK_SVG}</span>
    </div>`;
  }).join('');
  return `<div class="flow-platform-picker" id="flow-platform">
    <button type="button" class="flow-platform-trigger" data-action="flowPlatformDropdown" aria-expanded="${flowPlatformOpen}" aria-label="查看目标平台">
      ${flowPlatformIcon(current)}
      <span class="flow-platform-trigger-name">${h(current || '选择平台')}</span>
      <span class="flow-platform-lock">${FLOW_LOCK_SVG}</span>
      <svg class="flow-voice-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
    </button>
    <div class="flow-platform-list"${flowPlatformOpen ? '' : ' hidden'} role="listbox" aria-label="目标平台列表">
      ${rows}
      <p class="flow-platform-note"${flowPlatformNote ? '' : ' hidden'}>${h(flowPlatformNote)}</p>
      <p class="flow-voice-hint">${h(FLOW_PLATFORM_HINT)}</p>
    </div>
  </div>`;
}
function syncPlatformUI() {
  const picker = $('flow-platform');
  if (!picker) return;
  const current = flowPlatformName(flowAccount()?.platform || '');
  const trigger = picker.querySelector('.flow-platform-trigger');
  if (trigger) {
    trigger.setAttribute('aria-expanded', String(flowPlatformOpen));
    const name = trigger.querySelector('.flow-platform-trigger-name');
    if (name) name.textContent = current || '选择平台';
  }
  const list = picker.querySelector('.flow-platform-list');
  if (list) list.hidden = !flowPlatformOpen;
  picker.querySelectorAll('.flow-platform-item').forEach(item => {
    const selected = item.dataset.value === current;
    item.classList.toggle('selected', selected);
    item.setAttribute('aria-selected', String(selected));
  });
  const note = picker.querySelector('.flow-platform-note');
  if (note) { note.textContent = flowPlatformNote; note.hidden = !flowPlatformNote; }
}
actions.flowPlatformDropdown = () => { flowPlatformOpen = !flowPlatformOpen; syncPlatformUI(); };
actions.flowPlatformSelect = name => {
  const hit = scopedAccounts().find(row => flowPlatformName(row.platform) === name);
  if (!hit) { flowPlatformNote = `「${name}」尚未绑定账号，请先在账号管理中添加后再选择。`; flowPlatformOpen = true; syncPlatformUI(); return; }
  flow.accountId = String(hit.id);
  flowPlatformOpen = false; flowPlatformNote = '';
  flowRender();
};

// ---- 配音选择器 ----
// 结构对齐常见 TTS 音色面板：左侧圆形播放/暂停按钮、音色名、下方小字描述、右侧模型状态。
function flowVoicePicker() {
  const installed = flowInstalledVoices();
  const current = flowVoiceById(flow.voice);
  const rows = flowVoicesFor(flow.language);
  return `<div class="flow-voice-picker" id="flow-voice">
    <button type="button" class="flow-voice-trigger" data-action="flowVoiceDropdown" aria-expanded="${flowVoiceOpen}" aria-label="选择配音音色">
      <span class="flow-voice-trigger-name">${h(current.name)}</span>
      <span class="flow-voice-trigger-desc">${h(current.desc)}</span>
      <svg class="flow-voice-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
    </button>
    <div class="flow-voice-list"${flowVoiceOpen ? '' : ' hidden'} role="listbox" aria-label="配音音色列表">
      ${rows.map(voice => {
        const playing = flowVoicePlayingId === voice.id;
        const ready = installed.has(voice.id);
        return `<div class="flow-voice-item${voice.id === flow.voice ? ' selected' : ''}${playing ? ' is-playing' : ''}" data-action="flowVoiceSelect" data-value="${h(voice.id)}" role="option" aria-selected="${voice.id === flow.voice}">
        <button type="button" class="flow-voice-play${playing ? ' playing' : ''}" data-action="flowVoiceToggle" data-value="${h(voice.id)}" aria-label="${h(playing ? '停止试听 ' : '试听 ') + h(voice.name)}" title="试听 / 停止">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path class="icon-play" d="M6 4.1v7.8L12 8z"/><path class="icon-pause" d="M5.4 4.1h2.1v7.8H5.4zM8.5 4.1h2.1v7.8H8.5z"/></svg>
        </button>
        <span class="flow-voice-meta"><strong>${h(voice.name)}</strong><small>${h(voice.desc)}</small></span>
        <span class="flow-voice-badge${ready ? ' ready' : ''}">${voice.personal ? ready ? '可生成' : '待装引擎' : ready ? '已安装' : '待装模型'}</span>
        ${voice.personal ? `<button type="button" class="flow-voice-delete" data-action="flowCloneDelete" data-value="${h(voice.id.slice(6))}" aria-label="删除 ${h(voice.name)}">删除</button>` : ''}
      </div>`;
      }).join('')}
      <p class="flow-voice-hint">试听使用成片配音所用的同一音色模型。${videoSetup?.voiceClone?.available ? '' : '个人声音须在 Mac 安装 MLX-Audio 后才能试听和生成。'}</p>
    </div>
    <details class="flow-personal-voice"><summary>＋ 添加我的声音</summary><div class="flow-personal-voice-form">
      <label>声音名称<input id="flow-clone-name" maxlength="40" placeholder="例如：我的英文旁白"></label>
      <label>录音文字稿<input id="flow-clone-transcript" maxlength="600" placeholder="逐字填写录音中说的话"></label>
      <label>录音文件<input id="flow-clone-file" type="file" accept="audio/wav,audio/mpeg,audio/mp3,audio/webm,audio/ogg,audio/mp4"></label>
      <button type="button" data-action="flowCloneRecord">开始录音</button>
      <label class="flow-clone-consent"><input id="flow-clone-consent" type="checkbox">这是我本人或已获授权的声音</label>
      <button type="button" data-action="flowCloneUpload" class="primary">保存个人声音</button>
      <p class="flow-clone-note" role="status">建议录制 3–30 秒清晰、无背景音乐的人声。${videoSetup?.voiceClone?.available ? '保存后可试听克隆结果。' : '目前可保存录音，Mac 克隆引擎就绪后才能选择生成。'}</p>
    </div></details>
  </div>`;
}

// ---- 试听统一状态机 ----
// 所有入口（列表图标、底部小字、切换语言、自然结束）都走同一套 stop/play，
// 并统一用 syncVoiceUI 反推界面，彻底避免「试听中点击停止无反应 / 状态对不上」。
function syncVoiceUI() {
  const picker = $('flow-voice');
  if (!picker) return;
  const current = flowVoiceById(flow.voice);
  const trigger = picker.querySelector('.flow-voice-trigger');
  if (trigger) {
    trigger.setAttribute('aria-expanded', String(flowVoiceOpen));
    const name = trigger.querySelector('.flow-voice-trigger-name');
    const desc = trigger.querySelector('.flow-voice-trigger-desc');
    if (name) name.textContent = current.name;
    if (desc) desc.textContent = current.desc;
  }
  const list = picker.querySelector('.flow-voice-list');
  if (list) list.hidden = !flowVoiceOpen;
  picker.querySelectorAll('.flow-voice-item').forEach(item => {
    const id = item.dataset.value;
    const playing = id === flowVoicePlayingId;
    item.classList.toggle('selected', id === flow.voice);
    item.setAttribute('aria-selected', String(id === flow.voice));
    item.classList.toggle('is-playing', playing);
    const play = item.querySelector('.flow-voice-play');
    if (play) {
      play.classList.toggle('playing', playing);
      play.setAttribute('aria-label', (playing ? '停止试听 ' : '试听 ') + flowVoiceById(id).name);
    }
  });
}
function flowVoiceStop(sync = true) {
  flowVoicePlayingId = null;
  const audio = flowVoicePreviewAudio;
  flowVoicePreviewAudio = null;
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  if (sync) syncVoiceUI();
}
function flowVoicePlay(id) {
  const voice = flowVoiceById(id);
  flowVoiceStop(false);
  if (!flowInstalledVoices().has(id)) {
    flow.error = voice.personal ? '个人声音克隆引擎尚未就绪' : '此音色的配音模型尚未安装';
    flowRender();
    return;
  }
  const url = voice.personal
    ? '/api/video/voices/' + encodeURIComponent(id.slice(6)) + '/preview?language=' + encodeURIComponent(flow.language)
    : '/api/video/voice-preview/' + encodeURIComponent(id);
  const audio = new Audio(url);
  flowVoicePreviewAudio = audio;
  flowVoicePlayingId = id;
  const failed = () => {
    if (flowVoicePreviewAudio !== audio) return;
    flowVoiceStop(false);
    flow.error = voice.personal ? '克隆试听生成失败，请检查模型和参考录音' : '配音模型试听失败，请检查本机声音模型';
    flowRender();
  };
  audio.onended = () => { if (flowVoicePreviewAudio === audio) flowVoiceStop(); };
  audio.onerror = failed;
  syncVoiceUI();
  audio.play().catch(failed);
}
// 切换创作语言时保留个人声音；内置音色仍按语言切换。
actions.flowLanguage = value => {
  flow.language = value;
  if (!flow.voice.startsWith('clone:')) {
    const first = flowVoicesFor(value)[0];
    if (first) flow.voice = first.id;
  }
  flowVoiceOpen = false;
  flowVoiceStop(false);
  flowRender();
};
actions.flowVoiceDropdown = () => { flowVoiceOpen = !flowVoiceOpen; syncVoiceUI(); };
actions.flowVoiceSelect = id => {
  if (id.startsWith('clone:') && !videoSetup?.voiceClone?.available) { flow.error = 'Mac 克隆引擎尚未就绪，个人声音暂不能用于成片'; flowRender(); return; }
  flow.voice = flowVoiceById(id).id;
  flowVoiceOpen = false;
  if (flowVoicePlayingId && flowVoicePlayingId !== flow.voice) flowVoiceStop(false);
  flowRender();
};
actions.flowVoiceToggle = id => {
  if (flowVoicePlayingId === id) flowVoiceStop(false);
  else flowVoicePlay(id);
  syncVoiceUI();
};
actions.flowCloneRecord = async () => {
  const button = $('video-create-dialog')?.querySelector('[data-action="flowCloneRecord"]');
  const note = $('video-create-dialog')?.querySelector('.flow-clone-note');
  if (flowVoiceRecording) { flowVoiceRecording.stop(); button.disabled = true; return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio:true });
    const chunks = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => { flowVoiceDraftBlob = new Blob(chunks, { type:recorder.mimeType || 'audio/webm' });
      stream.getTracks().forEach(track => track.stop()); flowVoiceRecording = null;
      if (button) { button.textContent = '重新录音'; button.disabled = false; }
      if (note) note.textContent = '录音已准备好。请核对文字稿，然后保存个人声音。'; };
    recorder.start(); flowVoiceRecording = recorder; flowVoiceDraftBlob = null;
    if (button) button.textContent = '结束录音';
    if (note) note.textContent = '正在录音，请读出 3–30 秒清晰人声。';
  } catch (error) { if (note) note.textContent = '无法使用麦克风：' + error.message; }
};
actions.flowCloneUpload = async () => {
  const dialog = $('video-create-dialog');
  const note = dialog.querySelector('.flow-clone-note');
  const button = dialog.querySelector('[data-action="flowCloneUpload"]');
  const file = dialog.querySelector('#flow-clone-file')?.files?.[0] || flowVoiceDraftBlob;
  if (!file) { note.textContent = '请先选择录音文件或点击开始录音。'; return; }
  const name = dialog.querySelector('#flow-clone-name').value.trim();
  const transcript = dialog.querySelector('#flow-clone-transcript').value.trim();
  const consent = dialog.querySelector('#flow-clone-consent').checked;
  if (!name || transcript.length < 5 || !consent) { note.textContent = '请填写名称、准确录音文字稿，并确认声音授权。'; return; }
  if (file.size > 8 * 1024 * 1024) { note.textContent = '录音文件不能超过 8MB。'; return; }
  button.disabled = true; note.textContent = '正在处理并保存录音…';
  try {
    const encoded = await new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); });
    const response = await fetch('/api/video/voices', { method:'POST', headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ name, transcript, language:flow.language, consent, audio:encoded }) });
    if (!response.ok) throw new Error(await response.text());
    const saved = await response.json();
    videoSetup = await loadVideoSetup(); flowVoiceDraftBlob = null;
    flowCapture(); flow.voice = videoSetup.voiceClone.available ? 'clone:'+saved.id : flow.voice;
    flow.error = videoSetup.voiceClone.available ? '' : '录音已保存。Mac 克隆引擎安装后即可选择并生成。';
    flowRender();
  } catch (error) { note.textContent = error.message; button.disabled = false; }
};
actions.flowCloneDelete = async id => {
  if (!confirm('确定删除这段个人声音录音？删除后无法恢复。')) return;
  try {
    const response = await fetch('/api/video/voices/' + encodeURIComponent(id), { method:'DELETE' });
    if (!response.ok) throw new Error(await response.text());
    videoSetup = await loadVideoSetup();
    if (flow.voice === 'clone:'+id) flow.voice = flowVoicesFor(flow.language)[0]?.id || FLOW_VOICES[0].id;
    flowCapture(); flow.error = ''; flowRender();
  } catch (error) { flow.error = error.message; flowRender(); }
};
