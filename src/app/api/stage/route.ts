import { refreshAnnualAllowance } from "@/lib/stripe";
import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, MnmlError, outputImageUrl, readRender, stagingPrompt, startRender } from "@/lib/mnml";

export const runtime = "nodejs";
export const maxDuration = 60;
const BUCKET = "staging-images";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROOMS = ["living_room", "bedroom", "kitchen", "dining_room", "home_office", "bathroom", "outdoor"];
const STYLES = ["modern", "scandinavian", "luxury", "midcentury", "coastal", "farmhouse", "industrial"];
type Job = {
  id: string; user_id: string; status: string; room_type: string; style: string;
  input_path: string; key_hash: string; remote_id: string | null; prompt: string;
  created_at: string; after_url: string | null; error: string | null;
};
const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const keys = () => (process.env.MNML_API_KEYS || process.env.MNML_API_KEY || "").split(",").map(k => k.trim()).filter(Boolean);
const imageUrl = (path: string) => `/api/staging-image?path=${encodeURIComponent(path)}`;

async function finish(db: ReturnType<typeof createAdminClient>, job: Job, url: string | null, error: string | null) {
  const result = await db.rpc("finish_staging_job", {
    p_id: job.id, p_user_id: job.user_id, p_after_url: url, p_error: error,
  });
  if (result.error) throw new Error("Could not save the staging result");
  return result.data as Job;
}

async function advance(db: ReturnType<typeof createAdminClient>, job: Job): Promise<Job> {
  if (["succeeded", "failed"].includes(job.status)) return job;
  const key = keys().find(k => hash(k) === job.key_hash);
  if (!key) throw new Error("The key for this in-progress image is not configured");
  if (!job.remote_id) {
    // Never replay an unknown create after MNML's 24-hour idempotency window.
    if (Date.now() - Date.parse(job.created_at) > 23 * 60 * 60 * 1000) {
      return finish(db, job, null, "This request expired. Your render allowance has been restored.");
    }
    const original = await db.storage.from(BUCKET).download(job.input_path);
    if (original.error || !original.data) throw new Error("The original image is not available yet");
    try {
      const remoteId = await startRender(key, job.id, original.data, job.prompt, job.room_type === "outdoor");
      const saved = await db.from("staging_jobs").update({ remote_id: remoteId, status: "processing" })
        .eq("id", job.id).eq("user_id", job.user_id).is("remote_id", null).in("status", ["pending", "processing"]);
      if (saved.error) throw new Error("Could not save provider job");
      return { ...job, remote_id: remoteId, status: "processing" };
    } catch (error) {
      if (error instanceof MnmlError && [400, 401, 402, 403, 404, 413, 415, 422].includes(error.status)) {
        return finish(db, job, null, "Image generation could not start. Your render allowance has been restored.");
      }
      // A timeout may have accepted a paid job. Retry the SAME key/token.
      return job;
    }
  }
  let remote;
  try { remote = await readRender(key, job.remote_id!); }
  catch (error) {
    if (error instanceof MnmlError && error.status === 404 && Date.now() - Date.parse(job.created_at) > 7 * 86400_000) {
      return finish(db, job, null, "The provider result expired. Your render allowance has been restored.");
    }
    return job;
  }
  if (remote.status === "failed" || remote.status === "canceled") {
    return finish(db, job, null, "Image generation failed. Your render allowance has been restored.");
  }
  if (remote.status !== "succeeded") return job;
  // MNML's signed links expire. Store the bytes in our private bucket.
  const response = await fetch(outputImageUrl(remote), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error("Could not download the completed image");
  const contentType = (response.headers.get("content-type") || "").split(";")[0];
  if (!IMAGE_TYPES.includes(contentType)) throw new Error("Unexpected provider image type");
  if (Number(response.headers.get("content-length")) > 40 * 1024 * 1024) throw new Error("Output image is too large");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Provider returned an empty image");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 40 * 1024 * 1024) { await reader.cancel(); throw new Error("Output image is too large"); }
    chunks.push(value);
  }
  if (!size) throw new Error("Provider returned an empty image");
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const path = `${job.user_id}/${job.id}/after.${ext}`;
  const upload = await db.storage.from(BUCKET).upload(path, Buffer.concat(chunks), { contentType, upsert: true });
  if (upload.error) throw new Error("Could not store the completed image");
  return finish(db, job, imageUrl(path), null);
}

