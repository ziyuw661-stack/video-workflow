'use strict';
const assert = require('node:assert/strict');
const { assess, validate } = require('./production-capabilities');

const direct = assess({ rea:{ shots:[{label:'code_render'}] }, findings:{ visualStyle:'白板手写，持笔书写' } });
assert.equal(direct.status, 'direct');
assert.deepEqual(direct.pipeline, ['whiteboard_handwrite']);
validate(direct);

const composite = assess({ rea:{ shots:[{label:'code_render'}] }, findings:{ visualStyle:'信息卡片结合线稿笔触' } });
assert.equal(composite.status, 'composite');
assert.deepEqual(composite.pipeline, ['slideshow','whiteboard_handwrite']);
validate(composite);

const gap = assess({ rea:{ shots:[{label:'ai_video'}] }, findings:{ visualStyle:'写实 AI 人物连续镜头' } });
assert.equal(gap.status, 'research_required');
assert.equal(gap.executable, false);
assert.throws(() => validate(gap), /不能执行/);

const uncertainStatic = assess({ rea:{ shots:[
  { label:'ai_video', confidence:0.366, evidence:['97% 的相邻帧完全重复，只有局部元素在动（典型的模板/MG 动画）'] },
  ...Array.from({ length:10 }, () => ({ label:'code_render', confidence:0.8 }))
] }, findings:{ visualStyle:'代码/模板渲染，静态图文卡片与字幕' } });
assert.equal(uncertainStatic.status, 'research_required');
assert.match(uncertainStatic.note, /低置信度.*程序化样片/);
assert.match(uncertainStatic.note, /不代表已支持 AI 动态视频/);
assert.match(uncertainStatic.missingCapabilities[0], /布局.*动作/);
assert.throws(() => validate(uncertainStatic), /不能执行/);

const linkOnly = assess({ source:'youtube_url', findings:{ visualStyle:'白板手绘' } });
assert.equal(linkOnly.status, 'research_required');
assert.equal(linkOnly.executable, false);
assert.match(linkOnly.missingCapabilities[0], /本地视频文件/);
assert.throws(() => validate(linkOnly), /不能执行/);

const blocked = assess({ rea:{ shots:[{label:'film_footage'}] }, findings:{ visualStyle:'影视素材混剪' } });
assert.equal(blocked.status, 'blocked');
assert.match(blocked.missingCapabilities[0], /使用权/);

const multiShotNonHandwritten = assess({ rea:{ shots:Array.from({length:13}, () => ({label:'code_render'})) },
  findings:{ visualStyle:Array(13).fill('代码/模板渲染').join('、'),
    composition:'已保留逐镜关键帧，具体构图请查看拆解报告', peopleAndActions:'需人工确认' } });
assert.equal(multiShotNonHandwritten.status, 'research_required');
assert.equal(multiShotNonHandwritten.executable, false);
assert.match(multiShotNonHandwritten.missingCapabilities[0], /布局.*人物动作/);
console.log('production-capabilities: direct, composite, research and blocked passed');
