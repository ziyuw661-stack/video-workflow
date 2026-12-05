# ORIN 平台账号关联和运营数据

在「账号与数据 → 账号管理」中管理账号。YouTube 点「管理 YouTube」连接 Google 频道；TikTok 点「管理 TikTok」通过官方授权读取账号与公开视频；Instagram、Facebook 可先关联主页。同步结果进入该账号的「详情 → 平台同步」，账号列表下方汇总来源、状态和最近成功采集时间。公开订阅、官方只读授权、公开内容验证和仅保存主页使用独立状态。

## 平台接入与实际验证

| 平台 | 公开通道及真实测试 | 官方账号数据及代办 |
| --- | --- | --- |
| YouTube | 对 3Blue1Brown 公开频道运行采集模块，得到 15 条近期视频，15 条有播放量，并返回标题和发布时间。粉丝数、点赞和评论保留为空。 | 已接入 Data API 只读采集与令牌刷新。可读取频道公开订阅者数、视频总数、累计播放与最近一页上传列表，视频可返回播放、点赞和评论。本机没有该工作区可用的官方授权，账号所有者完成授权后才能做真实验收。 |
| TikTok | 用 TikTok 官方文档示例视频实测，公开 oEmbed 返回 200，可核验可嵌入性。当前电脑的 Node 直连被重置，通过现有系统 HTTP 网络代理测试成功。返回值没有运营指标。 | 已实现 Login Kit、令牌刷新和 Display API 基础数据读取代码；测试使用隔离假接口，尚无开发者应用凭据和真实账号授权，因此**未完成真实平台验收**。可读取的字段为粉丝、公开视频数及最近视频播放/点赞/评论/分享；观看时长与完播率不在此接口内。配置与验收步骤见 [TIKTOK_CONNECT_SETUP.md](TIKTOK_CONNECT_SETUP.md)。 |
| Instagram | 用 Meta 官方文档示例帖子实测，公开 oEmbed 返回 200，只记录是否可嵌入。 | Insights 面向专业账号，依登录方案、资源角色及相应权限开放。面向无应用角色的用户通常需要申请高级访问及审核。尚未接入私有指标。 |
| Facebook | 用 Meta 示例公开视频实测，公开 oEmbed 返回 200，只记录是否可嵌入。 | 页面洞察要求 Page 访问令牌、相关权限与 ANALYZE 任务。开发者、测试员或管理员可先用有权管理的 Page 验证。尚未接入私有指标。 |

公开样本测试覆盖四个真实公开资源。它们不代表 ORIN 用户授权验收。公开 oEmbed 状态不证明视频归属或账户所有权。YouTube 分享、观看时长、受众及收益需要另开 Analytics API 权限，收益需要单独的收益只读权限和具有资格的频道。深度运营指标通过手动导入补充。

## YouTube 只读授权

1. 在 Google Cloud 启用 YouTube Data API v3，并配置桌面 OAuth 客户端。若应用处于测试模式，添加执行授权的 Google 测试用户。
2. 在部署主机将客户端 JSON 放入该成员专用私有目录，文件名为 client_secret.json。独立版默认目录为 .video-private。团队模式使用对应成员的 private 子目录。管理员可用 WORKBENCH_YOUTUBE_DIR 指向该成员目录来执行下面的授权命令。
3. 运行 node youtube.js authorize-operations ORIN账号ID YouTube频道ID。由账号本人在浏览器完成选择与验证，选中的频道必须是对应的 UC 频道。已有同频道只读许可的上传授权可继续复用。独立只读授权写入不同文件，避免替换发布授权。
4. 在该账号的「管理 YouTube → 设置数据同步」选择 YouTube 官方只读授权，输入 /channel/UC… 格式的链接。首次读取成功后，详情会显示来源与时间。失败会显示平台响应或授权提示。

## 调度、历史和导入

