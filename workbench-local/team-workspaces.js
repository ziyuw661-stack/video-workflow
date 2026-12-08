'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const emailOf = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const collections = ['accounts', 'videos', 'tasks', 'materials', 'pool', 'revenues', 'dailyStats', 'reviews', 'reviewQueue', 'checklist'];
const emptyData = () => ({ seq: 1, settings: {}, ...Object.fromEntries(collections.map(key => [key, []])) });
const maxAge = 7 * 24 * 60 * 60;
const materialFields = ['title', 'type', 'platform', 'direction', 'url', 'status', 'hook', 'structure', 'reusable', 'date'];
const publicUser = user => ({ email: user.email, name: user.name, role: user.role,
  googleLinked: Boolean(user.googleSub), hasPassword: Boolean(user.key),
  avatar: user.googleSub ? googleAvatar(user.googleAvatar) : null });
function googleAvatar(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /^(?:lh[0-9]+\.)?googleusercontent\.com$/.test(url.hostname) &&
      !url.username && !url.password && !url.port && value.length <= 2048 ? url.href : null;
  } catch { return null; }
}

function sharedMaterials(rows) {
  return rows.filter(row => row && Number.isSafeInteger(row.id) && row.id > 0)
    .map(row => Object.fromEntries([['id', row.id], ...materialFields
    .filter(key => typeof row[key] === 'string').map(key => [key, row[key]])]));
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}

function pausedHistory(source) {
  const result = { ...emptyData(), ...source, materials: [] };
  for (const key of collections) if (!Array.isArray(result[key])) throw fail('历史数据格式无效');
  const localVideo = result.settings?.localVideo;
  for (const schedule of localVideo?.schedules || []) {
    if (schedule.state === 'active') Object.assign(schedule, { state: 'paused', nextAt: '' });
  }
  for (const job of localVideo?.jobs || []) {
    if (['scheduled', 'running'].includes(job.state)) {
      Object.assign(job, { state: 'failed', message: '团队版迁移后请核对并重新排队' });
    }
    delete job.publish;
  }
  for (const row of result.reviewQueue) {
    if (row.publishState === 'waiting') Object.assign(row, { publishState: 'off' });
    if (row.publishState === 'uploading') Object.assign(row, { publishState: 'needs_check', publishError: '迁移前正在上传，请核对平台记录' });
    delete row.uploadPlan;
  }
  return result;
}

