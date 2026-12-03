'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parsePrompt, nextOccurrence } = require('./video-planning');
const { checkNativePublishTime, youtubeUploadStatus, uploadYoutube } = require('./youtube');

test('instruction preview separates generation, periodic cadence and native publish clocks', () => {
  const now = Date.parse('2026-12-02T07:00:00+08:00');
  const result = parsePrompt('每 2 天上午 8 点为 QA Finance 自动选题制作英文竖屏视频，审核通过后晚上 9 点发布至 YouTube',
    [{ id: 1, name: 'QA Finance', platform: 'YouTube' }], [], now);
  assert.equal(result.runAt, '2026-12-02T08:00');
  assert.equal(result.publishClock, '21:00');
  assert.equal(result.repeatDays, 2);
  assert.equal(result.autoTopic, true);
  assert.equal(result.accountId, 1);
  assert.equal(nextOccurrence(Date.parse('2026-12-02T00:00:00Z'), 'custom', Date.parse('2026-12-02T00:01:00Z'), 2),
    '2026-12-04T00:00:00.000Z');
});

test('native API upload request is private with a future publishAt', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-youtube-fixture-'));
  t.after(() => fs.rm(dir, { recursive:true, force:true }));
  const channel = 'UCYO_jab_esuFRV4b17AJtAw';
  const date = new Date(Date.now() + 60 * 60000).toISOString();
  const file = path.join(dir,'fixture.mp4');
  await Promise.all([
    fs.writeFile(path.join(dir,'client_secret.json'),JSON.stringify({ installed:{ client_id:'fixture-id',client_secret:'fixture-secret' } })),
    fs.writeFile(path.join(dir,'youtube-1.json'),JSON.stringify({ client_id:'fixture-id',refresh_token:'fixture-token',channelId:channel })),
    fs.writeFile(file, 'fixture media')
  ]);
  t.mock.method(globalThis,'fetch',async (url, options) => {
    const endpoint = String(url);
    if (endpoint.endsWith('/token')) return Response.json({access_token:'fixture-access'});
    if (endpoint.includes('/channels?')) return Response.json({items:[{id:channel}]});
    if (endpoint.includes('uploadType=resumable')) {
      const metadata = JSON.parse(options.body);
      assert.equal(metadata.status.privacyStatus,'private');
      assert.equal(metadata.status.publishAt,date);
      return new Response(null,{headers:{location:'https://www.googleapis.com/upload-fixture'}});
    }
    assert.equal(options.method,'PUT');
    for await (const chunk of options.body) assert.ok(chunk.length);
    return Response.json({id:'jDa0PE8k-5o',status:{privacyStatus:'private',publishAt:date,uploadStatus:'uploaded'}});
  });
  const receipt = await uploadYoutube({ privateDir:dir,accountId:1,file,row:{title:'Fixture'},
    privacy:'public',nativePublishAt:date });
  assert.equal(receipt.state,'scheduled');
  assert.equal(receipt.privacy,'private');
});

test('only a matching YouTube receipt can establish native scheduling or public status', () => {
  const date = '2026-12-02T13:00:00.000Z';
  assert.throws(() => checkNativePublishTime(date, Date.parse('2026-12-02T12:45:00Z')), /25 分钟/);
  assert.doesNotThrow(() => checkNativePublishTime(date, Date.parse('2026-12-02T12:30:00Z')));
  assert.equal(youtubeUploadStatus({ privacyStatus: 'private', uploadStatus: 'uploaded' }, 'public', date), 'needs_check');
  assert.equal(youtubeUploadStatus({ privacyStatus: 'private', publishAt: date, uploadStatus: 'uploaded' }, 'public', date), 'scheduled');
  assert.equal(youtubeUploadStatus({ privacyStatus: 'private', uploadStatus: 'processed' }, 'private'), 'private');
  assert.equal(youtubeUploadStatus({ privacyStatus: 'unlisted', uploadStatus: 'processed' }, 'unlisted'), 'unlisted');
  assert.equal(youtubeUploadStatus({ privacyStatus: 'public', uploadStatus: 'uploaded' }, 'public'), 'processing');
  assert.equal(youtubeUploadStatus({ privacyStatus: 'public', uploadStatus: 'processed' }, 'public', date), 'public');
});
