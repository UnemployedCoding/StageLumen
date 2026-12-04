import { NextResponse } from "next/server";
import { stripe, grantPaidSubscription } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlementForPrice } from "@/lib/plans";
import type Stripe from "stripe";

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
          if (invoice) await grantPaidSubscription(sub, typeof invoice === "string" ? await stripe.invoices.retrieve(invoice) : invoice,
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
          await grantPaidSubscription(await stripe.subscriptions.retrieve(id), invoice);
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
