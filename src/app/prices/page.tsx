"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { ENTERPRISE_TIERS, PLANS, planOffer, type Billing, type PlanId } from "@/lib/plans";
import { pricingCopy } from "@/lib/pricing-copy";

function PricingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const copy = pricingCopy[locale];
  const [billing, setBilling] = useState<Billing>("monthly");
  const [enterpriseTier, setEnterpriseTier] = useState(1);
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const money = (amount: number) => `A$${amount.toLocaleString(locale === "fr" ? "fr-FR" : "en-AU")}`;

  async function choosePlan(plan: PlanId) {
    setLoadingPlan(plan);
    setCheckoutError(null);
    const credits = plan === "business" ? ENTERPRISE_TIERS[enterpriseTier].credits : PLANS[plan].credits;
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
      <section className="bg-primary page-top-spacing pb-32 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {searchParams.get("no_plan") === "true" && <p className="mb-8 rounded-xl border border-white/20 bg-white/10 p-4 text-center" role="status">{copy.noPlan}</p>}
          <p className="mb-7 flex items-center gap-2.5 font-semibold text-white/90"><ShieldCheck className="h-5 w-5 text-orange-300" aria-hidden="true" />{copy.cancel}</p>
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div>
              <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">{copy.title}</h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">{copy.subtitle}</p>
            </div>
            <div className="inline-flex w-fit flex-wrap gap-1 rounded-full bg-white/10 p-1.5" role="group" aria-label={locale === "fr" ? "Période de facturation" : "Billing period"}>
              {(["monthly", "yearly"] as const).map(period => (
                <button key={period} type="button" aria-pressed={billing === period} onClick={() => setBilling(period)} disabled={loadingPlan !== null}
                  className={`flex min-h-12 items-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition-colors sm:text-base ${billing === period ? "bg-white text-primary shadow-sm" : "text-white hover:bg-white/10"}`}>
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
            const offer = planOffer(id, id === "business" ? ENTERPRISE_TIERS[enterpriseTier].credits : undefined);
            const popular = id === "pro";
            const price = billing === "yearly" ? offer.yearlyMonthlyPrice : offer.monthlyPrice;
            const rate = (price / offer.credits).toLocaleString(locale === "fr" ? "fr-FR" : "en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const features = [...copy.features.slice(0, 5), id === "pro" || id === "business" ? copy.priority : copy.features[5], copy.failure];
            return (
              <article key={id} className={`relative flex min-w-0 flex-col rounded-[1.75rem] border bg-white p-2 shadow-sm ${popular ? "border-accent ring-1 ring-accent" : "border-slate-200"}`}>
                {popular && <span className="absolute -top-4 right-5 rounded-full border border-orange-100 bg-white px-4 py-2 text-sm font-bold text-primary shadow-sm">{copy.popular}</span>}
                <div className={`flex flex-1 flex-col rounded-[1.25rem] p-5 pt-7 ${popular ? "bg-orange-100" : "bg-slate-100"}`}>
                  <h2 className="text-2xl font-bold tracking-tight text-primary">{offer.name}</h2>
                  <p className="mt-3 min-h-[5.25rem] text-base leading-7 text-slate-600">{copy.descriptions[id]}</p>
                  <div className="my-6 flex min-h-28 flex-col justify-end gap-2 text-primary" aria-live={id === "business" ? "polite" : "off"}>
                    <span className="text-6xl font-medium tracking-tight tabular-nums">{offer.credits.toLocaleString(locale === "fr" ? "fr-FR" : "en-AU")}</span>
                    <span className="text-base">{copy.renders}</span>
                  </div>
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-primary"><strong className="text-3xl font-bold tabular-nums">{money(price)}</strong><span>{copy.perMonth}</span></p>
                  <p className="mt-3 text-base text-slate-600">A${rate} {copy.perRender}</p>
                  <div className="mt-4 min-h-14 text-sm leading-6 text-slate-600">
                    {billing === "yearly" ? <p>{copy.yearlyTotal}: <strong className="text-primary">{money(price * 12)}</strong></p> : <><p>{copy.monthlyTotal}: {money(price)}</p><button type="button" className="underline decoration-slate-400 underline-offset-4 hover:text-primary" onClick={() => setBilling("yearly")} disabled={loadingPlan !== null}>{money(offer.yearlyMonthlyPrice)}/{locale === "fr" ? "mois" : "mo"} {copy.yearlyHint}</button></>}
                  </div>
                  {id === "business" && <div className="my-5 space-y-3">
                    <label htmlFor="enterprise-volume" className="block text-sm font-medium text-slate-700">{copy.more}</label>
                    <input id="enterprise-volume" type="range" min="0" max={ENTERPRISE_TIERS.length - 1} step="1" value={enterpriseTier} onChange={event => setEnterpriseTier(Number(event.target.value))} disabled={loadingPlan !== null} aria-valuetext={`${offer.credits} ${copy.renders}`} className="h-6 w-full cursor-pointer accent-accent" />
                  </div>}
                  <button type="button" onClick={() => choosePlan(id)} disabled={loadingPlan !== null}
                    className={`mt-auto min-h-14 w-full rounded-xl px-4 py-4 text-base font-bold text-white transition-colors disabled:cursor-wait disabled:opacity-60 ${popular ? "bg-accent hover:bg-orange-600" : "bg-primary hover:bg-slate-700"}`}>{loadingPlan === id ? copy.processing : copy.choose}</button>
                </div>
                <ul className="space-y-5 px-4 py-7 text-base leading-6 text-slate-700">
                  {features.map(feature => <li key={feature} className="flex items-start gap-3"><Check className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" /><span>{feature}</span></li>)}
                </ul>
              </article>
            );
          })}
        </div>
        <div className="mx-auto mt-8 max-w-3xl space-y-3 text-center text-sm leading-6 text-slate-600">
          <p>{copy.currency}</p><p>{copy.allowance}</p>
          <Link href="/gallery" className="inline-block pt-2 font-semibold text-primary underline decoration-orange-300 underline-offset-4 hover:text-accent">{copy.view}</Link>
        </div>
      </div>

      <section className="mx-auto mt-24 max-w-3xl px-4 sm:px-6" aria-labelledby="pricing-faq-title">
        <p className="text-center text-sm font-bold uppercase tracking-widest text-accent">{copy.faqLabel}</p>
        <h2 id="pricing-faq-title" className="mt-3 text-center font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{copy.faqTitle}</h2>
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
