'use strict';

/**
 * 发布文案兜底：保证每条成片的 publish.json 都带完整的
 * title / description / tags / sources，不因生成路径（现成 spec 或 AI 草稿）不同而遗漏。
 * 服务端生成流程、发布包盘点脚本共用本模块。
 */

const clean = value => String(value == null ? '' : value).trim();
const TITLE_MAX = 100;
const DESC_MAX = 4800;
const TAG_MAX = 45;
const TAG_COUNT = 8;

const STOP_WORDS = new Set([
  'about', 'after', 'again', 'because', 'before', 'being', 'between', 'could', 'every',
  'from', 'have', 'into', 'just', 'like', 'made', 'make', 'more', 'most', 'much',
  'other', 'over', 'really', 'should', 'simple', 'some', 'than', 'that', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under',
  'very', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your', 'you',
  'and', 'for', 'the', 'but', 'not', 'are', 'was', 'were', 'has', 'had', 'can',
  'will', 'how', 'why', 'does', 'did', 'get', 'got', 'let', 'its', 'one', 'two',
  'three', 'using', 'used', 'use', 'explained', 'explainer', 'guide', 'basics'
]);

function scenesOf(scriptSpec) {
  const scenes = Array.isArray(scriptSpec && scriptSpec.scenes) ? scriptSpec.scenes : [];
  return scenes.map(scene => ({
    heading: clean(scene.heading || scene.title),
    text: clean(scene.narration || scene.body || '')
  })).filter(scene => scene.heading || scene.text);
}

function firstSentence(text) {
  const value = clean(text);
  const match = value.match(/^.*?[.!?](?=\s|$)/);
  return clean(match ? match[0] : value).slice(0, 220);
}

function isFinance(direction, title) {
  return /期权|金融|交易|投资|股票|基金|options|trading|invest|finance|stock|etf/i
    .test(clean(direction) + ' ' + clean(title));
}

function buildDescription({ title, scriptSpec, direction, narration }) {
  const heading = clean(title) || 'Untitled video';
  const scenes = scenesOf(scriptSpec);
  const parts = [heading + ' — a short narrated explainer.'];
  if (scenes.length) {
    const distinctHeadings = new Set(scenes.map(scene => scene.heading.toLowerCase()).filter(Boolean));
    const repetitive = distinctHeadings.size <= 1;
    parts.push('In this video:');
    scenes.slice(0, 8).forEach((scene, index) => {
      const detail = firstSentence(scene.text);
      const label = scene.heading && !repetitive && scene.heading.toLowerCase() !== heading.toLowerCase()
        ? scene.heading : '';
      parts.push((index + 1) + '. ' + (label ? label + ' — ' : '') + detail);
    });
  } else if (clean(narration)) {
    parts.push(clean(narration).slice(0, 900));
  }
  if (isFinance(direction, heading)) {
    parts.push('Educational only, not investment advice. Options and other derivatives involve risk; ' +
      'examples are hypothetical and figures exclude fees, taxes and interest unless stated.');
  }
  return parts.join('\n\n').slice(0, DESC_MAX);
}

function keywords(text) {
  return clean(text).toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/)
    .filter(word => word.length > 3 && !STOP_WORDS.has(word));
}

function buildTags({ title, scriptSpec, direction }) {
  const tags = [];
  const scenes = scenesOf(scriptSpec);
  const context = clean(direction) + ' ' + clean(title) + ' ' + scenes.map(scene => scene.heading).join(' ');
  if (isFinance(direction, title)) {
    tags.push('options trading', 'options education', 'options basics', 'investing basics', 'financial education');
  } else {
    tags.push('explainer video', 'short video');
  }
  if (/call|put/i.test(context)) tags.push('call options', 'put options');
  if (/risk|max loss/i.test(context)) tags.push('risk management');
  if (/implied volatility|iv crush/i.test(context)) tags.push('implied volatility');
  tags.push(...keywords(title));
  for (const scene of scenes) tags.push(scene.heading.toLowerCase(), ...keywords(scene.heading));
  const seen = new Set();
  return tags.map(tag => clean(tag).replace(/^#+/, '')).filter(Boolean)
    .filter(tag => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(tag => tag.slice(0, TAG_MAX)).slice(0, TAG_COUNT);
}

/** 补齐 manifest 的发布内容，返回 { manifest, filled }，filled 为本次补上的字段名。 */
function ensurePublishManifest(manifest, ctx) {
  const context = ctx || {};
  const out = Object.assign({}, manifest && typeof manifest === 'object' ? manifest : {});
  const filled = [];
  if (!clean(out.title)) {
    out.title = (clean(context.title) || 'Untitled video').slice(0, TITLE_MAX);
    filled.push('title');
  }
  if (!clean(out.description)) {
    out.description = buildDescription({
      title: out.title, scriptSpec: context.scriptSpec,
      direction: context.direction, narration: context.narration
    });
    filled.push('description');
  }
  if (!Array.isArray(out.tags) || !out.tags.some(tag => clean(tag))) {
    out.tags = buildTags({ title: out.title, scriptSpec: context.scriptSpec, direction: context.direction });
    filled.push('tags');
  } else {
    out.tags = out.tags.map(tag => clean(tag)).filter(Boolean)
      .slice(0, TAG_COUNT).map(tag => tag.slice(0, TAG_MAX));
  }
  if (!Array.isArray(out.sources)) out.sources = [];
  if (!out.sources.length && clean(context.sourceUrl)) {
    out.sources = [clean(context.sourceUrl)];
    filled.push('sources');
  }
  if (!clean(out.video)) out.video = 'final.mp4';
  if (!clean(out.cover)) out.cover = 'cover.png';
  if (!clean(out.status)) out.status = 'pending_human_review';
  return { manifest: out, filled };
}

module.exports = { ensurePublishManifest, buildDescription, buildTags };
