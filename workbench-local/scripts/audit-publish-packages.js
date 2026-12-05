#!/usr/bin/env node
'use strict';

/**
 * 发布包完整性盘点 / 补齐
 *
 *   node scripts/audit-publish-packages.js                 仅检查，存在遗漏时退出码 1
 *   node scripts/audit-publish-packages.js --fix           补齐 publish.json 与队列记录（写回前自动备份）
 *   node scripts/audit-publish-packages.js --refresh-copy  重新生成自动兜底文案（草稿场景标题重复等）
 *
 * 覆盖：团队工作区（.team-private/local-accounts/team.json 内每个成员）、本地数据（data.json）
 * 检查项：标题 / 简介 / 标签 / publish.json 是否存在，以及队列记录与成片是否对齐。
 */
const fs = require('fs');
const path = require('path');
const { ensurePublishManifest, buildDescription } = require('../video-publish-copy');

const root = path.resolve(__dirname, '..');
const FIX = process.argv.includes('--fix');
const REFRESH = process.argv.includes('--refresh-copy');
const clean = value => String(value == null ? '' : value).trim();
const readJsonSafe = file => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
};

function collectSources() {
  const list = [];
  const teamFile = path.join(root, '.team-private', 'local-accounts', 'team.json');
  if (fs.existsSync(teamFile)) {
    const team = readJsonSafe(teamFile);
    for (const [uid, workspace] of Object.entries((team && team.workspaces) || {})) {
      list.push({
        label: '团队 ' + uid.slice(0, 8),
        file: teamFile, whole: team, data: workspace,
        outRoot: path.join(root, '.team-private', 'local-accounts', 'members', uid, 'video-output')
      });
    }
  }
  const localFile = path.join(root, 'data.json');
  if (fs.existsSync(localFile)) {
    list.push({
      label: '本地 data.json', file: localFile, whole: null,
      data: readJsonSafe(localFile), outRoot: path.join(root, 'video-output')
    });
  }
  return list.filter(source => source.data);
}

const sources = collectSources();
const fixes = [];
const report = [];
let missing = 0;

