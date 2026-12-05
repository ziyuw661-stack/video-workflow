'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createStyleStudio } = require('./style-studio');
const ai = require('./ai-gateway');

test('personal reference can be renamed and deleted, while a saved style keeps its source', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-reference-test-'));
  const outputRoot = path.join(temp, 'output');
  const assetsRoot = path.join(outputRoot, 'style-assets');
  const id = randomUUID(), analysisId = randomUUID();
  const file = path.join(assetsRoot, id + '.mp4');
  await fs.mkdir(path.join(assetsRoot, id), { recursive: true });
  await fs.writeFile(file, 'test video bytes');
  await fs.writeFile(path.join(assetsRoot, id, 'frame-01.jpg'), 'frame');
  const bucket = { assets: [{ id, kind: 'video', ext: '.mp4', bytes: 16, createdAt: '2026-12-04T00:00:00Z' }],
    analyses: [{ id: analysisId, assetId: id, result: {} }], styles: [], previews: [], defaultId: '' };
  const data = { settings: { orinStyles: bucket } };
  const studio = createStyleStudio({ root: path.join(temp, 'app'), outputRoot,
    readData: async () => ({ data }), transact: async change => ({ result: change(data) }),
    reply: (res, code, body) => { res.code = code; res.body = body; },
    requestJson: async req => req.body, origin: 'http://127.0.0.1:3015' });
  const call = async body => {
    const res = {};
    await studio.handle({ method: 'POST', url: '/api/style/asset-mutate', headers: { origin: 'http://127.0.0.1:3015', 'content-type': 'application/json' }, body }, res);
    return res;
  };
  try {
    assert.equal((await call({ action: 'rename', assetId: id, name: 'My reference' })).code, 200);
    assert.equal(bucket.assets[0].name, 'My reference');
    bucket.styles.push({ id: randomUUID(), analysisId, config: { module: 'slideshow' } });
    await assert.rejects(call({ action: 'delete', assetId: id }), /仍被已保存风格使用/);
    assert.equal((await fs.stat(file)).isFile(), true);
    bucket.styles = [];
    assert.equal((await call({ action: 'delete', assetId: id })).code, 200);
    assert.equal(bucket.assets.length, 0);
    assert.equal(bucket.analyses.length, 0);
    await assert.rejects(fs.stat(file), { code: 'ENOENT' });
    await assert.rejects(fs.stat(path.join(assetsRoot, id)), { code: 'ENOENT' });
  } finally {
    if (!path.resolve(temp).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Unexpected test cleanup target');
    await fs.rm(temp, { recursive: true, force: true });
  }
});

test('stored low-confidence AI label is re-evaluated before the studio displays a capability gap', async () => {
  const data = { settings: { orinStyles: { assets: [], analyses: [{ id: randomUUID(), assetId: randomUUID(),
    result: { findings: { visualStyle: '代码/模板渲染' }, rea: { shots: [
      { label: 'ai_video', confidence: 0.366, evidence: ['相邻帧完全重复，只有局部元素在动（典型的模板/MG 动画）'] },
      ...Array.from({ length: 10 }, () => ({ label: 'code_render', confidence: 0.8 }))
    ] }, capabilityAssessment: { status: 'research_required', missingCapabilities: ['尚未接入 ai_video 的可验证执行器'] } }
  }], styles: [], previews: [], defaultId: '' } } };
  const studio = createStyleStudio({ root: path.join(os.tmpdir(), 'orin-test-root'), outputRoot: os.tmpdir(),
    readData: async () => ({ data }), transact: async change => ({ result: change(data) }),
    reply: (res, code, body) => { res.code = code; res.body = body; }, requestJson: async () => ({}),
    origin: 'http://127.0.0.1:3015' });
  const res = {};
  await studio.handle({ method: 'GET', url: '/api/style/status', headers: {} }, res);
  const assessment = JSON.parse(res.body).analyses[0].result.capabilityAssessment;
  assert.equal(assessment.status, 'research_required');
  assert.doesNotMatch(assessment.missingCapabilities.join(' '), /ai_video/);
  assert.match(assessment.missingCapabilities.join(' '), /布局.*动作/);
});

test('a saved video link can be replaced by an actual MP4 without losing its reference identity', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-link-attach-test-'));
  const id = randomUUID();
  const sourceUrl = 'https://www.youtube.com/watch?v=MiybniIIvx0';
  const bucket = { assets: [{ id, kind: 'link', ext: '', bytes: 0, name: 'My reference', sourceUrl,
    importError: '视频平台要求人机验证', createdAt: '2026-12-04T00:00:00Z' }], analyses: [], styles: [], previews: [], defaultId: '' };
  const data = { settings: { orinStyles: bucket } };
  const studio = createStyleStudio({ root: __dirname, outputRoot: temp,
    readData: async () => ({ data }), transact: async change => ({ result: change(data) }),
    reply: (res, code, body) => { res.code = code; res.body = body; }, requestJson: async req => req.body,
    origin: 'http://127.0.0.1:3015' });
  try {
    const bytes = await fs.readFile(path.join(__dirname, 'style-demos', 'slideshow.mp4'));
    const req = { method: 'POST', url: '/api/style/upload', headers: { origin: 'http://127.0.0.1:3015',
      'content-type': 'video/mp4', 'x-replace-asset-id': id, 'x-asset-name': encodeURIComponent('Reference.mp4') },
      async *[Symbol.asyncIterator]() { yield bytes; } };
    const res = {};
    await studio.handle(req, res);
    assert.equal(res.code, 201);
    assert.equal(bucket.assets.length, 1);
    assert.equal(bucket.assets[0].id, id);
    assert.equal(bucket.assets[0].kind, 'video');
    assert.equal(bucket.assets[0].sourceUrl, sourceUrl);
    assert.equal(bucket.assets[0].importError, undefined);
    assert.equal((await fs.stat(path.join(temp, 'style-assets', id + '.mp4'))).size, bytes.length);
  } finally {
    if (!path.resolve(temp).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Unexpected test cleanup target');
    await fs.rm(temp, { recursive: true, force: true });
  }
});

