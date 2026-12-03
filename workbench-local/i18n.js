'use strict';
// UI language is separate from narration, captions, and task language.
const ORIN_I18N = (() => {
  const en = {
    '首页':'Home','创建视频':'Create Video','视频管理':'Video Library','风格工作室':'Style Studio','日历':'Calendar','素材':'Assets','账号与数据':'Accounts & Insights','变现':'Monetization','套餐与用量':'Pricing & Usage',
    '欢迎登录 ORIN':'Welcome to ORIN','注册 ORIN 账号':'Create your ORIN account','一站式视频创作与运营平台':'Your workspace for original video styles, ongoing creation, and content operations.',
    '输入邮箱并设置密码，创建本机账号。':'Enter your email and create a password.','使用邀请指定的邮箱，设置你自己的密码。':'Use the email on your invitation and create a password.','登录已过期，请重新登录。':'Your session expired. Please sign in again.',
    '姓名':'Name','邮箱':'Email','密码':'Password','至少 12 位':'At least 12 characters','注册并进入工作台':'Create account','登录并进入工作台':'Sign in',
    '已有账号，返回登录':'Already have an account? Sign in','没有账号？立即注册':'New here? Create an account','第一次加入？请打开管理员发给你的邀请链接完成注册。':'New to the team? Use the invitation link from your administrator.',
    '欢迎回来，':'Welcome back, ','从创意到发布，轻松制作视频':'Make videos in your own style, from idea to publish','视频创作与自动化任务，一站式管理。':'Create, organize, and grow your video channels in one workspace.',
    '用自己的风格，把想法制作成视频':'Turn an idea into a video with your own style','自动化任务':'Automation','设置周期制作，管理已有任务':'Schedule recurring creation and manage jobs','视频制作流程':'Production workflow','最近作品':'Recent videos','查看全部':'View all','快捷任务':'Quick actions','创建自动化任务':'Create automation','导入素材':'Import assets','连接平台':'Connect a channel','已授权平台':'Connected platforms','管理':'Manage','未授权':'Not connected',
    '从创意到成片，让视频创作更简单':'Create in your own style, from idea to finished video','你想创作什么视频？':'What would you like to make?','支持输入一句选题、详细提示词或完整文稿':'Start with a topic, a detailed brief, or a full script','创作需求':'Creative brief','AI 优化创作需求':'Refine brief with AI','上传文稿':'Upload script','选择制作风格':'Choose a style','以下风格均连接真实制作配置与样片':'Preview styles backed by working production setups','新建风格':'Create a style','推荐风格':'Recommended','我的风格':'My styles','全部风格':'All styles','继续制作':'Continue','创作步骤':'How it works','描述创意':'Describe your idea','输入选题、提示词或文稿':'Add a topic, brief, or script','选择风格':'Choose a style','使用已有风格或新建风格':'Use a style or create one','设置并生成':'Set up and create','确认配置后生成视频':'Review settings and create your video','查看视频管理':'Open video library',
    '已验证':'Available','动态图文解说':'Motion graphics','白板讲解':'Whiteboard','火柴人动作故事':'Stick figure story','二维宠物动作':'2D pet animation','图文、配音与字幕轻动效':'Visuals, voiceover, and captions','持笔书写与白板讲解':'Hand drawn whiteboard scenes','火柴人角色与逐帧动作':'Stick figure characters in motion','固定宠物角色与二维动作':'Consistent pet character in 2D motion','我的风格':'My styles','还没有个人风格':'No saved styles yet','从参考作品或创作需求开始建立，保存后会显示在这里。':'Create one from a reference or a brief. Saved styles appear here.','完成生成后，作品会显示在这里。':'Your finished videos will appear here.',
    '待人工审核':'Awaiting review','待排期':'Ready to schedule','生成失败':'Generation failed','执行中':'In progress','已完成':'Completed','全部任务':'All tasks','生成中':'Generating','待审核':'To review','待发布':'To publish','平台记录':'Published','失败任务':'Failed','预览':'Preview','详情':'Details','编辑':'Edit','删除':'Delete','取消':'Cancel','保存':'Save','重试':'Retry','关闭':'Close',
    '已验证的制作风格':'Production ready styles','选择风格，直接开始制作视频':'Preview and use a working style','使用此风格':'Use this style','编辑风格':'Edit style','分析参考 · 生成样片 · 调整并保存':'Analyze a reference, preview the result, then save your style','上传参考':'Upload reference','发送':'Send','视频预览':'Video preview','视频拆解':'Reference analysis','制作方案':'Production plan','风格配置':'Style settings','生成样片':'Create preview','保存风格':'Save style','重新生成':'Regenerate','正在调用后台工具':'Working on your request',
    '制作设置':'Production settings','目标运营账号':'Channel','内容方向':'Content direction','创作语言':'Video language','目标平台':'Platform','画幅':'Aspect ratio','目标时长':'Target length','配音':'Voiceover','创作方式':'Creation mode','单次视频':'One video','确认制作设置':'Review settings','确认并生成':'Review and create','开始生成':'Start generation','返回制作设置':'Back to settings','进入审核与发布':'Review and publish','用此风格再做一条':'Create another video',
    '设置':'Settings','个人信息':'Profile','退出登录':'Sign out','搜索账号、视频、素材、任务…':'Search channels, videos, assets, tasks…','例如：用白板手绘讲清楚 Put 和 Call 的区别，面向期权初学者，并给出一个生活化例子。':'For example: Explain the difference between put and call options with a hand drawn whiteboard video for beginners.'
  };
  let language = 'zh-CN';
  let applying = false;
  function translate(value) {
    const trimmed = value.trim();
    if (en[trimmed]) return value.replace(trimmed, en[trimmed]);
    return value.replace(/^当前风格：/, 'Current style: ').replace(/^已选择「(.+)」，继续后可确认账号、语言、画幅、时长与配音。$/, 'Selected “$1”. Review your channel, language, aspect ratio, length, and voice next.').replace(/^已授权 (\d+) 个账号$/, '$1 connected channel(s)').replace(/^版本 (\d+)$/, 'Version $1');
  }
  function apply(root = document.body) {
    if (applying || !root) return;
    applying = true;
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
    document.title = language === 'en' ? 'ORIN · Video Workspace' : 'ORIN · 生成视频工作台';
    if (language === 'en') {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) if (!['SCRIPT','STYLE','TEXTAREA','OPTION'].includes(node.parentElement?.tagName)) { const next = translate(node.nodeValue); if (next !== node.nodeValue) node.nodeValue = next; }
      for (const element of root.querySelectorAll('[placeholder],[aria-label],[title],option')) {
        for (const attr of ['placeholder','aria-label','title']) if (element.hasAttribute(attr)) { const value = element.getAttribute(attr), next = translate(value); if (next !== value) element.setAttribute(attr, next); }
        if (element.tagName === 'OPTION') { const next = translate(element.textContent); if (next !== element.textContent) element.textContent = next; }
      }
    }
    const picker = document.getElementById('ui-language'); if (picker) picker.value = language;
    applying = false;
  }
  function init(snapshot) {
    language = snapshot?.settings?.uiLanguage || 'zh-CN';
    apply();
  }
  function mount() {
    const actions = document.querySelector('.header-actions');
    if (!actions || document.getElementById('ui-language')) return;
    const label = document.createElement('label'); label.className = 'language-control';
    label.innerHTML = '<span class="visually-hidden">Language / 语言</span><select id="ui-language" aria-label="Language / 语言"><option value="en">English</option><option value="zh-CN">简体中文</option></select>';
    actions.insertBefore(label, actions.querySelector('#mode-toggle'));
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
      for (const record of records) for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) apply(node);
    });
    observer.observe(document.body, { childList:true, subtree:true });
  });
  return { get language() { return language; }, init, apply, mount, set(value) { language = value === 'zh-CN' ? value : 'en'; apply(); } };
})();
