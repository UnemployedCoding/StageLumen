import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const params = new URL(request.url).searchParams;
  const path = params.get("path");
  if (!path || !path.startsWith(`${user.id}/`) ||
      !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/(before|after)\.(jpg|png|webp)$/i.test(path)) {
    return new NextResponse("Image not found", { status: 404 });
  }
  const ext = path.split(".").at(-1);
  // Authorize first, then let private Storage deliver large Ultra images
  // directly rather than sending their bytes through a serverless function.
  const { data, error } = await createAdminClient().storage.from("staging-images")
    .createSignedUrl(path, 60, params.get("download") === "1" ? { download: `stagelumen-room.${ext}` } : undefined);
  if (error || !data) return new NextResponse("Image not found", { status: 404 });
  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
