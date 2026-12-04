// Creates only versioned catalog prices. Does not change subscriptions or charge.
// Run with Node 24: node scripts/sync-pricing.mjs
import dotenv from 'dotenv';
import Stripe from 'stripe';
import {PLANS, ENTERPRISE_TIERS, PRICING_VERSION, stripePriceConfiguration, entitlementForPrice} from '../src/lib/plans.ts';
dotenv.config({path:process.argv[2] || '.env.local',quiet:true});
const stripe=new Stripe(process.env.STRIPE_SECRET_KEY,{apiVersion:'2026-05-27.dahlia'});
let count=0;
for(const plan of Object.keys(PLANS))for(const credits of plan==='business'?ENTERPRISE_TIERS.map(t=>t.credits):[PLANS[plan].credits])for(const billing of ['monthly','yearly']) {
  const config=stripePriceConfiguration(plan,billing,credits);
  let price=(await stripe.prices.list({lookup_keys:[config.lookup_key],active:true,limit:1})).data[0];
  if(!price)price=await stripe.prices.create(config,{idempotencyKey:config.lookup_key});
  const entitlement=entitlementForPrice(price);
  if(entitlement.plan!==plan||entitlement.credits!==credits||entitlement.version!==PRICING_VERSION)throw new Error('Catalog validation failed');
  console.log(JSON.stringify({plan,billing,credits,amount:price.unit_amount/100,currency:price.currency,live:price.livemode}));
  count++;
}
console.log(`Verified ${count} versioned prices. Existing subscriptions unchanged.`);
