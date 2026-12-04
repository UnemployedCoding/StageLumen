// A delayed invoice must not grant the subscription's newer, unpaid period.
// These structural types also accept Stripe's fully populated API objects.
type PaidInvoice = {
  status: string | null; billing_reason: string | null;
  lines: { data: Array<{
    period: { end: number }; quantity: number | null;
    parent: { subscription_item_details: {
      subscription: string | null; subscription_item: string; proration: boolean;
    } | null } | null;
    pricing: { price_details?: { price: string | { id: string } } } | null;
  }> };
};
export function invoicePaysCurrentPeriod(invoice: PaidInvoice, subscription: {
  id: string; items: { data: Array<{ id: string; current_period_end: number; price: { id: string } }> };
}) {
  if (invoice.status !== "paid" ||
      !["subscription_create", "subscription_cycle"].includes(invoice.billing_reason || "") ||
      subscription.items.data.length !== 1) return false;
  const item = subscription.items.data[0];
  return invoice.lines.data.some(line => {
    const details = line.parent?.subscription_item_details;
    const price = line.pricing?.price_details?.price;
    const priceId = typeof price === "string" ? price : price?.id;
    return details?.subscription === subscription.id && details.subscription_item === item.id &&
      !details.proration && line.quantity === 1 && line.period.end === item.current_period_end &&
      priceId === item.price.id;
  });
}

// Anchor every boundary to the original day, clamping short months (Jan 31 →
// Feb 28 → Mar 31). No grants before payment starts or after paid access ends.
export function monthlyAllowanceEnd(start: number, end: number, now = Date.now() / 1000): number | null {
  if (now < start || now >= end) return null;
  const anchor = new Date(start * 1000);
  for (let month = 1; month <= 12; month++) {
    const boundary = new Date(anchor);
    boundary.setUTCDate(1);
    boundary.setUTCMonth(anchor.getUTCMonth() + month);
    const last = new Date(Date.UTC(boundary.getUTCFullYear(), boundary.getUTCMonth() + 1, 0)).getUTCDate();
    boundary.setUTCDate(Math.min(anchor.getUTCDate(), last));
    const seconds = Math.min(boundary.getTime() / 1000, end);
    if (seconds > now) return seconds;
  }
  return null;
}
