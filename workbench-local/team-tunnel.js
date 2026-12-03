'use strict';

const fs = require('node:fs/promises');
const { openSync, closeSync } = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

const quickOrigin = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;
const project = __dirname;
const run = promisify(execFile);
const alive = pid => {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === 'EPERM'; }
};

function localRequest(port, origin, route) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: route, headers: { Host: new URL(origin).host }, timeout: 3000 }, response => {
      response.setEncoding('utf8');
      let body = '';
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body }));
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('团队服务响应超时')));
    request.on('error', reject);
  });
}

async function publishShortcut(localPort, origin) {
  const local = 'http://127.0.0.1:' + localPort;
  const response = await fetch(local + '/api/data', { signal: AbortSignal.timeout(5000) });
  if (!response.ok || !response.headers.get('etag')) throw new Error('单机工作台暂不可用');
  const data = await response.json();
  if (data.settings.teamLoginUrl === origin) return;
  data.settings.teamLoginUrl = origin;
  const saved = await fetch(local + '/api/data', {
    method: 'PUT', signal: AbortSignal.timeout(5000),
    headers: { Origin: local, 'Content-Type': 'application/json', 'If-Match': response.headers.get('etag') },
    body: JSON.stringify(data)
  });
  if (!saved.ok) throw new Error('单机入口尚未更新，稍后重试（' + saved.status + '）');
}

async function ownsListener(pid, port) {
  const { stdout } = await run('netstat.exe', ['-ano', '-p', 'tcp'], { windowsHide: true, timeout: 5000 });
  return stdout.split(/\r?\n/).some(line => {
    const [protocol, local, remote, , owner] = line.trim().split(/\s+/);
    return protocol === 'TCP' && local === '127.0.0.1:' + port && remote === '0.0.0.0:0' && Number(owner) === pid;
  });
}

function launch(executable, args, options, logPath) {
  const fd = openSync(logPath, 'a');
  try {
    const child = spawn(executable, args, { ...options, windowsHide: true, detached: true, stdio: ['ignore', fd, fd] });
    child.on('error', error => console.error(error.message));
    child.unref();
    return child.pid;
  } finally { closeSync(fd); }
}

async function supervisor(configPath) {
  const file = path.resolve(configPath);
  const config = JSON.parse(await fs.readFile(file, 'utf8'));
  const { teamDir, cloudflared, teamPort, localPort, current } = config;
  if (!path.isAbsolute(teamDir) || !path.isAbsolute(cloudflared) || !quickOrigin.test(current?.origin) ||
      ![teamPort, localPort].every(port => Number.isInteger(port) && port > 1024 && port <= 65535) || teamPort === localPort) {
    throw new Error('临时团队入口配置无效');
  }
  await fs.access(path.join(teamDir, 'team.json'));
  const lock = file + '.lock';
  let guard;
  try { guard = await fs.open(lock, 'wx'); }
  catch (error) {
    if (error.code !== 'EEXIST' || alive(Number(await fs.readFile(lock, 'utf8')))) throw new Error('已经有团队入口管理进程在运行');
    await fs.unlink(lock);
    guard = await fs.open(lock, 'wx');
  }
  await guard.writeFile(String(process.pid));
  await guard.close();
  const stop = new AbortController();
  process.once('SIGINT', () => stop.abort());
  process.once('SIGTERM', () => stop.abort());
  const saveState = async () => {
    const tmp = file + '.' + randomUUID() + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(config, null, 2), { flag: 'wx', mode: 0o600 });
    try { await fs.rename(tmp, file); } finally { await fs.rm(tmp, { force: true }); }
  };
  const proveOrigin = async origin => {
    try {
      const session = await localRequest(teamPort, origin, '/api/session');
      const protectedData = await localRequest(teamPort, origin, '/api/data');
      return session.status === 200 && JSON.parse(session.body).team === true && protectedData.status === 401;
    } catch { return false; }
  };
  const ensureServer = async () => {
    if (await proveOrigin(current.origin)) return;
    if (alive(current.teamPid)) throw new Error('团队服务未通过访问校验');
    current.teamPid = launch(process.execPath, [path.join(project, 'server.js')], {
      cwd: project,
      env: { ...process.env, WORKBENCH_PORT: String(teamPort), WORKBENCH_TEAM_ORIGIN: current.origin, WORKBENCH_TEAM_DIR: teamDir, WORKBENCH_LOCAL_SIGNUP: '1', WORKBENCH_ALLOW_PUBLIC_SIGNUP: '1' }
    }, path.join(teamDir, 'managed-service.log'));
    await saveState();
    for (let i = 0; i < 20; i++) {
      if (await proveOrigin(current.origin)) return;
      if (!alive(current.teamPid)) break;
      await sleep(200);
    }
    throw new Error('团队服务启动后未通过登录保护检查');
  };
  const recoverTunnel = async () => {
    await ensureServer();
    const argsFile = path.join(teamDir, 'quick-tunnel.yml');
    await fs.writeFile(argsFile, '{}\n', { mode: 0o600 });
    const log = path.join(teamDir, 'quick-' + randomUUID() + '.log');
    const pid = launch(cloudflared, ['tunnel', '--config', argsFile, '--no-autoupdate', '--protocol', 'http2',
      '--url', 'http://127.0.0.1:' + teamPort], { cwd: teamDir }, log);
    let accepted = false;
    try {
      for (let i = 0; i < 40 && alive(pid); i++) {
        const output = await fs.readFile(log, 'utf8');
        const address = output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
        if (address && output.includes('Registered tunnel connection')) {
          if (!await proveOrigin(current.origin)) throw new Error('已运行的团队服务不符合切换条件');
          if (!await ownsListener(current.teamPid, teamPort)) throw new Error('团队端口的进程与启动记录不一致');
          if (alive(current.teamPid)) process.kill(current.teamPid);
          for (let retries = 0; retries < 20 && alive(current.teamPid); retries++) await sleep(150);
          if (alive(current.teamPid)) throw new Error('旧团队服务未退出');
          Object.assign(current, { origin: address, tunnelPid: pid, teamPid: null });
          await saveState();
          accepted = true;
          return;
        }
        await sleep(500);
      }
      throw new Error('临时隧道没有返回已注册的网址');
    } finally { if (!accepted && alive(pid)) process.kill(pid); }
  };
  try {
    while (!stop.signal.aborted) {
      try {
        if (!alive(current.tunnelPid)) await recoverTunnel();
        await ensureServer();
        await publishShortcut(localPort, current.origin);
      } catch (error) { console.error(error.message); }
      await sleep(6000, undefined, { signal: stop.signal }).catch(() => {});
    }
  } finally { await fs.unlink(lock).catch(() => {}); }
}

if (require.main === module) {
  if (!process.argv[2]) throw new Error('请指定团队入口的本机运行配置');
  supervisor(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { publishShortcut };
