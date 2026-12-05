'use strict';

const MODULES = new Set(['slideshow','whiteboard_basic','whiteboard_handwrite','stickman_story','media_montage','pet_cartoon']);
const LABELS = {
  slideshow: '图文轻动效', whiteboard_basic: '基础分区白板', whiteboard_handwrite: '手写白板动画',
  stickman_story: '火柴人动作故事', media_montage: '授权素材混剪', pet_cartoon: '二维宠物动作动画'
};
const CAPABILITIES = {
  slideshow: ['layout.cards','motion.card','voice.piper','subtitle.burned'],
  whiteboard_basic: ['layout.whiteboard','motion.section_reveal','voice.piper','subtitle.separate'],
  whiteboard_handwrite: ['layout.whiteboard','motion.marker_handwriting','asset.marker_hand','voice.piper','subtitle.separate'],
  stickman_story: ['character.stickman','motion.pose_animation','voice.piper','subtitle.burned'],
  media_montage: ['edit.authorized_footage','motion.source_cuts','voice.piper','subtitle.burned'],
  pet_cartoon: ['character.pet2d','motion.pet_frame_animation','voice.piper','subtitle.burned']
};

function signals(analysis, description = '') {
  const findings = analysis?.findings || analysis || {};
  const shots = analysis?.rea?.shots || [];
  const codeRendered = shots.filter(x => x.label === 'code_render').length;
  const uncertainAi = shots.filter(x => x.label === 'ai_video' && Number.isFinite(x.confidence) && x.confidence < 0.5 &&
    (x.evidence || []).some(item => /相邻帧完全重复|模板\/MG 动画|静态|局部元素在动/.test(item)) && codeRendered > shots.length / 2);
  const labels = shots.filter(x => !uncertainAi.includes(x)).map(x => x.label).filter(Boolean);
  return { text: [description, findings.visualStyle, findings.peopleAndActions, findings.motionAndTransitions,
    findings.productionPlan, analysis?.rea?.summary?.verdict].filter(Boolean).join(' '), labels: [...new Set(labels)],
    uncertainty: uncertainAi.length ? `${uncertainAi.length} 个镜头被低置信度标为 AI 视频，但重复帧和模板动画证据冲突；先生成程序化样片并核对画面，不代表已支持 AI 动态视频` : '' };
}

function chooseModule(text) {
  if (/火柴人|stickman/i.test(text)) return 'stickman_story';
  if (/宠物|猫|狗|pet|cat|dog/i.test(text) && /动画|卡通|cartoon/i.test(text)) return 'pet_cartoon';
  if (/手绘|手写|持笔|马克笔|笔画|hand.?draw|hand.?writ/i.test(text)) return 'whiteboard_handwrite';
  if (/白板/i.test(text)) return 'whiteboard_basic';
  return 'slideshow';
}

