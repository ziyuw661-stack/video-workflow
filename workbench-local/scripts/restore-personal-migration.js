'use strict';
// Restore an owner-only ORIN archive into a NEW directory. Never merge into a live store.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);

async function restore(archive, destination) {
  if (!archive || !destination) throw new Error('用法：node restore-personal-migration.js <迁移包.tar.gz> <新的空数据目录>');
  const input = path.resolve(archive), target = path.resolve(destination);
  if (!(await fs.stat(input)).isFile()) throw new Error('迁移包不是文件');
  if (await fs.access(target).then(() => true, () => false))
    throw new Error('目标目录已经存在；请选择新的目录，避免覆盖 Mac 上的现有数据');
  const { stdout: listing } = await run('tar', ['-tzf', input], { maxBuffer: 16 * 1024 * 1024 });
  const entries = listing.split(/\r?\n/).filter(Boolean).map(row => row.replace(/^\.\//, ''));
  const ids = [...new Set(entries.map(row => /^members\/([0-9a-f-]{36})(?:\/|$)/.exec(row)?.[1]).filter(Boolean))];
  if (ids.length !== 1 || !entries.includes('team.json') || !entries.includes('restore-personal-migration.js') ||
    entries.some(row => row.includes('\\') || row.startsWith('/') || row.split('/').includes('..') ||
      !['team.json', 'restore-personal-migration.js'].includes(row) &&
      !row.startsWith('members/' + ids[0] + '/'))) throw new Error('迁移包包含不允许的路径');
  const { stdout: detailed } = await run('tar', ['-tvzf', input], { maxBuffer: 16 * 1024 * 1024 });
  if (detailed.split(/\r?\n/).some(row => /^[lh]/.test(row)))
    throw new Error('迁移包包含链接文件，已拒绝恢复');
  const parent = path.dirname(target);
  await fs.mkdir(parent, { recursive: true });
  const stage = await fs.mkdtemp(path.join(parent, '.orin-restore-'));
  try {
    await run('tar', ['-xzf', input, '-C', stage], { maxBuffer: 2 * 1024 * 1024 });
    const db = JSON.parse(await fs.readFile(path.join(stage, 'team.json'), 'utf8'));
    if (db.users?.length !== 1 || db.users[0].id !== ids[0] || db.users[0].role !== 'owner' ||
      Object.keys(db.workspaces || {}).length !== 1 || !db.workspaces[ids[0]] ||
      !Array.isArray(db.materials) || db.sessions?.length || db.invites?.length)
      throw new Error('迁移包数据库结构或账号归属不匹配');
    async function checkTree(folder) {
      for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
        const file = path.join(folder, entry.name), stat = await fs.lstat(file);
        if (stat.isSymbolicLink() || (stat.isFile() && stat.nlink > 1)) throw new Error('迁移包含链接文件');
        if (stat.isDirectory()) await checkTree(file);
      }
    }
    await checkTree(stage);
    await fs.rm(path.join(stage, 'restore-personal-migration.js'));
    await fs.rename(stage, target);
    return { target, owner: db.users[0].email, mediaFiles: entries.filter(row => row.startsWith('members/' + ids[0] + '/') && !row.endsWith('/')).length };
  } catch (error) { await fs.rm(stage, { recursive: true, force: true }); throw error; }
}

if (require.main === module) restore(process.argv[2], process.argv[3])
  .then(result => console.log(JSON.stringify(result)))
  .catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { restore };