for (const source of sources) {
  const rows = Array.isArray(source.data.reviewQueue) ? source.data.reviewQueue : [];
  const jobs = (source.data.settings && source.data.settings.localVideo &&
    source.data.settings.localVideo.jobs) || [];
  report.push('');
  report.push('### ' + source.label + '（' + rows.length + ' 条）');
  report.push('| ID | 标题 | 成片 | 简介 | 标签 | 结论 |');
  report.push('|---|---|---|---|---|---|');

  for (const row of rows) {
    const dir = row.output ? path.join(source.outRoot, row.output) : '';
    const dirExists = Boolean(dir) && fs.existsSync(dir);
    const pubFile = dir ? path.join(dir, 'publish.json') : '';
    const pub = pubFile && fs.existsSync(pubFile) ? readJsonSafe(pubFile) : null;
    const scriptSpec = dirExists ? readJsonSafe(path.join(dir, 'script.json')) : null;
    const job = jobs.find(item => item.output === row.output || item.id === row.localJobId);
    const ctx = {
      title: clean(row.publishTitle) || clean(row.title) || clean(pub && pub.title),
      scriptSpec,
      direction: clean(job && job.direction),
      narration: clean(job && job.brief && job.brief.narration) || clean(row.description),
      sourceUrl: clean(job && job.topic && job.topic.url)
    };

    let pubDesc = clean(pub && pub.description);
    const pubTags = Array.isArray(pub && pub.tags) ? pub.tags.filter(tag => clean(tag)) : [];
    const rowDesc = clean(row.description);
    const rowTags = Array.isArray(row.tags) ? row.tags.filter(tag => clean(tag)) : [];

    if (REFRESH && dirExists && pub && /— a short narrated explainer\./.test(pubDesc)) {
      const fresh = buildDescription({ title: clean(pub.title) || ctx.title, scriptSpec, direction: ctx.direction });
      if (fresh && fresh !== pub.description) {
        const oldDesc = pub.description;
        pub.description = fresh;
        fs.writeFileSync(pubFile, JSON.stringify(pub, null, 2));
        pubDesc = fresh;
        if (rowDesc === clean(oldDesc)) { row.description = fresh; source.changed = true; }
        fixes.push(source.label + ' #' + row.id + ' → 发布文案重新生成');
      }
    }

    const gaps = [];
    const notes = [];
    if (!row.output) notes.push('补录记录，无本机成片');
    else if (!dirExists) gaps.push('成片目录缺失');
    else if (!pub) gaps.push('publish.json 缺失');
    if (!rowDesc && !pubDesc) gaps.push('简介为空');
    if (!rowTags.length && !pubTags.length) gaps.push('标签为空');
    if (pub && !pubDesc) gaps.push('publish.json 简介为空');
    if (pub && !pubTags.length) gaps.push('publish.json 标签为空');

    if (gaps.length && FIX) {
      const { manifest, filled } = ensurePublishManifest(pub || {}, ctx);
      if (dirExists) {
        fs.writeFileSync(pubFile, JSON.stringify(manifest, null, 2));
        fixes.push(source.label + ' #' + row.id + ' → 写入 publish.json（' + (filled.join('/') || '对齐格式') + '）');
      }
      const rowFilled = [];
      if (!rowDesc && clean(manifest.description)) { row.description = manifest.description; rowFilled.push('description'); }
      if (!rowTags.length && manifest.tags.length) { row.tags = manifest.tags; rowFilled.push('tags'); }
      if (!clean(row.publishTitle) && clean(manifest.title)) { row.publishTitle = manifest.title; rowFilled.push('publishTitle'); }
      if (!dirExists && !rowTags.length) {
        row.tags = ensurePublishManifest({}, ctx).manifest.tags;
        rowFilled.push('tags(标题派生)');
      }
      if (rowFilled.length) {
        source.changed = true;
        fixes.push(source.label + ' #' + row.id + ' → 队列补齐 ' + rowFilled.join('/'));
      }
    }

    if (gaps.length) missing++;
    const verdict = gaps.length
      ? '❌ ' + gaps.join('；') + (FIX ? ' → 已补齐' : '')
      : notes.length ? '✅ 发布内容完整（' + notes.join('；') + '）' : '✅ 完整';
    report.push('| ' + [
      row.id,
      clean(row.title).replace(/\|/g, '/').slice(0, 42) || '—',
      row.output ? row.output.slice(0, 8) : '—',
      clean(row.description) ? clean(row.description).length + ' 字' : (pubDesc ? pubDesc.length + ' 字（成片）' : '空'),
      rowTags.length ? rowTags.length + ' 个' : (pubTags.length ? pubTags.length + ' 个（成片）' : '空'),
      verdict
    ].join(' | ') + ' |');
  }
}

if (FIX || REFRESH) {
  const byFile = new Map();
  for (const source of sources) if (source.changed) byFile.set(source.file, source.whole || source.data);
  for (const [file, payload] of byFile) {
    const backup = file + '.bak-publish-copy-' + new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(file, backup);
    fs.writeFileSync(file, JSON.stringify(payload, null, 2));
    fixes.push('备份 ' + path.basename(backup) + ' → 写回 ' + path.basename(file));
  }
}

const mode = FIX ? '（--fix 补齐）' : REFRESH ? '（--refresh-copy 文案重生成）' : '（仅检查）';
console.log('# 发布包完整性盘点' + mode);
console.log(report.join('\n'));
if (fixes.length) {
  console.log('\n## 本次变更明细');
  fixes.forEach(item => console.log('- ' + item));
}
console.log('\n' + (FIX
  ? '已执行补齐，请重新运行一次不带参数的检查确认全绿。'
  : REFRESH ? '已重新生成自动兜底文案，请重新运行一次不带参数的检查确认全绿。'
    : missing ? '存在遗漏：' + missing + ' 条' : '全部完整，无遗漏'));
process.exitCode = FIX || REFRESH || !missing ? 0 : 1;
