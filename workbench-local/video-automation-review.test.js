'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createVideoAutomation } = require('./video-automation');

test('series uses manually chosen landscape ratio and manuscript tail survives submission', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-review-task-'));
  const previousVoices = process.env.WORKBENCH_VOICES_DIR;
  try {
    const voices = path.join(folder, 'voices');
    await fs.mkdir(voices);
    await fs.writeFile(path.join(voices, 'en_US-amy-low.onnx'), '');
    await fs.writeFile(path.join(voices, 'en_US-amy-low.onnx.json'), '{}');
    process.env.WORKBENCH_VOICES_DIR = voices;
    const data = { accounts:[{id:1,name:'Test',platform:'YouTube'}], reviewQueue:[], settings:{} };
    let response;
    const service = createVideoAutomation({ root:__dirname, privateDir:path.join(folder,'private'),
      outputRoot:path.join(folder,'output'), readData:async () => ({data}),
      transact:async change => ({result:await change(data)}),
      reply:(_res,status,body) => {response={status,body:JSON.parse(body)};},
      requestJson:async req => req.body, origin:'http://127.0.0.1:3015' });
    async function post(route,body) {
      await service.handle({url:'/api/video/'+route,method:'POST',
        headers:{origin:'http://127.0.0.1:3015','content-type':'application/json'},body},{});
      return response;
    }
    const common = {accountId:1,styleId:'preset:slideshow',voice:'en_US-amy-low',
      module:'slideshow',direction:'auto',targetSeconds:120};
    const series = await post('schedules',{...common,autoTopic:true,seriesBrief:'New ideas',
      ratio:'16:9',language:'en-US',cadence:'weekly',runAt:new Date(Date.now()+3600000).toISOString()});
    assert.equal(series.status,201);
    const task = data.settings.localVideo.schedules[0].task;
    assert.deepEqual(task.dimensions,[1920,1080]);
    assert.equal(task.styleSnapshot.ratio,'16:9');
    const manuscript = 'A'.repeat(4000)+' END_OF_MANUSCRIPT';
    const single = await post('jobs',{...common,runAt:new Date(Date.now()+10000).toISOString(),
      brief:{title:'Long manuscript',narration:manuscript,ratio:'16:9',language:'en-US'}});
    assert.equal(single.status,201);
    assert.equal(data.settings.localVideo.jobs[0].brief.narration,manuscript);
  } finally {
    if (previousVoices === undefined) delete process.env.WORKBENCH_VOICES_DIR;
    else process.env.WORKBENCH_VOICES_DIR = previousVoices;
    await fs.rm(folder,{recursive:true,force:true});
  }
});
