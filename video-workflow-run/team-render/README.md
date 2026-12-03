# 工作台制作形式渲染器

此目录从本地 `migration-source/extracted/video-automation/src/team_workflow/` 的
`produce.py` 和 `core/video_modules.py` 接入。工作台只开放经过本机整片渲染的
`slideshow`（图文轻动效）、`whiteboard_basic`（基础渐进白板）与 `whiteboard_handwrite`（手写白板动画）。

工作台的英文旁白由 `../prepare_narration.py` 配音并生成带真实时间戳的任务 JSON，
再调用此处的 `produce.py --module <形式>`。使用已有脚本时，图文形式保留原
`../produce.py` 的兼容路径；选择基础白板才调用此渲染器。

`whiteboard_handwrite` 从仓库复用 Caveat 手写字体与自生成的右手持笔素材，在每行文字及线条显现时移动笔尖。它支持新选题的标题、短句和线条，属于可重复调用的渲染形式；字形以逐行扫描显现，不等于真实书法笔顺，也不能自动复刻参考视频的复杂图形。素材来源见仓库 `assets/LICENSES.md`。不使用授权未确认的音效。

输出包括 `final.mp4`、`final.srt`、`cover.png`、`script.json`、
`timeline.json`、`publish.json`、`qc.json`、逐场景图和音频。基础白板为分区渐显，手写白板为逐行书写动画；两者都不是原片复杂图形的通用逐笔复刻。视觉、事实、配音和素材授权仍需人工审核。

`assets/Caveat-Bold.ttf` 的来源与许可说明见同目录 README 文件。
