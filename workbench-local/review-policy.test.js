'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createVideoAutomation } = require('./video-automation');

test('automatic review setting is captured for authorized YouTube jobs and declarations are required', async t => {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-review-policy-'));
  t.after(() => fs.rm(workspace, { recursive:true, force:true }));
  const root = path.join(workspace, 'workbench');
  const privateDir = path.join(root, 'private');
  await Promise.all([
    fs.mkdir(path.join(workspace, '.video-tools', 'voices'), { recursive:true }),
    fs.mkdir(path.join(root, 'workflow-runtime', 'team-render'), { recursive:true }),
    fs.mkdir(privateDir, { recursive:true })
  ]);
  await Promise.all([
    ...['prepare_narration.py', 'narration_support.py', path.join('team-render', 'produce.py')]
      .map(file => fs.copyFile(path.join(__dirname, 'workflow-runtime', file), path.join(root, 'workflow-runtime', file))),
    fs.writeFile(path.join(workspace, '.video-tools', 'voices', 'en_US-mike-medium.onnx'), ''),
    fs.writeFile(path.join(workspace, '.video-tools', 'voices', 'en_US-mike-medium.onnx.json'), '{}'),
    fs.writeFile(path.join(privateDir, 'client_secret.json'), JSON.stringify({ installed:{ client_id:'fixture-id',client_secret:'fixture-secret' } })),
    fs.writeFile(path.join(privateDir, 'youtube-1.json'), JSON.stringify({ client_id:'fixture-id',refresh_token:'fixture-token',channelId:'UCYO_jab_esuFRV4b17AJtAw' }))
  ]);
  let data = { settings:{ videoReviewMode:'automatic' }, accounts:[{id:1,name:'Test channel',platform:'YouTube'}], reviewQueue:[] };
  const worker = createVideoAutomation({ root, privateDir,
    readData: async () => ({data}),
    transact: async change => { const next = structuredClone(data); const result = await change(next); data = next; return {result}; },
    reply: (res,code,text) => { res.code = code; res.body = text; },
    requestJson: async req => req.body, origin:'http://127.0.0.1:3015' });
  const runAt = new Date(Date.now() + 60 * 60000).toISOString();
  const publishClock = new Date(Date.now() + 3 * 60 * 60000 + 8 * 3600000).toISOString().slice(11,16);
  const base = { accountId:1, runAt, cadence:'once', module:'slideshow', direction:'auto', targetSeconds:60,
    brief:{title:'Test video',narration:'A sufficiently long narration for a real production task.',language:'en-US',ratio:'9:16'},
    publishClock, confirmPublish:true, madeForKids:false, containsSyntheticMedia:true };
  async function send(body, endpoint = 'jobs') {
    const res = {};
    await worker.handle({method:'POST',url:'/api/video/' + endpoint,headers:{'content-type':'application/json',origin:'http://127.0.0.1:3015'},body},res);
    return res;
  }
  assert.equal((await send(base)).code, 201);
  assert.equal(data.settings.localVideo.jobs[0].reviewMode, 'automatic');
  assert.equal(data.settings.localVideo.jobs[0].publish.madeForKids, false);
  assert.equal(data.settings.localVideo.jobs[0].publish.containsSyntheticMedia, true);
  assert.ok(Date.parse(data.settings.localVideo.jobs[0].publish.nativePublishAt) - Date.parse(data.settings.localVideo.jobs[0].publish.at) >= 30 * 60000);
  assert.equal((await send({...base,cadence:'daily',brief:{...base.brief,title:'Recurring video'}}, 'schedules')).code, 201);
  assert.equal(data.settings.localVideo.schedules[0].publishRule.madeForKids, false);
  assert.equal(data.settings.localVideo.schedules[0].publishRule.containsSyntheticMedia, true);
  await assert.rejects(send({...base, brief:{...base.brief,title:'Missing declaration'}, madeForKids:undefined}), /内容声明/);
  data.settings.videoReviewMode = 'human';
  assert.equal((await send({...base, brief:{...base.brief,title:'Reviewed video'}})).code, 201);
  assert.equal(data.settings.localVideo.jobs[1].reviewMode, 'human');
});
