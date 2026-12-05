'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePrompt } = require('./video-planning');

test('Chinese quarter-hour scheduling keeps the minutes', () => {
  const now = Date.parse('2026-12-04T10:00:00+08:00');
  const runAt = text => parsePrompt(`明天下午${text}自动选题并制作视频`, [], [], now).runAt;
  assert.equal(runAt('三点'), '2026-12-05T15:00');
  assert.equal(runAt('三点一刻'), '2026-12-05T15:15');
  assert.equal(runAt('三点半'), '2026-12-05T15:30');
  assert.equal(runAt('三点三刻'), '2026-12-05T15:45');
});
