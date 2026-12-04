import Stripe from "stripe";
import { invoicePaysCurrentPeriod, monthlyAllowanceEnd } from "@/lib/billing-period";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlementForPrice, isPlanId, PLANS, planOffer, stripePriceConfiguration, isBilling, PRICING_VERSION, type Billing, type PlanId } from "@/lib/plans";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-05-27.dahlia",
});

// Versioned lookup keys prevent the new website ever selling an old allowance.
// Creates a separate price on first use. Existing subscriptions are untouched.
export async function getStripePriceId(plan: PlanId, billing: Billing = "monthly", credits?: number): Promise<string> {
  if (credits !== undefined && credits !== PLANS[plan].credits) throw new Error("Choose the published render allowance");
  const offer = planOffer(plan);
  const configuration = stripePriceConfiguration(plan, billing, credits);
  const lookupKey = configuration.lookup_key;
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  let price = existing.data[0];
  if (!price) {
    price = await stripe.prices.create(configuration, { idempotencyKey: lookupKey });
  }
  const entitlement = entitlementForPrice(price);
  if (entitlement.plan !== plan || entitlement.credits !== offer.credits || entitlement.version !== PRICING_VERSION) {
    throw new Error("Billing offer does not match the selected plan");
  }
  return price.id;
}

export async function createCheckoutSession({ userId, userEmail, plan, origin, billing = "monthly", credits }: {
  userId: string; userEmail?: string; plan: string; origin: string; billing?: Billing; credits?: number;
}) {
  const normalizedPlan = plan.toLowerCase();
  if (!isPlanId(normalizedPlan)) throw new Error("Invalid subscription plan");
  if (!isBilling(billing)) throw new Error("Invalid billing period");
  if (credits !== undefined && credits !== PLANS[normalizedPlan].credits) throw new Error("Choose the published render allowance");
  planOffer(normalizedPlan);
  const db = createAdminClient();
  const returnOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || origin).origin;
  // Do not accidentally stack multiple monthly subscriptions for one user.
  const { data: active, error: activeError } = await db.from("subscriptions").select("id")
    .eq("user_id", userId).eq("status", "active").limit(1).maybeSingle();
  if (activeError) throw new Error("Could not check your existing subscription");
  if (active) throw new Error("You already have an active subscription. Manage it from Billing in your dashboard.");
  const priceId = await getStripePriceId(normalizedPlan, billing, credits);
  const { data: profile, error: profileError } = await db.from("profiles")
    .select("stripe_customer_id").eq("id", userId).maybeSingle();
  if (profileError) throw new Error("Could not load your billing account");
  let customerId: string | undefined = profile?.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: userEmail, metadata: { supabase_user_id: userId } },
      { idempotencyKey: `stagelumen_customer_${userId}` });
    customerId = customer.id;
    const { error } = await db.from("profiles").update({ stripe_customer_id: customerId }).eq("id", userId);
    if (error) throw new Error("Could not save your billing account");
  }
  const metadata = { supabase_user_id: userId, plan: normalizedPlan, pricing_version: PRICING_VERSION, billing };
  return stripe.checkout.sessions.create({
    customer: customerId, mode: "subscription", payment_method_types: ["card"],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${returnOrigin}/dashboard?checkout_success=true`, cancel_url: `${returnOrigin}/prices?canceled=true`,
    metadata, subscription_data: { metadata },
  });
}

// Yearly customers pay once, but receive the same allowance each subscription
// month. The existing ledger makes these on-demand grants safe to replay.
export async function grantPaidSubscription(sub: Stripe.Subscription, invoice: Stripe.Invoice, suppliedUserId?: string) {
  if (sub.status !== "active" || !invoicePaysCurrentPeriod(invoice, sub)) return;
  const item = sub.items.data[0];
  const entitlement = entitlementForPrice(item.price);
  const yearly = item.price.recurring?.interval === "year";
  const allowanceEnd = yearly ? monthlyAllowanceEnd(item.current_period_start, item.current_period_end) : item.current_period_end;
  if (allowanceEnd === null) return;
  const db = createAdminClient();
  let userId = sub.metadata.supabase_user_id || suppliedUserId;
  if (!userId) {
    const { data, error } = await db.from("subscriptions").select("user_id")
      .eq("stripe_subscription_id", sub.id).maybeSingle();
    if (error) throw error;
    userId = data?.user_id;
  }
  if (!userId) throw new Error("Subscription has no associated user");
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const { error } = await db.rpc("grant_subscription_credits", {
    p_user_id: userId, p_subscription_id: sub.id, p_customer_id: customerId,
    p_plan: entitlement.plan, p_credits: entitlement.credits,
    p_period_end: new Date(allowanceEnd * 1000).toISOString(), p_version: entitlement.version,
  });
  if (error) throw error;
  if (yearly) {
    const { error: updateError } = await db.from("subscriptions").update({
      billing: "yearly", current_period_end: new Date(item.current_period_end * 1000).toISOString(),
    }).eq("stripe_subscription_id", sub.id);
    if (updateError) throw updateError;
  }
}

export async function refreshAnnualAllowance(userId: string) {
  const db = createAdminClient();
  const { data, error } = await db.from("subscriptions").select("stripe_subscription_id")
    .eq("user_id", userId).eq("status", "active").eq("billing", "yearly");
  if (error) throw error;
  for (const record of data || []) {
    const sub = await stripe.subscriptions.retrieve(record.stripe_subscription_id);
    const item = sub.items.data[0];
    if (sub.status !== "active" || !item || item.current_period_end <= Date.now() / 1000) {
      const { error: updateError } = await db.from("subscriptions").update({ status: "inactive" })
        .eq("stripe_subscription_id", sub.id);
      if (updateError) throw updateError;
      throw new Error("Your subscription is no longer active. Please check Billing.");
    }
    const invoice = sub.latest_invoice;
    if (!invoice) throw new Error("Your yearly payment could not be verified.");
    const paidInvoice = typeof invoice === "string" ? await stripe.invoices.retrieve(invoice) : invoice;
    if (!invoicePaysCurrentPeriod(paidInvoice, sub)) throw new Error("Your yearly payment could not be verified.");
    await grantPaidSubscription(sub, paidInvoice);
  }
}
