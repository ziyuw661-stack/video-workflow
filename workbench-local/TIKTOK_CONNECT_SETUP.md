# TikTok 官方账号连接

ORIN 的「连接 TikTok」使用 TikTok Login Kit 授权，后端通过 Display API 同步账号资料与最近 20 条公开视频。它不是 TikTok Studio 的内嵌登录，也不包含自动发布权限。未经真实用户授权和 TikTok 应用审核，界面不会显示已连接或虚构数据。

## 平台配置

1. 在 [TikTok for Developers](https://developers.tiktok.com/) 创建 ORIN 应用，为应用添加 Login Kit 和 Display API。
2. 申请并启用 `user.info.basic`、`user.info.profile`、`user.info.stats`、`video.list`。`user.info.profile` 提供用户名，用于防止把一个 TikTok 账号误绑到另一条 ORIN 运营账号；`user.info.stats` 提供粉丝与公开视频数；`video.list` 提供公开视频和互动量。各范围须获平台批准并由用户授权。
3. 注册与工作台实际网址完全一致的回调地址：本机 3015 为 `http://127.0.0.1:3015/api/tiktok/callback`，本机 3011 为 `http://127.0.0.1:3011/api/tiktok/callback`；团队部署用 `https://你的域名/api/tiktok/callback`。本机地址按 TikTok Desktop Login Kit 配置，使用 PKCE；团队域名按 Web Login Kit 配置。两种应用形态的注册限制不同，必须与 TikTok 开发者后台一致。
   当前公开首页为 https://ziyuw661-stack.github.io/video-workflow/ ，服务条款为 https://ziyuw661-stack.github.io/video-workflow/terms.html ，隐私政策为 https://ziyuw661-stack.github.io/video-workflow/privacy.html 。这三个地址已在浏览器实际打开并填入 ORIN Local Test 沙盒。不要把本机地址当作 Web/Desktop URL。
4. 在 `workbench-local/.env`（已被 `.gitignore` 排除）或服务进程环境变量中配置：

   ```text
   WORKBENCH_TIKTOK_CLIENT_KEY=你的ClientKey
   WORKBENCH_TIKTOK_CLIENT_SECRET=你的ClientSecret
   ```

   本机沙盒 Client Key 已配置。可在本机 PowerShell 运行 `& 'workbench-local/set-tiktok-secret.ps1'`，按隐藏提示粘贴沙盒 Client Secret；不要将密钥发到聊天、提交到 GitHub 或输入前端页面。

5. 重启工作台后，从「账号管理 → 新增账号 → 连接 TikTok」开始授权；已有 TikTok 账号从「管理 TikTok」进入。授权成功后在账号详情查看最近同步的粉丝、视频、播放、点赞、评论和分享；后台约每小时刷新一次，亦可手动刷新。

## 安全与范围

- Client Secret、访问令牌和刷新令牌只保存在后端。团队模式按 ORIN 成员隔离私有目录；浏览器只收到授权 URL、连接状态和业务数据。
- 授权回调校验成员、一次性随机状态及 10 分钟有效期；本机 Desktop 流程额外使用 PKCE。已有运营账号要求授权用户名与主页匹配；不同账号的授权不会互串。
- 读取权限不足、令牌过期、接口失败时显示真实错误，不标记为成功同步。同步数据记录来源与采集时间。断开时尝试调用 TikTok 撤销接口并删除本机令牌；若平台撤销未确认，界面明确提示到 TikTok 已连接应用核查。
- 当前只读取公开账号和视频的基础计数。完播率、观看时长、受众画像等 TikTok Studio 深度数据不在 Display API 的这些字段内。当前不上传、不自动发布。后续需要单独申请 `video.upload` 或 `video.publish`，并通过对应应用审核；未经审核的直发存在可见性限制。
- 令牌未写入 `data.json`、API 返回体或前端资产。备份、迁移或删除用户时，应将私有令牌目录作为敏感数据处理。

## 验收状态

代码级测试覆盖授权状态、成员隔离、回调一次性使用、令牌刷新轮换、官方字段映射和缺配置提示；2026-12-04 本机重跑 `node --test workbench-local/tiktok.test.js`，5 项通过。已在 TikTok for Developers 以个人身份创建 ORIN Production 草稿及 `ORIN Local Test` 沙盒。沙盒的 Desktop、Login Kit、本机 3015 回调、公开站点与政策 URL、分类、简介和 1024×1024 方形应用图标均已保存；方形图标在 `assets/orin-app-icon.png`，后续可替换。只读范围 `user.info.profile`、`user.info.stats`、`video.list` 亦已保存，未添加发布或管理视频权限。2026-12-04 用户将 `optionguide_` 加入沙盒并把 Client Secret 填入本机后台；从 ORIN 的 OptionsNavigator 账号实际发起 TikTok 授权，TikTok 授权页显示该账号并列出四项只读权限。用户确认后，3015 工作台真实回调成功，账号详情显示 TikTok 官方读取的 8 名粉丝、7 条近期视频列表及 2026-12-04 19:12:01 的成功采集时间。TikTok 的资料接口返回 `video_count=6`，而公开视频列表当前返回 7 条；这两个平台字段口径有差异，需继续核对，不能把其中一个冒充另一个。授权成功时发现回跳 `/?tt=connected#accounts` 曾显示 404，原因是静态首页匹配使用了含查询参数的完整 `req.url`；现已改用路径匹配，服务重启后该地址返回 HTTP 200。真实授权与首次数据回传已验收；定时刷新、令牌过期刷新、重新登录及撤销还需后续实测。公开给其他用户使用仍需生产环境配置及 TikTok 应用审核。

重启后第一次手动刷新曾报临时连接失败；间隔一分钟重试于 2026-12-04 19:15:55 成功，公开视频的播放及点赞数据有实际变化，说明刷新调用了真实接口。首次失败时保留了上一次成功数据并在界面明确显示失败状态。

官方文档：[Desktop Login Kit](https://developers.tiktok.com/docs/en/login-kit-desktop)、[Web Login Kit](https://developers.tiktok.com/docs/en/login-kit-web)、[账号字段](https://developers.tiktok.com/docs/en/tiktok-api-v2-get-user-info)、[公开视频列表](https://developers.tiktok.com/docs/en/tiktok-api-v2-video-list)、[令牌管理](https://developers.tiktok.com/docs/en/oauth-user-access-token-management)。
