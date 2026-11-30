import test from 'node:test';
import assert from 'node:assert/strict';
import { entitlementForPrice, isPlanId, LEGACY_PRICES, PLANS, PRICING_VERSION } from '../src/lib/plans.ts';
const price=(plan, overrides={})=>({id:'price_new',currency:'aud',unit_amount:PLANS[plan].monthlyPrice*100,recurring:{interval:'month',interval_count:1},metadata:{plan,pricing_version:PRICING_VERSION},...overrides});
test('new plans grant the published allowances at the published amounts',()=>{
  assert.deepEqual(Object.values(PLANS).map(p=>[p.monthlyPrice,p.credits]),[[39,60],[99,200],[299,900]]);
  for(const plan of Object.keys(PLANS))assert.equal(entitlementForPrice(price(plan)).credits,PLANS[plan].credits);
});
test('previous aligned subscriptions retain their purchased price and allowance',()=>{
  for(const [plan,amount,credits] of [['base',2900,60],['pro',9900,200],['business',29900,900]]) {
    assert.deepEqual(entitlementForPrice(price(plan,{unit_amount:amount,metadata:{plan,pricing_version:'2026-11-30-aligned'}})),{plan,credits,version:'2026-11-30-aligned'});
  }
  assert.throws(()=>entitlementForPrice(price('base',{unit_amount:2900})));
});
test('the previous Ultra launch offers keep their purchased credits',()=>{
  for(const [plan,amount,credits] of [['base',1900,10],['pro',4900,35],['business',14900,120]]) {
    assert.deepEqual(entitlementForPrice(price(plan,{unit_amount:amount,metadata:{plan,pricing_version:'2026-11-30'}})),{plan,credits,version:'2026-11-30'});
  }
});
test('existing Stripe prices preserve legacy credits',()=>{
  for(const [id,entitlement] of Object.entries(LEGACY_PRICES)) {
    assert.deepEqual(entitlementForPrice({...price('base'),id}),{...entitlement,version:'legacy'});
  }
});
test('unknown prices, wrong currencies, altered amounts and annual subscriptions fail closed',()=>{
  for(const overrides of [{metadata:{}},{unit_amount:490},{currency:'usd'},{recurring:{interval:'year',interval_count:1}},{recurring:{interval:'month',interval_count:2}}]) {
    assert.throws(()=>entitlementForPrice(price('pro',overrides)));
  }
  for(const value of ['constructor','__proto__','enterprise',null,42])assert.equal(isPlanId(value),false);
});
