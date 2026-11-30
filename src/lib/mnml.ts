export const MNML_ENGINE = "v4.6-ultra";
export const MNML_BASE_URL = "https://api.mnml.ai/v2";
// Leave room for multipart fields under Vercel's default 4.5 MB request limit.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export type MnmlJob = {
  id: string;
  status: "queued" | "processing" | "succeeded" | "failed" | "canceled";
  outputs?: { url: string; media: string; expires_at: string }[];
  error?: { code: string; message: string } | null;
};
export class MnmlError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export function stagingPrompt(room: string, style: string) {
  return `Virtually stage this ${room.replace(/[_-]/g, " ")} in a ${style} style for an Australian property listing. ` +
    "Add proportionate, photorealistic furniture and restrained decor with natural contact shadows. " +
    "Preserve the exact camera position, framing, perspective, room dimensions, walls, doors, windows, flooring, " +
    "fixed fixtures, existing finishes, visible defects and exterior views. Do not renovate, remove structural features, " +
    "invent openings or alter the property. Furnish the photographed space only.";
}

async function request(path: string, key: string, init: RequestInit = {}) {
  const response = await fetch(`${MNML_BASE_URL}${path}`, {
    ...init, cache: "no-store", signal: AbortSignal.timeout(25_000),
    headers: { ...init.headers, Authorization: `Bearer ${key}` },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success !== true || !body.data) {
    // Do not expose provider messages, signed URLs or credentials to clients/logs.
    throw new MnmlError("The image provider could not process this request", response.status);
  }
  return body.data;
}

export async function startRender(key: string, requestId: string, image: Blob, prompt: string, outdoor: boolean) {
  const form = new FormData();
  form.set("image", image, "room");
  form.set("engine", MNML_ENGINE);
  form.set("mode", outdoor ? "landscape" : "interior");
  form.set("prompt", prompt);
  form.set("aspect_ratio", "auto");
  form.set("count", "1");
  // v4.6 interior no longer has the v1 photoreal/geometry controls. RAW keeps
  // the preservation brief intact instead of applying a new CGI camera/style.
  form.set("settings", JSON.stringify({ renderStyle: "raw" }));
  const data = await request("/renders", key, {
    method: "POST", headers: { "Idempotency-Key": requestId }, body: form,
  });
  if (!data.id || !["string", "number"].includes(typeof data.id)) {
    throw new Error("Provider response is missing a job ID");
  }
  return String(data.id);
}

export async function readRender(key: string, id: string): Promise<MnmlJob> {
  const data = await request(`/jobs/${encodeURIComponent(id)}`, key);
  if (!["queued", "processing", "succeeded", "failed", "canceled"].includes(data.status)) {
    throw new Error("Unknown provider job status");
  }
  return data;
}

export function outputImageUrl(job: MnmlJob) {
  const image = job.outputs?.find(output => output.media === "image");
  if (!image) throw new Error("Provider returned no image");
  const url = new URL(image.url);
  if (url.protocol !== "https:" || url.hostname !== "api.mnml.ai" || !url.pathname.startsWith("/v2/files/") || url.username || url.password) {
    throw new Error("Provider returned an unexpected output URL");
  }
  return url.toString();
}
