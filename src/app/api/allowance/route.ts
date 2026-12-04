import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { refreshAnnualAllowance } from "@/lib/stripe";

export async function GET() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await refreshAnnualAllowance(user.id);
    const { data, error } = await db.from("profiles").select("credits_remaining").eq("id", user.id).single();
    if (error) throw error;
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not refresh your render allowance. Please retry." }, { status: 503 });
  }
}