test('a simulated YouTube response produces a bounded analysis without claiming a verified style or MP4', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-youtube-analysis-test-'));
  const id = randomUUID(), url = 'https://www.youtube.com/watch?v=MiybniIIvx0';
  const data = { settings: { orinStyles: { assets: [{ id, kind: 'link', sourceUrl: url, ext: '', bytes: 0 }],
    analyses: [], styles: [], previews: [], defaultId: '' } } };
  const oldGenerate = ai.generate;
  let received;
  ai.generate = async input => { received = input; return { provider: 'gemini', model: 'mock-only', value: {
    summary: '财经图解', structure: '左右分栏', visualStyle: '固定画面局部动画', composition: '左图右人',
    typography: '粗体标题', colors: ['#FFFFFF'], peopleAndActions: '火柴人手势',
    motionAndTransitions: '字幕变化', pacing: '节奏平稳', speechAndSubtitles: '旁白与字幕',
    musicAndEffects: '待确认', transcript: '', prompt: '左右分栏财经图解', productionPlan: '组合程序化模块',
    uncertainty: ['未逐帧核对'], timeline: [{ start: 0, end: 5, visual: '股票图', action: '火柴人手势' }]
  } }; };
  const studio = createStyleStudio({ root: __dirname, outputRoot: temp,
    readData: async () => ({ data }), transact: async change => ({ result: change(data) }),
    reply: (res, code, body) => { res.code = code; res.body = body; }, requestJson: async req => req.body,
    origin: 'http://127.0.0.1:3015' });
  try {
    const res = {};
    await studio.handle({ method: 'POST', url: '/api/style/analyze',
      headers: { origin: 'http://127.0.0.1:3015', 'content-type': 'application/json' },
      body: { assetId: id, description: '分析画面' } }, res);
    const result = JSON.parse(res.body);
    assert.equal(res.code, 200);
    assert.equal(received.videoUrl, url);
    assert.equal(received.model, 'gemini');
    assert.equal(result.source, 'youtube_url');
    assert.equal(result.shots.length, 1);
    assert.equal(result.sampleFrames.length, 0);
    assert.equal(result.capabilityAssessment.executable, false);
    assert.match(result.capabilityAssessment.missingCapabilities.join(' '), /本地视频文件/);
    assert.equal(data.settings.orinStyles.analyses.length, 1);
    const planRes = {};
    await studio.handle({ method: 'POST', url: '/api/style/plan',
      headers: { origin: 'http://127.0.0.1:3015', 'content-type': 'application/json' },
      body: { analysisId: data.settings.orinStyles.analyses[0].id, message: '复刻这个风格' } }, planRes);
    assert.equal(JSON.parse(planRes.body).config, null);
    await assert.rejects(studio.handle({ method: 'POST', url: '/api/style/preview',
      headers: { origin: 'http://127.0.0.1:3015', 'content-type': 'application/json' },
      body: { analysisId: data.settings.orinStyles.analyses[0].id, topic: '新选题',
        config: { ...studio.defaults.slideshow, pipeline: ['slideshow'] },
        productionPlan: { status: 'direct', executable: true, pipeline: ['slideshow'] } } }, {}), /补充 MP4/);
    const config = studio.cleanConfig({ ...studio.defaults.slideshow, pipeline: ['slideshow'] });
    const previewId = randomUUID();
    data.settings.orinStyles.previews.push({ id: previewId, status: 'done', config,
      productionPlan: { status: 'direct', executable: true, pipeline: ['slideshow'] } });
    await assert.rejects(studio.handle({ method: 'POST', url: '/api/style/save',
      headers: { origin: 'http://127.0.0.1:3015', 'content-type': 'application/json' },
      body: { analysisId: data.settings.orinStyles.analyses[0].id, previewId, config, name: '未核对的风格' } }, {}), /尚未完成可执行/);
    const otherData = { settings: { orinStyles: { assets: [], analyses: [], styles: [], previews: [], defaultId: '' } } };
    const otherStudio = createStyleStudio({ root: __dirname, outputRoot: temp,
      readData: async () => ({ data: otherData }), transact: async change => ({ result: change(otherData) }),
      reply: () => {}, requestJson: async req => req.body, origin: 'http://127.0.0.1:3015' });
    await assert.rejects(otherStudio.handle({ method: 'POST', url: '/api/style/analyze',
      headers: { origin: 'http://127.0.0.1:3015', 'content-type': 'application/json' },
      body: { assetId: id, description: '分析其他用户链接' } }, {}), /找不到个人参考素材/);
    assert.equal((await fs.stat(path.join(temp, 'style-assets', id, 'analysis.json'))).isFile(), true);
  } finally {
    ai.generate = oldGenerate;
    if (!path.resolve(temp).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Unexpected test cleanup target');
    await fs.rm(temp, { recursive: true, force: true });
  }
});
