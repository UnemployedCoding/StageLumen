// Customer credits are StageLumen generations, not MNML's internal credits.
export const PRICING_VERSION = "2026-11-30";
export const PLANS = {
  base: { name: "Base", monthlyPrice: 19, credits: 10 },
  pro: { name: "Pro", monthlyPrice: 49, credits: 35 },
  business: { name: "Business", monthlyPrice: 149, credits: 120 },
} as const;
export type PlanId = keyof typeof PLANS;
export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && Object.hasOwn(PLANS, value);
}

// Keep existing subscriptions on their purchased allowance. Never infer an
// entitlement from an unrecognised price or a user-supplied number of credits.
export const LEGACY_PRICES: Record<string, { plan: PlanId; credits: number }> = {
  price_1U2DMCIeq52i3OHhzYDrLff5: { plan: "base", credits: 25 },
  price_1TnYEIIeq52i3OHhoOf0SLki: { plan: "pro", credits: 75 },
  price_1TnYFBIeq52i3OHhzYbbFKAi: { plan: "business", credits: 300 },
  price_1TnZXKIeq52i3OHhIoieAhQI: { plan: "base", credits: 25 },
  price_1TnZXfIeq52i3OHhuudeBMXq: { plan: "pro", credits: 75 },
  price_1TnZXsIeq52i3OHhS9VIZRKT: { plan: "business", credits: 300 },
};

export function entitlementForPrice(price: {
  id: string;
  currency: string;
  unit_amount: number | null;
  recurring: { interval: string; interval_count: number } | null;
  metadata: Record<string, string>;
}) {
  const legacy = LEGACY_PRICES[price.id];
  if (legacy) return { ...legacy, version: "legacy" };
  const plan = price.metadata.plan;
  if (price.metadata.pricing_version !== PRICING_VERSION || !isPlanId(plan)) {
    throw new Error("Unrecognised subscription price");
  }
  const offer = PLANS[plan];
  if (price.currency !== "aud" || price.unit_amount !== offer.monthlyPrice * 100 ||
      price.recurring?.interval !== "month" || price.recurring.interval_count !== 1) {
    throw new Error("Subscription price does not match the published offer");
  }
  return { plan, credits: offer.credits, version: PRICING_VERSION };
}
