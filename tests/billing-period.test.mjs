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

test('annual allowances reset on anchored monthly boundaries, without rollover or expired access', async () => {
  const {monthlyAllowanceEnd}=await import('../src/lib/billing-period.ts');
  const sec=value=>Date.parse(value)/1000;
  const start=sec('2028-01-31T13:15:00Z'),end=sec('2029-01-31T13:15:00Z');
  const boundary=now=>monthlyAllowanceEnd(start,end,sec(now));
  assert.equal(boundary('2028-01-31T13:15:00Z'),sec('2028-02-29T13:15:00Z'));
  assert.equal(boundary('2028-02-29T13:15:00Z'),sec('2028-03-31T13:15:00Z'));
  assert.equal(boundary('2028-04-30T13:15:00Z'),sec('2028-05-31T13:15:00Z'));
  assert.equal(boundary('2028-11-02T00:00:00Z'),sec('2028-11-30T13:15:00Z'));
  assert.equal(boundary('2029-01-30T00:00:00Z'),end);
  assert.equal(boundary('2028-01-31T13:14:59Z'),null);
  assert.equal(boundary('2029-01-31T13:15:00Z'),null);
});
