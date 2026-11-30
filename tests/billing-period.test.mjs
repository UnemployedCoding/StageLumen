import test from 'node:test';
import assert from 'node:assert/strict';
import {invoicePaysCurrentPeriod} from '../src/lib/billing-period.ts';

test('only the paid matching subscription period and price can grant credits', () => {
  const sub={id:'sub_1',items:{data:[{id:'si_1',current_period_end:200,price:{id:'price_new'}}]}};
  const invoice={status:'paid',billing_reason:'subscription_cycle',lines:{data:[{
    quantity:1,period:{end:200},pricing:{price_details:{price:'price_new'}},
    parent:{subscription_item_details:{subscription:'sub_1',subscription_item:'si_1',proration:false}},
  }]}};
  assert.equal(invoicePaysCurrentPeriod(invoice,sub),true);
  for (const mutate of [
    x=>x.status='open', x=>x.billing_reason='subscription_update',
    x=>x.lines.data[0].period.end=100, // replay of an older paid invoice
    x=>x.lines.data[0].pricing.price_details.price='price_legacy',
    x=>x.lines.data[0].parent.subscription_item_details.subscription='sub_other',
    x=>x.lines.data[0].parent.subscription_item_details.proration=true,
    x=>x.lines.data[0].quantity=2,
  ]) {
    const changed=structuredClone(invoice);mutate(changed);
    assert.equal(invoicePaysCurrentPeriod(changed,sub),false);
  }
});
