'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { makeExecutor, MODEL } = require('./reference-video-provider');
const exec = promisify(execFile);
const toolsDir = process.env.WORKBENCH_FFMPEG || (process.platform === 'win32' ? path.resolve(__dirname, '..', '.video-tools', 'bin') : '');
const tool = name => toolsDir ? path.join(toolsDir, name + (process.platform === 'win32' ? '.exe' : '')) : name;
const ffmpeg = tool('ffmpeg');
const ffprobe = tool('ffprobe');

test('non-handwritten MP4 reference: paid pilot is gated, quoted, and workspace-scoped', async () => {
  const priorKey = process.env.FAL_KEY, priorFlag = process.env.WORKBENCH_PAID_VIDEO_ENABLED,
    priorCap = process.env.WORKBENCH_PAID_VIDEO_MAX_USD;
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-reference-provider-'));
  try {
    const clip = path.join(folder, 'nonhand.mp4');
    await exec(ffmpeg, ['-y','-f','lavfi','-i','color=c=blue:s=320x180:r=12:d=3',
      '-an','-c:v','libx264','-pix_fmt','yuv420p',clip], { windowsHide:true, timeout:30000 });
    let unitPrice = 0.1, submitted = 0;
    const provider = makeExecutor({ ffprobe, priceLookup:async () => unitPrice,
      clientFactory:async () => { submitted++; throw Error('unit test must never call a paid provider'); } });
    delete process.env.FAL_KEY; delete process.env.WORKBENCH_PAID_VIDEO_ENABLED;
    assert.equal(provider.enabled(), false);
    await assert.rejects(provider.quote({ workspaceId:'alice', referenceFile:clip, prompt:'new topic',
      rightsConfirmed:true, maxUsd:1 }), /尚未由管理员启用/);
    process.env.FAL_KEY = 'fake-test-only'; process.env.WORKBENCH_PAID_VIDEO_ENABLED = '1';
    process.env.WORKBENCH_PAID_VIDEO_MAX_USD = '1';
    await assert.rejects(provider.quote({ workspaceId:'alice', referenceFile:clip, prompt:'new topic',
      rightsConfirmed:false, maxUsd:1 }), /使用权/);
    await assert.rejects(provider.quote({ workspaceId:'alice', referenceFile:clip, prompt:'new topic',
      rightsConfirmed:true, maxUsd:0.5 }), /超过本次上限/);
    const q = await provider.quote({ workspaceId:'alice', referenceFile:clip, prompt:'new topic',
      duration:5, rightsConfirmed:true, maxUsd:1 });
    assert.equal(q.model, MODEL);
    assert.ok(q.estimatedUsd >= 0.8 && q.estimatedUsd <= 1);
    const image = path.join(__dirname, 'style-demos', 'slideshow.jpg');
    const imageQuote = await provider.quote({ workspaceId:'alice', referenceFile:image, prompt:'different topic',
      duration:5, rightsConfirmed:true, maxUsd:0.5 });
    assert.equal(imageQuote.sourceType, 'image');
    assert.equal(imageQuote.sourceSeconds, 0);
    assert.equal(imageQuote.estimatedUsd, 0.5);
    assert.throws(() => provider.validateQuote({ workspaceId:'bob', quoteId:q.quoteId, confirmed:true }), /当前工作区/);
    assert.throws(() => provider.validateQuote({ workspaceId:'alice', quoteId:q.quoteId, confirmed:false }), /明确确认/);
    unitPrice = 0.2;
    await assert.rejects(provider.execute({ workspaceId:'alice', quoteId:q.quoteId, confirmed:true,
      outputFile:path.join(folder,'result.mp4') }), /价格已变化/);
    assert.equal(submitted, 0);
  } finally {
    if (priorKey === undefined) delete process.env.FAL_KEY; else process.env.FAL_KEY = priorKey;
    if (priorFlag === undefined) delete process.env.WORKBENCH_PAID_VIDEO_ENABLED;
    else process.env.WORKBENCH_PAID_VIDEO_ENABLED = priorFlag;
    if (priorCap === undefined) delete process.env.WORKBENCH_PAID_VIDEO_MAX_USD;
    else process.env.WORKBENCH_PAID_VIDEO_MAX_USD = priorCap;
    await fs.rm(folder, { recursive:true, force:true });
  }
});
