'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createStyleStudio } = require('./style-studio');

test('a longer non-handwritten upload is clipped and quoted without submitting a paid job', async () => {
  const previous = { key:process.env.FAL_KEY, flag:process.env.WORKBENCH_PAID_VIDEO_ENABLED,
    cap:process.env.WORKBENCH_PAID_VIDEO_MAX_USD };
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-reference-route-'));
  try {
    process.env.FAL_KEY = 'test-placeholder'; process.env.WORKBENCH_PAID_VIDEO_ENABLED = '1';
    process.env.WORKBENCH_PAID_VIDEO_MAX_USD = '1';
    const assetId = randomUUID();
    await fs.mkdir(path.join(folder, 'style-assets'));
    await fs.copyFile(path.join(__dirname, 'style-demos', 'slideshow.mp4'),
      path.join(folder, 'style-assets', assetId+'.mp4'));
    const data = { settings:{ orinStyles:{ styles:[], assets:[{id:assetId,kind:'video',ext:'.mp4'}],
      analyses:[], previews:[], defaultId:'' } }, accounts:[] };
    let sent;
    const studio = createStyleStudio({ root:__dirname, outputRoot:folder,
      readData:async () => ({data}), transact:async fn => ({result:await fn(data)}),
      reply:(_res,status,body) => { sent = {status, body:JSON.parse(body)}; },
      requestJson:async req => req.body, origin:'http://127.0.0.1:3015', referencePriceLookup:async () => 0.1 });
    const request = body => ({ method:'POST', url:'/api/style/reference-video/quote',
      headers:{origin:'http://127.0.0.1:3015','content-type':'application/json'},body });
    await studio.handle(request({assetId,prompt:'A new original science story',startSeconds:2,
      clipSeconds:3,duration:5,maxUsd:1,rightsConfirmed:true}),{});
    assert.equal(sent.status,200);
    assert.equal(sent.body.sourceType,'video');
    assert.equal(sent.body.assetId,assetId);
    assert.equal(sent.body.analysisId,'');
    assert.ok(sent.body.sourceSeconds >= 2.9 && sent.body.sourceSeconds <= 3.1);
    assert.ok(sent.body.estimatedUsd <= 0.81);
    assert.equal(data.settings.orinStyles.previews.length,0);
    await assert.rejects(studio.handle({ ...request({quoteId:sent.body.quoteId,confirmed:false}),
      url:'/api/style/reference-video/execute' },{}),/确认/);
    assert.equal(data.settings.orinStyles.previews.length,0);
  } finally {
    if (previous.key === undefined) delete process.env.FAL_KEY; else process.env.FAL_KEY = previous.key;
    if (previous.flag === undefined) delete process.env.WORKBENCH_PAID_VIDEO_ENABLED;
    else process.env.WORKBENCH_PAID_VIDEO_ENABLED = previous.flag;
    if (previous.cap === undefined) delete process.env.WORKBENCH_PAID_VIDEO_MAX_USD;
    else process.env.WORKBENCH_PAID_VIDEO_MAX_USD = previous.cap;
    await fs.rm(folder,{recursive:true,force:true});
  }
});
