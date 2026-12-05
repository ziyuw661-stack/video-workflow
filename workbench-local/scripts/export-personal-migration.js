'use strict';
// Export the local owner's data without a browser session. The archive is sensitive.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { openTeam } = require('../team-workspaces');

async function exportPersonal(root, destination) {
  if (!root || !destination) throw new Error('用法：node export-personal-migration.js <团队数据目录> <新迁移包.tar.gz>');
  const teamRoot = path.resolve(root), output = path.resolve(destination);
  await fs.stat(path.join(teamRoot, 'team.json'));
  if (await fs.access(output).then(() => true, () => false)) throw new Error('迁移包已存在，不能覆盖');
  const team = await openTeam(teamRoot, 'http://127.0.0.1:3015', true);
  const owners = team.memberIds().filter(id => {
    try { return Boolean(team.migrationSnapshot(id)); } catch { return false; }
  });
  if (owners.length !== 1) throw new Error('必须恰好有一个管理员账号');
  const id = owners[0], snapshot = team.migrationSnapshot(id);
  const memberDir = path.join(teamRoot, 'members', id);
  if (!(await fs.stat(memberDir)).isDirectory()) throw new Error('个人媒体目录不存在');
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-migration-'));
  const temp = output + '.partial';
  try {
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(path.join(stage, 'team.json'), JSON.stringify(snapshot), { mode: 0o600 });
    await fs.copyFile(path.join(__dirname, 'restore-personal-migration.js'), path.join(stage, 'restore-personal-migration.js'));
    const child = spawn(process.platform === 'win32' ? 'tar.exe' : 'tar',
      ['-czf', temp, '-C', stage, 'team.json', 'restore-personal-migration.js', '-C', teamRoot, 'members/' + id],
      { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let errorText = '';
    child.stderr.on('data', data => { errorText = (errorText + data).slice(-2000); });
    const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
    if (code !== 0) throw new Error('tar 生成失败：' + errorText);
    await fs.rename(temp, output);
    const hash = createHash('sha256');
    for await (const chunk of require('node:fs').createReadStream(output)) hash.update(chunk);
    return { archive: output, bytes: (await fs.stat(output)).size, sha256: hash.digest('hex'),
      counts: Object.fromEntries(['accounts', 'videos', 'dailyStats', 'reviewQueue'].map(key => [key, snapshot.workspaces[id][key]?.length || 0])) };
  } catch (error) { await fs.rm(temp, { force: true }); throw error; }
  finally { await fs.rm(stage, { recursive: true, force: true }); }
}

if (require.main === module) exportPersonal(process.argv[2], process.argv[3])
  .then(result => console.log(JSON.stringify(result)))
  .catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { exportPersonal };
