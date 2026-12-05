'use strict';
// One-time, idempotent import of the three publication records supplied on 2026-12-02.
// Stop the 3015 team server before --apply; it keeps the workspace in memory.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const sourceFile = path.join(root, 'data.json');
const teamFile = path.join(root, '.team-private', 'local-accounts', 'team.json');
const ids = ['Z9iCXIFzqkQ', 'qtbhif34fE0', 'L-A9KeCmEeI'];

async function main() {
  const [sourceBytes, teamBytes] = await Promise.all([fs.readFile(sourceFile), fs.readFile(teamFile)]);
  const source = JSON.parse(sourceBytes), team = JSON.parse(teamBytes);
  const owners = team.users.filter(user => user.role === 'owner');
  if (owners.length !== 1) throw new Error('无法唯一确定团队工作区所有者');
  const workspace = team.workspaces[owners[0].id];
  if (!workspace || !workspace.accounts.some(account => account.id === 5 && account.platform === 'YouTube')) {
    throw new Error('目标工作区缺少 Options Navigator 的 YouTube 账号');
  }
  let nextId = Math.max(workspace.seq || 1,
    ...['accounts','videos','tasks','materials','pool','revenues','dailyStats','reviews','reviewQueue','checklist']
      .flatMap(key => (workspace[key] || []).map(row => (Number.isSafeInteger(row.id) ? row.id + 1 : 1))));
  let queueAdded = 0, metricsAdded = 0;
  for (const id of ids) {
    const url = `https://www.youtube.com/watch?v=${id}`;
    const matches = source.reviewQueue.filter(row => row.youtube_url === url && row.account_id === 5 && row.status === 'published');
    if (matches.length !== 1 || !matches[0].publishedAt || !matches[0].description) throw new Error(`来源发布资料不完整：${id}`);
    const publication = matches[0];
    if (!workspace.reviewQueue.some(row => row.youtube_url === url)) {
      workspace.reviewQueue.push({ ...structuredClone(publication), id: nextId++ });
      queueAdded++;
    }
    const metrics = source.videos.find(row => row.account_id === 5 && row.title === publication.title && row.date === publication.generated_date);
    if (!metrics) throw new Error(`缺少对应的播放数据：${id}`);
    if (!workspace.videos.some(row => row.account_id === 5 && row.title === metrics.title && row.date === metrics.date)) {
      workspace.videos.push({ ...structuredClone(metrics), id: nextId++ });
      metricsAdded++;
    }
  }
  workspace.seq = nextId;
  console.log(`待补入：平台记录 ${queueAdded} 条，播放数据 ${metricsAdded} 条；原有记录保持不变。`);
  if (!queueAdded && !metricsAdded || !process.argv.includes('--apply')) return;
  const backup = `${teamFile}.bak-publications-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  await fs.copyFile(teamFile, backup);
  const current = await fs.readFile(teamFile);
  if (!current.equals(teamBytes)) throw new Error('团队数据已被并发修改，未写入；请重新运行');
  const temp = path.join(path.dirname(teamFile), randomUUID() + '.tmp');
  try {
    await fs.writeFile(temp, JSON.stringify(team), { flag: 'wx', mode: 0o600 });
    await fs.rename(temp, teamFile);
  } finally { await fs.rm(temp, { force: true }); }
  console.log(`已写入团队工作区。原文件备份：${backup}`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
