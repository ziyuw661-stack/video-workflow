'use strict';

// One catalog for pricing cards and the comparison table. No credit or payment
// entitlement is inferred from a video job count.
const ORIN_PRICING = (() => {
  const plans = Object.freeze([
    { id:'free', name:'Free', icon:'sprout', monthly:0, annualMonthly:0, annualTotal:0, annualSavings:0, credits:30, standardVideos:3, oneTime:true, styles:1, series:0, channels:1, members:1, assets:true, scheduled:false, autoPublish:false, basicAnalytics:true, advancedAnalytics:false, priority:false, collaboration:false, tagline:['Start your creative journey.','开启你的创作之旅。'] },
    { id:'creator', name:'Creator', icon:'video', monthly:19, annualMonthly:15, annualTotal:180, annualSavings:48, credits:300, standardVideos:30, oneTime:false, styles:5, series:1, channels:3, members:1, assets:true, scheduled:true, autoPublish:true, basicAnalytics:true, advancedAnalytics:false, priority:false, collaboration:false, tagline:['Built for independent creators.','为独立创作者而设计。'] },
    { id:'pro', name:'Pro', icon:'layers', monthly:49, annualMonthly:39, annualTotal:468, annualSavings:120, credits:1000, standardVideos:100, oneTime:false, styles:20, series:5, channels:10, members:1, assets:true, scheduled:true, autoPublish:true, basicAnalytics:true, advancedAnalytics:true, priority:true, collaboration:false, tagline:['Create more. Automate smarter.','创作更多，自动化更高效。'] },
    { id:'team', name:'Team', icon:'team', monthly:99, annualMonthly:79, annualTotal:948, annualSavings:240, credits:2500, standardVideos:250, oneTime:false, styles:50, series:20, channels:25, members:3, assets:true, scheduled:true, autoPublish:true, basicAnalytics:true, advancedAnalytics:true, priority:true, collaboration:true, tagline:['Scale your content, together.','与团队一起扩大内容产能。'] }
  ]);
  const features = Object.freeze([
    ['credits','Generation credits','生成积分'],['standardVideos','Standard video reference','标准视频参考额度'],['styles','Custom styles','专属创作风格'],['series','Automated series','自动创作系列'],['channels','Connected channels','运营账号'],['members','Team members','团队成员'],
    ['assets','Asset management','素材管理'],['scheduled','Scheduled creation','定时自动创作'],['autoPublish','Multi-platform auto publishing','多平台自动发布'],['basicAnalytics','Basic analytics','基础数据分析'],['advancedAnalytics','Advanced analytics','高级运营分析'],['priority','Priority generation queue','优先生成队列'],['collaboration','Team collaboration','团队协作']
  ]);
  const icons = {
    sprout:'<path d="M12 21v-9M12 15c-6 0-8-3-8-8 5 0 8 2 8 8Zm0-4c0-5 3-7 8-7 0 5-2 8-8 8Z"/>',
    video:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M3 11h18M7 7l2-4m4 4 2-4m4 4 2-4M10 14l5 3-5 3z"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    team:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2H3Zm13-15a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5h-3"/>'
  };
  const price = (plan, cycle) => cycle === 'annual' ? plan.annualMonthly : plan.monthly;
  const currentPlan = billing => billing?.verified === true && plans.some(plan => plan.id === billing.planId) ? billing.planId : null;
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  const text = (en, zh) => ORIN_I18N.t(en, zh);
  const value = (plan, key) => {
    const item = plan[key];
    if (typeof item === 'boolean') return item ? '<span class="pricing-check" aria-label="Included">✓</span>' : '<span class="pricing-dash">—</span>';
    if (key === 'credits' || key === 'standardVideos') return `${item.toLocaleString('en-US')} <small>${plan.oneTime ? text('one-time','一次性') : text('/ month','/ 月')}</small>`;
    return String(item);
  };
  const cardHighlights = plan => {
    const line = (key, singular, plural, zh) => [value(plan,key), text(plan[key] === 1 ? singular : plural, zh)];
    const shared = [[value(plan,'credits'), text('generation credits','生成积分')], [value(plan,'standardVideos'), text('standard videos (reference)','条标准视频（参考）')], line('styles','custom style','custom styles','种专属风格')];
    if (plan.id === 'free') return [...shared, line('channels','connected channel','connected channels','个运营账号'), ['',text('Asset management','素材管理')], ['',text('Basic analytics','基础数据分析')]];
    return [...shared, line('series','automated series','automated series','个自动创作系列'), line('channels','connected channel','connected channels','个运营账号'), plan.id === 'team' ? line('members','team member','team members','位团队成员') : ['', plan.id === 'pro' ? text('Advanced analytics','高级运营分析') : text('Scheduled creation','定时自动创作')]];
  };
  const dateLabel = date => {
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat(ORIN_I18N.language === 'en' ? 'en-US' : 'zh-CN', { year:'numeric', month:'short', day:'numeric' }).format(parsed);
  };
  function render(cycle, workspace, billing) {
    const selected = cycle === 'monthly' ? 'monthly' : 'annual';
    const activePlan = currentPlan(billing);
    const sub = billing?.subscription;
    const credit = billing?.credits;
    const knownCredits = Boolean(credit && Number.isFinite(credit.balance) && Number.isFinite(credit.used) && Number.isFinite(credit.remaining) && credit.ledgerId);
    const jobs = workspace?.settings?.localVideo?.jobs || [];
    const finished = jobs.filter(job => job.state === 'done').length;
    const styles = workspace?.settings?.orinStyles?.styles || [];
    const cycles = `<div class="pricing-cycle" role="group" aria-label="${text('Billing cycle','计费周期')}"><button type="button" data-action="pricingCycle" data-value="monthly" aria-pressed="${selected === 'monthly'}">${text('Monthly','月付')}</button><button type="button" data-action="pricingCycle" data-value="annual" aria-pressed="${selected === 'annual'}">${text('Annual','年付')} <span>${text('Save 20%','节省 20%')}</span></button></div>`;
    const cards = plans.map(plan => {
      const isCurrent = plan.id === activePlan;
      const cta = !activePlan ? text('Checking plan…','正在核对套餐…') : isCurrent ? plan.id === 'free' ? text('Current Plan','当前套餐') : text('Manage Subscription','管理订阅') : activePlan === 'free' ? ({free:text('Get Started','开始使用'),creator:text('Choose Creator','选择 Creator'),pro:text('Choose Pro','选择 Pro'),team:text('Choose Team','选择 Team')})[plan.id] : text('Upgrade','升级套餐');
      const billed = plan.id === 'free' ? text('Forever free','永久免费') : selected === 'annual' ? text(`Billed $${plan.annualTotal} annually`,`每年实际支付 $${plan.annualTotal}`) : text(`Billed $${plan.monthly} monthly`,`每月实际支付 $${plan.monthly}`);
      return `<article class="pricing-plan${plan.id === 'pro' ? ' is-recommended' : ''}" data-plan="${plan.id}">${plan.id === 'pro' ? `<span class="pricing-recommended">${text('★ Recommended','★ 推荐')}</span>` : ''}<div class="pricing-plan-heading"><span class="pricing-icon">${icon(plan.icon)}</span><div><h2>${plan.name}</h2><p>${text(...plan.tagline)}</p></div></div><div class="pricing-price-block"><div class="pricing-price"><strong>$${price(plan,selected)}</strong><span>${plan.id === 'free' ? '' : text('/ month','/ 月')}</span></div><p>${billed}</p>${selected === 'annual' && plan.annualSavings ? `<span class="pricing-savings">${text(`Save $${plan.annualSavings} / year`,`每年节省 $${plan.annualSavings}`)}</span>` : ''}</div><ul class="pricing-highlights">${cardHighlights(plan).map(([count,label]) => `<li><span class="pricing-tick">✓</span><span>${count ? `<strong>${count}</strong> ` : ''}${label}</span></li>`).join('')}</ul><button type="button" class="pricing-cta${plan.id === 'pro' ? ' primary' : ''}" data-action="pricingChoose" data-value="${plan.id}"${!activePlan || (isCurrent && plan.id === 'free') ? ' disabled' : ''}>${cta}</button></article>`;
    }).join('');
    const compare = `<section class="pricing-section pricing-compare"><h2>${text('Compare Plans','套餐权益对比')}</h2><div class="pricing-table-scroll"><table><thead><tr><th scope="col">${text('Feature','权益')}</th>${plans.map(plan => `<th scope="col"${plan.id === 'pro' ? ' class="is-pro"' : ''}>${plan.name}</th>`).join('')}</tr></thead><tbody>${features.map(([key,en,zh]) => `<tr><th scope="row">${text(en,zh)}</th>${plans.map(plan => `<td${plan.id === 'pro' ? ' class="is-pro"' : ''}>${value(plan,key)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="pricing-table-note">${text('Standard video counts are estimates. Credits vary by format, length, and model.','标准视频条数仅供参考；实际积分消耗取决于视频形式、时长和模型。')}</p></section>`;
    const benefits = [[text('Automate your production','自动化创作'),text('Build a repeatable publishing rhythm.','建立可持续的内容生产节奏。')],[text('Keep your style consistent','保持风格一致'),text('Reuse the creative rules you have saved.','反复使用已保存的创作规则。')],[text('Manage multiple channels','运营多个平台'),text('Keep videos and accounts in one workspace.','在同一工作台管理视频与账号。')],[text('Learn from performance','用数据指导创作'),text('Review results and improve the next video.','根据表现复盘并改进下一条视频。')]];
    const more = `<section class="pricing-section pricing-value"><h2>${text('More Value with ORIN','ORIN 带来更多价值')}</h2><ul>${benefits.map(([title,description]) => `<li><span class="pricing-tick">✓</span><div><strong>${title}</strong><small>${description}</small></div></li>`).join('')}</ul></section>`;
    const usage = `<section class="pricing-section pricing-usage"><div class="pricing-section-heading"><h2>${text('Usage & Credits','用量与积分')}</h2><div class="pricing-usage-actions"><span>${text('Current plan: ','当前套餐：')}${plans.find(plan => plan.id === activePlan)?.name || '—'}</span><button type="button" data-action="pricingCredits">${text('Add credits','购买额外积分')}</button></div></div><div class="pricing-usage-grid"><div><span>${text('Credit balance','积分余额')}</span><strong>${knownCredits ? credit.balance.toLocaleString('en-US') : '—'}</strong></div><div><span>${text('Credits used','已使用积分')}</span><strong>${knownCredits ? credit.used.toLocaleString('en-US') : '—'}</strong></div><div><span>${text('Credits remaining','剩余积分')}</span><strong>${knownCredits ? credit.remaining.toLocaleString('en-US') : '—'}</strong></div><div><span>${text('Next renewal','下次续费')}</span><strong>${activePlan !== 'free' && sub?.currentPeriodEnd ? dateLabel(sub.currentPeriodEnd) : '—'}</strong></div></div><p>${knownCredits ? text('Credit use is based on the recorded ledger.','积分用量来自已记录的账本。') : text('Credit accounting is not active yet. No balance or spending is estimated.','积分账本尚未启用，因此不估算余额或消耗。')} ${text(`Actual workspace activity: ${jobs.length} jobs, ${finished} finished, ${styles.length} saved styles.`,`真实工作区记录：${jobs.length} 个任务、${finished} 个已完成、${styles.length} 个已保存风格。`)}</p></section>`;
    const faq = [[text('Can I subscribe today?','现在可以订阅吗？'),text('Checkout is not connected yet. Choosing a plan will not charge you or activate a subscription.','尚未接入结账。选择套餐不会扣费或开通会员。')],[text('How do credits work?','积分如何消耗？'),text('Different formats, durations, and models use different amounts of credits. Final rates will be shown before checkout.','不同视频形式、时长和模型的积分消耗不同；正式费率将在开通前公布。')],[text('When will my plan renew?','套餐何时续费？'),text('Annual plans are billed once per year; monthly plans once per month. Renewal dates appear here only after billing is connected.','年付每年扣款一次，月付每月扣款一次；接入支付后才会显示实际续费日期。')],[text('Can I cancel or request a refund?','可以取消或退款吗？'),text('Cancellation and refund terms will be available before any purchase is enabled. No payment is being collected now.','取消和退款条款将在开放购买前公布；目前不会收取费用。')]];
    return `<section class="pricing-page"><header class="pricing-hero"><h1>${text('Choose the plan that <em>grows</em> with you.','选择与你的创作一起<em>成长</em>的套餐。')}</h1><p>${text('From idea to publish, ORIN helps you create, automate, and grow your video content.','从创意到发布，ORIN 帮你创作、自动化生产并发展视频内容。')}</p>${cycles}</header><div class="pricing-grid">${cards}</div><p class="pricing-availability">${text('Checkout and plan entitlements are not active yet. Choosing a plan does not start billing.','结账与套餐权益尚未启用；选择套餐不会产生扣费。')}</p><div class="pricing-mid">${compare}${more}</div>${usage}<section class="pricing-section pricing-faq"><h2>${text('Frequently Asked Questions','常见问题')}</h2><div>${faq.map(([q,a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section></section>`;
  }
  return { plans, features, price, currentPlan, render };
})();

let pricingCycle = 'annual';
let pricingStatus = null;
let pricingStatusLoading = false;
let pricingStatusError = '';
async function loadPricingStatus() {
  if (pricingStatusLoading) return;
  pricingStatusLoading = true;
  try {
    const response = await fetch('/api/billing/status');
    if (!response.ok) throw new Error('Billing status unavailable');
    const result = await response.json();
    if (result.verified !== true || !ORIN_PRICING.plans.some(plan => plan.id === result.planId)) throw new Error('Invalid billing status');
    pricingStatus = result;
    pricingStatusError = '';
  } catch (error) { pricingStatusError = error.message; }
  finally { pricingStatusLoading = false; if (typeof data !== 'undefined' && data) render(); }
}
renderers.pricing = () => {
  if (!pricingStatus && !pricingStatusLoading && !pricingStatusError) loadPricingStatus();
  const body = ORIN_PRICING.render(pricingCycle, data, pricingStatus);
  return pricingStatusError ? body.replace('<section class="pricing-page">', `<section class="pricing-page"><div class="pricing-status-error" role="alert">${ORIN_I18N.t('Unable to verify your plan.','无法核对当前套餐。')} <button type="button" data-action="pricingReload">${ORIN_I18N.t('Retry','重试')}</button></div>`) : body;
};
actions.pricingCycle = value => { pricingCycle = value === 'monthly' ? 'monthly' : 'annual'; render(); };
actions.pricingReload = () => { pricingStatusError = ''; loadPricingStatus(); render(); };
actions.pricingChoose = value => {
  const plan = ORIN_PRICING.plans.find(item => item.id === value);
  if (!plan || !pricingStatus || (plan.id === 'free' && ORIN_PRICING.currentPlan(pricingStatus) === value)) return;
  const t = ORIN_I18N.t;
  const current = ORIN_PRICING.currentPlan(pricingStatus) === value;
  detailDialog(t(current ? 'Manage Subscription' : `${plan.name} subscription`,current ? '管理订阅' : `订阅 ${plan.name}`), `<p class="sub">${t(current ? 'The subscription management portal is not connected. Your plan has not changed.' : 'Checkout is not connected. No payment has been made and your current plan has not changed.',current ? '订阅管理入口尚未接入，当前套餐没有改变。' : '尚未接入结账。没有产生付款，当前套餐也没有改变。')}</p>`);
};
actions.pricingCredits = () => {
  const t = ORIN_I18N.t;
  detailDialog(t('Additional credits','额外积分'), `<p class="sub">${t('Additional credit purchases are not available yet. No payment has been made or credits added.','额外积分购买尚未开放，没有产生付款或增加积分。')}</p>`);
};
