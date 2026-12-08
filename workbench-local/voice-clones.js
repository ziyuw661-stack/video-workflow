'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { existsSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const defaultModel = 'mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16';
const languages = ['en-US','en-GB','zh-CN','ko-KR','ja-JP','es-ES','fr-FR','de-DE'];

function createVoiceClones(privateDir, root) {
  const folder = path.join(privateDir, 'voices');
  const bundledModel = path.join(path.dirname(root), '.video-tools', 'qwen3-tts-base');
  const model = () => process.env.WORKBENCH_VOICE_CLONE_MODEL || (existsSync(bundledModel) ? bundledModel : defaultModel);
  const previews = new Map();
  const python = () => process.env.WORKBENCH_VOICE_CLONE_PYTHON ||
    path.join(path.dirname(root), '.video-tools', 'voice-clone-venv', 'bin', 'python');
  const ffmpeg = () => { const bundled = path.join(path.dirname(root), '.video-tools', 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
    const configured = process.env.WORKBENCH_FFMPEG;
    if (configured) return existsSync(path.join(configured, path.basename(bundled))) ? path.join(configured, path.basename(bundled)) : configured;
    return existsSync(bundled) ? bundled : 'ffmpeg';
  };
  const previewScript = () => path.join(process.env.WORKBENCH_VIDEO_WORKFLOW ||
    (existsSync(path.join(root, 'workflow-runtime', 'voice_preview.py')) ? path.join(root, 'workflow-runtime') : path.join(path.dirname(root), 'video-workflow-run')), 'voice_preview.py');
  let readiness = { checked: 0, available: false, reason: '' };
  async function status() {
    if (Date.now() - readiness.checked < 60000) return readiness;
    const binary = python();
    if (process.platform !== 'darwin' || !binary || !existsSync(binary)) {
      readiness = { checked: Date.now(), available: false, reason: '等待 Mac 上安装 MLX-Audio 克隆引擎' };
      return readiness;
    }
    try {
      await run(binary, ['-c', [
        'import json, os, pathlib, mlx.core as mx',
        'from huggingface_hub import snapshot_download',
        'from mlx_audio.tts.utils import load_model',
        'name = os.environ["WORKBENCH_VOICE_CLONE_MODEL"]',
        'root = pathlib.Path(name) if pathlib.Path(name).is_absolute() else pathlib.Path(snapshot_download(name, local_files_only=True))',
        'assert mx.metal.is_available() and (root / "config.json").is_file() and any(root.glob("*.safetensors"))',
        'if json.loads((root / "config.json").read_text()).get("model_type") == "qwen3_tts":',
        '    assert (root / "speech_tokenizer" / "config.json").is_file() and any((root / "speech_tokenizer").glob("*.safetensors"))'
      ].join('\n')], { env:{ ...process.env, WORKBENCH_VOICE_CLONE_MODEL:model() }, timeout:20000, windowsHide:true });
      readiness = { checked: Date.now(), available: true, model: path.isAbsolute(model()) ? path.basename(model()) : model() };
    } catch {
      readiness = { checked: Date.now(), available: false, reason: '本机 MLX-Audio 或克隆模型尚未就绪' };
    }
    return readiness;
  }
  async function list() {
    const names = await fs.readdir(folder).catch(error => error.code === 'ENOENT' ? [] : Promise.reject(error));
    const rows = [];
    for (const name of names) {
      if (!idPattern.test(name.slice(0, -5)) || !name.endsWith('.json')) continue;
      try {
        const row = JSON.parse(await fs.readFile(path.join(folder, name), 'utf8'));
        if (existsSync(path.join(folder, row.id + '.wav'))) rows.push(row);
      } catch { /* Ignore incomplete upload. */ }
    }
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async function resolve(id) {
    if (!idPattern.test(id || '')) throw fail('个人声音 ID 无效');
    const row = (await list()).find(item => item.id === id);
    if (!row) throw fail('找不到当前账号的个人声音', 404);
    return { ...row, audio: path.join(folder, id + '.wav') };
  }
  async function upload(body) {
    if (body?.consent !== true) throw fail('请确认这段录音是你本人或已获授权的声音');
    const name = String(body.name || '').trim();
    const transcript = String(body.transcript || '').trim();
    const language = String(body.language || 'en-US');
    if (!name || name.length > 40 || transcript.length < 5 || transcript.length > 600 || !languages.includes(language)) {
      throw fail('请填写声音名称、准确录音文字稿和语言');
    }
    if (!/^(?:audio\/(?:wav|wave|x-wav|mpeg|mp3|webm|ogg|mp4);base64,)?[A-Za-z0-9+/=]+$/.test(body.audio || '')) throw fail('请上传可识别的音频');
    const raw = String(body.audio).replace(/^audio\/[^;]+;base64,/, '');
    const bytes = Buffer.from(raw, 'base64');
    if (bytes.length < 1000 || bytes.length > 8 * 1024 * 1024) throw fail('录音须在 3–30 秒内，文件不超过 8MB');
    await fs.mkdir(folder, { recursive: true, mode: 0o700 });
    const id = randomUUID();
    const source = path.join(folder, id + '.input');
    const output = path.join(folder, id + '.wav');
    try {
      await fs.writeFile(source, bytes, { flag: 'wx', mode: 0o600 });
      await run(ffmpeg(), ['-nostdin', '-v', 'error', '-i', source, '-t', '31', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', output],
        { timeout: 30000, windowsHide: true, maxBuffer: 2000 });
      const size = (await fs.stat(output)).size;
      if (size < 96000 || size > 30 * 32000 + 128) throw fail('请提供 3–30 秒清晰人声录音');
      const row = { id, name, transcript, language, createdAt: new Date().toISOString() };
      await fs.writeFile(path.join(folder, id + '.json'), JSON.stringify(row), { flag: 'wx', mode: 0o600 });
      return row;
    } catch (error) {
      await fs.rm(output, { force: true });
      if (error.status) throw error;
      throw fail('音频无法处理，请上传 WAV、MP3 或浏览器录音');
    } finally { await fs.rm(source, { force: true }); }
  }
  async function preview(id, language) {
    if (!(await status()).available) throw fail('个人声音克隆引擎未就绪', 503);
    const row = await resolve(id);
    const targetLanguage = language || row.language;
    if (!languages.includes(targetLanguage)) throw fail('试听语言无效');
    const key = id + ':' + targetLanguage;
    const output = path.join(folder, id + '-preview-' + targetLanguage + '.wav');
    if (existsSync(output)) return output;
    if (!previews.has(key)) {
      previews.set(key, generatePreview(row, targetLanguage, output).finally(() => previews.delete(key)));
    }
    return previews.get(key);
  }
  async function generatePreview(row, language, output) {
    const request = path.join(folder, row.id + '-preview-' + language + '.json');
    const temporary = path.join(folder, row.id + '-preview-' + language + '.tmp.wav');
    const samples = { 'zh-CN':'你好，这是一段用我的声音生成的视频旁白试听。', 'ko-KR':'안녕하세요. 제 목소리로 만든 영상 내레이션 미리 듣기입니다.',
      'ja-JP':'こんにちは。これは私の声で作った動画ナレーションの試聴です。', 'es-ES':'Hola, esta es una muestra de narración con mi voz.',
      'fr-FR':'Bonjour, voici un aperçu de narration avec ma voix.', 'de-DE':'Hallo, dies ist eine Hörprobe mit meiner Stimme.' };
    const text = samples[language] || 'Hello, this is a preview of my voice for video narration.';
    try {
      await fs.writeFile(request, JSON.stringify({ audio: row.audio, transcript: row.transcript, text, output:temporary }), { mode: 0o600 });
      await run(python(), [previewScript(), request],
        { env:{ ...process.env, WORKBENCH_VOICE_CLONE_MODEL:model(), HF_HUB_OFFLINE:'1' }, timeout:5 * 60_000, windowsHide:true, maxBuffer:65536 });
      if ((await fs.stat(temporary)).size < 1000) throw fail('个人声音试听未生成', 502);
      await fs.rename(temporary, output);
      return output;
    } catch (error) {
      await fs.rm(temporary, { force:true });
      if (error.status) throw error;
      throw fail('个人声音试听失败，请核对 MLX 模型与录音', 502);
    } finally { await fs.rm(request, { force: true }); }
  }
  async function remove(id) {
    await resolve(id);
    if ([...previews.keys()].some(key => key.startsWith(id + ':'))) throw fail('正在生成试听，请稍后再删除', 409);
    const previewsOnDisk = (await fs.readdir(folder)).filter(name => name.startsWith(id + '-preview-') && name.endsWith('.wav'));
    for (const suffix of ['.json','.wav','-preview.wav']) await fs.rm(path.join(folder, id + suffix), { force: true });
    for (const name of previewsOnDisk) await fs.rm(path.join(folder, name), { force: true });
  }
  return { status, list, resolve, upload, preview, remove, python, model };
}

module.exports = { createVoiceClones };
