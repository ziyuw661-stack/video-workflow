'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load() {
  let renders = 0;
  const context = vm.createContext({
    renderers:{}, actions:{}, data:{ settings:{ localVideo:{ jobs:[{state:'done'},{state:'failed'}] }, orinStyles:{styles:[{}]} }, accounts:[] },
    ORIN_I18N:{ language:'en', t:(en,zh) => context.ORIN_I18N.language === 'en' ? en : zh },
    render:() => { renders++; }, h:value => String(value), detailDialog:() => {},
    Intl, Date
  });
  vm.runInContext(fs.readFileSync(__dirname + '/pricing.js', 'utf8') + '\nthis.catalog = ORIN_PRICING;', context);
  return { context, get renders() { return renders; } };
}
const freeStatus = { verified:true, planId:'free', subscription:null, credits:null };

test('one plan catalog drives monthly and annual prices, savings, and every entitlement', () => {
  const { context } = load();
  const plans = context.catalog.plans;
  assert.deepEqual(Array.from(plans, plan => [plan.monthly, plan.annualMonthly, plan.annualTotal, plan.annualSavings]), [[0,0,0,0],[19,15,180,48],[49,39,468,120],[99,79,948,240]]);
  for (const plan of plans.slice(1)) assert.equal(plan.monthly * 12 - plan.annualTotal, plan.annualSavings);
  assert.equal(context.catalog.features.length, 13);
  const annual = context.catalog.render('annual', context.data, freeStatus);
  assert.match(annual, /Billed \$468 annually/);
  assert.match(annual, /Save \$120 \/ year/);
  assert.match(annual, /1,000 <small>\/ month<\/small>/);
  assert.match(annual, /Credit accounting is not active yet/);
  assert.doesNotMatch(annual, /Proposed pricing|estimated spending/);
  context.actions.pricingCycle('monthly');
  const monthly = context.catalog.render('monthly', context.data, freeStatus);
  assert.equal(monthly.includes('Billed $49 monthly'), true);
  assert.equal(monthly.includes('Save $120 / year'), false);
});

test('actual workspace records and a verified subscription control status without activating payment', () => {
  const { context } = load();
  assert.equal(context.catalog.currentPlan(freeStatus), 'free');
  assert.match(context.catalog.render('annual', context.data, freeStatus), /Current Plan/);
  assert.match(context.catalog.render('annual', context.data, freeStatus), /2 jobs, 1 finished, 1 saved styles/);
  context.data.settings.billing = { verifiedSubscription:{ planId:'pro', status:'active', provider:'future-provider', verifiedAt:'2026-12-03', currentPeriodEnd:'2027-12-03' } };
  assert.equal(context.catalog.currentPlan(context.data.settings.billing), null);
  const paid = { verified:true, planId:'pro', subscription:{currentPeriodEnd:'2027-12-03'}, credits:null };
  assert.equal(context.catalog.currentPlan(paid), 'pro');
  assert.match(context.catalog.render('annual', context.data, paid), /Manage Subscription/);
  context.ORIN_I18N.language = 'zh-CN';
  assert.match(context.catalog.render('annual', context.data, freeStatus), /每年实际支付 \$468/);
  assert.match(context.catalog.render('annual', context.data, freeStatus), /积分账本尚未启用/);
});
