// Customer credits are StageLumen generations, not MNML's internal credits.
export const PRICING_VERSION = "2026-12-04-reference-aud";
// USD reference prices converted at approximately A$1.51 and rounded for retail.
export const PLANS = {
  base: { name: "Basic", monthlyPrice: 39, yearlyMonthlyPrice: 25, credits: 6 },
  standard: { name: "Standard", monthlyPrice: 55, yearlyMonthlyPrice: 29, credits: 20 },
  pro: { name: "Professional", monthlyPrice: 119, yearlyMonthlyPrice: 59, credits: 60 },
  business: { name: "Enterprise", monthlyPrice: 379, yearlyMonthlyPrice: 349, credits: 500 },
} as const;
export const ENTERPRISE_TIERS = [
  { credits: 150, monthlyPrice: 209, yearlyMonthlyPrice: 119 },
  { credits: 500, monthlyPrice: 379, yearlyMonthlyPrice: 349 },
  { credits: 1000, monthlyPrice: 749, yearlyMonthlyPrice: 659 },
  { credits: 2000, monthlyPrice: 1479, yearlyMonthlyPrice: 1329 },
  { credits: 5000, monthlyPrice: 3469, yearlyMonthlyPrice: 3019 },
  { credits: 7500, monthlyPrice: 4979, yearlyMonthlyPrice: 4529 },
  { credits: 10000, monthlyPrice: 6339, yearlyMonthlyPrice: 6039 },
] as const;
export type Billing = "monthly" | "yearly";
export function isBilling(value: unknown): value is Billing {
  return value === "monthly" || value === "yearly";
}
export function planOffer(plan: PlanId, credits?: number) {
  if (plan !== "business") {
    if (credits !== undefined && credits !== PLANS[plan].credits) throw new Error("Invalid render allowance");
    return PLANS[plan];
  }
  const tier = ENTERPRISE_TIERS.find(t => t.credits === (credits ?? PLANS.business.credits));
  if (!tier) throw new Error("Invalid Enterprise allowance");
  return { name: PLANS.business.name, ...tier };
}
// Shared by checkout and catalog provisioning so the advertised offer cannot drift.
export function stripePriceConfiguration(plan: PlanId, billing: Billing, credits?: number) {
  const offer = planOffer(plan, credits);
  return {
    currency: "aud", unit_amount: (billing === "yearly" ? offer.yearlyMonthlyPrice * 12 : offer.monthlyPrice) * 100,
    recurring: { interval: billing === "yearly" ? "year" as const : "month" as const },
    lookup_key: `stagelumen_${PRICING_VERSION}_${plan}_${offer.credits}_aud_${billing}`,
    tax_behavior: "inclusive" as const,
    product_data: { name: `StageLumen ${offer.name} — ${offer.credits} renders/month`, metadata: { pricing_version: PRICING_VERSION } },
    metadata: { plan, billing, render_allowance: String(offer.credits), pricing_version: PRICING_VERSION },
  };
}
const BASIC39_PLANS = {
  base: { monthlyPrice: 39, credits: 60 },
  pro: { monthlyPrice: 99, credits: 200 },
  business: { monthlyPrice: 299, credits: 900 },
};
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
  if (!isPlanId(plan)) throw new Error("Unrecognised subscription price");
  if (version === PRICING_VERSION) {
    const credits = Number(price.metadata.render_allowance);
    const offer = planOffer(plan, credits);
    const billing = price.metadata.billing;
    if (!isBilling(billing) || price.currency !== "aud" ||
        price.unit_amount !== (billing === "yearly" ? offer.yearlyMonthlyPrice * 12 : offer.monthlyPrice) * 100 ||
        price.recurring?.interval !== (billing === "yearly" ? "year" : "month") || price.recurring.interval_count !== 1) {
      throw new Error("Subscription price does not match the published offer");
    }
    return { plan, credits: offer.credits, version };
  }
  if (plan === "standard" || !["2026-11-30-basic39", "2026-11-30-aligned", "2026-11-30"].includes(version)) {
    throw new Error("Unrecognised subscription price");
  }
  const offer = version === "2026-11-30-basic39" ? BASIC39_PLANS[plan]
    : version === "2026-11-30-aligned" ? ALIGNED_PLANS[plan] : PREVIOUS_PLANS[plan];
  if (price.currency !== "aud" || price.unit_amount !== offer.monthlyPrice * 100 ||
      price.recurring?.interval !== "month" || price.recurring.interval_count !== 1) {
    throw new Error("Subscription price does not match the published offer");
  }
  return { plan, credits: offer.credits, version };
}