async function openTeam(root, origin, localSignup = false) {
  const file = path.join(root, 'team.json');
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  let state = await readJson(file, null);
  let queue = Promise.resolve();
  const cookieName = localSignup ? 'workbench_local_session_' + new URL(origin).port : 'workbench_session';
  const secureCookie = origin.startsWith('https:') ? '; Secure' : '';
  const cookie = (secret, age) => `${cookieName}=${secret}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secureCookie}`;
  const cookieToken = req => (req.headers.cookie || '').split(';').map(value => value.trim())
    .find(value => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const paths = id => ({
    outputRoot: path.join(root, 'members', id, 'video-output'),
    privateDir: path.join(root, 'members', id, 'private'),
    specsDir: path.join(root, 'members', id, 'scripts')
  });
  async function save(next) {
    const temp = path.join(root, randomUUID() + '.tmp');
    try {
      await fs.writeFile(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600 });
      await fs.rename(temp, file);
      state = next;
    } finally { await fs.rm(temp, { force: true }); }
  }
  function mutate(change) {
    const pending = queue.then(async () => {
      const next = structuredClone(state);
      const result = await change(next);
      if (result !== false) await save(next);
      return result;
    });
    queue = pending.catch(() => {});
    return pending;
  }
  function issue(next, user, ttl) {
    const secret = token();
    next.invites = next.invites.filter(invite => invite.email !== user.email && invite.expires > Date.now());
    next.invites.push({ ...user, hash: digest(secret), expires: Date.now() + ttl });
    return origin + '/#invite=' + secret;
  }
  if (!state) {
    const email = emailOf(process.env.WORKBENCH_TEAM_OWNER);
    const legacy = process.env.WORKBENCH_TEAM_IMPORT_DATA;
    if ((!localSignup || legacy || email) && !validEmail(email)) throw new Error('首次启动或迁移历史数据时，请设置有效的管理员邮箱');
    const seed = process.env.WORKBENCH_TEAM_MATERIAL_SEED || path.join(__dirname, 'data.example.json');
    const template = await readJson(seed, emptyData());
    const id = randomUUID();
    const workspaces = email ? { [id]: legacy ? pausedHistory(await readJson(path.resolve(legacy))) : emptyData() } : {};
    const files = paths(id);
    if (process.env.WORKBENCH_TEAM_IMPORT_MEDIA) {
      if (!legacy) throw new Error('复制历史成片时须同时指定 WORKBENCH_TEAM_IMPORT_DATA');
      await fs.mkdir(path.dirname(files.outputRoot), { recursive: true, mode: 0o700 });
      await fs.cp(path.resolve(process.env.WORKBENCH_TEAM_IMPORT_MEDIA), files.outputRoot, {
        recursive: true, force: false, errorOnExist: true,
        filter: async source => !(await fs.lstat(source)).isSymbolicLink()
      });
    }
    const next = { users: [], invites: [], sessions: [], materials: sharedMaterials(template.materials || []), workspaces };
    if (localSignup && email) next.localOwner = { id, email };
    const url = localSignup ? null : issue(next, { id, email, role: 'owner' }, 24 * 60 * 60_000);
    await save(next);
    if (url) console.log('管理员首次注册链接（24 小时有效，请私下保管）\n' + url);
  }
  const attempts = new Map();
  function limit(req) {
    const now = Date.now();
    const key = req.socket.remoteAddress;
    if (attempts.size > 2000) for (const [address, bucket] of attempts) if (bucket.until <= now) attempts.delete(address);
    let bucket = attempts.get(key);
    if (!bucket || bucket.until <= now) attempts.set(key, bucket = { count: 0, until: now + 60_000 });
    if (++bucket.count > 12) throw fail('尝试过于频繁，请稍后再试', 429);
  }
  function userFor(req) {
    const secret = cookieToken(req);
    if (!validToken(secret)) return null;
    const session = state.sessions.find(row => row.hash === digest(secret) && row.expires > Date.now());
    return session ? state.users.find(user => user.id === session.id) : null;
  }
  async function auth(req, body, user) {
    const action = req.url.slice('/api/team/'.length);
    if (action === 'logout') {
      const secret = cookieToken(req);
      if (validToken(secret)) await mutate(next => { next.sessions = next.sessions.filter(row => row.hash !== digest(secret)); });
      return { value: { ok: true }, headers: { 'Set-Cookie': cookie('', 0) } };
    }
    if (action === 'invite') {
      if (localSignup) throw fail('本机账号请直接注册', 404);
      if (user?.role !== 'owner') throw fail('仅管理员可以邀请成员', 403);
      const email = emailOf(body?.email);
      if (!validEmail(email)) throw fail('请输入有效邮箱');
      const url = await mutate(next => {
        if (next.users.some(member => member.email === email)) throw fail('该邮箱已加入团队', 409);
        return issue(next, { id: randomUUID(), email, role: 'member' }, 72 * 60 * 60_000);
      });
      return { value: { url } };
    }
    if (action === 'profile') {
      if (!user) throw fail('请先登录工作台', 401);
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 40) throw fail('姓名须为 1–40 个字');
      const updated = await mutate(next => {
        const member = next.users.find(row => row.id === user.id);
        if (!member) throw fail('账号不存在', 404);
        member.name = name;
        return publicUser(member);
      });
      return { value: { user: updated } };
    }
    if (action === 'change-password') {
      if (!user) throw fail('请先登录工作台', 401);
      limit(req);
      const oldPassword = body?.currentPassword;
      const newPassword = body?.newPassword;
      if (typeof oldPassword !== 'string' || typeof newPassword !== 'string' ||
        newPassword.length < 12 || newPassword.length > 128) throw fail('请输入当前密码和 12–128 位新密码');
      const key = await derive(oldPassword, user.salt, 64);
      if (!timingSafeEqual(key, Buffer.from(user.key, 'hex'))) throw fail('当前密码不正确', 401);
      if (oldPassword === newPassword) throw fail('新密码不能与当前密码相同');
      const salt = randomBytes(16).toString('hex');
      const replacement = (await derive(newPassword, salt, 64)).toString('hex');
      await mutate(next => {
        const member = next.users.find(row => row.id === user.id);
        if (!member || member.key !== user.key) throw fail('账号资料已变化，请重新登录', 409);
        member.key = replacement;
        member.salt = salt;
        // Keep the current session; other devices must sign in again.
        const currentHash = digest(cookieToken(req) || '');
        next.sessions = next.sessions.filter(row => row.id !== user.id || row.hash === currentHash);
      });
      return { value: { ok: true } };
    }
    const registrationAction = localSignup ? 'register' : 'accept';
    if (![registrationAction, 'login'].includes(action)) throw fail('页面不存在', 404);
    limit(req);
    const email = emailOf(body?.email);
    const password = body?.password;
    if (!validEmail(email) || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      throw fail('请输入邮箱和 12–128 位密码');
    }
    let current = state.users.find(member => member.email === email);
    if (action === registrationAction) {
      const secret = body?.token;
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 40) throw fail('请填写姓名，最多 40 个字');
      if (!localSignup && !validToken(secret)) throw fail('请使用邀请链接');
      const invite = localSignup ? null : state.invites.find(row => row.hash === digest(secret) && row.email === email && row.expires > Date.now());
      if (!localSignup && (!invite || current)) throw fail('邀请无效、已使用或已过期', 403);
      const salt = randomBytes(16).toString('hex');
      const key = (await derive(password, salt, 64)).toString('hex');
      current = await mutate(next => {
        const duplicate = next.users.some(member => member.email === email);
        if (localSignup && duplicate) throw fail('该邮箱已注册，请直接登录', 409);
        if (!localSignup && (duplicate || !next.invites.some(row => row.hash === invite.hash && row.expires > Date.now()))) {
          throw fail('邀请无效、已使用或已过期', 403);
        }
        const reserved = localSignup && next.localOwner?.email === email ? next.localOwner : null;
        const member = { id: invite?.id || reserved?.id || randomUUID(), email, name, role: invite?.role || (reserved ? 'owner' : 'member'), key, salt };
        next.users.push(member);
        next.workspaces[member.id] ||= emptyData();
        if (invite) next.invites = next.invites.filter(row => row.hash !== invite.hash);
        if (reserved) delete next.localOwner;
        return member;
      });
    } else {
      const key = await derive(password, current?.salt || 'workbench-login-fallback', 64);
      if (!current || !timingSafeEqual(key, Buffer.from(current.key, 'hex'))) throw fail('邮箱或密码不正确', 401);
    }
    const session = token();
    await mutate(next => {
      const prior = cookieToken(req);
      const now = Date.now();
      next.sessions = next.sessions.filter(row => row.expires > now && (!validToken(prior) || row.hash !== digest(prior)));
      next.sessions.push({ id: current.id, hash: digest(session), expires: now + maxAge * 1000 });
    });
    return { value: { user: publicUser(current) }, headers: { 'Set-Cookie': cookie(session, maxAge) } };
  }
  async function googleLogin(req, identity) {
    const email = emailOf(identity.email);
    if (!identity.email_verified || !validEmail(email) || !/^[0-9]{10,32}$/.test(identity.sub || '')) {
      throw fail('Google 未验证该邮箱，无法登录', 403);
    }
    const current = state.users.find(member => member.googleSub === identity.sub) ||
      state.users.find(member => member.email === email &&
        (email.endsWith('@gmail.com') || Boolean(identity.hd)) && !member.googleSub);
    if (!current || current.email !== email) throw fail('该 Google 邮箱尚未关联 ORIN 账号，请先用邮箱注册或登录', 403);
    const session = token();
    const updated = await mutate(next => {
      const member = next.users.find(row => row.id === current.id);
      if (!member || (member.googleSub && member.googleSub !== identity.sub)) throw fail('Google 账号与 ORIN 账号不匹配', 403);
      member.googleSub = identity.sub;
      member.googleAvatar = googleAvatar(identity.picture);
      const prior = cookieToken(req);
      const now = Date.now();
      next.sessions = next.sessions.filter(row => row.expires > now && (!validToken(prior) || row.hash !== digest(prior)));
      next.sessions.push({ id: member.id, hash: digest(session), expires: now + maxAge * 1000 });
      return publicUser(member);
    });
    return { user: updated, cookie: cookie(session, maxAge) };
  }
  function projected(db, id) {
    const data = db.workspaces[id];
    return { ...data, seq: db.materials.reduce((seq, row) => Math.max(seq, row.id + 1), data.seq || 1), materials: db.materials };
  }
  const snapshot = (data, id) => {
    const current = Buffer.from(JSON.stringify(data));
    const etag = '"' + createHash('sha256').update(id).update(current).digest('hex') + '"';
    return { data, current, etag };
  };
  async function readData(id) { return snapshot(structuredClone(projected(state, id)), id); }
  function migrationSnapshot(id) {
    const user = state.users.find(row => row.id === id);
    if (!user || user.role !== 'owner') throw fail('仅工作台所有者可导出个人迁移包', 403);
    return { users: [structuredClone(user)], invites: [], sessions: [],
      materials: structuredClone(state.materials),
      workspaces: { [id]: pausedHistory(structuredClone(state.workspaces[id])) } };
  }
  async function transact(id, change, expected) {
    let saved;
    await mutate(async next => {
      const { data, etag } = snapshot(projected(next, id), id);
      if (expected !== undefined && expected !== etag) throw fail('数据有更新，请刷新重试', 409);
      const result = await change(data);
      if (result === false) { saved = { etag, result }; return false; }
      const out = result?.replacement || data;
      next.materials = sharedMaterials(out.materials);
      next.workspaces[id] = { ...out, materials: [] };
      saved = { etag: snapshot(projected(next, id), id).etag, result };
      if (JSON.stringify(next) === JSON.stringify(state)) return false;
    });
    return saved;
  }
  return { auth, googleLogin, userFor, publicUser, paths, readData, transact,
    migrationSnapshot, memberIds: () => state.users.map(user => user.id) };
}

module.exports = { openTeam, collections };
