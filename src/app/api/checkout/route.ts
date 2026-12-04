import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createCheckoutSession } from "@/lib/stripe";
import { isPlanId, isBilling } from "@/lib/plans";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const body = await request.json().catch(() => ({}));
  const { plan, billing = "monthly", credits } = body;

  if (!isPlanId(plan) || !isBilling(billing)) {
    return NextResponse.json({ error: "Choose a valid plan" }, { status: 400 });
  }

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const origin =
    request.headers.get("origin") ||
    (request.headers.get("referer") ? new URL(request.headers.get("referer")!).origin : null) ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";

  try {
    const session = await createCheckoutSession({
      userId: user.id,
      userEmail: user.email,
      plan, billing, credits,
      origin,
    });

    return NextResponse.json({ url: session.url });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Checkout session creation failed" }, { status: 400 });
  }
}
