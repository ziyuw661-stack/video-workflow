# ORIN YouTube Analytics 第二阶段交付与验收记录

日期：2026-12-04。范围：YouTube 非收益运营数据。修改前代码与数据备份在 `workbench-local/_backup/youtube-analytics-20261204/`。

## 接口与字段映射

| 官方报告 | 维度与筛选 | ORIN 保存位置 | 备注 |
| --- | --- | --- | --- |
| `reports.query` 用户活动 | 频道、周期 | `accounts[].analytics` | 播放、点赞、评论、分享、观看分钟、平均观看秒、平均观看百分比；不覆盖 Data API 累计统计 |
| `reports.query` 用户活动 | `day` | `dailyStats[].analytics` | 按账号、日期 upsert 官方每日值；人工 `total_plays` 保留 |
| `reports.query` 视频活动 | `video`，以及单视频筛选补充 | `videos[].analytics`、`reviewQueue[].analytics`、`externalVideos[].analytics` | 严格按同账号 YouTube Video ID 匹配；官方周期值与累计播放分开 |
| `reports.query` 单视频每日活动 | `day` + `video==ID` | `videos[].analyticsDaily` | 每日播放及互动趋势 |
| `reports.query` 观众留存 | `elapsedVideoTimeRatio` + 单一 `video==ID` | `videos[].retentionAnalytics`、`reviewQueue[].retentionAnalytics` | 存观看比例曲线；无报告时不推断流失点 |
| 每次同步原始规范化结果 | 同账号/频道及采集时间 | `analyticsSnapshots[]` | 追加历史快照，重复采集时间去重 |

所有 Analytics 值带 `source=youtube-analytics`、`collectedAt`、`startDate`、`endDate`、`channelId`。视频值还带 `platformVideoId`。每日播放是官方日维度报告，绝不从频道累计播放差值冒充。授权令牌按 ORIN 成员及账号单独保存，Google 返回频道必须与绑定频道相同。

## 授权和自动化

从账号管理按需申请 `youtube.readonly` 与 `yt-analytics.readonly`，基础 YouTube 上传/只读令牌不变。未申请 `yt-analytics-monetary.readonly`，代码不请求任何收益指标。自动同步沿用现有 platformSync 每分钟调度，每六小时读取一次 Analytics；手动刷新间隔一分钟；失败指数退避；授权失效停止重试并提示重新授权；可手动补拉近一年。AI 运营报告可手动生成，也可由用户为指定账号开启每周分析。建议采用时将可编辑需求传入统一创作中心，风格需在创作中心由用户选定。

## 页面

账号详情、视频详情、每日统计、数据看板及独立「AI 运营分析」页面读取上述官方字段。视频详情及报告含嵌入播放器、YouTube 直达链接、已有发布简介与标签。AI 报告分别展示客观事实、模型推断和可编辑建议，附周期、来源、样本量、数据缺口和历史报告。只有真实官方同步数据可进入报告；样本低于五条时标注限制。

## 当前真实数据与验收状态

| 项目 | 修改前 | 目前 |
| --- | ---: | ---: |
| 已绑定 YouTube 账号 | 1 | 1 |
| 已由 Data API 匹配的 ORIN 视频 | 3 | 3 |
| 账号 5 的每日主记录 | 1 | 18（其中 17 天有 Analytics 官方日值） |
| Analytics 授权 | 无 | 已授予 `yt-analytics.readonly`，原有基础授权仍可用 |
| Analytics 历史快照 | 0 | 2（两次真实同步） |
| AI 运营报告 | 0 | 1（真实官方数据生成） |
| 已匹配视频的 Analytics 周期数据 | 0 | 3 |
| 有官方留存曲线的已匹配视频 | 0 | 1（100 个曲线点） |

2026-12-04 使用真实授权频道 `UC0O17tz6WwscWANQ-_v__kA` 验收。Google 已授予 Analytics 只读范围并启用 YouTube Analytics API。官方 `reports.query` 在 2026-09-05 至 2026-12-03 返回：播放 126、点赞 2、评论 0、分享 0、观看 94 分钟、平均观看 82 秒、平均观看百分比 28.96%。返回 17 个有数据的日期、8 条视频活动记录；其中 3 条严格按同账号 YouTube Video ID 匹配 ORIN 视频，1 条匹配视频返回 100 点官方留存曲线。Data API 的频道累计播放 217 与 Analytics 周期播放 126 分开保存；已匹配视频的 Data API 累计播放为 58、4、2。

