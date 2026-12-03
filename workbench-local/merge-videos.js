'use strict';
// 工作台视频补录合并脚本
// 用法：把本文件和 new-entries.json 一起拷进工作台文件夹（data.json 旁边），
// 在那个文件夹里运行：node merge-videos.js
// 只做一件事：把 new-entries.json 里的 3 条待审核队列记录（状态=已发布）
// 和 3 条已发布视频记录追加进 data.json，不动其他任何数据。
//   - id 用 data.json 自己的 seq 分配，不会和你已有的数据撞号
//   - 已存在（队列同标题 / 视频同账号同标题同日）就跳过，重复跑也不会翻倍
//   - 写之前先把 data.json 备份成 data.json.bak-YYYYMMDD-HHmmss
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const DATA_FILE = path.join(DIR, 'data.json');
const ENTRIES_FILE = path.join(DIR, 'new-entries.json');

function fail(msg) { console.error('失败：' + msg); process.exit(1); }

if (!fs.existsSync(DATA_FILE)) fail('找不到 data.json，请把这两个文件放到工作台文件夹里（data.json 旁边）再跑。');
if (!fs.existsSync(ENTRIES_FILE)) fail('找不到 new-entries.json，两个文件要放在同一个文件夹里。');

let data, entries;
try { data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
catch (e) { fail('data.json 解析失败：' + e.message + '；没改任何东西。'); }
try { entries = JSON.parse(fs.readFileSync(ENTRIES_FILE, 'utf8')); }
catch (e) { fail('new-entries.json 解析失败：' + e.message); }
if (!data || typeof data !== 'object' || !Array.isArray(data.accounts)) {
  fail('data.json 格式不对：缺少 accounts 数组，已拒绝写入，旧文件未动。');
}

data.reviewQueue = data.reviewQueue || [];
data.videos = data.videos || [];
if (typeof data.seq !== 'number') {
  let maxId = 0;
  ['accounts', 'videos', 'tasks', 'materials', 'reviewQueue', 'dailyStats', 'revenues']
    .forEach(function (k) {
      (data[k] || []).forEach(function (r) {
        if (typeof r.id === 'number' && r.id > maxId) maxId = r.id;
      });
    });
  data.seq = maxId + 1;
}
const nextId = function () { return data.seq++; };

let addedQ = 0, skipQ = 0, addedV = 0, skipV = 0;
(entries.reviewQueue || []).forEach(function (rec) {
  const dup = data.reviewQueue.some(function (q) { return q.title === rec.title; });
  if (dup) { skipQ++; return; }
  data.reviewQueue.push(Object.assign({ id: nextId() }, rec));
  addedQ++;
});
(entries.videos || []).forEach(function (rec) {
  const dup = data.videos.some(function (v) {
    return v.account_id === rec.account_id && v.title === rec.title && v.date === rec.date;
  });
  if (dup) { skipV++; return; }
  data.videos.push(Object.assign({ id: nextId() }, rec));
  addedV++;
});

if (addedQ === 0 && addedV === 0) {
  console.log('没有新内容：3 条队列 + 3 条视频都已在库里（跳过 ' + skipQ + ' 条队列、' + skipV + ' 条视频），data.json 未动。');
  process.exit(0);
}

// 备份 + 原子写入（先写临时文件，写完再重命名，和工作台 server.js 同款做法）
const stamp = new Date();
const pad = function (n) { return String(n).padStart(2, '0'); };
const bak = DATA_FILE + '.bak-' + stamp.getFullYear() + pad(stamp.getMonth() + 1) + pad(stamp.getDate())
  + '-' + pad(stamp.getHours()) + pad(stamp.getMinutes()) + pad(stamp.getSeconds());
fs.copyFileSync(DATA_FILE, bak);
const tmp = DATA_FILE + '.tmp-' + process.pid;
fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
fs.renameSync(tmp, DATA_FILE);
console.log('完成：队列新增 ' + addedQ + ' 条（跳过 ' + skipQ + ' 条），已发布视频新增 ' + addedV + ' 条（跳过 ' + skipV + ' 条）。');
console.log('旧 data.json 已备份到 ' + path.basename(bak) + '。刷新 http://127.0.0.1:3015/#automation 查看。');