function assess(analysis, description = '', options = {}) {
  const { text, labels, uncertainty } = signals(analysis, description);
  if (analysis?.source === 'youtube_url') return boundary('research_required', [chooseModule(text)],
    ['缺少本地视频文件与逐帧证据，参考风格尚不能对照验收'],
    'Gemini 仅通过公开视频链接分析；需要补充有使用权的 MP4，再核验镜头与制作样片');
  const unsupported = labels.filter(label => ['ai_video','avatar','cg_3d','stop_motion'].includes(label));
  const footage = labels.some(label => ['live_action','film_footage','screen_capture'].includes(label));
  const primary = chooseModule(text);
  const needsHandOverlay = labels.includes('code_render') && /手|笔|绘|写|lineart/i.test(text);
  const pipeline = needsHandOverlay && primary !== 'whiteboard_handwrite' ? ['slideshow','whiteboard_handwrite'] : [primary];
  if (unsupported.length) return boundary('research_required', pipeline, unsupported.map(x => `尚未接入 ${x} 的可验证执行器`),
    '需要在隔离环境评估免费开源执行器并通过真实样片验收；不会自动安装或产生付费费用');
  if (footage && !options.sourceRightsConfirmed) return boundary('blocked', [], ['参考片包含实拍或影视素材，但没有素材使用权确认'],
    '可上传自有/已授权素材后使用授权素材混剪，或改为原创程序化动画；不会静默降级');
  if (footage && options.sourceRightsConfirmed) pipeline.splice(0, pipeline.length, 'media_montage', ...(primary !== 'slideshow' ? [primary] : []));
  const shots = analysis?.rea?.shots || [];
  const visual = String(analysis?.findings?.visualStyle || '');
  const genericVisual = visual.replace(/代码\/模板渲染|模板\/MG 动画|[、，,。\s]/g, '').length === 0;
  const unconfirmedLayout = /具体构图请查看拆解报告|人物、动作需结合报告关键帧人工确认/.test(
    [analysis?.findings?.composition, analysis?.findings?.peopleAndActions].join(' '));
  if (shots.length > 1 && (genericVisual || unconfirmedLayout)) return boundary('research_required', pipeline,
    ['拆解报告尚未确认具体布局、图形、人物动作与镜头规则，现有模块不能据此复刻参考风格'],
    '可以用参考镜头启动独立的生成式视频试验；生成样片后仍须与原片逐项对照，不能把通用图文样片标为复刻成功');
  if (uncertainty) return boundary('research_required', pipeline,
    ['参考片的具体布局、图形与动作尚未通过对照样片验收，需组合或新增程序化渲染规则'],
    `${uncertainty}；现有通用图文样片只能作为技术试验，不能直接标记为该参考风格`);
  const status = pipeline.length > 1 ? 'composite' : 'direct';
  return boundary(status, pipeline, [], status === 'composite' ? '需要按场景组合多个已验证模块' : '现有已验证模块可直接执行');
}
function trialFromYoutube(analysis) {
  if (analysis?.source !== 'youtube_url') return null;
  const findings = analysis.findings || {};
  const visual = [findings.visualStyle, findings.peopleAndActions, findings.motionAndTransitions].join(' ');
  if (!/白板|whiteboard/i.test(visual) || !/手写|手绘|持笔|画笔|hand.?draw|hand.?writ|marker/i.test(visual)) return null;
  if (/写实人物|真人出镜|口型同步|唱歌|跳舞|三维|3d|photoreal|lip.?sync|ai.generated video/i.test(visual)) return null;
  return { ...boundary('direct', ['whiteboard_handwrite'], [],
    '可按白底、持笔书写、强调色和旁白节奏试制；链接分析未取得原片文件，布局与复杂图形尚未逐帧核对'),
    referenceValidation: 'trial', source: 'youtube_url', suggestedRatio: '16:9', suggestedAccent: '#1D4FB8' };
}

function boundary(status, pipeline, missing, note) {
  return { schemaVersion: 1, status, executable: ['direct','composite'].includes(status), pipeline,
    stages: pipeline.map((module, index) => ({ order: index + 1, module, label: LABELS[module], capabilities: CAPABILITIES[module] })),
    missingCapabilities: missing, note,
    extensionRequest: status === 'research_required' ? { state: 'awaiting_review', freeFirst: true, approvalRequired: true,
      isolationRequired: true, acceptance: ['许可证核查','依赖与算力核查','真实样片','失败时不启用'] } : null };
}

function validate(plan) {
  if (!plan || !['direct','composite'].includes(plan.status) || plan.executable !== true) throw Object.assign(new Error('当前方案还不能执行：请先处理制作能力缺口'), { status: 422 });
  if (!Array.isArray(plan.pipeline) || !plan.pipeline.length || plan.pipeline.some(x => !MODULES.has(x))) throw Object.assign(new Error('制作方案包含未验收的执行模块'), { status: 422 });
  return plan;
}

function fromPipeline(pipeline) {
  const clean = [...new Set(Array.isArray(pipeline) ? pipeline : [])].filter(x => MODULES.has(x));
  if (!clean.length) throw Object.assign(new Error('制作链路为空'), { status: 422 });
  return boundary(clean.length > 1 ? 'composite' : 'direct', clean, [], clean.length > 1 ? '复用已验证的组合制作链路' : '复用已验证的制作模块');
}

module.exports = { CAPABILITIES, LABELS, assess, trialFromYoutube, validate, fromPipeline, MODULES };
