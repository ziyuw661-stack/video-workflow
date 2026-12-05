'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

test('team sign-in, owner-only migration, shared materials and private media', { timeout: 30_000 }, async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'workbench-team-'));
  const app = path.join(tmp, 'workbench-local');
  const store = path.join(tmp, 'team');
  const oldData = path.join(tmp, 'legacy.json');
  const oldMedia = path.join(tmp, 'legacy-media');
  const output = randomUUID();
  const failedJob = randomUUID();
  const scheduledJob = randomUUID();
  const ownerEmail = 'owner@example.test';
  const memberEmail = 'member@example.test';
  const password = 'test password for a fixture';
  let child;
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  t.after(async () => { await stop(); await fs.rm(tmp, { recursive: true, force: true }); });
  await fs.mkdir(app);
  await fs.mkdir(path.join(app, 'scripts'));
  await fs.copyFile(path.join(__dirname, 'scripts', 'restore-personal-migration.js'),
    path.join(app, 'scripts', 'restore-personal-migration.js'));
  const sources = [...(await fs.readdir(__dirname)).filter(name => name.endsWith('.js')), 'index.html'];
  await Promise.all(sources.map(name => fs.copyFile(path.join(__dirname, name), path.join(app, name))));
  const legacy = JSON.stringify({
    accounts: [{ id: 1, name: 'Owner private account', platform: 'YouTube' }],
    revenues: [{ id: 2, account_id: 1, amount: 100, currency: 'CNY' }],
    reviewQueue: [{ id: 3, output, publishState: 'waiting', localMedia: true }],
    materials: [{ id: 4, title: 'Original private notes' }],
    settings: { localVideo: { jobs: [
      { id: failedJob, state: 'failed', title: 'Failed render', output },
      { id: scheduledJob, state: 'scheduled', title: 'Future render', runAt: '2035-01-01T00:00:00.000Z' }
    ], schedules: [{ state: 'active', nextAt: '2027-01-01' }] } }
  });
  await fs.writeFile(oldData, legacy);
  await fs.mkdir(path.join(oldMedia, output), { recursive: true });
  await fs.writeFile(path.join(oldMedia, output, 'final.mp4'), 'fixture media bytes');
  const seed = { materials: [{ id: 10, title: 'Shared seed', platform: 'YouTube', account_id: 77 }] };
  await fs.writeFile(path.join(app, 'data.example.json'), JSON.stringify(seed));
  const reservation = net.createServer().listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  async function start(options = {}) {
    let output = '';
    child = spawn(process.execPath, [path.join(app, 'server.js')], {
      env: { ...process.env, WORKBENCH_PORT: String(port), WORKBENCH_TEAM_ORIGIN: origin,
        WORKBENCH_TEAM_DIR: store, WORKBENCH_TEAM_OWNER: ownerEmail,
        WORKBENCH_TEAM_MATERIAL_SEED: '', WORKBENCH_TEAM_IMPORT_DATA: oldData, WORKBENCH_TEAM_IMPORT_MEDIA: oldMedia,
        WORKBENCH_LOCAL_SIGNUP: '0', ...options },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    for (let i = 0; i < 100; i++) {
      if (output.includes('新媒体运营工作台 ' + origin)) return output.match(/#invite=([A-Za-z0-9_-]+)/)?.[1];
      if (child.exitCode !== null) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Test server failed: ' + output);
  }
  function request(endpoint, { cookie, payload, method, headers = {} } = {}) {
    return fetch(origin + endpoint, {
      method: method || (payload ? 'POST' : 'GET'),
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(payload ? { 'Content-Type': 'application/json', Origin: origin } : {}), ...headers },
      body: payload ? JSON.stringify(payload) : undefined
    });
  }
  const extract = res => res.headers.get('set-cookie')?.split(';')[0];
  const accept = (email, token) => request('/api/team/accept', { payload: { email, token, name: email, password } });
  const firstInvite = await start();
  assert.ok(firstInvite);
  assert.equal((await request('/api/data')).status, 401);
  assert.equal((await request('/api/team/register', { payload: { email: memberEmail, name: 'Member', password } })).status, 404);
  assert.equal((await request('/api/video/materials')).status, 401);
  assert.equal((await request('/api/team/login', { payload: { email: ownerEmail, password }, headers: { Origin: 'https://other.example.test' } })).status, 403);
  assert.equal((await accept(memberEmail, firstInvite)).status, 403);
  const registeredOwner = await accept(ownerEmail, firstInvite);
  assert.equal(registeredOwner.status, 200);
  assert.match(registeredOwner.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  const owner = extract(registeredOwner);
  assert.equal((await request('/api/team/migration-export')).status, 401);
  assert.equal((await accept(ownerEmail, firstInvite)).status, 403);
  const invitation = await request('/api/team/invite', { cookie: owner, payload: { email: memberEmail } });
  assert.equal(invitation.status, 200);
  const memberInvite = new URL(await invitation.json().then(row => row.url)).hash.slice(8);
  const registeredMember = await accept(memberEmail, memberInvite);
  assert.equal(registeredMember.status, 200);
  const member = extract(registeredMember);
  assert.equal((await request('/api/team/migration-export', { cookie: member })).status, 403);
  const exported = await request('/api/team/migration-export', { cookie: owner });
  assert.equal(exported.status, 200);
  const archive = path.join(tmp, 'migration.tar.gz');
  await fs.writeFile(archive, Buffer.from(await exported.arrayBuffer()));
  const { restore } = require('./scripts/restore-personal-migration');
  const destination = path.join(tmp, 'restored-team');
  const result = await restore(archive, destination);
  assert.equal(result.owner, ownerEmail);
  const restoredDb = JSON.parse(await fs.readFile(path.join(destination, 'team.json'), 'utf8'));
  assert.deepEqual(restoredDb.users.map(row => row.email), [ownerEmail]);
  assert.deepEqual(restoredDb.sessions, []);
  assert.equal(restoredDb.workspaces[restoredDb.users[0].id].accounts[0].name, 'Owner private account');
  assert.equal(await fs.readFile(path.join(destination, 'members', restoredDb.users[0].id,
    'video-output', output, 'final.mp4'), 'utf8'), 'fixture media bytes');
  await assert.rejects(restore(archive, destination), /已经存在/);
  assert.equal((await request('/api/team/invite', { cookie: member, payload: { email: 'extra@example.test' } })).status, 403);
  const ownerView = await request('/api/data', { cookie: owner });
  const ownerData = await ownerView.json();
  const memberView = await request('/api/data', { cookie: member });
  const memberData = await memberView.json();
  assert.equal(ownerData.accounts[0].name, 'Owner private account');
  assert.equal(ownerData.revenues.length, 1);
  assert.equal(ownerData.settings.localVideo.schedules[0].state, 'paused');
  assert.equal(ownerData.reviewQueue[0].publishState, 'off');
  for (const key of ['accounts', 'revenues', 'reviewQueue', 'tasks']) assert.deepEqual(memberData[key], []);
  assert.deepEqual(memberData.materials, [{ id: 10, title: 'Shared seed', platform: 'YouTube' }]);
  const media = '/api/video/media/' + output;
  assert.equal(await (await request(media, { cookie: owner })).text(), 'fixture media bytes');
  assert.equal((await request(media, { cookie: member })).status, 404);
  assert.equal((await request(media)).status, 401);
  assert.equal((await request('/api/video/setup', { cookie: member })).status, 200);
  assert.equal((await request('/api/video/job/' + failedJob, { cookie: member, payload: { action: 'remove' } })).status, 400);
  assert.equal((await (await request('/api/data', { cookie: owner })).json()).settings.localVideo.jobs.find(job => job.id === scheduledJob).state, 'failed');
  assert.equal((await request('/api/video/job/' + failedJob, { cookie: owner, payload: { action: 'remove' } })).status, 200);
  assert.deepEqual((await (await request('/api/data', { cookie: owner })).json()).settings.localVideo.jobs.map(job => job.id), [scheduledJob]);
  assert.equal(await fs.readFile(path.join(oldMedia, output, 'final.mp4'), 'utf8'), 'fixture media bytes');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl4N1kAAAAASUVORK5CYII=', 'base64');
  const uploaded = await fetch(origin + '/api/style/upload', { method: 'POST',
    headers: { Cookie: owner, Origin: origin, 'Content-Type': 'image/png' }, body: png });
  assert.equal(uploaded.status, 201);
  const asset = await uploaded.json();
  assert.equal((await (await request('/api/style/status', { cookie: owner })).json()).assets.length, 1);
  assert.equal((await (await request('/api/style/status', { cookie: member })).json()).assets.length, 0);
  assert.equal((await request('/api/style/asset/' + asset.id, { cookie: member })).status, 404);
  assert.equal((await request('/api/style/asset/' + asset.id, { cookie: owner })).status, 200);
  memberData.materials[0].title = 'Edited by teammate';
  memberData.accounts.push({ id: 11, name: 'Member account' });
  const save = (cookie, etag, payload) => request('/api/data', { cookie, method: 'PUT', headers: { 'If-Match': etag }, payload });
  assert.equal((await save(member, ownerView.headers.get('etag'), memberData)).status, 409);
  assert.equal((await save(member, memberView.headers.get('etag'), memberData)).status, 200);
  const after = await (await request('/api/data', { cookie: owner })).json();
  assert.equal(after.materials[0].title, 'Edited by teammate');
  assert.equal(after.accounts.length, 1);
  assert.equal(after.accounts[0].name, 'Owner private account');
  assert.equal(await fs.readFile(oldData, 'utf8'), legacy);

  await stop();
  assert.equal(await start(), undefined);
  assert.equal((await request('/api/data', { cookie: owner })).status, 200);
  assert.equal((await request('/api/team/logout', { cookie: member, payload: {} })).status, 200);
  assert.equal((await request('/api/data', { cookie: member })).status, 401);
  const login = await request('/api/team/login', { payload: { email: memberEmail, password } });
  assert.equal(login.status, 200);
  const restored = await (await request('/api/data', { cookie: extract(login) })).json();
  assert.equal(restored.accounts[0].name, 'Member account');
  assert.equal(restored.materials[0].title, 'Edited by teammate');
  const signedIn = extract(login);
  const add = '/api/platform-accounts/add';
  assert.equal((await request(add, { payload: { action: 'preview', url: 'tiktok.com/@creator' } })).status, 401);
  assert.equal((await request('/api/youtube/connect/new')).status, 401);
  const preview = await request(add, { cookie: signedIn, payload: { action: 'preview', url: 'tiktok.com/@creator' } });
  assert.equal((await preview.json()).platform, 'TikTok');
  const added = await request(add, { cookie: signedIn, payload: { action: 'add', url: 'tiktok.com/@creator', name: 'Fixture creator' } });
  assert.equal(added.status, 200);
  assert.equal((await request(add, { cookie: signedIn, payload: { action: 'add', url: 'www.tiktok.com/@creator/?lang=en', name: 'Duplicate' } })).status, 409);
  const memberAfterAdd = await (await request('/api/data', { cookie: signedIn })).json();
  assert.equal(memberAfterAdd.accounts.at(-1).name, 'Fixture creator');
  assert.equal(memberAfterAdd.accounts.at(-1).followers, undefined);
  assert.equal((await (await request('/api/data', { cookie: owner })).json()).accounts.length, 1);

  await stop();
  assert.equal(await start({ WORKBENCH_LOCAL_SIGNUP: '1', WORKBENCH_TEAM_DIR: path.join(tmp, 'local') }), undefined);
  assert.equal((await (await request('/api/session')).json()).localSignup, true);
  assert.equal((await request('/api/data')).status, 401);
  const register = email => request('/api/team/register', { payload: { email, name: email, password } });
  const localMember = await register(memberEmail);
  assert.equal(localMember.status, 200);
  assert.match(localMember.headers.get('set-cookie'), /^workbench_local_session_/);
  assert.equal((await register(memberEmail)).status, 409);
  const localOwner = await register(ownerEmail);
  assert.equal(localOwner.status, 200);
  const ownerLocalData = await (await request('/api/data', { cookie: extract(localOwner) })).json();
  const memberLocalData = await (await request('/api/data', { cookie: extract(localMember) })).json();
  assert.equal(ownerLocalData.accounts[0].name, 'Owner private account');
  assert.deepEqual(memberLocalData.accounts, []);
  assert.deepEqual(memberLocalData.materials, ownerLocalData.materials);
  assert.equal((await request('/api/team/logout', { cookie: extract(localMember), payload: {} })).status, 200);
  assert.equal((await request('/api/team/login', { payload: { email: memberEmail, password } })).status, 200);
});
