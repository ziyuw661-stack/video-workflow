'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createYoutubeConnections, connectionCallback, uploadYoutube } = require('./youtube');

test('local desktop OAuth uses loopback callback and remains unavailable on public origins', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-youtube-desktop-'));
  const previousDesktop = process.env.WORKBENCH_YOUTUBE_DESKTOP_CLIENT;
  const previousWeb = process.env.WORKBENCH_YOUTUBE_WEB_CLIENT;
  t.after(async () => {
    if (previousDesktop === undefined) delete process.env.WORKBENCH_YOUTUBE_DESKTOP_CLIENT;
    else process.env.WORKBENCH_YOUTUBE_DESKTOP_CLIENT = previousDesktop;
    if (previousWeb === undefined) delete process.env.WORKBENCH_YOUTUBE_WEB_CLIENT;
    else process.env.WORKBENCH_YOUTUBE_WEB_CLIENT = previousWeb;
    await fs.rm(root, { recursive: true, force: true });
  });
  const desktop = path.join(root, 'desktop.json');
  process.env.WORKBENCH_YOUTUBE_DESKTOP_CLIENT = desktop;
  process.env.WORKBENCH_YOUTUBE_WEB_CLIENT = path.join(root, 'absent-web.json');
  await fs.writeFile(desktop, JSON.stringify({ installed: { client_id: 'fixture-desktop', client_secret: 'fixture-only' } }));
  const local = createYoutubeConnections('http://127.0.0.1:3015');
  assert.equal((await local.status(root, 1)).browserAvailable, true);
  const started = await local.start({ memberId: 'local', account: { id: 1 }, dir: root });
  const url = new URL(started.url);
  assert.equal(url.searchParams.get('client_id'), 'fixture-desktop');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:3015' + connectionCallback);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal((await createYoutubeConnections('https://example.test').status(root, 1)).browserAvailable, false);
});

