import test from 'node:test';
import assert from 'node:assert/strict';
import { entitlementForPrice, isPlanId, LEGACY_PRICES, PLANS, ENTERPRISE_TIERS, planOffer, PRICING_VERSION } from '../src/lib/plans.ts';
const price=(plan, overrides={},billing='monthly',credits=PLANS[plan].credits)=>{
  const offer=planOffer(plan,credits);
  return {id:'price_new',currency:'aud',unit_amount:(billing==='yearly'?offer.yearlyMonthlyPrice*12:offer.monthlyPrice)*100,recurring:{interval:billing==='yearly'?'year':'month',interval_count:1},metadata:{plan,billing,render_allowance:String(credits),pricing_version:PRICING_VERSION},...overrides};
};
test('fixed plans and previously provisioned volumes retain their exact monthly allowance',()=>{
  assert.deepEqual(Object.values(PLANS).map(p=>[p.monthlyPrice,p.yearlyMonthlyPrice,p.credits]),[[39,25,6],[55,29,20],[119,59,60],[379,349,500]]);
  for(const plan of Object.keys(PLANS))for(const billing of ['monthly','yearly']) {
    assert.equal(entitlementForPrice(price(plan,{},billing)).credits,PLANS[plan].credits);
  }
  for(const tier of ENTERPRISE_TIERS)for(const billing of ['monthly','yearly']) {
    assert.equal(entitlementForPrice(price('business',{},billing,tier.credits)).credits,tier.credits);
  }
});
test('every older version retains its purchased price and allowance',()=>{
  for(const [version,offers] of [
    ['2026-11-30-basic39',[['base',3900,60],['pro',9900,200],['business',29900,900]]],
    ['2026-11-30-aligned',[['base',2900,60],['pro',9900,200],['business',29900,900]]],
    ['2026-11-30',[['base',1900,10],['pro',4900,35],['business',14900,120]]],
  ])for(const [plan,amount,credits] of offers) {
    assert.deepEqual(entitlementForPrice(price(plan,{unit_amount:amount,metadata:{plan,pricing_version:version}})),{plan,credits,version});
  }
});
test('existing Stripe prices preserve legacy credits',()=>{
  for(const [id,entitlement] of Object.entries(LEGACY_PRICES))assert.deepEqual(entitlementForPrice({...price('base'),id}),{...entitlement,version:'legacy'});
});
test('unknown prices, currencies, amounts, allowances and billing periods fail closed',()=>{
  for(const overrides of [
    {metadata:{}},{unit_amount:490},{currency:'usd'},
    {recurring:{interval:'year',interval_count:1}}, {recurring:{interval:'month',interval_count:2}},
    {metadata:{...price('pro').metadata,render_allowance:'10000'}},
    {metadata:{...price('pro').metadata,billing:'weekly'}},
    {metadata:{...price('pro').metadata,render_allowance:''}},
  ])assert.throws(()=>entitlementForPrice(price('pro',overrides)));
  assert.throws(()=>planOffer('business',999));
  assert.throws(()=>planOffer('base',500));
  assert.throws(()=>entitlementForPrice(price('business',{unit_amount:37900},'yearly')));
  for(const value of ['constructor','__proto__','enterprise',null,42])assert.equal(isPlanId(value),false);
});
