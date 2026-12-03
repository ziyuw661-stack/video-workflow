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
