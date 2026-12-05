# ORIN 风格工作室：运行与验收记录

更新：2026-12-04。这里记录真实接入范围，避免把历史素材和待开发模块误标为可用。

## 已运行的链路

1. 工作台后端统一调用 Gemini。可选 Groq 仅用于文本规划与写稿；未配置 `GROQ_API_KEY` 时自动隐藏。密钥只从服务端环境变量或服务端私有 `.env` 读取。服务端按上海日期持久记录每日调用次数，Gemini 应用层上限 200 次、Groq 上限 30 次，同时最多 2 个 AI 请求。达到上限时尝试另一个已配置的免费模型；没有可用模型就停止任务并显示错误。**管理员仍须确认 API Key 所属项目为免费层，后端无法从密钥判断项目计费状态，也不能保证云端额度与应用层上限一致。**
2. 上传 MP4、PNG、JPEG，或导入公开 HTTPS MP4 直链。视频限制 150 MB、10 分钟（2026-12-02 由 50 MB / 3 分钟放宽）；图片限制 8 MB。直链拒绝重定向与内网 IPv4 地址，不抓取需要登录或受版权限制的站点视频。网页链接解析由 yt-dlp（`.video-tools/bin/yt-dlp.exe`，Unlicense）尝试，优先 720p MP4，仍执行 150 MB、10 分钟、单视频、公网 HTTPS 同套限制。网页平台能否匿名解析取决于当前网络及站点策略；B站当前返回 HTTP 412，**未通过网页导入与拆解验收**，详见 `REFERENCE_IMPORT_STATUS.md`。长视频拆解仍只抽前 8 个镜头关键帧与前 60 秒音频。
3. FFmpeg 检测镜头变化，抽最多 8 张关键帧及前 60 秒音频；Gemini 输出镜头时间轴、结构、画面、字体、人物动作、声音、反推提示词与不确定项。分析结果入个人工作区，制作计划只能匹配实际已验证模块。
4. AI 在已验收的图文轻动效、基础分区白板、手写白板动画、火柴人动作故事、二维宠物动作动画之间选择；上传并确认使用权的视频还可用于素材混剪。Gemini 生成英文旁白，Piper 本地配音，Pillow/FFmpeg 合成视频，QC 通过后才展示 MP4。对话中的颜色和布局反馈先更新配置，再按原选题重新生成样片。对话通过有限指令路由调用真实后台任务，尚不是能自主调用任意工具的通用代理。
5. 保存风格必须引用实际完成的样片；配色、画幅、提示词、实际渲染模块、固定配音、字幕模式、动画形式、参考素材、样片、账号绑定、版本历史进入个人数据。首页与定时任务可以选用风格快照，避免日后编辑改变已排期任务。团队账号各自存储素材、风格及任务。

基础白板是**分区渐进展示**。新增手写白板从仓库复用 Caveat 字体与自生成的右手持笔素材，逐行呈现手写字和线条，笔尖跟随显示位置；它不是参考片复杂图形的真实笔顺复刻。火柴人现有挥手、行走、跳跃、舞动四种程序化动作；宠物是保持同一配色与物种的**原创二维动画**，并非文生写实宠物视频。素材混剪需要用户上传有使用权的动态视频。真实字体、人物动作、配音音色的自由修改尚未实现；对话应明确告知限制。

## 四类制作引擎的真实状态

| 引擎 | 当前能力 | 下一道缺口 |
| --- | --- | --- |
| 程序化动画 | 图文、分区白板、手写白板、火柴人四种动作、固定角色二维宠物；手写白板已本机真实渲染，其他形式有工作台成片记录 | 原版复杂图形的真实笔顺、Manim 动态图表、复杂人物动作与剧情调度未接入 |
| 素材合成 | 上传授权 MP4 后按镜头切点剪辑、裁切、配原创旁白、字幕并合成；真实样片已通过 QC | 多素材智能检索、自动判断版权、热点抓取及音乐音效库未接入 |
| AI 图像生成 | 尚未接入，不能将当前二维角色称为 AI 生图 | 需核实免费云端额度或可承担的 GPU、模型权重许可与角色一致性，再做真实生成测试 |
| AI 视频生成 | 尚未接入文生视频、图生视频、口型同步或宠物唱跳。仓库外本机做过一段 2 秒的 MediaPipe 人物姿态迁移技术验证，但还没接入工作台 | 需完成可商用模型与算力验证、后台适配、长片稳定性和角色一致性验收 |

因此，知识解说、基础白板、手写白板、火柴人、二维宠物和用户授权素材的娱乐混剪已有可执行制作模块；故事内容可用现有动作与素材组成，但尚未达到自由短剧或写实 AI 人物/宠物的要求。所有画面与旁白的事实、版权、审美仍需人工审片。