async function jobResponse(db: ReturnType<typeof createAdminClient>, job: Job) {
  const { data: profile } = await db.from("profiles").select("credits_remaining").eq("id", job.user_id).single();
  return NextResponse.json({
    job_id: job.id, status: job.status, success: job.status === "succeeded",
    staged_image_url: job.after_url, before_image_url: imageUrl(job.input_path),
    credits_remaining: profile?.credits_remaining, error: job.error,
  }, { status: job.status === "failed" ? 422 : job.status === "succeeded" ? 200 : 202,
    headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!keys().length) return NextResponse.json({ error: "Image generation is not configured" }, { status: 503 });
  try {
    const form = await request.formData();
    const image = form.get("image");
    const room = String(form.get("room_type") || "living_room").replace(/-/g, "_");
    const style = String(form.get("style") || "modern").toLowerCase();
    if (!(image instanceof File) || !IMAGE_TYPES.includes(image.type) || !image.size || image.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Upload a JPEG, PNG or WebP image up to 4 MB." }, { status: 400 });
    }
    if (!ROOMS.includes(room) || !STYLES.includes(style)) {
      return NextResponse.json({ error: "Choose a supported room type and style." }, { status: 400 });
    }
    const id = request.headers.get("Idempotency-Key") || randomUUID();
    if (!UUID.test(id)) return NextResponse.json({ error: "Invalid request ID" }, { status: 400 });
    const bytes = Buffer.from(await image.arrayBuffer());
    const ext = image.type === "image/png" ? "png" : image.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${id}/before.${ext}`;
    const availableKeys = keys();
    const key = availableKeys[parseInt(hash(id).slice(0, 8), 16) % availableKeys.length];
    const db = createAdminClient();
    await refreshAnnualAllowance(user.id);
    const reserved = await db.rpc("reserve_staging_job", {
      p_id: id, p_user_id: user.id, p_room_type: room, p_style: style,
      p_prompt: stagingPrompt(room, style), p_image_hash: hash(bytes), p_input_path: path, p_key_hash: hash(key),
    });
    if (reserved.error) {
      const message = reserved.error.message;
      if (message.includes("NO_CREDITS")) return NextResponse.json({ error: "You have no renders remaining." }, { status: 403 });
      if (message.includes("SUBSCRIPTION_REQUIRED")) return NextResponse.json({ error: "An active subscription is required." }, { status: 403 });
      if (message.includes("REQUEST_CONFLICT")) return NextResponse.json({ error: "This request ID is already in use." }, { status: 409 });
      throw new Error("Staging database setup is unavailable");
    }
    let job = reserved.data as Job;
    if (job.status === "pending" && !job.remote_id) {
      const upload = await db.storage.from(BUCKET).upload(path, bytes, { contentType: image.type, upsert: true });
      if (upload.error) return NextResponse.json({ job_id: job.id, status: "pending", error: "Upload interrupted. Retry to resume the same request." }, { status: 503 });
    }
    job = await advance(db, job);
    return jobResponse(db, job);
  } catch {
    return NextResponse.json({ error: "Staging is temporarily unavailable. Please try again." }, { status: 503 });
  }
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("job_id");
  if (!id || !UUID.test(id)) return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  try {
    const db = createAdminClient();
    const { data, error } = await db.from("staging_jobs").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Image request not found" }, { status: 404 });
    try { return await jobResponse(db, await advance(db, data)); }
    catch { return await jobResponse(db, data); }
  } catch {
    return NextResponse.json({ error: "Could not check your image. Please retry." }, { status: 503 });
  }
}
