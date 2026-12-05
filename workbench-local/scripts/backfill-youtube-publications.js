'use strict';
// Run only after the three supplied publication records have already been imported.
const fs = require('node:fs/promises');
const path = require('node:path');

const port = Number(process.env.WORKBENCH_PORT || 3011);
const origin = `http://127.0.0.1:${port}`;
const file = path.resolve(process.env.WORKBENCH_DATA || path.join(__dirname, '..', 'data.json'));
const publications = [
  ['Z9iCXIFzqkQ', '2026-11-27T02:13:00.000Z', '烧录字幕及 subs_v8.srt'],
  ['qtbhif34fE0', '2026-11-27T17:00:00.000Z', 'YouTube Studio 手动上传的 SRT 字幕轨'],
  ['L-A9KeCmEeI', '2026-11-30T15:00:00.000Z', 'YouTube Studio 手动上传 220 条 SRT，另有自动字幕']
];

async function main() {
  const response = await fetch(origin + '/api/data');
  if (!response.ok) throw new Error(`工作台数据读取失败：${response.status}`);
  const etag = response.headers.get('etag');
  const data = await response.json();
  if (!etag || !Array.isArray(data.reviewQueue) || !Array.isArray(data.videos)) throw new Error('工作台数据格式不完整');
  let changed = 0;
  for (const [id, publishedAt, subtitles] of publications) {
    const url = `https://www.youtube.com/watch?v=${id}`;
    const matches = data.reviewQueue.filter(row => row.account_id === 5 && row.youtube_url === url && row.status === 'published');
    if (matches.length !== 1 || !matches[0].description || !matches[0].tags) throw new Error(`缺少唯一的已发布记录或发布包：${id}`);
    const row = matches[0];
    const video = data.videos.find(item => item.account_id === 5 && item.title === row.title);
    if (!video) throw new Error(`缺少对应的数据记录：${id}`);
    if (row.publishedAt === publishedAt && row.subtitles === subtitles) continue;
    row.publishedAt = publishedAt;
    row.subtitles = subtitles;
    changed++;
  }
  if (!changed) return console.log('三条记录的公开时间、视频链接及发布包均已补全，无需修改。');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = `${file}.bak-publications-${stamp}`;
  await fs.copyFile(file, backup);
  const saved = await fetch(origin + '/api/data', { method: 'PUT', headers: { Origin: origin,
    'Content-Type': 'application/json', 'If-Match': etag }, body: JSON.stringify(data) });
  if (!saved.ok) throw new Error(`未写入工作台（${saved.status}）：${await saved.text()}；备份位于 ${backup}`);
  console.log(`已补全 ${changed} 条公开记录；原数据备份：${backup}`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
