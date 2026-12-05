'use strict';

// Server-side, free-tier-only AI gateway. Keys never appear in responses.
const { readFile, writeFile, mkdir } = require('node:fs/promises');
const { createHash } = require('node:crypto');
const path = require('node:path');
const error = (status, message) => Object.assign(new Error(message), { status });
const day = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
const limits = { gemini: 200, groq: 30 };
const usage = new Map();
let active = 0;
let loaded = false;
let reservation = Promise.resolve();
const usageFile = () => path.resolve(process.env.WORKBENCH_AI_USAGE || path.join(__dirname, '.video-private', 'ai-usage.json'));
function youtubeUrlAnalysisAvailable() {
  const key = process.env.GEMINI_API_KEY?.trim();
  const verifiedHash = process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_KEY_SHA256?.trim().toLowerCase();
  return process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_VERIFIED === '1' && Boolean(key) &&
    /^[a-f0-9]{64}$/.test(verifiedHash || '') &&
    createHash('sha256').update(key).digest('hex') === verifiedHash;
}
function youtubeUrl(raw) {
  if (!raw) return '';
  let url;
  try { url = new URL(String(raw)); } catch { throw error(400, '请输入有效的 YouTube 视频链接'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) throw error(400, '仅支持公开 HTTPS YouTube 视频链接');
  const host = url.hostname.toLowerCase();
  const id = host === 'youtu.be' ? url.pathname.slice(1) :
    ['youtube.com','www.youtube.com','m.youtube.com'].includes(host) ?
      url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(?:shorts|live)\/([^/]+)$/.exec(url.pathname)?.[1] : '';
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id || '')) throw error(400, '仅支持单条公开 YouTube 视频链接');
  return `https://www.youtube.com/watch?v=${id}`;
}
async function loadUsage() {
  if (loaded) return;
  try { for (const [key, value] of Object.entries(JSON.parse(await readFile(usageFile(), 'utf8')))) if (/^\d{4}-\d\d-\d\d:(gemini|groq)$/.test(key)) usage.set(key, Number(value) || 0); }
  catch (cause) { if (cause.code !== 'ENOENT') throw cause; }
  loaded = true;
}
async function reserve(provider) {
  const operation = reservation.then(async () => {
    await loadUsage();
    const key = day() + ':' + provider;
    if ((usage.get(key) || 0) >= limits[provider]) return false;
    usage.set(key, (usage.get(key) || 0) + 1);
    const current = Object.fromEntries([...usage].filter(([k]) => k.startsWith(day() + ':')));
    await mkdir(path.dirname(usageFile()), { recursive: true });
    await writeFile(usageFile(), JSON.stringify(current), { mode: 0o600 });
    return true;
  });
  reservation = operation.catch(() => {});
  return operation;
}

async function status() {
  await reservation;
  await loadUsage();
  const date = day();
  return Object.fromEntries(['gemini', 'groq'].map(provider => {
    const configured = provider === 'gemini' ? Boolean(process.env.GEMINI_API_KEY?.trim()) : Boolean(process.env.GROQ_API_KEY?.trim());
    const used = usage.get(date + ':' + provider) || 0;
    return [provider, { configured, remaining: configured ? Math.max(0, limits[provider] - used) : 0, dailyCap: limits[provider],
      ...(provider === 'gemini' ? { youtubeUrlAnalysisAvailable: youtubeUrlAnalysisAvailable() } : {}) }];
  }));
}

