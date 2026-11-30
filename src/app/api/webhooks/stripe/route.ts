import { NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlementForPrice } from "@/lib/plans";
import { invoicePaysCurrentPeriod } from "@/lib/billing-period";
import type Stripe from "stripe";

async function grant(sub: Stripe.Subscription, invoice: Stripe.Invoice, suppliedUserId?: string) {
  if (sub.status !== "active" || !invoicePaysCurrentPeriod(invoice, sub)) return;
  const item = sub.items.data[0];
  if (!item || sub.items.data.length !== 1) throw new Error("Unsupported subscription items");
  const entitlement = entitlementForPrice(item.price);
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
    p_period_end: new Date(item.current_period_end * 1000).toISOString(), p_version: entitlement.version,
  });
  if (error) throw error;
}

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return NextResponse.json({ error: "Invalid signature" }, { status: 400 }); }
  try {
    const db = createAdminClient();
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription" && session.payment_status === "paid" && session.subscription) {
          const id = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
          const sub = await stripe.subscriptions.retrieve(id);
          const invoice = session.invoice || sub.latest_invoice;
          if (invoice) await grant(sub, typeof invoice === "string" ? await stripe.invoices.retrieve(invoice) : invoice,
            session.metadata?.supabase_user_id);
        }
        break;
      }
      case "invoice.paid": {
        // Webhook endpoints may use an older API version. Fetch with the
        // server's pinned version before interpreting subscription/line fields.
        const invoice = await stripe.invoices.retrieve((event.data.object as Stripe.Invoice).id);
        const subscription = invoice.parent?.subscription_details?.subscription;
        if (subscription && ["subscription_create", "subscription_cycle"].includes(invoice.billing_reason || "")) {
          const id = typeof subscription === "string" ? subscription : subscription.id;
          await grant(await stripe.subscriptions.retrieve(id), invoice);
        }
        break;
      }
      case "customer.subscription.updated": {
        // Events can arrive out of order. Read the current subscription status.
        const sub = await stripe.subscriptions.retrieve((event.data.object as Stripe.Subscription).id);
        if (sub.items.data.length !== 1) throw new Error("Unsupported subscription items");
        const entitlement = entitlementForPrice(sub.items.data[0].price);
        const { error } = await db.from("subscriptions").update({
          status: sub.status === "active" ? "active" : "inactive", plan: entitlement.plan,
          current_period_end: new Date(sub.items.data[0].current_period_end * 1000).toISOString(),
        }).eq("stripe_subscription_id", sub.id);
        if (error) throw error;
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const { data: record, error: readError } = await db.from("subscriptions").select("user_id")
          .eq("stripe_subscription_id", sub.id).maybeSingle();
        if (readError) throw readError;
        const { error } = await db.from("subscriptions").update({ status: "canceled" }).eq("stripe_subscription_id", sub.id);
        if (error) throw error;
        if (record) {
          const { data: other, error: otherError } = await db.from("subscriptions").select("id")
            .eq("user_id", record.user_id).eq("status", "active").limit(1).maybeSingle();
          if (otherError) throw otherError;
          if (!other) {
            const { error: clearError } = await db.from("profiles").update({ credits_remaining: 0 }).eq("id", record.user_id);
            if (clearError) throw clearError;
          }
        }
        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch {
    console.error("Stripe webhook could not be applied", { eventId: event.id, type: event.type });
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
