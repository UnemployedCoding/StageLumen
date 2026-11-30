import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlementForPrice, isPlanId, PLANS, PRICING_VERSION, type PlanId } from "@/lib/plans";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-05-27.dahlia",
});

// Versioned lookup keys prevent the new website ever selling an old allowance.
// Creates a separate price on first use. Existing subscriptions are untouched.
export async function getStripePriceId(plan: PlanId): Promise<string> {
  const lookupKey = `stagelumen_${PRICING_VERSION}_${plan}_aud_monthly`;
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  let price = existing.data[0];
  if (!price) {
    const offer = PLANS[plan];
    price = await stripe.prices.create({
      currency: "aud", unit_amount: offer.monthlyPrice * 100,
      recurring: { interval: "month" }, lookup_key: lookupKey, tax_behavior: "inclusive",
      product_data: { name: `StageLumen ${offer.name}`, metadata: { pricing_version: PRICING_VERSION } },
      metadata: { plan, pricing_version: PRICING_VERSION },
    }, { idempotencyKey: lookupKey });
  }
  const entitlement = entitlementForPrice(price);
  if (entitlement.plan !== plan || entitlement.version !== PRICING_VERSION) {
    throw new Error("Billing offer does not match the selected plan");
  }
  return price.id;
}

export async function createCheckoutSession({ userId, userEmail, plan, origin }: {
  userId: string; userEmail?: string; plan: string; origin: string;
}) {
  const normalizedPlan = plan.toLowerCase();
  if (!isPlanId(normalizedPlan)) throw new Error("Invalid subscription plan");
  const db = createAdminClient();
  const returnOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || origin).origin;
  // Do not accidentally stack multiple monthly subscriptions for one user.
  const { data: active, error: activeError } = await db.from("subscriptions").select("id")
    .eq("user_id", userId).eq("status", "active").limit(1).maybeSingle();
  if (activeError) throw new Error("Could not check your existing subscription");
  if (active) throw new Error("You already have an active subscription. Manage it from Billing in your dashboard.");
  const priceId = await getStripePriceId(normalizedPlan);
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
  const metadata = { supabase_user_id: userId, plan: normalizedPlan, pricing_version: PRICING_VERSION };
  return stripe.checkout.sessions.create({
    customer: customerId, mode: "subscription", payment_method_types: ["card"],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${returnOrigin}/dashboard?checkout_success=true`, cancel_url: `${returnOrigin}/prices?canceled=true`,
    metadata: { ...metadata, billing: "monthly" }, subscription_data: { metadata },
  });
}
