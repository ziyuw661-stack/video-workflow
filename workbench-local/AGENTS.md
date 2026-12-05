# ORIN 工作台协作说明

本仓库是 ORIN 工作台的独立代码源。入口为 `server.js`，前端是 `index.html`、`app.js`、`pages.js` 等，视频制作脚本在 `workflow-runtime/`。

- 代码、测试、空白配置模板和公开演示素材可以版本化。`.env`、OAuth 客户端密钥、用户令牌、`team.json`、`data.json`、个人素材、模型、输出视频和迁移压缩包不得提交。
- `WORKBENCH_TEAM_DIR` 中的 `workspaces[成员 ID]` 与 `members/<成员 ID>/private` 是成员隔离边界。共享素材在 `materials`；个人风格保存在成员工作区。修改数据读写时保留这个边界。
- YouTube 回填必须按成员账号、频道 ID 和视频 ID 校验。保留人工复盘及历史日期快照，不把累计播放量当每日增量。Analytics 只读范围与收益授权分开。
- 先运行 `node --test`，并对受影响的真实外部流程标明尚未验收的部分。不要把模拟响应称为真实平台验收。
- 不要未经用户授权发布视频、启用自动发布或重建 YouTube Reporting 任务。外部二进制工具和模型必须在部署机器上安装，不能随 Git 代码假定已存在。
