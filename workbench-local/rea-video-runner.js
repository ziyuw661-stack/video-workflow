'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { existsSync } = require('node:fs');
const { spawn } = require('node:child_process');

const failure = (message, detail = '') => Object.assign(new Error(message), { status: 502, detail });

function runtime(workspace) {
  const candidates = [workspace, path.resolve(workspace, '..'), path.resolve(workspace, '..', '..'), path.resolve(workspace, '..', '..', '..')];
  workspace = candidates.find(base => existsSync(path.join(base, '.video-tools'))) || workspace;
  const source = path.join(workspace, '.video-tools', 'rea-video-source', 'rea-video-main');
  const packages = path.join(workspace, '.video-tools', 'rea-runtime-v2');
  const python = process.env.ORIN_REA_PYTHON || path.join(workspace, 'migration-source', 'runtime', 'python312', 'python.exe');
  return { workspace, source, packages, python, available: [source, packages, python].every(existsSync) };
}

function execute(bin, args, options, timeout = 10 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { ...options, windowsHide: true });
    let stdout = '', stderr = '', settled = false;
    const timer = setTimeout(() => { child.kill(); settled = true; reject(failure('rea-video 拆解超时，请缩短视频后重试')); }, timeout);
    child.stdout.on('data', chunk => { if (stdout.length < 20000) stdout += chunk; });
    child.stderr.on('data', chunk => { if (stderr.length < 20000) stderr += chunk; });
    child.on('error', cause => { if (!settled) { settled = true; clearTimeout(timer); reject(failure('rea-video 无法启动', cause.message)); } });
    child.on('close', code => {
      if (settled) return;
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(failure('rea-video 拆解失败；未生成制作方案', (stderr || stdout).slice(-2000)));
    });
  });
}

function compact(data, out) {
  const shots = (data.shots || []).slice(0, 120).map((shot, index) => ({
    index: index + 1, id: shot.id, start: Number(shot.start || 0), end: Number(shot.end || 0),
    transition: shot.transition_in || '', verdict: shot.verdict || shot.base?.label_zh || '',
    label: shot.base?.label || '', confidence: shot.base?.confidence ?? null,
    motion: shot.motion ? { events: (shot.motion.events || []).slice(0, 40), palette: shot.motion.palette || null } : null,
    evidence: (shot.base?.evidence || []).slice(0, 8), replication: shot.replication ? {
      route: shot.replication.route || [], executor: shot.replication.executor || '', note: shot.replication.note || ''
    } : null
  }));
  return {
    schema: data.schema || '', tool: data.tool || {}, source: data.source || {}, summary: data.summary || {},
    shots, audio: data.audio || {}, packaging: data.packaging || {}, globalLayers: data.global_layers || {},
    productionPlan: data.production_plan || {}, narrative: data.narrative || {}, audioPlan: data.audio_plan || {},
    analysis: data.analysis || {}, reports: {
      html: path.join(out, 'report.html'), markdown: path.join(out, 'report.md'), videoMd: path.join(out, 'VIDEO.md'),
      json: path.join(out, 'breakdown.json'), storyboard: path.join(out, 'storyboard.jpg')
    }
  };
}

async function decompose(video, out, workspace) {
  const rt = runtime(workspace);
  if (!rt.available) throw failure('后台尚未安装 rea-video 运行环境');
  await fs.mkdir(out, { recursive: true });
  const env = { ...process.env, PYTHONUTF8: '1', PYTHONPATH: [rt.source, rt.packages].join(path.delimiter) };
  const args = ['-m', 'rea_video', 'decompose', video, '-o', out, '--lang', 'zh', '--no-vlm', '--no-ocr',
    '--no-asr', '--no-speakers', '--no-stems', '--no-moments'];
  await execute(rt.python, args, { cwd: rt.workspace, env });
  let data;
  try { data = JSON.parse(await fs.readFile(path.join(out, 'breakdown.json'), 'utf8')); }
  catch (cause) { throw failure('rea-video 未返回可读取的结构化拆解', cause.message); }
  return compact(data, out);
}

module.exports = { decompose, runtime, compact };
