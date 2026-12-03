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
  const labels = analysis?.rea?.shots?.map(x => x.label).filter(Boolean) || [];
  return { text: [description, findings.visualStyle, findings.peopleAndActions, findings.motionAndTransitions,
    findings.productionPlan, analysis?.rea?.summary?.verdict].filter(Boolean).join(' '), labels: [...new Set(labels)] };
}

function chooseModule(text) {
  if (/火柴人|stickman/i.test(text)) return 'stickman_story';
  if (/宠物|猫|狗|pet|cat|dog/i.test(text) && /动画|卡通|cartoon/i.test(text)) return 'pet_cartoon';
  if (/手绘|手写|持笔|马克笔|笔画|hand.?draw|hand.?writ/i.test(text)) return 'whiteboard_handwrite';
  if (/白板/i.test(text)) return 'whiteboard_basic';
  return 'slideshow';
}

function assess(analysis, description = '', options = {}) {
  const { text, labels } = signals(analysis, description);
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
  const status = pipeline.length > 1 ? 'composite' : 'direct';
  return boundary(status, pipeline, [], status === 'composite' ? '需要按场景组合多个已验证模块' : '现有已验证模块可直接执行');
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

module.exports = { CAPABILITIES, LABELS, assess, validate, fromPipeline, MODULES };
