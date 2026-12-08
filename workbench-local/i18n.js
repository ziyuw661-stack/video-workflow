'use strict';
// UI language is separate from narration, captions, and task language.
const ORIN_I18N = (() => {
  const en = {
    '从一个想法，':'Start with an idea.',
    '到一条视频。':'Make it a video.',
    '写下选题，选好风格，在 ORIN 制作和审片。':'Pick a topic and a style, then make and review your video in ORIN.',
    '向下查看视频示例':'Scroll down to video examples',
    '怎么制作视频':'How to make a video',
    '写下选题，或从现有文稿和参考素材开始。':'Start with a topic, script, or reference.',
    '选画面、配音和画幅，看看成片效果。':'Choose a look, voice, and aspect ratio, then preview your video.',
    '看完成片，把下一步安排进日历。':'Review your video and put the next step on your calendar.',
    '可以先制作和预览视频，根据需要再连接频道。':'Make and preview a video, then connect a channel when you need it.',
    '发布前可以先审片吗？':'Can I review my video before publishing?',
    '可以。在视频管理里打开成片，预览后再安排下一步。':'Yes. Open your finished video in Video Library to preview it before taking the next step.',
    '可以直接用邮箱注册。密码至少 12 位。':'Sign up with an email address and a password of at least 12 characters.',
    '团队账号通过管理员邀请注册。':'An administrator invitation is required for team accounts.',
    '登录后，在账号菜单里打开「套餐与用量」。':'After signing in, open Pricing & Usage in the account menu.',
    '从一句选题、现有文稿或参考素材开始，写清受众和要讲的重点。':'Start with a topic, draft, or reference. Define your audience and key points.',
    '风格与制作':'Style and production',
    '选定画面风格、语言、配音和画幅，再预览效果。常用设置可保存到风格工作室。':'Choose a visual style, language, voice, and aspect ratio, then preview the result. Save your settings in Style Studio.',
    '审片与排期':'Review and schedule',
    '在视频管理查看成片，确认后用日历安排发布任务，再回看频道数据。':'Review the video in Video Library, add a publishing task to your calendar, and track channel performance.',
    '数据同步与上传':'Data sync and uploads',
    '授权可同步频道数据。具备发布权限时，可上传成片并安排发布时间。':'Authorize your channel to sync data. With publishing permission, you can upload and schedule videos.',
    '配置并授权后可同步公开视频表现。发布可在 TikTok 或已授权的第三方工具中完成。':'Sync public video performance when configured and authorized. Publish on TikTok or through an authorized tool.',
    '添加主页链接，集中记录账号信息。可导入已有运营数据。':'Add a profile link, manage account details, and import existing performance data.',
    '从选题到成片':'From idea to finished video',
    '写清要做什么，选好风格，再决定什么时候发布。':'Set the brief, choose your style, and plan when to publish.',
    '连接你的频道':'Connect your channels',
    '在一个地方管理账号，随时查看各平台支持的功能。':'Manage accounts in one place and see what each platform supports.',
    '找到适合内容的风格':'Find a style for your content',
    '讲知识、做故事、拍人物，可以用不同的画面和节奏。':'Use a different look and pace for explainers, stories, and profiles.',
    '频道与账号':'Channels and accounts',
    '从哪里开始制作第一条视频？':'How do I make my first video?',
    '在「创建视频」输入选题、创作描述或完整文稿，再选择风格和制作设置。':'Open Create Video, enter a topic, brief, or script, then choose a style and production settings.',
    '可以用自己的文稿和参考素材吗？':'Can I use my own script and references?',
    '可以。创建视频时可粘贴或上传文稿，也可以从素材库导入参考。':'Yes. Paste or upload a script, or import references from your asset library.',
    '可以做横屏和竖屏视频吗？':'Can I make landscape and vertical videos?',
    '可以。在制作设置中选择横屏 16:9 或竖屏 9:16，具体选项取决于所选风格。':'Yes. Choose 16:9 landscape or 9:16 vertical in production settings. Options depend on the style.',
    '能保存并复用自己的风格吗？':'Can I save and reuse a style?',
    '可以。在风格工作室保存常用设置，创建下一条视频时可以再次选用。':'Yes. Save your settings in Style Studio and select them for your next video.',
    '一定要先连接频道吗？':'Do I need to connect a channel first?',
    '可以先创作和预览成片。需要同步频道数据或上传到 YouTube 时，再连接对应频道。':'Create and preview videos first. Connect a channel when you want to sync data or upload to YouTube.',
    '哪些平台可以直接发布？':'Which platforms support direct publishing?',
    'YouTube 可在具备权限并完成审核后上传和排期。TikTok、Instagram 和 Facebook 的发布使用各平台或已授权的外部工具。':'Upload and schedule YouTube videos after review with the required permission. Publish to TikTok, Instagram, and Facebook through each platform or an authorized tool.',
    '在哪里查看套餐和用量？':'Where can I see my plan and usage?',
    '登录后，在账号菜单打开「套餐与用量」，可查看当前套餐和积分。':'After signing in, open Pricing & Usage in your account menu to see your current plan and credits.',
    '城市醒来之前':'Before the City Wakes',
    '一口锅的晚餐':'A One-Pot Dinner',
    '天空为什么是蓝色的':'Why Is the Sky Blue?',
    '小狐狸的回家路':'The Little Fox Finds Its Way Home',
    '修表师的一天':'A Day with a Watchmaker',
    '生活':'Lifestyle',
    '科普':'Science',
    '动画':'Animation',
    '人物':'Profiles',
    '长视频':'Long-form',
    '创作风格':'Video styles',
    '生成积分':'Generation credits',
    '免费方案':'Free plan',
    '每次都有独特的视频':'A unique video every time',
    '选择任何领域的视频':'Make videos on any topic',
    '视频示例':'Video examples',
    '查看视频示例':'See video examples',
    '作品展示':'Showcase',
    '查看作品展示':'Explore the showcase',
    'ORIN 作品展示':'Made with ORIN',
    '同一种风格制作的长视频与 Shorts 展示示例。':'A showcase of long-form videos and Shorts made in one style.',
    '展示案例':'Showcase examples',
    '干净白板，大字标题':'Clean boards, bold type',
    '柔和纸面，平静配音':'Soft paper, calm voice',
    '深色影棚，锐利图表':'Dark set, sharp charts',
    'ORIN 制作样片':'Made with ORIN',
    '看看不同风格的画面、配音和字幕。点击即可播放。':'See the visuals, voiceover, and captions in each style. Select a sample to play it.',
    '从创意到成片，再到频道运营。':'From an idea to a finished video and channel operations.',
    '保存自己的风格':'Save your own style',
    '把画面、配音和版式保存下来，下一条视频也能用。':'Save your visuals, voice, and layout for the next video.',
    '可播放样片':'Playable samples',
    '制作步骤':'Production steps',
    '可管理平台':'Manageable platforms',
    '输出画幅':'Output formats',
    '样例':'Example',
    '暂停滚动':'Pause scrolling',
    '白板手写':'Whiteboard handwriting',
    '用手写文字和线条演示过程。':'Demonstrate a process with handwritten text and lines.',
    '用角色动作讲故事。':'Tell a story through character movement.',
    '以二维角色表现轻松情节。':'Use 2D characters for lighthearted scenes.',
    '按创作需求选择套餐':'Plans for your workflow',
    '登录后，可在工作台查看套餐与用量。':'Sign in to see plans and usage in your workspace.',
    '月付参考价':'Monthly list price',
    '免费':'Free',
    '登录后查看套餐':'Sign in to view plans',
    '套餐':'Plans',
    '风格':'Styles',
    '使用 Google 账号登录':'Continue with Google',
    '或':'or',
    '该 Google 邮箱尚未关联 ORIN 账号，请先注册或用邮箱密码登录。':'This Google email is not linked to an ORIN account. Register or sign in with your email and password.',
    'Google 登录未完成，请重试。':'Google sign-in was not completed. Please try again.',
    '产品导航':'Product navigation',
    '账号入口':'Account access',
    '创建账号':'Create account',
    '登录':'Log in',
    '进入工作台':'Open workspace',
    '填写注册信息':'Continue registration',
    '返回登录':'Back to login',
    '登录后继续制作和管理你的视频。':'Sign in to continue creating and managing your videos.',
    '显示密码':'Show password',
    '如何加入团队？':'How do I join a team?',
    '邮箱或密码不正确':'Incorrect email or password.',
    '邀请无效、已使用或已过期':'The invitation is invalid, used, or expired.',
    '该邮箱已注册，请直接登录':'This email is already registered. Please sign in.',
    '按你的风格创作。':'Create in your style.',
    '让每条视频有序上线。':'Keep every video on track.',
    '从选题、制作到审片和排期，在同一个工作台管理你的内容和频道。':'Plan topics, produce videos, review cuts, and schedule content in one workspace.',
    '风格样片':'Style previews',
    '看风格样片':'Watch style previews',
    '直接播放，看看不同风格的画面、配音和字幕。':'Play the samples to see the visuals, voiceover, and captions in each style.',
    '用图文、旁白和字幕讲清一个选题。':'Explain a topic with visuals, narration, and captions.',
    '用手绘文字与图示拆解复杂概念。':'Break down complex ideas with hand-drawn text and diagrams.',
    '制作流程':'How it works',
    '整理创作需求':'Write a brief',
    '从选题、完整文稿或参考素材开始，把受众和想讲的重点写清楚。':'Start with a topic, script, or reference. Describe who it’s for and what you want to cover.',
    '确定风格并制作':'Choose a style and create',
    '选择样片风格，设置画幅和配音。也可以在风格工作室保存自己的风格。':'Choose a style, aspect ratio, and voice. You can also save your own style in Style Studio.',
    '审片、排期与复盘':'Review, schedule, and track',
    '在视频管理中检查成片，用日历安排任务，并查看已连接频道的表现。':'Review finished videos, schedule tasks on the calendar, and check connected channel performance.',
    '在「账号与数据」里集中管理频道。':'Manage your channels under Accounts & Insights.',
    '授权后同步频道和视频数据。上传与排期取决于频道授权及发布设置。':'Sync channel and video data after authorization. Uploading and scheduling depend on channel permissions and publishing settings.',
    '支持关联主页。在配置和授权可用时可同步公开视频数据。':'Link a profile and sync public video data when configured and authorized.',
    '可添加主页用于账号管理，运营数据可导入。':'Add profiles for account management and import performance data.',
    '常见问题':'FAQ',
    '我需要连接频道才能制作视频吗？':'Do I need to connect a channel to make videos?',
    '可以先整理创作需求、制作并预览视频。同步频道数据或通过 ORIN 上传 YouTube 视频时，再连接并授权对应频道。':'You can write briefs, make videos, and preview them first. Connect and authorize a channel when you want to sync data or upload to YouTube through ORIN.',
    'ORIN 能直接发布 TikTok 吗？':'Can ORIN publish directly to TikTok?',
    '当前 ORIN 可管理 TikTok 账号，在配置和授权可用时同步数据。TikTok 发布需要在平台或已授权的外部工具中完成。':'ORIN can manage TikTok accounts and sync data when configured and authorized. Publish from TikTok or an authorized external tool.',
    '注册账号需要邀请吗？':'Do I need an invitation to register?',
    '当前工作台支持用邮箱注册。设置至少 12 位的密码，即可创建账号。':'You can register with an email address and a password of at least 12 characters.',
    '团队工作台实行邀请制。请打开管理员发给你的邀请链接，用指定邮箱注册。':'For team access, open the invitation from your administrator and register with the specified email.',
    '首页':'Home','待改进':'Areas to improve','采用并带入创建视频':'Use in Create Video','开始时间':'Start time','结束时间':'End time','本周任务数':'Tasks this week','本月任务数':'Tasks this month','待完成':'Open','即将截止':'Due soon','创建视频':'Create Video','视频管理':'Video Library','风格工作室':'Style Studio','日历':'Calendar','素材':'Assets','账号与数据':'Accounts & Insights','运营分析':'Operations Insights','变现':'Monetization','套餐与用量':'Pricing & Usage','搜索工作台':'Search workspace',
    '概览':'Overview','内容制作':'Production','运营管理':'Operations','内容工作台':'Content workspace','集中查看制作进度、发布安排和账号数据。':'Track production, publishing, and channel performance.','从选题开始制作':'Start with an idea','查看进度、审核与发布状态':'Track progress, review, and publishing','常用操作':'Common actions','新建定时任务':'New recurring task','管理平台连接':'Manage connections','集中管理选题、参考内容和素材文件。':'Manage ideas, references, and media files.','查看账号表现与历史报告。':'Review channel performance and reports.','数据摘要':'Data summary','待处理事项':'To do','视频留存':'Video retention','互动构成':'Engagement breakdown','查看各账号的表现与明细。':'Review channel performance and details.','YouTube 账号表现':'YouTube channel performance','数据说明':'Data notes','发布与制作安排':'Publishing and production schedule',
    '语言与外观':'Language & appearance','调整工作台的显示方式。':'Adjust how the workspace looks.','界面语言':'Interface language','显示模式':'Display mode','视频发布审核':'Publishing review','设置新生成视频进入发布流程的方式。':'Choose how new videos enter the publishing flow.','默认处理方式':'Default handling','自动发布的适用条件':'Automatic publishing requirements','默认方式':'Default mode','人工审核后发布':'Review before publishing','通过技术检查后自动发布':'Publish after technical checks','保存审核设置':'Save review setting','审核设置已保存。':'Review setting saved.',
    '欢迎登录 ORIN':'Welcome to ORIN','注册 ORIN 账号':'Create your ORIN account','一站式视频创作与运营平台':'Your workspace for original video styles, ongoing creation, and content operations.',
    '输入邮箱并设置密码，创建本机账号。':'Enter your email and create a password.','使用邀请指定的邮箱，设置你自己的密码。':'Use the email on your invitation and create a password.','登录已过期，请重新登录。':'Your session expired. Please sign in again.',
    '姓名':'Name','邮箱':'Email','密码':'Password','至少 12 位':'At least 12 characters','注册并进入工作台':'Create account','登录并进入工作台':'Sign in',
    '已有账号，返回登录':'Already have an account? Sign in','没有账号？立即注册':'New here? Create an account','第一次加入？请打开管理员发给你的邀请链接完成注册。':'New to the team? Use the invitation link from your administrator.',
    '欢迎回来，':'Welcome back, ','从创意到发布，轻松制作视频':'Make videos in your own style, from idea to publish','视频创作与自动化任务，一站式管理。':'Create, organize, and grow your video channels in one workspace.',
    '用自己的风格，把想法制作成视频':'Turn an idea into a video with your own style','自动化任务':'Automation','设置周期制作，管理已有任务':'Schedule recurring creation and manage jobs','视频制作流程':'Production workflow','最近作品':'Recent videos','查看全部':'View all','快捷任务':'Quick actions','创建自动化任务':'Create automation','导入素材':'Import assets','连接平台':'Connect a channel','已授权平台':'Connected platforms','管理':'Manage','未授权':'Not connected',
    '从创意到成片，让视频创作更简单':'Create in your own style, from idea to finished video','你想创作什么视频？':'What would you like to make?','支持输入一句选题、详细提示词或完整文稿':'Start with a topic, a detailed brief, or a full script','创作需求':'Creative brief','AI 优化创作需求':'Refine brief with AI','上传文稿':'Upload script','选择制作风格':'Choose a style','以下风格均连接真实制作配置与样片':'Preview styles backed by working production setups','新建风格':'Create a style','推荐风格':'Recommended','我的风格':'My styles','全部风格':'All styles','继续制作':'Continue','创作步骤':'How it works','描述创意':'Describe your idea','输入选题、提示词或文稿':'Add a topic, brief, or script','选择风格':'Choose a style','使用已有风格或新建风格':'Use a style or create one','设置并生成':'Set up and create','确认配置后生成视频':'Review settings and create your video','查看视频管理':'Open video library',
    '已验证':'Available','技术样片':'Technical preview','动态图文解说':'Motion graphics','白板讲解':'Whiteboard','火柴人动作故事':'Stick figure story','二维宠物动作':'2D pet animation','基础火柴人动作':'Basic stick figure motion','基础二维宠物动作':'Basic 2D pet motion','图文、配音与字幕轻动效':'Visuals, voiceover, and captions','持笔书写与白板讲解':'Hand drawn whiteboard scenes','火柴人角色与逐帧动作':'Stick figure characters in motion','固定宠物角色与二维动作':'Consistent pet character in 2D motion','我的风格':'My styles','还没有个人风格':'No saved styles yet','从参考作品或创作需求开始建立，保存后会显示在这里。':'Create one from a reference or a brief. Saved styles appear here.','完成生成后，作品会显示在这里。':'Your finished videos will appear here.',
    '待人工审核':'Awaiting review','待排期':'Ready to schedule','生成失败':'Generation failed','执行中':'In progress','已完成':'Completed','全部任务':'All tasks','生成中':'Generating','待审核':'To review','待发布':'To publish','平台记录':'Published','失败任务':'Failed','预览':'Preview','详情':'Details','编辑':'Edit','删除':'Delete','取消':'Cancel','保存':'Save','重试':'Retry','关闭':'Close',
    '已验证的制作风格':'Production ready styles','内置制作形式':'Built-in production formats','这些样片仅验证生成链路，请先预览效果':'These previews verify the rendering workflow. Check the visual result before use.','内置形式可生成技术样片；请预览画面效果后使用':'Built-in formats can render technical previews. Check the visual result before use.','选择风格，直接开始制作视频':'Preview and use a working style','使用此风格':'Use this style','编辑风格':'Edit style','分析参考 · 生成样片 · 调整并保存':'Analyze a reference, preview the result, then save your style','上传参考':'Upload reference','发送':'Send','视频预览':'Video preview','视频拆解':'Reference analysis','制作方案':'Production plan','风格配置':'Style settings','生成样片':'Create preview','保存风格':'Save style','重新生成':'Regenerate','正在调用后台工具':'Working on your request',
    '制作设置':'Production settings','目标运营账号':'Channel','内容方向':'Content direction','创作语言':'Video language','目标平台':'Platform','画幅':'Aspect ratio','目标时长':'Target length','配音':'Voiceover','创作方式':'Creation mode','单次视频':'One video','确认制作设置':'Review settings','确认并生成':'Review and create','开始生成':'Start generation','返回制作设置':'Back to settings','进入审核与发布':'Review and publish','用此风格再做一条':'Create another video',
    '设置':'Settings','个人信息':'Profile','退出登录':'Sign out','搜索账号、视频、素材、任务…':'Search channels, videos, assets, tasks…','例如：用白板手绘讲清楚 Put 和 Call 的区别，面向期权初学者，并给出一个生活化例子。':'For example: Explain the difference between put and call options with a hand drawn whiteboard video for beginners.',
    '平台连接':'Channel connections','待审核视频':'Videos to review','时长待确认':'Length pending','待确认':'Pending','查看':'View','正在读取授权状态':'Checking connection','打开账号管理':'Open account management',
    '素材库':'Asset library','素材视图':'Asset view','网格':'Grid','列表':'List','不限时间':'Any time','封面优先':'Covers first','播放量从高到低':'Most viewed','最新发布':'Newest first','更多素材操作':'More asset actions','查看计划':'View plan','内容灵感':'Content Inspiration','集中管理选题、参考内容和素材文件。':'Manage ideas, references, and media in one place.','搜索标题、平台、分类':'Search titles, platforms, or categories','发布日期':'Published','全部平台':'All platforms','全部状态':'All statuses','全部':'All','未分类':'Uncategorized','分类':'Category','平台':'Platform','状态':'Status','账号':'Channel','最近动态':'Recent activity','粉丝数':'Followers','查看详情':'View details','管理 YouTube':'Manage YouTube','关联主页':'Link profile','删除账号':'Remove channel','新增账号':'Add channel','新增素材':'Add asset','立即刷新':'Refresh now','搜索素材':'Search assets','搜索标题、平台、分类、频道或日期':'Search title, platform, category, channel, or date','未入库（表格新素材）':'New in source sheet',
    '连接 TikTok':'Connect TikTok','管理 TikTok':'Manage TikTok','通过 TikTok 官方授权，读取账号及公开视频数据。':'Authorize TikTok to sync your profile and public videos.','尚未授权。连接后可自动读取账号和公开视频数据。':'Not connected. Connect to sync profile and public video data.','当前仅保存主页，尚无官方数据回传。':'Only the profile link is saved. No official data has been synced.','当前连接仅用于数据读取；自动发布需要另行取得 TikTok 发布权限和应用审核。':'This connection is for read-only data. Auto-publishing requires additional TikTok approval.','前往 TikTok 授权':'Authorize with TikTok','重新授权':'Reconnect','立即同步':'Sync now','解除授权':'Disconnect','TikTok 官方只读授权':'TikTok read-only authorization','TikTok 账号已授权，正在同步公开视频数据。':'TikTok connected. Syncing public videos.','TikTok 授权已取消。':'TikTok authorization canceled.',
    '今日':'Today','今天':'Today','周一':'Mon','周二':'Tue','周三':'Wed','周四':'Thu','周五':'Fri','周六':'Sat','周日':'Sun','周':'Week','月':'Month','上一周':'Previous week','下一周':'Next week','回到本周':'This week','上一月':'Previous month','下一月':'Next month','回到本月':'This month','新增排期':'Add schedule','排期日历':'Calendar','今日待办':'Today’s tasks',
    '账号管理':'Channels','数据看板':'Insights','待办':'To do','进行中':'In progress','已发布':'Published','已通过':'Approved','已打回':'Changes requested','在池中':'In library','已用':'Used','已归档':'Archived','主力号':'Primary','分发号':'Distribution','测试号':'Test',
    '查看生成进度、审核成片并跟踪发布结果。':'Track production, review finished videos, and manage publishing.','检查项':'Checklist','任务调度':'Task scheduler','新建生成任务':'New production job','添加成片':'Add finished video','平台集成与授权':'Platform integrations','制作方案':'Production plan','编辑方案':'Edit plan','本地方案已保存':'Saved locally','原版参考方案':'Reference plan','待定':'To be decided',
    '创作内容':'Creative brief','视频生成':'Video creation','返回创作需求':'Back to brief','确认生成任务':'Confirm production job','预览并编辑脚本':'Review and edit script','确认生成视频':'Confirm video','确认创建':'Create','选题与脚本':'Topic and script','任务与排期':'Job and schedule','目标账号':'Channel','执行周期':'Frequency','执行时间（北京时间）':'Run time (Beijing time)','定时公开时刻（北京时间）':'Publish time (Beijing time)','一次':'Once','每日':'Daily','每周':'Weekly','自定义间隔':'Custom interval','片名':'Video title','旁白':'Narration','个人风格':'Personal style','制作形式':'Production format','语言':'Language','英文':'English','中文（限现有脚本）':'Chinese (existing scripts only)',
    '视频比例':'Aspect ratio','视频语言':'Video language','视频时长':'Video length','编辑任务':'Edit job','保存计划':'Save schedule','发布包':'Publishing package','人工审核':'Manual review','审核':'Review','通过':'Approve','打回':'Request changes','已保存':'Saved','保存成片':'Save video','选择':'Select','选用已有选题':'Choose a topic','自动匹配':'Auto match','图文轻动效':'Motion graphics','基础白板':'Basic whiteboard','授权素材混剪':'Licensed media montage',
    '参考素材已上传':'Reference uploaded','导入链接':'Import link','分析这个视频':'Analyze this video','按拆解生成方案':'Plan from analysis','样片选题':'Preview topic','修改方案':'Edit plan','设置默认风格':'Set default style','复制':'Duplicate','重命名':'Rename','设默认':'Set default',
    '月收益目标（人民币）':'Monthly revenue goal (CNY)','目标金额':'Target amount','收益记录':'Revenue records','总收益':'Total revenue','暂无记录':'No records',
    '用参考作品或一句想法建立可反复使用的视频风格。':'Build a reusable video style from a reference or a brief.','把你的创作习惯，变成可执行的制作规则':'Turn your creative direction into a reusable production setup','从分析、样片到保存，结果都留在你的工作台。':'Analyze, preview, and save your style in one workspace.','选择风格，直接开始制作视频':'Choose a style and start creating','还没有保存的风格。创建样片后即可保存并在首页复用。':'No saved styles yet. Create a preview and save it to reuse here.','历史版本':'Version history','AI 创作助手':'Creation assistant','免费 AI 模型':'Available AI model','自动切换':'Automatic','上传参考视频或图片，或描述想要的画面。我会先分析，再生成一条可播放的样片。':'Upload a reference video or image, or describe your idea. Start with analysis, then create a playable preview.','上传参考作品并发送“分析这个视频”。':'Upload a reference and ask for an analysis.','样片将在这里播放':'Your preview will appear here','样片选题':'Preview topic','输入这条样片要讲的内容':'Describe the topic for this preview','处理中…':'Working…','排队中':'Queued','AI 正在撰稿':'Writing script','正在配音':'Generating voiceover','正在合成':'Rendering','技术检查通过':'Technical checks passed','静态图片':'Still image','可直接实现':'Available now','需要组合制作能力':'Requires a combination of tools','需要研发或接入新技术':'Requires development','当前条件下暂无法实现':'Unavailable with current setup','待评估':'Pending assessment','待匹配':'Pending match','待选择':'Not selected','待确认':'Pending review',
    '数据看板':'Insights','先看总数，再看趋势。':'Start with totals, then trends.','近 14 天每天总播放':'Daily views, last 14 days','含老视频，当天实际被看的次数。':'Includes views on older videos recorded each day.','每日明细':'Daily details','记一天':'Add a day','各平台粉丝量对比':'Followers by platform','粉丝数在账号页维护。':'Follower counts are maintained on the Channels page.','结论':'Highlights','异常与待办提醒':'Alerts and tasks','去今日处理':'Open today’s tasks','账号排行':'Channel ranking','单条排行 Top 5':'Top 5 videos','查看明细 / 回填':'View and update details','最值得加投入':'Top opportunity','跑得最好的一条':'Top performing video','最需要先改的':'Needs attention','没有逾期任务，排期是干净的。':'No overdue tasks.','留存漏斗：人是在哪一步走的':'Audience retention','互动构成：观众更愿意做哪种动作':'Engagement breakdown',
    '查看各平台累计收益、记账明细和月目标。':'Review recorded revenue by platform and monthly goals.','记一笔收益':'Add revenue','累计总收益':'Total recorded revenue','还没设月收益目标':'No monthly goal set','设置目标':'Set goal','收益类别':'Revenue category','金额':'Amount','明细':'Details','查看明细':'View details','记账日期':'Recorded date','未关联':'Not linked',
    'Google 表格自动刷新；可直接设置状态、编辑或加入排期。点封面预览，点标题打开原网页。':'Synced from the source sheet. Update status, edit, or schedule an asset.','还没有素材，等待首次同步。':'No assets yet. Waiting for the first sync.','没有匹配的素材。':'No matching assets.','视频封面':'Video cover','播放视频':'Play video',
    '看板':'Dashboard','复盘':'Review','国内':'Domestic','海外':'International','发布':'Publish','制作':'Production','其他':'Other','选题':'Topic','脚本':'Script','素材文件':'Media file','账号表':'Channels','视频数据':'Video data','每日数据':'Daily data','排期任务':'Scheduled tasks','切换到日间模式':'Switch to light mode','切换到夜间模式':'Switch to dark mode','消息提醒':'Notifications','日历视图':'Calendar view','没有匹配的记录':'No matching records','重试当前页面':'Retry page','返回首页':'Go home','当前页面暂时打不开':'This page is temporarily unavailable','可以重试，或从左侧打开其他页面。':'Try again or open another page from the sidebar.','团队管理员':'Team admin','团队成员':'Team member','账户菜单':'Account menu','界面颜色':'Interface color',
    '等待生成':'Waiting to generate','正在生成':'Generating','已入队':'Queued','已取消':'Canceled','私享':'Private','不公开列出':'Unlisted','公开':'Public','暂无账号':'No channels','已连接':'Connected','部分连接':'Partially connected','未连接':'Not connected','取消授权':'Disconnect','连接':'Connect','平台上传':'Platform upload','未接入':'Not available','授权设置':'Authorization settings','原视频':'Original video','选用此题':'Use this topic','从今日素材选题':'Choose from today’s assets','进入审核':'Open review','确认打回':'Request changes','确认通过':'Approve','立即上传':'Upload now','上传或公开时间（北京时间）':'Upload or publish time (Beijing time)','确认上传安排':'Confirm upload schedule','版本':'Version','时长':'Duration','字幕':'Captions','模式':'Mode','成片核对':'Final video review','技术检查':'Technical checks','发布状态':'Publishing status','参考来源':'Reference source','发布内容':'Publishing content','任务详情':'Job details','关闭详情':'Close details','任务列表':'Jobs','任务分类':'Job categories','执行动态与历史':'Activity and history','暂无历史执行记录。':'No activity yet.','解析并预览任务':'Review automation plan','支持自然语言':'Describe in plain language',
    '备注':'Notes','标题':'Title','日期':'Date','账号名称':'Channel name','地区':'Region','账号分级':'Channel tier','本周发了几条':'Posts this week','变现路径':'Monetization path','排期':'Schedule','类型':'Type','原始链接':'Source link','开头钩子':'Opening hook','内容结构':'Content structure','可复用的地方':'What to reuse','时长（秒）':'Duration (seconds)','点赞':'Likes','评论':'Comments','分享':'Shares','收藏':'Saves','涨粉':'New followers','2 秒留存（%）':'2-second retention (%)','5 秒留存（%）':'5-second retention (%)','完播率（%）':'Completion rate (%)','平均观看（秒）':'Average watch time (seconds)','点击率（%）':'Click-through rate (%)','当天总播放':'Daily views','投稿数':'Posts','粉丝总数':'Total followers','粉丝净增':'Net new followers','收益':'Revenue','记账金额':'Recorded amount','币种':'Currency','成片':'Finished video','生成形式':'Production format','成片文件路径':'Video file path','生成日期':'Generation date','视频检查项':'Video checklist','检查内容':'Check','检查阶段':'Stage','生成前':'Before production','审核／发布前':'Before review or publishing','复盘记录':'Review records','全部账号':'All channels','未设置':'Not set','新增':'Add','确认删除':'Confirm deletion','确认并保存':'Confirm and save','保存账号':'Save channel','识别主页':'Identify profile','账号主页':'Channel profile','返回':'Back','数据同步':'Data sync','主页与公开内容':'Profile and public content','解除关联':'Unlink','保存关联':'Save link','导入数据':'Import data','存这周复盘':'Save weekly review','数据明细与复盘':'Data details and review',
    '主题与核心观点':'Topic and key message','目标受众与定位':'Audience and positioning','视频结构':'Video structure','画面与视觉表现':'Visual direction','语言、配音与节奏':'Language, voice, and pace','制作引擎执行建议':'Production approach','英语 · 美国':'English · US','英语 · 英国':'English · UK','韩语':'Korean','日语':'Japanese','中文 · 普通话':'Mandarin Chinese','西班牙语':'Spanish','法语':'French','德语':'German','下一步：制作设置':'Next: production settings','采用优化结果，继续制作':'Use refined brief and continue','跳过优化，继续制作':'Continue with original','正在优化…':'Refining…','✨ 优化创作需求':'Refine creative brief','跳过优化':'Skip refinement','采用优化结果':'Use refined brief','继续修改':'Keep editing','恢复原始输入':'Restore original','9:16 竖屏':'9:16 portrait','16:9 横屏':'16:9 landscape','约 30 秒':'About 30 seconds','约 1 分钟':'About 1 minute','约 2 分钟':'About 2 minutes','约 3–5 分钟':'About 3–5 minutes','持续创作 · 每日':'Recurring · daily','持续创作 · 每周':'Recurring · weekly','持续创作 · 自定义间隔':'Recurring · custom','系列任务已保存':'Series saved','视频已生成':'Video generated','正在生成视频':'Generating video','等待启动':'Waiting to start','重试生成':'Retry generation','视频创建阶段':'Video creation stage','风格尚未加载':'Style has not loaded','请先填写创作需求':'Enter your creative brief first','请选择目标账号':'Choose a channel','请选择风格':'Choose a style','原创视频':'Original video','未绑定账号':'No linked channel',
    '＋ 新建风格':'＋ Create a style','← 风格工作室':'← Style Studio','默认':'Default','已绑定账号':'Linked channel','镜头：':'Shots: ','画面：':'Visuals: ','人物与动作：':'Characters and motion: ','声音：':'Audio: ','能力结论：':'Capability: ','实际可用：':'Available: ','执行状态：':'Execution status: ','制作链路：':'Production stages: ','缺口：':'Missing capability: ','画幅：':'Aspect ratio: ','配音：':'Voice: ','动画：':'Animation: ','创作规则：':'Production rules: ','尚未制定方案':'No plan yet','可直接执行':'Ready to execute','组合执行':'Combined execution','等待新技术验证':'Pending technology validation','当前阻止执行':'Execution blocked','选择制作形式':'Choose production format','制作形式尚未通过验收':'This format has not passed validation','风格名称':'Style name','我的视频风格':'My video style','新名称':'New name','背景':'Background','文字':'Text','强调色':'Accent color','挥手':'Wave','行走':'Walk','跳跃':'Jump','舞动':'Dance','分区渐进展示':'Progressive sections','图文卡片轻动效':'Subtle card motion',
    '范围':'Scope','时间':'Time','按国内海外筛选全站':'Filter by region','看板时间范围':'Dashboard time range','互动占比':'Engagement breakdown','总播放':'Total views','总粉丝':'Total followers','总互动':'Total engagement','总涨粉':'New followers','平均完播率':'Average completion rate','待同步':'Pending sync','未填写':'Not entered','暂无平台粉丝数据':'No follower data yet','暂无互动数据':'No engagement data yet','当天暂无播放记录':'No views recorded for this day','还没回填留存数据':'No retention data yet','还没记过收益':'No revenue recorded yet','全部数据（JSON 备份）':'All data (JSON backup)','↑ 导入数据':'↑ Import data','＋ 记一天':'＋ Add a day','2 秒留存':'2-second retention','5 秒留存':'5-second retention','开头钩子':'Opening hook','钩子后留存':'Post-hook retention','完播率':'Completion rate','看到最后的比例':'Share watching to the end','新发视频涨粉':'Followers from new videos','总涨粉（视频带来）':'Followers from videos',
    '风格范围':'Style categories','正在加载制作风格':'Loading production styles','成片预览':'Video preview','放大预览':'Expand preview','脚本分镜':'Storyboard','发布文案':'Publishing copy','制作档案':'Production files','质量检查':'Quality checks','任务与排期':'Job and schedule','时间均为北京时间 UTC+8':'Times are in Beijing time (UTC+8)','自定义间隔（天）':'Custom interval (days)','生产数据概览':'Production overview','定时任务与执行动态':'Schedules and activity','排期日历':'Publishing calendar',
    '工作台视图':'Workspace navigation','当前操作人':'Current user','关闭提示':'Dismiss notification','正在读取本地数据…':'Loading workspace…','视频生成':'Video creation','搜索账号、视频、素材、任务':'Search channels, videos, assets, tasks','消息提醒':'Notifications','登录背景':'Sign-in background','雪山风光':'Mountain landscape','创作者工作室':'Creator studio','操作未完成，请刷新工作台后重试。':'The action could not be completed. Refresh and try again.','操作未完成，请重试。':'The action could not be completed. Try again.','正在保存，请稍后再试。':'Saving. Please wait.','工作台页面渲染失败':'This page could not be displayed','当前支持上传 TXT 或 Markdown 文稿。':'Upload a TXT or Markdown script.','文稿内容为空。':'The script is empty.','所选任务当前不能移除。':'The selected jobs cannot be removed.','风格已保存，可在首页生成视频时使用。':'Style saved. You can use it when creating a video.','视频链接已导入。发送“分析这个视频”开始拆解。':'Video link imported. Ask for an analysis to begin.','参考素材已保存。发送“分析这个视频”即可开始拆解。':'Reference saved. Ask for an analysis to begin.',
    '连接平台账号，查看同步状态和运营数据。':'Connect channels and review sync status and performance.','＋ 新增账号':'＋ Add channel','暂无账号':'No channels yet','粉丝数':'Followers','最近动态':'Recent activity','编辑视频数据':'Edit video data','平均观看':'Average watch time','封面点击率':'Thumbnail click-through rate','今日清单':'Today’s checklist','后续计划':'Upcoming','逾期':'Overdue','＋ 新增排期':'＋ Add schedule','在':'On ','新增排期':'Add schedule',
    '播放':'Play','批量移除':'Remove selected','取消选择':'Clear selection','视频信息':'Video','账号 / 平台':'Channel / platform','比例':'Aspect ratio','更新时间':'Updated','操作':'Actions','未关联账号':'No linked channel','全选当前分类中可移除的任务':'Select removable jobs in this tab','发布记录或执行中的任务不能移除':'Published or running jobs cannot be removed','新建计划':'New schedule','描述需求':'Describe a task','北京时间 · 新版服务运行时执行':'Runs when the local service is active · Beijing time','暂无排队或执行中的定时任务。':'No queued or running jobs.','管理计划':'Manage schedule','已暂停':'Paused','后台执行中':'Running in the background','日志':'Log','完成生成后，视频会显示在这里。':'Finished videos will appear here.','账号授权':'Channel authorization','每日快照':'Daily snapshots','日期（上海）':'Date (Shanghai)','较上次变化':'Change since last snapshot','公开视频总数':'Public videos','频道累计播放':'Channel views','视频预览':'Video preview','在 YouTube 打开 ↗':'Open on YouTube ↗','关闭视频预览':'Close video preview',
    '本机视频服务未启动或需要重新启动工作台。':'The video service is unavailable. Restart the workspace.','已有保存操作，请稍后再试':'Another save is in progress. Try again shortly.','跳转 TikTok Studio':'Open TikTok Studio','YouTube 授权':'YouTube authorization','去账号管理':'Open Channels','已取消排程。':'Schedule canceled.','已重新排队。':'Queued again.','已打回，原因已保存。':'Changes requested and reason saved.','成片状态已更新。':'Video status updated.','请先选择目标账号。':'Choose a target channel first.','请先关联成片文件。':'Link a finished video file first.','审核已通过，成片版本和目标账号已锁定。':'Approved. Video version and target channel are locked.','请先为这个 YouTube 频道绑定上传授权。':'Connect upload authorization for this YouTube channel first.','安排 YouTube 上传':'Schedule YouTube upload','ORIN 到点上传':'ORIN uploads at scheduled time','提前上传，由 YouTube 定时公开':'Upload now; YouTube publishes later','YouTube 原生排期到时公开，请选择「公开」并确认。':'For YouTube scheduled publishing, choose Public and confirm.','已进入提前上传队列，等待 YouTube 排期确认。':'Queued for early upload. Awaiting YouTube scheduling confirmation.','已进入 YouTube 上传队列。':'Added to YouTube upload queue.','已保存 ORIN 定时上传安排。':'ORIN upload schedule saved.','已查询 YouTube，结果见平台回执。':'YouTube checked. See the platform receipt.','尚未关联本机成片，发布包不完整。':'Link a local video to complete the publishing package.','标题为空，请先在审核或任务编辑中补齐。':'Add a title in review or job editing.','简介为空：成片 publish.json 未产出发布文案，请在审核或任务编辑中补齐。':'Add a description in review or job editing.','标签为空：成片 publish.json 未产出标签，请在审核或任务编辑中补齐。':'Add tags in review or job editing.','发布文案已在审核中人工修订，以上传版本为准。':'Publishing copy was edited during review. The upload version takes precedence.',
    '先审核并锁定成片版本':'Review and lock the video version first','人工发布包':'Manual publishing package','回填发布结果':'Record publishing result','该记录尚未关联本机成片。':'This record has no linked local video.','发布包预览':'Publishing package preview','发布计划及待安排成片':'Publishing plans and unscheduled videos','已取消上传计划。':'Upload schedule canceled.','确认从待审核工作台移除成片？本地输出文件会保留。':'Remove this video from review? The local file will be kept.','已从队列移除。':'Removed from queue.','设置目标账号':'Set target channel','保存目标账号':'Save target channel','目标账号已更新。':'Target channel updated.','保存链接':'Save link','链接已保存。':'Link saved.','项目链接':'Project links','任务关联链接':'Job links','打开 GitHub 仓库':'Open GitHub repository','GitHub 未配置':'GitHub not configured','打开 Google Drive':'Open Google Drive','Google Drive 未配置':'Google Drive not configured','工作台保存链接，文件与代码在其原位置管理。':'Links are stored here. Files and code stay in their source locations.','编辑项目链接':'Edit project links','请选择有效的 MP4。':'Choose a valid MP4.','已保存成片，等待审核。':'Video saved and awaiting review.','请先完成成片与目标账号审核。':'Review the video and target channel first.','实际发布时间（北京时间）':'Actual publish time (Beijing time)','保存发布结果':'Save publishing result','发布结果已回写。':'Publishing result saved.','仅已发布视频可记录运营数据。':'Only published videos can have performance data.','播放量':'Views','点击率 %':'Click-through rate %','平均留存 %':'Average retention %','完播率 %':'Completion rate %','保存复盘快照':'Save performance snapshot','运营数据已记录。':'Performance data recorded.',
    '已确认公开':'Confirmed public','已确认私享':'Confirmed private','已确认不公开列出':'Confirmed unlisted','YouTube 已排期':'Scheduled on YouTube','平台处理中':'Processing on platform','平台回执待核实':'Platform receipt needs verification','平台处理失败':'Platform processing failed','平台已接收 · 状态待核实':'Accepted by platform · status pending','授权失效 · 上传已暂停':'Authorization expired · upload paused','已人工回填私享':'Private status entered manually','上传结果待核实':'Upload result needs verification','上传失败':'Upload failed','已回填发布':'Publishing entered manually','历史已发布':'Previously published','打回待修改':'Changes requested','历史审核 · 待锁定':'Review history · needs locking','等待提前上传':'Waiting for early upload','等待上传':'Waiting to upload','正在上传':'Uploading','等待人工发布':'Waiting for manual publish','替换成片':'Replace video','审核通过':'Approve video','打回修改':'Request changes','重新提交审核':'Resubmit for review','撤回审核':'Withdraw review','补做版本审核':'Review video version','修改上传安排':'Change upload schedule','取消上传安排':'Cancel upload schedule','回填复盘数据':'Record performance','核实 YouTube 状态':'Verify YouTube status','关联项目资料':'Link project files','移出队列':'Remove from queue',
    '这条记录已经不存在。':'This record no longer exists.','请输入 http 或 https 链接。':'Enter an HTTP or HTTPS link.','这天该账号已有一条记录，请编辑那条记录。':'A record already exists for this channel on this date. Edit that record.','已保存到本地。':'Saved locally.','生成前检查':'Before production','审核／发布前检查':'Before review or publishing','＋ 添加检查项':'＋ Add checklist item','这条排期已经不存在。':'This scheduled task no longer exists.','仅保存主页':'Save profile only','YouTube 公开订阅':'YouTube public feed','YouTube 官方只读授权':'YouTube read-only authorization','公开内容检查':'Public content check','这个账号已经不存在。':'This channel no longer exists.','运营记录':'Operations record','历史录入':'Historical entry','手动新增':'Add manually','请先登录 ORIN，再连接自己的 YouTube 频道。':'Sign in to ORIN before connecting your YouTube channel.','Google 授权地址无效':'Invalid Google authorization URL','连接 YouTube':'Connect YouTube','粘贴主页链接':'Paste profile link','确认新增账号':'Confirm new channel','账号已新增。':'Channel added.','确认 YouTube 频道':'Confirm YouTube channel','平台未提供':'Not provided by platform','YouTube 已绑定，近期数据将在后台同步。':'YouTube connected. Recent data will sync in the background.','请选择这条工作区的 YouTube 账号':'Choose the corresponding YouTube channel','等待连接目标频道':'Waiting to connect channel','查看上传授权':'View upload authorization','授权读取与上传':'Authorize read and upload','未设置来源':'No source set','尚未设置数据来源。可选择公开订阅、官方只读读取或仅保存主页。':'No data source set. Choose a public feed, read-only authorization, or profile link.','设置数据同步':'Set up data sync','已保存主页':'Profile saved','最近同步失败':'Recent sync failed','等待首次成功同步':'Awaiting first successful sync','公开视频可嵌入':'Public videos can be embedded','已读取平台数据':'Platform data loaded','定时同步已开启':'Scheduled sync is on','手动同步':'Manual sync','近期视频':'Recent videos','发布时间':'Publish time','播放较前次':'Views since last check','平台同步':'Platform sync','管理连接':'Manage connection','该账号不存在':'Channel not found','视频总播放':'Total video views','待完成排期':'Scheduled tasks to complete','最近回填':'Recently updated','查看账号复盘':'View channel review','编辑账号':'Edit channel',
    '上一页':'Previous','下一页':'Next','今日新增':'Added today','加入排期':'Add to schedule','表格里还没有素材，等待首次同步。':'No assets in the sheet yet. Waiting for first sync.','正在读取 Google 表格…':'Loading Google Sheet…','Google 表格返回格式异常，请稍后重试。':'The Google Sheet response is invalid. Try again later.','＋ 新增素材':'＋ Add asset','哪一周':'Week','本周最好的一条，为什么好':'Best post this week and why','本周最差的一条，卡在哪':'Weakest post this week and why','下周只改 1 个点':'One change for next week','周复盘':'Weekly review','本周':'This week','请填哪一周。':'Choose a week.','请至少填写一项复盘内容。':'Add at least one review note.','已保存周复盘。':'Weekly review saved.','已关联主页':'Profile linked','尚未关联平台':'No platform linked','还没有按天数据。可导入每日数据，或点「＋ 记一天」手记。':'No daily data yet. Import it or add a day manually.','近14天每天总播放趋势图':'Daily views, last 14 days','各平台粉丝量对比图':'Followers by platform','总播放（每天口径）':'Total daily views','2 秒掉得多是开头问题，完播掉得多是中段问题。':'A large early drop points to the opening; low completion points to the middle.','分享、收藏占比高 = 有传播和留存价值。':'High shares and saves suggest the video is useful and worth spreading.',
    '平台随所选运营账号自动确定；带锁图标的平台需先在账号管理中绑定。':'The platform follows the selected channel. Connect locked platforms in Channels first.','AI 宠物':'AI pets','平台热门':'Trending topics','娱乐搞笑':'Comedy','期权':'Options','AI 优化请求失败，请重试':'Brief refinement failed. Try again.','优化结果为空，无法采用，请重试':'The refined brief is empty. Try again.','查看目标平台':'View target platform','选择平台':'Choose platform','目标平台列表':'Platforms','选择配音音色':'Choose a voice','配音音色列表':'Voices','试听 / 停止':'Preview / stop','已安装':'Installed','待装模型':'Model not installed','风格不存在':'Style not found','请先分析参考素材':'Analyze the reference first','依据参考素材的拆解结果制定可执行方案，明确无法复刻的部分':'Build an executable plan from the reference analysis and identify what cannot be reproduced.','请输入视频网页链接或 MP4 直链':'Enter a video page URL or direct MP4 link','请输入创作需求':'Enter a creative brief','请先在右侧填写样片选题':'Enter a preview topic on the right.','样片任务已创建。进度会显示在右侧，完成后可以播放。':'Preview job created. Progress will appear on the right, then you can play it.','请先在右侧“风格配置”选择制作形式，或先拆解参考素材':'Choose a production format in Style settings, or analyze a reference first.','请先填写右侧的“样片选题”':'Enter a preview topic on the right.','没有可保存的制作规则':'There are no production rules to save.','删除这个个人风格？已生成的样片文件会保留。':'Delete this style? Existing preview files will be kept.','已载入历史制作参数。生成新样片后可保存为当前版本。':'Previous production settings loaded. Create a new preview to save them as the current version.','该制作形式尚未通过验收':'This production format has not passed validation.','不支持的白板呈现方式':'Unsupported whiteboard mode','该白板形式尚未通过验收':'This whiteboard mode has not passed validation.','不支持的背景方案':'Unsupported background setting','请先上传可用的 MP4 视频':'Upload a usable MP4 video first.',
    'ORIN 蓝':'ORIN blue','爆款对标':'Top performer reference','平台激励·任务':'Platform incentives','带货佣金·小店':'Affiliate commissions','广告分成·流量收益':'Ad revenue','品牌合作':'Brand partnerships','直播打赏':'Live gifts','会员':'Membership','付费内容':'Paid content','抖音':'Douyin','视频号':'WeChat Channels','小红书':'REDnote','公众号':'WeChat Official Account','用户':'User','请选择工作台导出的完整 JSON 备份。':'Choose a complete JSON workspace backup.','保存并复用创作规则':'Save and reuse your creative direction','视频创作':'Video creation','从创意到成片':'From brief to finished video','账号运营':'Channel operations','管理、审核与发布':'Organize, review, and publish','用自己的风格创作视频':'Videos in your own style','建立个人风格、制作视频并管理运营账号。':'Create a style, produce videos, and manage your channels.','切到日间模式':'Switch to light mode','切到夜间模式':'Switch to dark mode','已复制，可以发给受邀成员。':'Copied. Share it with the invited member.','链接已选中，可手动复制。':'Link selected. Copy it manually.','关闭消息提醒':'Close notifications','已导入本地数据。':'Local data imported.','ORIN 登录网址不可用。':'ORIN sign-in URL is unavailable.','YouTube 频道授权已保存。':'YouTube channel authorization saved.','YouTube 授权已取消。':'YouTube authorization canceled.','工作台启动失败':'Workspace failed to start','无法打开工作台':'Unable to open workspace','请确认工作台服务正常运行，再重新加载。':'Check that the workspace service is running, then reload.',
    '图文、配音、字幕':'Visuals, voiceover, and captions','可选分区展示或持笔书写':'Progressive sections or hand drawn writing','逐帧动作与原创旁白':'Frame-by-frame motion with original narration','固定角色配色与逐帧动作':'Consistent character colors and frame-by-frame motion','已选上传视频，可用于自动剪辑':'Uploaded video selected for automatic editing','请先在左侧上传 MP4 视频素材':'Upload an MP4 on the left first','例如：分析这个视频；做一条关于小习惯的样片；把背景改成浅蓝色…':'For example: Analyze this video, make a preview about daily habits, or change the background to light blue…','或粘贴视频网页链接（YouTube / B站 / 抖音等公开页面，需有使用权）':'Or paste an accessible video link (YouTube, Bilibili, Douyin; rights required)','我的白板风格':'My whiteboard style','上传参考作品并发送“分析这个视频”。':'Upload a reference and ask for an analysis.','描述需求后，AI 会选择当前实际可用的制作形式。':'Describe your idea and the assistant will select an available production format.','视频细节来自抽样关键帧和模型推断，请复核原片。':'Some details are inferred from sampled frames. Check the original video.','画面内嵌':'Embedded in video',
    '还没有按天数据。可导入每日数据，或点「＋ 记一天」手记。':'No daily data yet. Import records or add a day manually.','总播放（每天口径）':'Total daily views','还没回填留存数据':'No retention data yet','未填写':'Not entered','暂无互动数据':'No engagement data yet','暂无平台粉丝数据':'No follower data yet','粉丝':'Followers','总播放':'Total views','总粉丝':'Total followers','总互动':'Total engagement','总涨粉':'New followers','2 秒留存平均':'Average 2-second retention','还没记过收益':'No revenue recorded yet','当天暂无播放记录':'No views recorded today','分享、收藏占比高 = 有传播和留存价值。':'High shares and saves suggest lasting value.',
    '视频检查项':'Video checklist','检查项':'Checklist','检查内容':'Check','技术检查通过，等待人工审核。':'Technical checks passed. Awaiting manual review.','人工审核':'Manual review','审核通过':'Approved','打回原因：':'Reason for changes: ','确认从待审核工作台移除成片？本地输出文件会保留。':'Remove this video from review? The local video file will remain.','重新提交审核':'Resubmit for review','撤回审核':'Withdraw review','审核通过':'Approve','打回修改':'Request changes','进入审核与发布':'Review and publish','发布文案':'Publishing copy','发布状态':'Publishing status','成片状态':'Video status','成片文件':'Video file','关联 MP4':'Link MP4','关联 MP4 · ':'Link MP4 · ','成片核对':'Review finished video','脚本 / 发布文案 / 质量检查':'Script / publishing copy / quality checks','脚本分镜待接入。':'Storyboard not available yet.','此记录暂无附加档案。':'No additional production files for this record.','预览成片 · ':'Preview video · ','打回修改 · ':'Request changes · ','人工审核 · ':'Manual review · ','回填运营复盘 · ':'Record performance · ','设置目标账号':'Set target channel','确定发布平台':'Choose publishing platform','发布包预览':'Publishing package preview','打开原网页':'Open original page','原视频':'Original video',
    '管理计划':'Manage schedule','取消上传安排':'Cancel upload schedule','修改上传安排':'Edit upload schedule','新建计划':'Create schedule','计划':'Scheduled','开始':'Started','进行中':'In progress','正在上传':'Uploading','上传结果待核实':'Upload needs verification','核实 YouTube 状态':'Verify YouTube status','YouTube 已排期':'Scheduled on YouTube','平台处理中':'Processing on platform','上传失败':'Upload failed','排队中':'Queued','已暂停':'Paused','已取消':'Canceled','手动发布':'Publish manually','等待人工发布':'Awaiting manual publishing','进入审核':'Open review','先审核并锁定成片版本':'Review and lock this version first','发布文案已在审核中人工修订，以上传版本为准。':'Publishing copy was edited in review. The upload version takes precedence.','发布记录或执行中的任务不能移除':'Published or running jobs cannot be removed.','待发布':'Ready to publish','已发布':'Published',
    '视频比例':'Aspect ratio','视频时长':'Video length','视频语言':'Video language','配音音色':'Voice','字幕语言':'Caption language','选择运营账号':'Choose channel','目标账号':'Target channel','未关联账号':'No linked channel','未关联':'Not linked','连接 YouTube':'Connect YouTube','YouTube 官方授权':'YouTube authorization','跳转 TikTok Studio':'Open TikTok Studio','平台上传':'Platform upload','已连接':'Connected','部分连接':'Partially connected','未连接':'Not connected','关联项目资料':'Link project files','编辑项目链接':'Edit project links','保存本地制作方案':'Save local production plan','制作方案':'Production plan','生成前检查':'Preproduction checks','审核／发布前检查':'Review and publishing checks',
    '输入视频主题、选题或一句话想法…':'Enter a topic or describe your idea…','选择视频比例':'Choose aspect ratio','选择视频语言':'Choose video language','选择视频时长':'Choose video length','选择风格':'Choose style','继续制作':'Continue','视频管理':'Video Library','取消':'Cancel','保存':'Save','确定':'Confirm','关闭':'Close','详情':'Details','预览':'Preview','编辑':'Edit','删除':'Delete','复制':'Duplicate','重试':'Retry',
    '生成方式':'Production method','参考选题':'Reference topic','审核与发布':'Review and publish','审核时间':'Review time','上传计划':'Upload plan','平台公开排期':'Platform publishing schedule','平台回执':'Platform receipt','打开 YouTube Studio':'Open YouTube Studio','打开公开视频':'Open public video','发布结果':'Publishing result','打开已发布视频':'Open published video','补录公开时间':'Enter actual publish time','平台视频 ID':'Platform video ID','复盘数据':'Performance data','补录快照':'Add snapshot','来自补录资料，未连接自动数据同步。':'Imported record. Automatic data sync is not connected.','关联资料':'Linked resources','打开关联代码':'Open linked code','打开关联素材':'Open linked assets','分区渐进式白板讲解':'Progressive whiteboard explanation','使用已授权素材自动剪辑':'Edit with licensed assets','已保存的个人制作风格':'Saved personal production style','画面表现':'Visual direction','语言与节奏':'Language and pacing','制作要求':'Production requirements','画幅可设置':'Aspect ratio can be set','恢复原文':'Restore original','请先选择一个可用风格。':'Choose an available style first.','请先输入创作需求或文稿。':'Enter a brief or script first.','优化结果为空，请重试或直接使用原文。':'The refined brief is empty. Retry or use the original.','自动模型':'Automatic model','AI 优化失败，请稍后重试。':'AI refinement failed. Try again later.','请先输入创作需求或上传文稿。':'Enter a brief or upload a script first.','请先选择一个可用的制作风格。':'Choose an available production style first.','期权策略':'Options strategies','投资理财':'Personal finance','AI 工具':'AI tools','请填写任务指令。':'Describe the job first.','中文成片使用现有中文制作脚本；脚本决定风格和时长。':'Chinese videos use existing Chinese scripts. The script determines style and length.','根据输入内容自动匹配选题方向':'Match topic direction to your brief','约30秒':'About 30 seconds','约1分钟':'About 1 minute','约2分钟':'About 2 minutes','约3至5分钟':'About 3–5 minutes','个人风格规则：':'Personal style rules: ','输入内容过长，请缩短后再生成。':'Your brief is too long. Shorten it and retry.','正在撰稿…':'Writing script…','生成视频':'Create video','本机生成引擎未就绪。':'The local production engine is unavailable.','当前范围没有可选账号。':'No channels available in this scope.','当前没有符合所选比例的中文制作模板，请直接粘贴你的文字稿继续。':'No Chinese production setup matches this aspect ratio. Paste your script to continue.','当前没有可直接套用的制作模板，请直接粘贴你的文字稿继续。':'No ready-to-use production setup is available. Paste your script to continue.',
    '编辑定时计划':'Edit schedule','请选择':'Select','仅自定义周期生效，2–90 天':'Only applies to custom intervals, 2–90 days','请选择模板':'Choose a template','不选择，使用下方文字稿':'None; use the script below','不使用':'Do not use','沿用脚本 / 默认竖屏':'Use script / default portrait','沿用脚本':'Use script settings','沿用所选脚本的语言、画幅和配音。':'Use the selected script’s language, aspect ratio, and voice.','旁白可编辑，每段配一组画面。':'Edit narration; each paragraph becomes a scene.','请填写执行时间。':'Set a run time.','自动选题与现有脚本请选择其一。':'Choose automatic topics or an existing script.','请选现有脚本，或填写片名和旁白。':'Choose a script or add a title and narration.','现有脚本和新旁白任选其一。':'Choose an existing script or new narration.','所选脚本的画幅与要求不一致。':'The script aspect ratio does not match the request.','所选脚本的语言与要求不一致。':'The script language does not match the request.','生成任务已保存。':'Production job saved.','周期计划已保存。':'Recurring schedule saved.','使用我的文字稿制作视频':'Create from my script','已创建生成任务':'Production job created','查看执行':'View progress','暂无执行记录':'No runs yet','编辑计划':'Edit schedule','暂停':'Pause','恢复':'Resume','归档计划':'Archive schedule','修改一次性执行时间':'Change one-time run time','执行时间已更新。':'Run time updated.','封面待接入':'Cover pending','无封面':'No cover','发布标题':'Publishing title','简介全文':'Full description','标签':'Tags','封面说明':'Cover notes','播放列表':'Playlist','公开视频':'Public video','画面与配音复核':'Visual and voice review','发布放行':'Ready to publish','待复核':'Needs review','审核通过前不放行':'Publishing blocked until approval','音画时差':'Audio sync offset','字幕结束':'Captions end','描述':'Description','形式':'Format','选题方向':'Topic direction','查看成片记录':'View video record','渲染日志':'Render log','取消排程':'Cancel schedule','修改时间':'Change time','立即重试':'Retry now','制作配置':'Production settings','生产脚本':'Production script','自填英文旁白':'Custom English narration','计划生成':'Scheduled generation','执行记录':'Run history','历史日志':'Past logs','在 YouTube 打开':'Open on YouTube','公开时间':'Public time',
    '将同步公开订阅中的近期视频。粉丝数需连接 YouTube。':'Recent public videos will sync. Connect YouTube to retrieve follower counts.','将保存主页链接。运营数据可导入，自动采集暂未接通。':'The profile link will be saved. Import performance data manually; automatic sync is not connected.','已授权':'Authorized','尚未授权。连接后可在审核后上传视频，也可读取频道基础数据。':'Not authorized. Connect to upload approved videos and read channel basics.','尚未设置数据来源。可选择公开订阅、官方只读读取或仅保存主页。':'Choose a public feed, read-only authorization, or profile link as the data source.','建议先用公开订阅。需要 /channel/UC… 链接，约每 6 小时同步近期公开视频。':'Start with the public feed. It needs a /channel/UC… link and syncs recent public videos about every six hours.','需要工作台成员的频道只读 OAuth 凭据。授权完成后可每小时读取基础数据。':'A workspace member must authorize read-only channel access. Basics can then sync hourly.','每天可检查一次指定视频是否可嵌入。运营指标可从后台导出并导入，浏览器会话同步待接入。':'Embedding can be checked daily. Export and import performance metrics; browser-session sync is not connected.','保存账号主页，并继续手动补录或导入运营数据。':'Save the channel profile and continue with manual or imported performance data.','这条视频已经不存在。':'This video no longer exists.','（无标题）':'(Untitled)','这条表格素材已更新，请刷新列表后重试。':'This sheet asset changed. Refresh the list and retry.','尚无可比较的单条播放数据；先同步平台数据或回填已发布视频的数据。':'No comparable video views yet. Sync platform data or update published video records.','暂无完播率记录，暂不能判断观众在哪段流失。':'No completion data yet to identify audience drop-off.','尚无成功采集结果':'No successful sync yet','已记录数据':'Recorded data','视频记录':'Video records','记录内播放':'Views in records','视频记录来自补录或手动回填；不等于平台累计播放。':'Video records are imported or entered manually; they are not the platform’s total views.','复盘结论':'Review findings','依据此账号现有记录生成，缺失指标不作推断。':'Based on available records for this channel; missing metrics are not inferred.','平台最近采集的视频':'Recently synced platform videos','当前只验证了公开视频可嵌入，未取得播放与互动数据。':'Only public video embedding was checked; views and engagement were not retrieved.','尚无平台视频列表。可在账号管理中设置数据同步，或使用下方「回填一条」。':'No platform videos yet. Set up sync in Channels or add a record below.','仅显示最近一次成功采集的前 8 条；与下方回填记录分开。':'Shows the first eight videos from the latest successful sync, separate from manual records.','平台数据需先成功同步。':'Platform data must sync successfully first.','单条视频数据':'Video performance','互动':'Engagement','＋ 回填一条':'＋ Add a record','投稿':'Posts','已有复盘记录':'Saved reviews','＋ 新增复盘':'＋ Add review','单条视频':'Video','排序':'Sort','日期最新':'Newest','播放最多':'Most views','完播率最高':'Highest completion rate','涨粉最多':'Most new followers',
    '已保存月收益目标。':'Monthly revenue goal saved.','＋ 记一笔收益':'＋ Add revenue','月收益目标':'Monthly revenue goal','各平台累计收益':'Revenue by platform','人民币记账合计 · 点击平台筛选明细':'Recorded total in CNY · select a platform for details','按类别汇总':'By category','收益明细':'Revenue details','来源':'Source','语言与画幅':'Language and aspect ratio','制作时间或频率':'Production time or frequency','已保存本地制作方案。':'Local production plan saved.','这条成片记录已经不存在。':'This video record no longer exists.','无法播放此文件。可尝试使用浏览器支持的 MP4 或 WebM。':'This file cannot be played. Try a browser-compatible MP4 or WebM.'
  };
  let language = 'en';
  let applying = false;
  const originalText = new WeakMap();
  const originalAttributes = new WeakMap();
  const originalOptions = new WeakMap();
  function translate(value) {
    const trimmed = value.trim();
    if (en[trimmed]) return value.replace(trimmed, en[trimmed]);
    return value.replace(/^当前风格：/, 'Current style: ')
      .replace(/^已选择「(.+)」，继续后可确认账号、语言、画幅、时长与配音。$/, 'Selected “$1”. Review your channel, language, aspect ratio, length, and voice next.')
      .replace(/^已授权 (\d+) 个账号$/, '$1 connected channel(s)')
      .replace(/ · 待审核$/, ' · To review').replace(/ · 待人工审核$/, ' · Awaiting review').replace(/ · 待排期$/, ' · Ready to schedule')
      .replace(/^版本 (\d+)$/, 'Version $1').replace(/ · 版本 (\d+)$/, ' · Version $1')
      .replace(/^(\d+) 个账号$/, '$1 channels').replace(/^(.+)账号 · (\d+) ([▸▾])$/, (_, label, count, caret) => `${en[label] || label} channels · ${count} ${caret}`)
      .replace(/^播放 (\d[\d,.]*)$/, 'Views $1').replace(/^查看 (.+)$/, 'View $1')
      .replace(/^编辑排期：/, 'Edit schedule: ')
      .replace(/^已保存 (\d+) 个$/, '$1 saved')
      .replace(/^(\d+) 个已保存$/, '$1 saved')
      .replace(/^已选 (\d+) 项$/, '$1 selected')
      .replace(/^更新时间 ([↓↑])$/, 'Updated $1')
      .replace(/^(.+) · 已绑定账号$/, '$1 · Linked channel')
      .replace(/^今天还有 (\d+) 件要处理$/, '$1 tasks due today')
      .replace(/^当前没有(.+)任务。$/, (_, label) => `No ${en[label] || label} jobs.`)
      .replace(/ · 播放 ([\d,.]+)$/, ' · $1 views')
      .replace(/^近 (\d+) 天$/, 'Last $1 days')
      .replace(/^有数据 (\d+) 个账号$/, '$1 channels with data')
      .replace(/^总播放 ([\d,.KMB]+)$/, '$1 total views')
      .replace(/^粉丝 ([\d,.KMB]+)$/, '$1 followers')
      .replace(/^已选择 (\d+) 条$/, '$1 selected')
      .replace(/^(\d{4})年(\d{1,2})月$/, (_, year, month) => new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1))));
  }
  function apply(root = document.body) {
    if (applying || !root) return;
    applying = true;
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
    document.title = document.body?.classList?.contains('team-signed-out') ? 'ORIN'
      : language === 'en' ? 'ORIN · Video Workspace' : 'ORIN · 生成视频工作台';
    if (typeof document.createTreeWalker !== 'function') { applying = false; return; }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    if (root.nodeType === Node.TEXT_NODE) nodes.push(root);
    for (const node of nodes) {
      if (['SCRIPT','STYLE','TEXTAREA','OPTION'].includes(node.parentElement?.tagName)) continue;
      if (language === 'en') {
        const next = translate(node.nodeValue);
        if (next !== node.nodeValue) { originalText.set(node, node.nodeValue); node.nodeValue = next; }
      } else if (originalText.has(node)) { node.nodeValue = originalText.get(node); originalText.delete(node); }
    }
    const elements = [...(root.nodeType === Node.ELEMENT_NODE ? [root] : []), ...(root.querySelectorAll?.('[placeholder],[aria-label],[title],option') || [])];
    for (const element of elements) {
      for (const attr of ['placeholder','aria-label','title']) if (element.hasAttribute(attr)) {
        const value = element.getAttribute(attr);
        if (language === 'en') {
          const next = translate(value);
          if (next !== value) { if (!originalAttributes.has(element)) originalAttributes.set(element, new Map()); originalAttributes.get(element).set(attr, value); element.setAttribute(attr, next); }
        } else if (originalAttributes.get(element)?.has(attr)) { element.setAttribute(attr, originalAttributes.get(element).get(attr)); originalAttributes.get(element).delete(attr); }
      }
      if (element.tagName === 'OPTION') {
        if (language === 'en') { const next = translate(element.textContent); if (next !== element.textContent) { originalOptions.set(element, element.textContent); element.textContent = next; } }
        else if (originalOptions.has(element)) { element.textContent = originalOptions.get(element); originalOptions.delete(element); }
      }
    }
    const picker = document.getElementById('ui-language'); if (picker) picker.value = language;
    applying = false;
  }
  function init(snapshot) {
    const historical = (snapshot?.accounts?.length || 0) + (snapshot?.reviewQueue?.length || 0) + (snapshot?.settings?.orinStyles?.styles?.length || 0) + (snapshot?.settings?.localVideo?.jobs?.length || 0);
    language = snapshot?.settings?.uiLanguage || (historical ? 'zh-CN' : 'en');
    apply();
  }
  function mount() {
    const host = document.getElementById('profile-language-slot');
    if (!host || document.getElementById('ui-language')) return;
    const label = document.createElement('label'); label.className = 'language-control';
    label.innerHTML = '<span class="visually-hidden">Language / 语言</span><select id="ui-language" aria-label="Language / 语言"><option value="en">English</option><option value="zh-CN">简体中文</option></select>';
    host.append(label);
    label.querySelector('select').value = language;
    label.querySelector('select').addEventListener('change', async event => {
      language = event.target.value;
      if (typeof data !== 'undefined' && data) await persist(next => { next.settings.uiLanguage = language; });
      else if (typeof teamLogin === 'function') teamLogin();
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const observer = new MutationObserver(records => {
      if (language !== 'en' || applying) return;
      for (const record of records) {
        if (record.type === 'characterData') { if (record.target.parentElement) apply(record.target); continue; }
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) apply(node);
          else if (node.nodeType === Node.TEXT_NODE && node.parentElement && !['SCRIPT','STYLE','TEXTAREA','OPTION'].includes(node.parentElement.tagName)) apply(node);
        }
      }
    });
    observer.observe(document.body, { childList:true, characterData:true, subtree:true });
  });
  return { get language() { return language; }, init, apply, mount, translate, t(english, chinese) { return language === 'en' ? english : chinese; }, set(value) { language = value === 'zh-CN' ? value : 'en'; apply(); } };
})();
