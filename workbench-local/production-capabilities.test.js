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

const blocked = assess({ rea:{ shots:[{label:'film_footage'}] }, findings:{ visualStyle:'影视素材混剪' } });
assert.equal(blocked.status, 'blocked');
assert.match(blocked.missingCapabilities[0], /使用权/);
console.log('production-capabilities: direct, composite, research and blocked passed');
