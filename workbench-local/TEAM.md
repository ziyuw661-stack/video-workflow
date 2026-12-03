# 团队工作台测试版

这台电脑当前只使用一个 ORIN 工作台：运行 `workbench-local/start.bat`，地址为 `http://127.0.0.1:3015/`。登录后的业务数据保存在 `.team-private/local-accounts/`。直接运行 `node workbench-local/server.js` 会启动旧的单机模式和另一份数据，不能作为日常入口。团队服务按单实例运行。

## AI 密钥与额度

管理员在后台配置 `GEMINI_API_KEY`，普通成员登录后使用，无需申请密钥。服务端也可读取本机 `.env`，但不向前端返回密钥。当前同一服务进程共用每日 Gemini 200 次、Groq 30 次的应用层上限；这只是防超量保护，管理员仍需确认云端项目处于免费层。额度耗尽时暂停相关任务，不自动产生付费调用。

## 本机试用

在 Windows 运行 `workbench-local/start.bat`，打开 [本机账号登录页](http://127.0.0.1:3015/)。首次使用点「没有账号？立即注册」，填写姓名、邮箱和自设密码。账号和数据保存在当前电脑，邮箱用作本机登录名。启动脚本会在服务已运行时直接打开现有页面，不再启动第二个进程。也可设置 `WORKBENCH_LOCAL_SIGNUP=1` 后启动服务，服务只接受配置的本机 127.0.0.1 地址。

## 邀请制团队版试用

在包含 `workbench-local` 的目录运行以下 PowerShell 命令。首次启动时，把示例邮箱换成你的邮箱。

```powershell
$env:WORKBENCH_PORT = '3012'
$env:WORKBENCH_TEAM_DIR = Join-Path (Get-Location) 'workbench-local/.team-private'
$env:WORKBENCH_TEAM_OWNER = 'owner@example.com'
node workbench-local/server.js
```

在这台电脑上打开启动日志里的一次性管理员注册链接，填写配置的邮箱、姓名和至少 12 位的密码。登录后在右上角的个人菜单填写成员邮箱，生成链接并私下发送到该邮箱。链接只能用指定邮箱注册一次，72 小时有效。测试版由管理员发送链接。注册完成后，成员以邮箱和自己设置的密码登录。

## 迁移现有记录

在用**全新的团队目录**首次启动前，可额外指定下列变量。已有团队实例启动时忽略这些变量。

```powershell
$env:WORKBENCH_TEAM_IMPORT_DATA = (Resolve-Path 'workbench-local/data.json').Path
$env:WORKBENCH_TEAM_IMPORT_MEDIA = (Resolve-Path 'workbench-local/video-output').Path
```

服务会复制历史记录和成片至管理员工作区，保留原文件。迁移时暂停周期计划和未完成的生成，取消等待中的上传。之前正在上传的记录需要核实平台回执。个人授权文件需在服务器上为所属工作区单独配置，迁移步骤不会复制 OAuth 或其他密钥。已有脚本应放到所属成员的私有脚本目录。

共用素材库从仓库的 `data.example.json` 初始化，也可通过 `WORKBENCH_TEAM_MATERIAL_SEED` 指定团队版共享素材种子。原本地素材记录保留在原文件。团队成员能一起新增、修改和删除共享素材，用素材创建的排期仍归成员个人。

## 同一团队网址

服务器仍绑定 `127.0.0.1`。在托管机器上配置单实例常驻运行、私有持久存储与 HTTPS 反向代理。设置 `WORKBENCH_TEAM_ORIGIN` 为完整 HTTPS 源地址，例如 `https://video.example.com`，代理转发到本机端口并保留该域名的 `Host`。

在 Windows 使用 Cloudflare 临时隧道时，可以用 `node workbench-local/team-tunnel.js <本机配置路径>` 接管已有实例。配置保存在 `.team-private/`，包含本机绝对路径 `teamDir`、`cloudflared`，端口 `teamPort`、`localPort`，以及当前的 `current.origin`、`current.tunnelPid`、`current.teamPid`。管理进程恢复隧道后会用同一个团队目录重启后台，并把新地址写入单机头像菜单。电脑重启后需重新启动管理进程。网址变化后浏览器需要重新登录，已发出的邀请链接需要更换网址。

Google 表格沿用原来的只读授权和后台 5 分钟刷新。服务器上使用有共享表访问权限的账号完成一次授权，授权文件保存在 `workbench-local/.video-private/`，成员读取服务返回的素材。表格源文件与原有定时任务继续按原来的方式维护。

成员的业务数据由服务端按登录身份选择，成片、制作脚本与 YouTube 授权分别在团队目录的 `members/<成员编号>/video-output`、`scripts` 和 `private` 下。仅服务器管理员应有团队数据目录的文件访问权限。

GitHub 用来分发代码。团队数据、业务备份、OAuth 凭据和成片留在私有存储，不纳入 Git。

## 运行回归测试

```powershell
node --test workbench-local/team-workspaces.test.js
```

测试用临时数据验证邮箱邀请、登录、退出、共享素材、管理员历史导入、跨成员数据和成片隔离。实际 Google 授权与托管域名需在部署环境验证。