## 依赖与部署

- Node.js 20+，Python 3.12，FFmpeg/FFprobe，Pillow，`piper-tts`，英文 Piper `en_US-mike-medium.onnx` 模型及其配套配置和 espeak 数据。Python 包见 `video-workflow-run/requirements.txt`；仓库不含运行模型或密钥。
- 本地目录结构：`workbench-local/` 与 `video-workflow-run/` 及 `.video-tools/` 同级。FFmpeg 放 `.video-tools/bin/`，Piper 模型放 `.video-tools/voices/`，Python 包放 `.video-tools/local-python/`；或按现有运行环境设置 `WORKBENCH_VIDEO_PYTHON` 等变量。这台电脑使用 `workbench-local/start.bat` 启动，唯一日常入口为 `http://127.0.0.1:3015/`；不要直接运行无配置的 `server.js`，那会开启另一份单机数据。
- `GEMINI_API_KEY` 必须在服务端配置：可来自 Windows 用户环境变量或 `workbench-local/.env` 文件（2026-12-02 新增，启动时自动读取，环境变量优先）；`GROQ_API_KEY` 可选。`WORKBENCH_AI_USAGE` 可指定私有额度文件。业务数据存于 `data.json`，请勿提交到 Git。
- 后端默认使用本机英语配音，当前生成的视频为英语。图文内容中的事实、引用、版权与审美效果仍要人工复核；不会自动公开发布。

## 工具选择与许可

| 工具 | 本轮状态 | 许可及限制 |
| --- | --- | --- |
| FFmpeg/FFprobe | 已用于镜头切分、关键帧、音频与合成 | LGPL/GPL 取决于具体编译配置；部署时检查二进制构建许可。 |
| Gemini API | 已用现有服务端凭据实测视频图像和音频分析、写稿、规划 | 免费额度随项目/地区变化；必须由管理员确认项目免费层。 |
| Groq Cloud | 完成服务端适配和免费上限保护，因未配置密钥，未做现场成功调用 | 免费计划有速率与日额度限制；不能把它标记为本机已验收。 |
| PySceneDetect | 已调研，当前 FFmpeg 检测满足基础镜头切点，未引入重复依赖 | BSD-3-Clause，可作为后续精细分镜替换。 |
| faster-whisper、WhisperX | 已调研，当前 Gemini 音频转写可用，未安装本地模型 | 前者 MIT，后者 BSD-2-Clause；本地模型下载及 CPU/GPU 成本较高。 |
| PaddleOCR、Qwen2.5-VL | 已调研，当前 Gemini 关键帧理解可用，未安装本地推理栈 | Apache-2.0；本地依赖和算力更重。 |
| VideoLLaMA3 | 未接入 | 虽代码为 Apache-2.0，官方服务研究预览条款不适合直接当商用免费服务。 |
| rea-video | 后续版本已接入本地镜头拆解，当前以 `rea-video-runner.js` 调用；具体启用范围见 `REFERENCE_IMPORT_STATUS.md` | 当前关闭其 VLM、OCR、ASR 等可选模块；不能把它们标记为已完整接入。 |
| Piper TTS | 已实测本地英文配音 | MIT；模型需分别核对来源及许可。 |
| Caveat 字体 | 已用于基础白板 | OFL-1.1，见字体旁的许可说明。 |
| MediaPipe | 本机仅做 2 秒姿态迁移技术验证，未接入工作台 | Apache-2.0；需要驱动视频与角色参考图，不能视为文生 AI 人物。 |
| ComfyUI / FLUX.1 Schnell | 候选，未安装或实测 | ComfyUI GPL-3.0，FLUX.1 Schnell 权重 Apache-2.0；开放权重不等于零算力成本。 |
| Wan / LTX-Video | 候选，未安装或实测 | 需分别核对目标版本权重许可与实际显存；当前没有可依赖的零费用托管额度。 |
| LivePortrait / MuseTalk | 候选，未安装或实测 | 代码许可与所依赖模型、训练数据许可须分开核对；不能直接标为可商用。 |
| Blender | 候选，未接入 | 软件 GPL；可作为程序化三维角色与镜头制作工具，制作资产和渲染时间另计。 |