async function generate({ prompt, system, schema, images = [], audio = '', videoUrl = '', model = 'auto', maxOutputTokens = 1800 }) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 14000) throw error(400, 'AI 输入长度无效');
  if (images.length > 8) throw error(400, '最多分析 8 张关键帧');
  const safeVideoUrl = youtubeUrl(videoUrl);
  if (safeVideoUrl && !youtubeUrlAnalysisAvailable())
    throw error(503, 'YouTube 链接分析尚未完成免费额度核验；请补充 MP4 后拆解');
  if (safeVideoUrl && (images.length || audio || model === 'groq')) throw error(400, 'YouTube 链接分析仅支持 Gemini 单视频输入');
  if (active >= 2) throw error(429, 'AI 正在处理其他任务，请稍后再试');
  const order = model === 'auto' ? ['gemini', 'groq'] : [model];
  if (order.some(x => !['gemini', 'groq'].includes(x))) throw error(400, '不支持的免费模型');
  active++;
  let last;
  try {
    for (const provider of order) {
      if (provider === 'groq' && (images.length || audio || safeVideoUrl)) continue;
      const key = provider === 'gemini' ? process.env.GEMINI_API_KEY?.trim() : process.env.GROQ_API_KEY?.trim();
      if (!key) continue;
      for (let attempt = 0; attempt < (provider === 'gemini' ? 3 : 1); attempt++) {
        if (!await reserve(provider)) { last = error(429, '今日工作台调用上限已达，任务已暂停'); break; }
        try {
          const result = provider === 'gemini'
            ? await gemini({ key, prompt, system, schema, images, audio, videoUrl: safeVideoUrl, maxOutputTokens })
            : await groq({ key, prompt, system, schema, maxOutputTokens });
          return { ...result, provider };
        } catch (cause) {
          last = cause;
          if (![429, 502, 503].includes(cause.status)) throw cause;
          if (provider !== 'gemini' || cause.upstreamStatus !== 503 || attempt === 2) break;
          await new Promise(resolve => setTimeout(resolve, 800 * 2 ** attempt));
        }
      }
    }
    throw last || error(503, '后台尚未配置可用的免费 AI 服务');
  } finally { active--; }
}

async function gemini({ key, prompt, system, schema, images, audio, videoUrl, maxOutputTokens }) {
  const model = 'gemini-3.1-flash-lite';
  const parts = [{ text: prompt }];
  if (videoUrl) parts.push({ fileData: { fileUri: videoUrl } });
  for (const file of images) {
    const bytes = await readFile(file);
    if (bytes.length > 3 * 1024 * 1024) throw error(413, '关键帧超过 3 MB');
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: bytes.toString('base64') } });
  }
  if (audio) {
    const bytes = await readFile(audio);
    if (bytes.length > 3 * 1024 * 1024) throw error(413, '参考音频超过分析上限');
    parts.push({ inlineData: { mimeType: 'audio/mpeg', data: bytes.toString('base64') } });
  }
  let response;
  try {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(55_000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', ...(schema ? { responseJsonSchema: schema } : {}), maxOutputTokens } })
    });
  } catch { throw error(502, 'Gemini 暂时无法连接'); }
  if (response.status === 429) throw error(429, 'Gemini 免费额度或调用频率已达上限');
  if ([401, 403].includes(response.status)) throw error(503, 'Gemini 后台凭据不可用');
  if (response.status === 503) throw Object.assign(error(503, 'Gemini 服务暂时繁忙（HTTP 503）；工作台已自动重试，请稍后再试'), { upstreamStatus: 503 });
  if (!response.ok) throw error(502, 'Gemini 调用失败（HTTP ' + response.status + '）');
  const result = await response.json();
  const candidate = result.candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw error(502, 'Gemini 没有返回完整结果');
  const raw = candidate.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
  try { return { value: JSON.parse(raw), model }; } catch { throw error(502, 'Gemini 返回格式无效'); }
}

async function groq({ key, prompt, system, schema, maxOutputTokens }) {
  const model = 'openai/gpt-oss-20b';
  let response;
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, temperature: 0.5, max_completion_tokens: maxOutputTokens,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system + '\nReturn a JSON object only.' }, { role: 'user', content: prompt }] })
    });
  } catch { throw error(502, 'Groq 暂时无法连接'); }
  if (response.status === 429) throw error(429, 'Groq 免费额度或调用频率已达上限');
  if ([401, 403].includes(response.status)) throw error(503, 'Groq 后台凭据不可用');
  if (!response.ok) throw error(502, 'Groq 调用失败（HTTP ' + response.status + '）');
  const result = await response.json();
  try { return { value: JSON.parse(result.choices?.[0]?.message?.content || ''), model }; }
  catch { throw error(502, 'Groq 返回格式无效'); }
}

module.exports = { generate, status };