- 工作者跟随 ORIN Node 服务运行。浏览器关闭后继续执行，部署主机关机、睡眠或停止服务期间暂停。服务每隔一分钟检查到期任务。已授权的 YouTube/TikTok 官方基础指标每小时一次，YouTube 公开订阅每六小时一次，其余公开 oEmbed 每天一次。定时刷新按账号状态执行，支持手动刷新和解除授权。
- 每个成员使用自己的工作区和授权目录，同步状态不会进入共享素材。保存最近成功采集时间、失败原因和后台来源。YouTube 官方渠道保存近 30 天每天最后一条基础快照，可以查看两次采样间的粉丝变化。不同来源的时间和统计口径有差异，平台快照与原手工数据分开展示。
- 原导入界面支持 CSV、TSV、粘贴 Excel 数据及上传 .xlsx。XLSX 读取在浏览器工作线程执行，默认使用首个非空工作表。可预览字段、跳过重复，对历史视频与每日记录仅填补尚无值的数字字段。现有数据可作为模板下载。账号关联弹窗打开导入时可默认匹配当前账号。导入记录标注文件来源和导入时间。
- TikTok 若 Node 直连失败，可由部署者将可信且正在运行的本机 HTTP 代理地址写入 .video-private/tiktok-public-proxy.txt。此设置只用于 TikTok 公开 oEmbed 请求。该文件与所有授权和业务数据一起留在本机。

## 开源工具与运行成本

| 工具 | 结论 |
| --- | --- |
| Node.js 内置 HTTP、fetch、定时器 | 已使用。无需购买数据 API。YouTube 官方项目受免费配额约束，长期需要持续运行的主机、网络及维护。 |
| read-excel-file 9.3.20（MIT） | 已固定版本并随应用提供，解析 Excel 文件，无需把文件发送给外部服务。 |
| Playwright、Selenium | 两者均可用隔离浏览器。Playwright 适合开发经过平台许可的确定性读取流程。真实私有页面验证仍需取得平台许可、成员主动登录和完成安全验证。 |
| Browser Use | 开源浏览器代理框架。现有版本未引入，账号私有数据同步仍需可审计且经许可的页面读取规则。 |
| yt-dlp | 调研了其公开文档。其抽取器不是授权的后台分析接口，因此本实现使用平台公开订阅源及官方 oEmbed。 |

浏览器会话同步仍待接入。未来仅在获准的后台页面启用每成员独立的本地会话存储；登录过期、验证码或权限拒绝时应暂停并提示用户。可先使用平台后台导出文件进行运营报表合并。

## 官方资料和工具

- [YouTube 频道指标](https://developers.google.com/youtube/data/reference/rest/v3/channels) · [视频指标](https://developers.google.com/youtube/data/reference/rest/v3/videos/list) · [Analytics 权限](https://developers.google.com/youtube/analytics/reference/reports/query) · [公开订阅源](https://developers.google.com/youtube/data/guides/push_notifications)
- [TikTok Display API](https://developers.tiktok.com/doc/display-api-overview/) · [权限范围](https://developers.tiktok.com/docs/en/scopes-overview) · [沙盒](https://developers.tiktok.com/docs/en/add-a-sandbox) · [公开 oEmbed](https://developers.tiktok.com/docs/en/embed-videos)
- [Instagram oEmbed](https://developers.facebook.com/docs/instagram-platform/oembed/) · [Facebook 视频 oEmbed](https://developers.facebook.com/docs/graph-api/reference/oembed-video/) · [Meta Insights 权限](https://developers.facebook.com/docs/insights/overview) · [Facebook Page 测试](https://developers.facebook.com/docs/insights/get-started/)
- [Playwright 会话管理](https://playwright.dev/docs/auth) · [Selenium WebDriver](https://www.selenium.dev/documentation/webdriver/) · [Browser Use](https://github.com/browser-use/browser-use) · [yt-dlp](https://github.com/yt-dlp/yt-dlp) · [read-excel-file](https://gitlab.com/catamphetamine/read-excel-file)
