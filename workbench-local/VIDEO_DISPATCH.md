# ORIN 任务调度与发布

## 制作与审核

打开「视频管理 → 任务调度」。输入例如「每 2 天上午 8 点为 Options Navigator 从共享素材表自动选题，制作英文竖屏视频，审核通过后晚上 9 点发布到 YouTube」。先解析计划，再核对目标账号、时间、画幅、选题来源和发布授权。指令解析复用本地规则，明确主题且需要新英文脚本时复用已有撰稿服务。

- 单次、每日、每周、自定义 2–90 天间隔均按北京时间运行，每个任务制作一条视频。单次任务可以改期、取消或在失败后重试。周期计划可以修改、暂停、恢复或归档。
- 自动选题读取共享 Google Sheet 近 7 天条目，优先考虑符合选题方向且同账号尚未使用的素材。工作区中同账号已保存的相关任务会参与排除。缺少匹配素材、AI 或配音服务不可用时，任务显示失败原因。每次生成经过技术质检，合格成片进入人工审核。
- 本机已有的个人风格可随任务保存，已验证图文形式的风格快照传入渲染。目标时长是撰稿参考，成片时长以质检结果为准。
- 人工审核锁定文件摘要、成片版本和目标账号。先授权公开时间的制作任务，审核通过后才进入 YouTube 上传队列。若已错过提前上传窗口，可重新排期。
- 当前仍需逐条人工审核。跨时区、自定义时区、单次批量多条和跳过审核的自动公开属于后续能力。

## 发布方式及验证

| 平台 | ORIN 账号授权与立即发布 | ORIN 定时与无人值守 | 可用辅助路线 |
| --- | --- | --- | --- |
| YouTube | 已接入现有桌面 OAuth、频道核对、凭据刷新和可恢复上传。界面支持私享、不公开列出和立即公开选项。公开可见性及上传结果以视频回执为准。 | 已实现审核后调用 videos.insert，以 private 加 publishAt 请求原生公开排期。ORIN 提前上传，平台核实并接受排期后才显示「YouTube 已排期」。本轮做了请求逻辑及状态分类验证，尚无真实官方账号外发验收。 | YouTube Studio 负责人工上传、公开排期及核对不确定结果。 |
| TikTok | 官方 Content Posting API 有 Direct Post 与投稿草稿两条路径，需目标用户授权。未审核客户端受 SELF_ONLY 等限制，官方指南也限制仅供团队内部上传的工具。ORIN 暂未接入官方发布或浏览器发布。 | TikTok Studio 中可在账号及地区支持时人工设置平台排期。未对真实账号提交排期。 | 下载成片及封面、复制文案标签、跳转 TikTok Studio，完成后回填。 |
| Instagram | 官方内容发布需可发布的专业账号、应用权限和内容发布接口。未接入 ORIN 官方或浏览器发布。 | 有权限的账号可通过 Meta Business Suite 设置原生排期。未进行外发测试。 | 下载发布包内容，跳转 Meta Business Suite 安排 Reels，回填结果。 |
| Facebook | 官方视频发布面向有适当权限的 Page。未接入 ORIN 官方或浏览器发布。 | Meta Business Suite 支持符合权限的 Facebook Page 原生排期。未进行外发测试。 | 下载发布包内容，跳转 Meta Business Suite，回填结果。 |

YouTube 的 OAuth 同意与 API 项目合规审核是两道关卡。Google 文档说明，2020 年 7 月 28 日后创建的未验证项目使用 videos.insert 上传的视频可能受限于私享。ORIN 要求原生公开时间距开始上传至少 25 分钟，避免过期时间变成意外立即公开。平台已经接受的排期需要到 YouTube Studio 修改或取消。关联只读运营账号不授予上传权限。

### 结果处理

- 上传中断且结果未知时，任务进入待核实状态。使用已拿到的 YouTube ID 查询回执；未拿到 ID 时先在 Studio 检查，再人工回填。相同账号、相同成片摘要已有上传或待核实回执时阻止重复发送。
- ORIN 区分私享、不公开列出、平台处理中、平台排期和已确认公开。授权失败会停止相应待上传任务，提示重新授权后重新确认。
- 手动发布包提供成片、已有封面、标题、文案、标签及平台入口。包内链接用于人工交接，发布结果由用户核实并回填。

## 本轮实测

- 隔离工作区以自然语言解析了两个时钟、账号、每 2 天周期和自动选题。真实定时渲染的单次任务通过质检并进审核。真实周期任务读取共享素材、调用现有 Gemini、使用保存的风格，合成视频并通过质检。验证审核锁、暂停、恢复、周期执行记录、重启后恢复与两成员隔离。
- 定时场景使用两个测试频道记录，测试通过请求模拟验证 YouTube 排期数据和私享、非公开、平台处理中、已公开、回执待核实的区别。本轮没有向任何平台发送成片或绑定生产账号。
- 四平台技术限制依照官方接口及帮助资料。TikTok、Instagram、Facebook 实际后台上传、排期与结果查询仍需指定账号与用户亲自登录验证。

## 工具与运行条件

| 工具 | 用途 |
| --- | --- |
| Node.js 后台队列、现有工作区存储 | 持续调度、持久化、账号隔离、重启恢复及回执检查。 |
| Python、Piper、FFmpeg、ORIN 制作脚本 | 本机配音、合成及质检，使用开源工具。需先配置模型和可执行文件。 |
| Google Sheets API、Gemini | 复用现有只读素材连接和撰稿服务。是否免费取决于项目及配额，代码未新增订阅。 |
| Playwright、Selenium、Browser Use | 调研的开源浏览器工具。仅建议在平台允许的人工协作流程内验证浏览器会话。独立成员目录及人工处理登录验证是接入前提，当前没有自动浏览器发布任务。 |

电脑关机、休眠或 Node 服务停止时，本机制作和上传不会继续，错过五分钟以上的周期轮次记录为跳过。平台确认的原生排期由平台继续。免费部署可复用现有常开电脑，设备、电力、网络及临时隧道可用性由部署环境决定。

## 官方资料

- [YouTube uploads](https://developers.google.com/youtube/data/reference/rest/v3/videos/insert) · [YouTube 视频可见性和 publishAt](https://developers.google.com/youtube/data/reference/rest/v3/videos) · [YouTube Studio 排期](https://support.google.com/youtube/answer/1270709)
- [TikTok Content Posting](https://developers.tiktok.com/products/content-posting-api/) · [TikTok Direct Post 审核限制](https://developers.tiktok.com/docs/en/content-sharing-guidelines) · [TikTok Studio](https://support.tiktok.com/en/using-tiktok/creating-videos/tiktok-studio)
- [Instagram 内容发布](https://developers.facebook.com/docs/instagram-platform/content-publishing/) · [Facebook Reels Publishing API](https://developers.facebook.com/docs/video-api/guides/reels-publishing/) · [Meta Business Suite 排期](https://business-auth.facebook.com/business/learn/lessons/introduction-meta-business-suite)
- [Playwright](https://playwright.dev/docs/auth) · [Selenium](https://www.selenium.dev/documentation/webdriver/) · [Browser Use](https://github.com/browser-use/browser-use)