参考：[Gemini 价格与免费额度](https://ai.google.dev/gemini-api/docs/pricing)、[Groq 限额](https://console.groq.com/docs/rate-limits)、[Groq 计费](https://console.groq.com/docs/billing-faqs)、[PySceneDetect](https://github.com/Breakthrough/PySceneDetect)、[faster-whisper](https://github.com/SYSTRAN/faster-whisper)、[WhisperX](https://github.com/m-bain/whisperX)、[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)、[Qwen2.5-VL](https://github.com/QwenLM/Qwen2.5-VL)、[VideoLLaMA3](https://github.com/DAMO-NLP-SG/VideoLLaMA3)、[MediaPipe](https://github.com/google-ai-edge/mediapipe)、[ComfyUI](https://github.com/Comfy-Org/ComfyUI)、[FLUX.1 Schnell](https://github.com/black-forest-labs/flux/blob/main/model_cards/FLUX.1-schnell.md)、[Wan2.1](https://github.com/Wan-Video/Wan2.1)、[LTX](https://github.com/Lightricks/LTX-2)、[LivePortrait](https://github.com/KlingAIResearch/LivePortrait)、[MuseTalk](https://github.com/TMElyralab/MuseTalk)、[Blender](https://github.com/blender/blender)。

## 本轮真实测试

### 2026-12-02 仓库手写素材接入

- 复用 `assets/Caveat-Bold.ttf`（OFL-1.1）及 `assets/hand-right-marker.png`（仓库记录为自生成素材）；没有启用授权未确认的音效。新增 `whiteboard_handwrite`，与原 `whiteboard_basic` 分开，避免把分区渐显称为手写。
- 用本地 Piper 配音与新的渲染模块生成 720×1280、7.44 秒 MP4，FFmpeg 解码与技术 QC 均通过；检查了书写中途画面。工作台“推荐风格”使用这条真实样片预览。
- 当前手写路径按行、从左到右显示已渲染的 Caveat 字形和线条，右手笔尖跟随；不是对任意参考视频自动还原矢量笔迹、复杂图形和全部镜头。Gemini 仍用于自动写稿和规划，本轮云端连接失败，所以**没有将新模块的一句话 AI 出片标为已通过**。
- 风格工作室只展示一个“白板讲解”推荐入口；在风格配置里切换“持笔书写 / 分区渐进展示”。原有两种渲染器保留，已保存的基础白板风格继续可用。背景可在纯白、浅蓝灰、深色方案间切换，并可分别自定义背景、文字和强调色。深色方案（`#0F172A` 背景、`#F8FAFC` 文字、`#8CE5DE` 强调色）本地另行生成 7.44 秒视频，技术 QC 通过并检查中途画面。

### 2026-12-02 风格创建流程修复

- 拆解成功后会用拆解结果匹配已验收的制作形式；用户可以点击“按拆解生成方案”进一步规划，并在右侧“样片选题”填写新视频的内容，再点击“生成样片”。没有可执行形式时，可在“风格配置”选择。对话中“按拆解结果给方案/复刻”会进入规划，不再重复拆解。
- Gemini 对单次请求返回 HTTP 503 时，后端最多自动重试两次；每次真实请求都计入工作台应用层调用上限。文本任务在配置 Groq 后仍可自动切换；视频关键帧和音频分析无法交给目前的 Groq 文本接口。重试仍失败时，清楚提示服务繁忙，停止任务，不把未完成的规划或样片显示为成功。
- 本轮用模拟 HTTP 503、503、200 验证了重试及最终成功返回；`node --check` 验证后台和页面脚本。当前执行终端对外探测返回“Gemini 暂时无法连接”，也无法访问本机 3015 端口，因此**本轮未通过真实云端规划和新样片生成验收**。下列历史成片记录不能替代本轮验收。

- 测试视频：26.72 秒 MP4；上传成功，拆出 3 段镜头，音频转写与原旁白相符。
- 参考拆解返回了可复用的颜色、文字与视觉描述；匹配器将其约束到可用模块，并明确缺口。
- 生成图文样片 15.92 秒、基础白板样片 27.08 秒，均通过 FFprobe 解码和技术 QC，画面有明显差异。
- 保存图文风格并绑定测试账号后，以新选题运行工作台任务，生成 25.12 秒 MP4；任务保留风格快照。
- `node --test workbench-local/team-workspaces.test.js`：成员 B 无法读取成员 A 的素材/风格状态和文件。日间、夜间三栏页面均在浏览器检查。
- 新增火柴人整条工作台样片 25.44 秒、授权动态素材混剪样片 19.92 秒、二维宠物动画样片 27.28 秒；均生成 MP4 并通过技术 QC。二维宠物风格保存后用新选题再次生成 39.76 秒 MP4，复用物种、毛色及名字。
- MediaPipe 姿态迁移仅在独立脚本中验证：2 秒、24/24 帧有姿态数据，约 4.08 秒执行；未经工作台集成和审美验收。
- `node --check` 和 Python 编译检查通过；`node --test workbench-local/team-workspaces.test.js` 通过成员隔离。
- 仍未现场验收：Groq 凭据调用、公开 HTTPS 直链成功导入、逐笔手绘、Manim、PPT、AI 生图、文生视频、写实人物/宠物、口型同步、跨设备备份。这些均不可标为完成。
