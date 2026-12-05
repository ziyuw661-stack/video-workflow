'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('English catalog covers home panels and dynamic review status without changing video titles', () => {
  const source = fs.readFileSync(__dirname + '/i18n.js', 'utf8');
  const document = { addEventListener() {} };
  const i18n = vm.runInNewContext(source + '\nORIN_I18N', { document });
  assert.equal(i18n.translate('平台连接'), 'Channel connections');
  assert.equal(i18n.translate('待审核视频'), 'Videos to review');
  assert.equal(i18n.translate('2026-12-03 · 待审核'), '2026-12-03 · To review');
  assert.equal(i18n.translate('Dec 3 · 播放 1,234'), 'Dec 3 · 1,234 views');
  assert.equal(i18n.translate('3 个已保存'), '3 saved');
  assert.equal(i18n.translate('选择制作形式'), 'Choose production format');
  assert.equal(i18n.translate('数据看板'), 'Insights');
  assert.equal(i18n.translate('任务详情'), 'Job details');
  assert.equal(i18n.translate('Understanding Options: Calls vs. Puts'), 'Understanding Options: Calls vs. Puts');
});