第一次回填后，账号 5 的每日记录从 1 增至 18，Analytics 快照从 0 增至 1。再次调用真实 API 同步后，每日记录仍为 18，快照增至 2，频道累计播放仍为 217；三条视频的人工 `plays` 和备注逐项未变。连续不同日期的 17 条官方日记录用于趋势图，重复同步未累加累计播放。未匹配视频存 `externalVideos`，没有套到其他账号或 ORIN 视频。

现有 AI Gateway 的 `gemini-3.1-flash-lite` 基于上述真实数据生成并持久化 1 份完整报告、3 条可编辑创作建议。报告对只有 3 条已匹配视频的样本作出限制提示，并将事实、推断和建议分栏。验收时清理了模型输出中无证据的受众画像与算法判断；后续报告也经过同一过滤。浏览器已查看账号、视频详情、每日趋势和 AI 运营分析页，验证嵌入播放器可播放、视频简介与标签可见。点击第一条建议后，创作中心收到可编辑需求，已有视频风格未被自动改动；该建议状态标为已采用。账号列表的「Recent activity」已改为读取官方累计播放，避免与视频详情出现 55/58 之类的口径差异。浏览器画面已在验收过程中截图核对，但尚未导出独立图片文件。

## 尚未实现

- 缩略图展示次数与展示点击率：已增加 YouTube Reporting API `channel_reach_basic_a1` 的任务创建、报表轮询、CSV 校验、按账号/视频/日期回填和页面展示代码。该报表维度为 `date,channel_id,video_id`，指标为 `video_thumbnail_impressions` 与 `video_thumbnail_impressions_ctr`。Reporting API 与 Analytics API 是两个独立 Cloud 服务。2026-12-04 频道持有人启用 Reporting API 后，真实授权令牌请求 `reportTypes` 与 `jobs` 均返回 HTTP 200，`reportTypes` 包含 `channel_reach_basic_a1`。已创建官方 Reach 作业 `b05742b4-5461-41ab-aeb5-832f286fe987`，官方创建时间 `2026-12-04T07:39:12Z`；随后的 `jobs.reports.list` 返回 0 份报表。ORIN 自动轮询于 `2026-12-04T07:45:08Z` 将状态更新为 pending，错误提示为「官方报表任务已存在，YouTube 尚未生成可下载报表」，浏览器手动刷新和账号详情也已核对。待生成状态按小时轮询。当前数据库 `reachReports=0`、有 Reach 的每日记录 0、有 Reach 的视频 0；原有 Analytics 每日记录仍为 17，人工视频播放数仍为 55、3、1。没有写入模拟 Reach 值。Google 官方说明：新建任务后 48 小时内开始提供报表，首份为建任务当天的数据；之前 30 天的历史报表通常在随后几天发布。因此下载、真实回填、重复同步和页面数字展示尚待平台生成 CSV。账号页提供手动刷新和补拉；定时轮询与 Analytics 同步状态独立。`reachReports[]` 按官方 report ID 保存历史；修订版按相同 24 小时期间整体替换旧版，重复处理不累加，人工 CTR 与每日播放不覆盖。聚合 CTR 是逐日视频官方 CTR 按展示次数加权计算，页面标明计算口径；未取得报表时显示缺口。相关 10 项本地测试通过，但不能替代官方 CSV 验收。
- 收益、广告收入及货币权限：本阶段明确排除。
- 开场/节奏的具体流失点：仅对有官方留存曲线的视频可观察曲线变化；本次只有 1 条匹配视频有曲线，不能据此断言其他视频的流失原因。

官方依据：[Analytics 授权范围](https://developers.google.com/youtube/analytics/reference)、[频道报告可用维度与指标](https://developers.google.com/youtube/analytics/channel_reports)、[Reporting API Reach Basic](https://developers.google.com/youtube/reporting/v1/reports/channel_reports)、[缩略图指标定义](https://developers.google.com/youtube/reporting/v1/reports/metrics#video_thumbnail_impressions_ctr)、[报表生成和修订规则](https://developers.google.com/youtube/reporting/v1/reports/)。
