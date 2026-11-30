// Customer credits are StageLumen generations, not MNML's internal credits.
export const PRICING_VERSION = "2026-11-30-basic39";
export const PLANS = {
  base: { name: "Basic", monthlyPrice: 39, credits: 60 },
  pro: { name: "Pro", monthlyPrice: 99, credits: 200 },
  business: { name: "Enterprise", monthlyPrice: 299, credits: 900 },
} as const;
const PREVIOUS_PLANS = {
  base: { monthlyPrice: 19, credits: 10 },
  pro: { monthlyPrice: 49, credits: 35 },
  business: { monthlyPrice: 149, credits: 120 },
};
const ALIGNED_PLANS = {
  base: { monthlyPrice: 29, credits: 60 },
  pro: { monthlyPrice: 99, credits: 200 },
  business: { monthlyPrice: 299, credits: 900 },
};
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
  const version = price.metadata.pricing_version;
  if (![PRICING_VERSION, "2026-11-30-aligned", "2026-11-30"].includes(version) || !isPlanId(plan)) {
    throw new Error("Unrecognised subscription price");
  }
  const offer = version === PRICING_VERSION ? PLANS[plan]
    : version === "2026-11-30-aligned" ? ALIGNED_PLANS[plan] : PREVIOUS_PLANS[plan];
  if (price.currency !== "aud" || price.unit_amount !== offer.monthlyPrice * 100 ||
      price.recurring?.interval !== "month" || price.recurring.interval_count !== 1) {
    throw new Error("Subscription price does not match the published offer");
  }
  return { plan, credits: offer.credits, version };
}
