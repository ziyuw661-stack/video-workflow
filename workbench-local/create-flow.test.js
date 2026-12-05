'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('selecting an existing topic keeps the selection and fills the prompt', () => {
  let focused = false;
  const context = vm.createContext({
    actions: {}, renderers: {},
    document: { addEventListener() {} }, setInterval() {},
    data: { settings: { orinStyles: { styles: [] } }, materials: [{ id: 42, title: '最稳定盈利的期权交易策略（分步指南）' }] },
    styleStudioState: { defaults: { slideshow: { module: 'slideshow', ratio: '9:16' } }, styles: [] },
    scopedAccounts: () => [],
    h: value => String(value ?? ''),
    button: label => `<button>${label}</button>`,
    $: id => id === 'flow-input' ? { focus() { focused = true; } } : null,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'create-flow.js'), 'utf8'), context);
  context.flowRender = () => {};
  vm.runInContext("flow.source = 'material'; actions.flowMaterial('42')", context);
  const markup = vm.runInContext('flowIdea()', context);
  assert.match(markup, /<option value="42" selected>/);
  assert.match(markup, /<textarea[^>]*>最稳定盈利的期权交易策略（分步指南）<\/textarea>/);
  assert.equal(vm.runInContext('flow.text', context), '最稳定盈利的期权交易策略（分步指南）');
  assert.equal(focused, true);
});

test('adopting an AI result replaces the editable prompt and preserves the original', () => {
  const context = vm.createContext({
    actions: {}, renderers: {}, document: { addEventListener() {} }, setInterval() {},
    data: { settings: { orinStyles: { styles: [] } }, materials: [] },
    styleStudioState: { defaults: { slideshow: { module: 'slideshow', ratio: '9:16' } }, styles: [] },
    scopedAccounts: () => [], h: value => String(value ?? ''), button: label => `<button>${label}</button>`,
    $: () => null,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'create-flow.js'), 'utf8'), context);
  context.flowRender = () => {};
  vm.runInContext("flow.original='原始需求'; flow.text='原始需求'; flow.optimized={theme:'核心观点',audience:'初学者',structure:'三段结构',visual:'白板',voiceAndPace:'英语男声',execution:'使用当前白板引擎'}; actions.flowAdopt()", context);
  assert.match(vm.runInContext('flow.text', context), /核心观点/);
  assert.equal(vm.runInContext('flow.original', context), '原始需求');
});

test('optimized result exposes a direct next step instead of only skip', () => {
  const context = vm.createContext({
    actions: {}, renderers: {}, document: { addEventListener() {} }, setInterval() {},
    data: { settings: { orinStyles: { styles: [] } }, materials: [] },
    styleStudioState: { defaults: { slideshow: { module: 'slideshow', ratio: '9:16' } }, styles: [] },
    scopedAccounts: () => [], h: value => String(value ?? ''), button: (label, action) => `<button data-action="${action}">${label}</button>`,
    $: () => null,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'create-flow.js'), 'utf8'), context);
  context.flowRender = () => {};
  vm.runInContext("flow.optimized={theme:'核心观点'}; flow.useOptimized=false", context);
  const markup = vm.runInContext('flowIdea()', context);
  assert.match(markup, /采用优化结果，继续制作/);
  assert.match(markup, /跳过优化/);
  vm.runInContext("actions.flowAdoptNext()", context);
  assert.equal(vm.runInContext('flow.step', context), 2);
});

function reviewContext() {
  const context = vm.createContext({
    actions: {}, renderers: {}, document: { addEventListener() {} }, setInterval() {},
    data: { settings: { orinStyles: { styles: [] } }, materials: [] },
    styleStudioState: { defaults: { slideshow: { module: 'slideshow', ratio: '9:16', prompt:'plain' } }, styles: [] },
    scopedAccounts: () => [{id:1,name:'Test',platform:'YouTube'}],
    h: value => String(value ?? ''), button: label => `<button>${label}</button>`,
    $: () => null, dateValue: value => value,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'create-flow.js'), 'utf8'), context);
  context.flowRender = () => {};
  return context;
}

test('manual aspect ratio and duration survive confirmation', async () => {
  const context = reviewContext();
  vm.runInContext("flow.styleId='preset:slideshow'; flow.text='Make a 9:16 video in 30 秒'; flow.step=1; actions.flowNext()", context);
  vm.runInContext("flow.accountId='1'; actions.flowField('',{id:'flow-ratio',type:'select',value:'16:9'}); actions.flowField('',{id:'flow-duration',type:'select',value:'120'}); flow.source='manuscript'; flow.narration='Corrected text';", context);
  await vm.runInContext('actions.flowNext()', context);
  assert.equal(vm.runInContext('flow.ratio', context), '16:9');
  assert.equal(vm.runInContext('flow.duration', context), '120');
});

test('edited manuscript survives back and forward navigation', async () => {
  const context = reviewContext();
  vm.runInContext("flow.styleId='preset:slideshow'; flow.accountId='1'; flow.step=2; flow.source='manuscript'; flow.text='Original manuscript';", context);
  await vm.runInContext('actions.flowNext()', context);
  vm.runInContext("flow.narration='Fact-checked manuscript'; flow.narrationEdited=true; actions.flowBack()", context);
  await vm.runInContext('actions.flowNext()', context);
  assert.equal(vm.runInContext('flow.narration', context), 'Fact-checked manuscript');
});

test('a new single video clears the prior series result', async () => {
  const context = reviewContext();
  context.videoRequest = async kind => ({id:kind === 'schedules' ? 'series-id' : 'job-id'});
  vm.runInContext("flow.styleId='preset:slideshow'; flow.accountId='1'; flow.cadence='weekly'; flow.runAt='2026-12-05T15:00'", context);
  await vm.runInContext('actions.flowSubmit()', context);
  assert.equal(vm.runInContext('flow.scheduleId', context), 'series-id');
  vm.runInContext("flow.cadence='once'; flow.title='New'; flow.narration='New narration here'; flow.text='New topic'", context);
  await vm.runInContext('actions.flowSubmit()', context);
  assert.equal(vm.runInContext('flow.scheduleId', context), '');
  assert.equal(vm.runInContext('flow.jobId', context), 'job-id');
});
