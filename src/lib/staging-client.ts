export type StagingResult = {
  job_id: string; status: string; staged_image_url: string;
  before_image_url: string; credits_remaining?: number; error?: string;
};
const PENDING_KEY = "stagelumen-pending-job";
type Pending = { id: string; submitted: boolean };
export function pendingStaging(): Pending | null {
  try { return JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null"); } catch { return null; }
}
async function waitForResult(id: string): Promise<StagingResult> {
  for (let attempt = 0; attempt < 120; attempt++) {
    const response = await fetch(`/api/stage?job_id=${encodeURIComponent(id)}`, { cache: "no-store" });
    const data = await response.json();
    if ([401, 404].includes(response.status)) { sessionStorage.removeItem(PENDING_KEY); throw new Error(data.error); }
    if (data.status === "failed") { sessionStorage.removeItem(PENDING_KEY); throw new Error(data.error); }
    if (data.status === "succeeded" && data.staged_image_url) { sessionStorage.removeItem(PENDING_KEY); return data; }
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  throw new Error("Your image is still processing. Press Stage again to check the same request. No additional render will be used.");
}
export async function stageImage(form: FormData): Promise<StagingResult> {
  let pending = pendingStaging();
  if (pending?.submitted) return waitForResult(pending.id);
  if (!pending) {
    pending = { id: crypto.randomUUID(), submitted: false };
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  }
  const response = await fetch("/api/stage", {
    method: "POST", headers: { "Idempotency-Key": pending.id }, body: form,
  });
  const data = await response.json();
  if (!response.ok && response.status !== 202) {
    if ([400, 401, 403, 422].includes(response.status)) sessionStorage.removeItem(PENDING_KEY);
    throw new Error(data.error || "Staging is temporarily unavailable.");
  }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ id: pending.id, submitted: true }));
  if (data.status === "succeeded") { sessionStorage.removeItem(PENDING_KEY); return data; }
  return waitForResult(pending.id);
}
