"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Flame, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { PLANS, planOffer, type Billing, type PlanId } from "@/lib/plans";
import { pricingCopy } from "@/lib/pricing-copy";

function PricingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const copy = pricingCopy[locale];
  const [billing, setBilling] = useState<Billing>("monthly");
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const money = (amount: number) => `A$${amount.toLocaleString(locale === "fr" ? "fr-FR" : "en-AU")}`;

  async function choosePlan(plan: PlanId) {
    setLoadingPlan(plan);
    setCheckoutError(null);
    const credits = PLANS[plan].credits;
    try {
      const supabase = createClient();
      const { data: { session }, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      if (!session) {
        const query = new URLSearchParams({ plan, billing, credits: String(credits), checkout: "true" });
        router.push(`/login?${query}`);
        return;
      }
      const response = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, billing, credits }),
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || "Could not open checkout. Please retry.");
      window.location.assign(result.url);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Could not open checkout. Please retry.");
      setLoadingPlan(null);
    }
  }

  return (
    <div className="min-h-screen bg-white pb-20">
      <section className="bg-slate-50 page-top-spacing pb-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {searchParams.get("no_plan") === "true" && <p className="mb-8 rounded-xl border border-slate-200 bg-white p-4 text-center text-slate-700" role="status">{copy.noPlan}</p>}
          <p className="mb-5 flex items-center gap-2 text-sm font-semibold text-slate-600"><ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />{copy.cancel}</p>
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-primary sm:text-4xl">{copy.title}</h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">{copy.subtitle}</p>
            </div>
            <div className="inline-flex w-fit flex-wrap gap-1 rounded-full border border-slate-200 bg-white p-1.5" role="group" aria-label={locale === "fr" ? "Période de facturation" : "Billing period"}>
              {(["monthly", "yearly"] as const).map(period => (
                <button key={period} type="button" aria-pressed={billing === period} onClick={() => setBilling(period)} disabled={loadingPlan !== null}
                  className={`flex min-h-11 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors ${billing === period ? "bg-primary text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}>
                  {copy[period]}{period === "yearly" && <span className="rounded-full bg-orange-100 px-2.5 py-1 text-sm text-orange-900">{copy.discount}</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto -mt-20 max-w-7xl px-4 sm:px-6 lg:px-8">
        {checkoutError && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{checkoutError}</p>}
        <div className="grid items-stretch gap-6 md:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(PLANS) as PlanId[]).map(id => {
            const offer = planOffer(id);
            const popular = id === "pro";
            const price = billing === "yearly" ? offer.yearlyMonthlyPrice : offer.monthlyPrice;
            const rate = (price / offer.credits).toLocaleString(locale === "fr" ? "fr-FR" : "en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const features = copy.benefits[id];
            return (
              <article key={id} className={`relative flex min-w-0 flex-col rounded-[1.75rem] border bg-white p-2 ${popular ? "pricing-popular-card border-transparent shadow-[0_16px_40px_-20px_rgba(255,101,0,0.4)]" : "border-slate-200 shadow-sm"}`}>
                {popular && <span className="absolute -top-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-white bg-gradient-to-r from-accent to-orange-400 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg shadow-orange-500/25"><Flame className="h-3.5 w-3.5 fill-current" aria-hidden="true" />{copy.popular}</span>}
                <div className="flex flex-col rounded-[1.25rem] bg-slate-100 p-4 pt-5">
                  <h2 className="text-xl font-bold tracking-tight text-primary">{offer.name}</h2>
                  <p className="mt-2 min-h-16 text-sm leading-5 text-slate-600">{copy.descriptions[id]}</p>
                  <div className="my-4 flex min-h-16 flex-wrap items-baseline content-center gap-x-2 gap-y-1 text-primary" aria-live={id === "business" ? "polite" : "off"}>
                    <span className="text-5xl font-semibold leading-none tracking-tight tabular-nums">{offer.credits.toLocaleString(locale === "fr" ? "fr-FR" : "en-AU")}</span>
                    <span className="text-sm">{copy.renders}</span>
                  </div>
                  <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-sm text-primary"><strong className="text-xl font-bold tabular-nums">{money(price)}</strong><span>{copy.perMonth}</span></p>
                  <p className="mt-2 text-sm text-slate-600">A${rate} {copy.perRender}</p>
                  <div className="mt-5 flex items-center justify-center">
                    {billing === "yearly" ? (
                      <p className="flex min-h-11 w-full flex-wrap items-center justify-center gap-x-1 rounded-full bg-[#151a30] px-3 py-2 text-center text-xs leading-5 text-[#bdff91]">{copy.yearlyTotal}: <strong className="text-sm font-bold tabular-nums">{money(price * 12)}</strong></p>
                    ) : (
                      <button type="button" className="min-h-11 w-full rounded-full bg-[#151a30] px-3 py-2 text-center text-xs leading-5 text-[#bdff91] transition-colors hover:bg-[#252c47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60" onClick={() => setBilling("yearly")} disabled={loadingPlan !== null}>
                        {copy.yearlyOffer} <strong className="text-sm font-bold tabular-nums">{money(offer.yearlyMonthlyPrice)}</strong>/{locale === "fr" ? "mois" : "mo"} {copy.yearlyHint}
                      </button>
                    )}
                  </div>
                  <button type="button" onClick={() => choosePlan(id)} disabled={loadingPlan !== null}
                    className="mt-3 min-h-11 w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60">{loadingPlan === id ? copy.processing : copy.choose}</button>
                </div>
                <div className="flex-1 px-4 py-6">
                  <p className="mb-5 min-h-10 text-sm font-semibold leading-5 text-primary">{copy.benefitLabels[id]}</p>
                  <ul className="space-y-4 text-sm leading-6 text-slate-700">
                    {features.map((feature, index) => <li key={feature} className="flex items-start gap-3"><Check className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" /><span className={index < 2 ? "font-semibold text-primary" : undefined}>{feature}</span></li>)}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
        <div className="mx-auto mt-8 max-w-3xl space-y-3 text-center text-sm leading-6 text-slate-600">
          <p>{copy.currency}</p><p>{copy.allowance}</p>
          <Link href="/gallery" className="inline-block pt-2 font-semibold text-primary underline decoration-orange-300 underline-offset-4 hover:text-accent">{copy.view}</Link>
        </div>
      </div>

      <section className="mx-auto mt-20 max-w-3xl px-4 sm:px-6" aria-labelledby="pricing-faq-title">
        <p className="text-center text-sm font-bold uppercase tracking-widest text-accent">{copy.faqLabel}</p>
        <h2 id="pricing-faq-title" className="mt-3 text-center font-display text-2xl font-semibold tracking-tight text-primary sm:text-3xl">{copy.faqTitle}</h2>
        <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
          {copy.faqs.map(faq => <details key={faq.q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-base font-semibold text-primary marker:content-none [&::-webkit-details-marker]:hidden"><span>{faq.q}</span><ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
            <p className="mt-4 pr-6 text-base leading-7 text-slate-600">{faq.a}</p>
          </details>)}
        </div>
        <p className="mt-8 text-center text-slate-600">{copy.contact} <Link href="/contact" className="font-semibold text-primary underline decoration-orange-300 underline-offset-4 hover:text-accent">{copy.contactLink}</Link></p>
      </section>
    </div>
  );
}

export default function PricingPage() {
  return <Suspense fallback={<div className="min-h-screen bg-slate-50 page-top-spacing" />}><PricingContent /></Suspense>;
}
