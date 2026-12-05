'use strict';

// Optional paid reference-video executor. Not exposed to users until a real
// provider account, a per-job quote, and an explicit confirmation are present.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);
const MODEL = 'fal-ai/wan/v2.7/reference-to-video';
const error = (message, status = 422) => Object.assign(new Error(message), { status });
const quotes = new Map();
let activeJobs = 0;

function enabled() {
  const cap = Number(process.env.WORKBENCH_PAID_VIDEO_MAX_USD);
  return process.env.WORKBENCH_PAID_VIDEO_ENABLED === '1' && Boolean(process.env.FAL_KEY?.trim()) &&
    Number.isFinite(cap) && cap > 0 && cap <= 10;
}
async function inspectSource(file, ffprobe) {
  const resolved = path.resolve(file);
  const stat = await fs.stat(resolved);
  if (!stat.isFile() || stat.size > 100 * 1024 * 1024) throw error('参考素材超过大小上限');
  const head = Buffer.alloc(8);
  const handle = await fs.open(resolved, 'r');
  try { await handle.read(head, 0, 8, 0); } finally { await handle.close(); }
  const png = head.equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const jpeg = head[0] === 0xff && head[1] === 0xd8;
  if (png || jpeg) {
    if (stat.size > 20 * 1024 * 1024) throw error('参考图片须不超过 20 MB');
    return { type:'image', contentType:png ? 'image/png' : 'image/jpeg', seconds:0, bytes:stat.size };
  }
  if (head.toString('ascii', 4, 8) !== 'ftyp') throw error('参考素材须为 MP4、PNG 或 JPEG');
  const { stdout } = await exec(ffprobe, ['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',resolved],
    { windowsHide:true, timeout:10000 });
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 10) throw error('请先从原视频选取 1–10 秒的参考镜头');
  return { type:'video', contentType:'video/mp4', seconds, bytes:stat.size };
}
async function currentPrice(key, get = fetch) {
  const url = 'https://api.fal.ai/v1/models/pricing?endpoint_id=' + encodeURIComponent(MODEL);
  const response = await get(url, { headers:{ Authorization:'Key ' + key }, signal:AbortSignal.timeout(10000) });
  if (!response.ok) throw error('无法核对视频服务的当前价格，已暂停任务', 503);
  const row = (await response.json()).prices?.find(item => item.endpoint_id === MODEL);
  if (!row || row.currency !== 'USD' || !/^seconds?$/.test(row.unit) ||
      !Number.isFinite(row.unit_price) || row.unit_price <= 0)
    throw error('视频服务的计费方式发生变化，已暂停任务', 503);
  return row.unit_price;
}
function makeExecutor({ ffprobe, priceLookup = currentPrice, clientFactory = async () => (await import('@fal-ai/client')).fal,
  download = fetch } = {}) {
  if (!ffprobe) throw error('缺少 FFprobe 路径');
  async function quote({ workspaceId, referenceFile, prompt, duration = 5, ratio = '16:9', resolution = '720p',
    rightsConfirmed = false, maxUsd }) {
    if (!enabled()) throw error('参考视频生成服务尚未由管理员启用', 503);
    if (!workspaceId || !rightsConfirmed) throw error('请先确认参考素材使用权');
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 5000) throw error('视频制作需求无效');
    if (!Number.isInteger(duration) || duration < 2 || duration > 10) throw error('样片时长须为 2–10 秒');
    if (!['16:9','9:16','1:1','4:3','3:4'].includes(ratio) || !['720p','1080p'].includes(resolution)) throw error('不支持的输出规格');
    if (!Number.isFinite(maxUsd) || maxUsd <= 0 || maxUsd > 10) throw error('请设置不超过 10 美元的单任务费用上限');
    if (maxUsd > Number(process.env.WORKBENCH_PAID_VIDEO_MAX_USD)) throw error('本次费用上限超过管理员设置');
    const source = await inspectSource(referenceFile, ffprobe);
    const sourceHash = createHash('sha256').update(await fs.readFile(referenceFile)).digest('hex');
    const unitPrice = await priceLookup(process.env.FAL_KEY.trim());
    // Fal currently bills both reference input and generated output duration.
    const estimatedUsd = Math.ceil((source.seconds + duration) * unitPrice * 100) / 100;
    if (estimatedUsd > maxUsd) throw error(`预计费用 $${estimatedUsd.toFixed(2)} 超过本次上限 $${maxUsd.toFixed(2)}`);
    const id = randomUUID();
    quotes.set(id, { workspaceId, referenceFile:path.resolve(referenceFile), sourceHash, source, prompt, duration, ratio, resolution,
      rightsConfirmed, maxUsd, estimatedUsd, unitPrice, expires:Date.now()+10*60*1000, used:false });
    return { quoteId:id, model:MODEL, estimatedUsd, maxUsd, unit:'USD', sourceType:source.type, sourceSeconds:source.seconds,
      outputSeconds:duration, expiresAt:new Date(Date.now()+10*60*1000).toISOString() };
  }
  async function execute({ workspaceId, quoteId, confirmed, outputFile }) {
    validateQuote({ workspaceId, quoteId, confirmed });
    const q = quotes.get(quoteId);
    // Recheck the provider rate before any paid submission. A changed rate requires a new quote.
    const price = await priceLookup(process.env.FAL_KEY.trim());
    if (price !== q.unitPrice) throw error('服务价格已变化，请重新报价');
    const currentSource = await inspectSource(q.referenceFile, ffprobe);
    if (currentSource.bytes !== q.source.bytes || currentSource.seconds !== q.source.seconds ||
        createHash('sha256').update(await fs.readFile(q.referenceFile)).digest('hex') !== q.sourceHash)
      throw error('报价后参考素材发生变化，请重新报价');
    if (activeJobs >= 1) throw error('已有参考视频生成任务正在运行，请稍后重试', 429);
    q.used = true; activeJobs++;
    try {
      const fal = await clientFactory();
      fal.config({ credentials:process.env.FAL_KEY.trim() });
      const bytes = await fs.readFile(q.referenceFile);
      const suffix = q.source.contentType === 'image/png' ? '.png' : q.source.type === 'image' ? '.jpg' : '.mp4';
      const sourceUrl = await fal.storage.upload(new File([bytes], 'reference'+suffix, {type:q.source.contentType}));
      const referenceField = q.source.type === 'video' ? { reference_video_urls:[sourceUrl] } : { reference_image_urls:[sourceUrl] };
      const generated = await fal.subscribe(MODEL, { input:{prompt:q.prompt,...referenceField,
        aspect_ratio:q.ratio,resolution:q.resolution,duration:q.duration,enable_safety_checker:true} });
      const resultUrl = new URL(generated.data?.video?.url || '');
      if (resultUrl.protocol !== 'https:' || !/(^|\.)fal\.media$/.test(resultUrl.hostname))
        throw error('视频服务返回了不受信任的结果地址', 502);
      const response = await download(resultUrl, { signal:AbortSignal.timeout(60000), redirect:'error' });
      if (!response.ok || !/^video\/mp4/.test(response.headers.get('content-type') || ''))
        throw error('视频服务结果无法下载', 502);
      const declared = Number(response.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > 100*1024*1024) throw error('视频服务结果超过大小上限', 502);
      const chunks = []; let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 100*1024*1024) throw error('视频服务结果超过大小上限', 502);
        chunks.push(chunk);
      }
      const resultBytes = Buffer.concat(chunks);
      if (resultBytes.length < 10000 || resultBytes.length > 100*1024*1024 || resultBytes.toString('ascii',4,8)!=='ftyp')
        throw error('视频服务结果不是有效的 MP4', 502);
      await fs.mkdir(path.dirname(outputFile), {recursive:true});
      await fs.writeFile(outputFile, resultBytes, {flag:'wx'});
      return { file:outputFile, requestId:generated.requestId, estimatedUsd:q.estimatedUsd,
        provider:'fal', model:MODEL, verifiedVisualMatch:false };
    } finally { activeJobs--; }
  }
  function validateQuote({ workspaceId, quoteId, confirmed }) {
    const q = quotes.get(quoteId);
    if (!enabled()) throw error('参考视频生成服务尚未启用', 503);
    if (!confirmed || !q || q.workspaceId !== workspaceId || q.used || Date.now()>q.expires)
      throw error('需要当前工作区对本次费用报价明确确认');
    return { estimatedUsd:q.estimatedUsd, maxUsd:q.maxUsd, model:MODEL };
  }
  return { enabled, quote, validateQuote, execute };
}
module.exports = { MODEL, makeExecutor };
