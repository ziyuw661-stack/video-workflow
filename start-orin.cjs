'use strict';
const path = require('node:path');
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('请安装 Node.js 22 或更新版本。');
  process.exit(1);
}
const port = Number(process.env.ORIN_LOCAL_PORT || 3015);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('ORIN_LOCAL_PORT 必须是 1024 到 65535 之间的整数。');
  process.exit(1);
}
for (const key of Object.keys(process.env)) {
  if (key.startsWith('WORKBENCH_')) delete process.env[key];
}
try { process.loadEnvFile(path.join(__dirname, 'workbench-local', '.env')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
process.env.WORKBENCH_LOCAL_SIGNUP = '1';
process.env.WORKBENCH_PORT = String(port);
process.env.WORKBENCH_TEAM_DIR = path.join(__dirname, '.orin-local');
process.env.WORKBENCH_DATA = path.join(__dirname, '.orin-local', 'local-data.json');
process.env.WORKBENCH_TEAM_ORIGIN = '';
process.env.WORKBENCH_TEAM_IMPORT_DATA = '';
process.env.WORKBENCH_TEAM_IMPORT_MEDIA = '';
process.env.WORKBENCH_TEAM_MATERIAL_SEED = '';
require('./workbench-local/server.js');