test('browser OAuth binds by member and account, checks channel identity, and refreshes for a private-only upload', async t => {
  const privateRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-youtube-connections-'));
  const previous = process.env.WORKBENCH_YOUTUBE_WEB_CLIENT;
  t.after(async () => {
    if (previous === undefined) delete process.env.WORKBENCH_YOUTUBE_WEB_CLIENT;
    else process.env.WORKBENCH_YOUTUBE_WEB_CLIENT = previous;
    await fs.rm(privateRoot, { recursive: true, force: true });
  });
  const origin = 'https://orin.example.test';
  const redirect = origin + connectionCallback;
  const client = path.join(privateRoot, 'web.json');
  const memberA = path.join(privateRoot, 'member-a');
  const memberB = path.join(privateRoot, 'member-b');
  const channels = ['UC' + 'a'.repeat(22), 'UC' + 'b'.repeat(22)];
  const youtube = createYoutubeConnections(origin);
  process.env.WORKBENCH_YOUTUBE_WEB_CLIENT = client;
  const first = { memberId:'a', dir:memberA, account:{ id:1 } };
  assert.equal((await youtube.status(memberA, 1)).browserAvailable, false);
  await fs.writeFile(client, JSON.stringify({web:{ client_id:'fixture-browser',client_secret:'fixture-only',redirect_uris:[redirect] }}));
  assert.equal((await createYoutubeConnections('https://changed.example.test').status(memberA, 1)).browserAvailable, false);
  const scopes = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
  t.mock.method(globalThis,'fetch',async (url, options) => {
    const address = String(url);
    if (address.endsWith('/token')) {
      const data = options.body;
      assert.equal(data.get('client_id'), 'fixture-browser');
      const selector = Number(data.get('code') || data.get('refresh_token')?.slice(-1));
      if (data.has('code')) {
        assert.equal(data.get('redirect_uri'), redirect);
        assert.ok(data.get('code_verifier'));
      } else {
        assert.equal(data.get('grant_type'), 'refresh_token');
        assert.equal(data.get('refresh_token'), 'r1');
      }
      return Response.json({access_token:'a' + selector,refresh_token:'r' + selector,scope:scopes});
    }
    if (address.includes('/channels?')) {
      const index = Number(options.headers.Authorization.slice(-1));
      return Response.json({items:[{ id:channels[index],snippet:{title:'Channel ' + index},
        statistics: { subscriberCount: '125', hiddenSubscriberCount: index === 1 } }]});
    }
    if (address.includes('uploadType=resumable')) {
      const metadata = JSON.parse(options.body);
      assert.equal(metadata.status.privacyStatus,'private');
      assert.equal(metadata.status.publishAt,undefined);
      return new Response(null,{headers:{location:'https://www.googleapis.com/upload-fixture'}});
    }
    for await (const chunk of options.body) assert.ok(chunk.length);
    return Response.json({id:'jDa0PE8k-5o',status:{privacyStatus:'private',uploadStatus:'processed'}});
  });
  async function start(input) {
    const url = new URL((await youtube.start(input)).url);
    assert.equal(url.searchParams.get('redirect_uri'),redirect);
    assert.equal(url.searchParams.get('code_challenge_method'),'S256');
    return url.searchParams.get('state');
  }
  const accept = (input, state, number) => youtube.finish({ ...input,
    params:new URLSearchParams({state,code:String(number)}),getAccount:async () => input.account });
  async function saveBound(input, draft, expectedChannel) {
    assert.equal(draft.result, 'confirm');
    assert.equal(draft.accountId, input.account.id);
    return youtube.confirm({ ...input, key: draft.confirmation, action: 'save', save: async (profile, id, bind) => {
      assert.equal(id, input.account.id);
      assert.equal(profile.id, expectedChannel);
      await bind(input.account);
      return id;
    } });
  }

  const firstConnection = { ...first, expectedChannel: channels[0] };
  await assert.rejects(accept(first, await start(firstConnection), 1), /频道与当前 ORIN 账号不匹配/);
  const firstState = await start(firstConnection);
  await assert.rejects(accept({ ...first, memberId: 'b', dir: memberB }, firstState, 0), /失效/);
  const firstDraft = await accept(first, firstState, 0);
  await assert.rejects(accept(first, firstState, 0), /失效/);
  assert.equal((await youtube.status(memberA, 1)).connected, false);
  assert.deepEqual(await saveBound(first, firstDraft, channels[0]), { id: 1 });
  assert.equal((await youtube.status(memberA, 1)).channelId, channels[0]);
  assert.equal((await youtube.status(memberB, 1)).connected, false);

  const second = { ...first, account: { id: 2 } };
  const duplicate = await accept(second, await start(second), 0);
  await assert.rejects(saveBound(second, duplicate, channels[0]), /另一条账号/);
  assert.equal((await youtube.status(memberA, 2)).connected, false);
  const secondDraft = await accept(second, await start(second), 1);
  assert.deepEqual(await saveBound(second, secondDraft, channels[1]), { id: 2 });
  assert.equal((await youtube.status(memberA, 2)).channelId, channels[1]);
  const file = path.join(privateRoot,'sample.mp4');
  await fs.writeFile(file,'fixture media');
  const receipt = await uploadYoutube({privateDir:memberA,accountId:2,file,row:{title:'Private upload fixture'},privacy:'private'});
  assert.equal(receipt.channelId,channels[1]);
  assert.equal(receipt.state,'private');

  const newMember = { memberId: 'b', dir: memberB };
  const newState = await start(newMember);
  const draft = await accept(newMember, newState, 0);
  assert.equal(draft.result, 'confirm');
  assert.equal((await youtube.status(memberB, 1)).connected, false);
  const selection = { ...newMember, key: draft.confirmation };
  await assert.rejects(youtube.confirm({ ...selection, memberId: 'a', action: 'preview' }), /失效/);
  assert.equal((await youtube.confirm({ ...selection, action: 'preview' })).followers, 125);
  await assert.rejects(youtube.confirm({ ...selection, action: 'save', save: async (profile, id, bind) => {
    assert.equal(id, undefined);
    await bind({ id: 1 });
    throw new Error('fixture persistence failed');
  } }), /fixture persistence failed/);
  assert.equal((await youtube.status(memberB, 1)).connected, false);
  assert.equal((await youtube.confirm({ ...selection, action: 'save', save: async (profile, id, bind) => {
    await bind({ id: 1 });
    return 1;
  } })).id, 1);
  await assert.rejects(youtube.confirm({ ...selection, action: 'preview' }), /失效/);
  assert.equal((await youtube.status(memberB, 1)).channelId, channels[0]);
});
