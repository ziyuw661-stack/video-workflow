# ORIN 工作台

独立的 ORIN 多账号工作台。每台电脑运行自己的本机实例。本仓库保存应用代码、测试、公开演示素材和空白配置模板；各电脑上的账号、授权、视频、统计及媒体保存在各自的数据目录中，不会因 Git 拉取而互相同步。

## 本机运行

新 Mac 可使用可双击的本机安装包；安装、个人数据迁移和授权配置步骤见 [MAC_INSTALL.md](MAC_INSTALL.md)。安装包可由 `scripts/build-mac-installer.py` 从已跟踪代码构建，个人数据不会被放入通用包。

需要 Node.js。按需要安装 `npm ci`，将 `.env.example` 复制为 `.env`，填写当前机器的配置，然后运行：

```bash
node server.js
```

默认只监听 `127.0.0.1`，此地址只属于当前电脑。使用 `WORKBENCH_TEAM_DIR` 指向当前电脑的数据目录；本机自助注册时设置 `WORKBENCH_LOCAL_SIGNUP=1`。当前电脑已有的个人数据可用下述迁移工具恢复到新电脑。若将来选择集中式团队服务，另需 HTTPS 域名、反向代理和 `WORKBENCH_TEAM_ORIGIN`。

视频制作脚本在 `workflow-runtime/`，随代码一同版本化。真实渲染还需在各机器安装 Python 依赖、FFmpeg/FFprobe、所选语音模型，以及使用网页视频解析时的 yt-dlp。Mac 上可用系统命令，Windows 可用 `WORKBENCH_FFMPEG` 指向工具目录；用 `WORKBENCH_VOICES_DIR` 指向已安装的模型目录。二进制工具和模型文件不放入 Git。

## YouTube 授权与数据

每台电脑本机运行时，项目所有者先在同一个 Google Cloud 项目创建一次「桌面应用」OAuth 客户端，启用所需 YouTube API，配置授权同意页及测试用户或正式发布状态。把下载的客户端 JSON 放到该电脑的 `.video-private/youtube-desktop-client.json`，也可通过 `WORKBENCH_YOUTUBE_DESKTOP_CLIENT` 指向它。各电脑可使用同一应用客户端配置，但每位使用者必须分别登录 Google 并同意授权。桌面客户端按 Google 规定是公开客户端，授权流程使用本机回环地址和 PKCE；此配置仍不含个人刷新令牌。具体步骤见 `YOUTUBE_CONNECT.md`。

若运行集中式 HTTPS 服务，继续使用「Web 应用」OAuth 客户端：由 `WORKBENCH_YOUTUBE_WEB_CLIENT` 指向私有 JSON，并登记精确回调地址。每位成员点击“连接 YouTube”授权自己的频道；Analytics 只读范围需另行同意。令牌在本机 `WORKBENCH_TEAM_DIR/members/<成员 ID>/private/` 中按成员隔离，同步和回填只读写对应成员的工作区。支持范围及未取得的指标见 `YOUTUBE_CONNECT.md`、`YOUTUBE_ANALYTICS_STAGE2.md`。

## 迁移与安全

Git 克隆只获得代码。个人数据、历史快照、媒体、OAuth 令牌和真实环境变量须经私有迁移流程转移，不能提交到本仓库。`scripts/export-personal-migration.js` 和 `scripts/restore-personal-migration.js` 用于管理员迁移到新目录；迁移包本身含敏感数据，应私下传输。恢复前备份目标机器已有数据。

数据库把共享素材与成员工作区分开；内置公开风格随代码提供，成员个人风格保存在各自工作区。每台电脑的共享素材也是独立副本；只拉代码不会自动同步其他电脑的素材变更。恢复后应核对账号、视频、审核、每日统计和媒体，再重新开启定时任务。

## 验证

```bash
node --test *.test.js
```

自动化测试验证代码路径；Google 授权、真实同步和页面展示仍需在有授权的部署环境验收。
