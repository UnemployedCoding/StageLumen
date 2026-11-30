"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Flame, Sparkles, Eye, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { PLANS } from "@/lib/plans";

function PricingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasNoPlanNotice = searchParams.get("no_plan") === "true";
  const supabase = createClient();
  const { t } = useLanguage();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const handlePlanClick = async (e: React.MouseEvent, planName: string) => {
    e.preventDefault();
    setLoadingPlan(planName);
    setCheckoutError(null);

    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      router.push(`/login?plan=${planName.toLowerCase()}&checkout=true`);
      return;
    }

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planName.toLowerCase() }),
      });

      const { url, error } = await response.json();
      if (!response.ok || !url) throw new Error(error || "Could not open checkout. Please try again.");
      window.location.assign(url);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Could not open checkout.");
      setLoadingPlan(null);
    }
  };

  // Pricing plans definition
  const plans = [
    {
      id: "base",
      name: PLANS.base.name,
      description: t("pricing.baseDesc"),
      credits: PLANS.base.credits,
      monthlyPrice: PLANS.base.monthlyPrice,
      features: [
        PLANS.base.credits + " " + t("pricing.creditsPerMonth"),
        t("pricing.allStyles"),
        t("pricing.hdDownloads"),
        t("pricing.emailSupport"),
        t("pricing.creditRule"),
      ],
      cta: "Get Base",
      popular: false,
    },
    {
      id: "pro",
      name: PLANS.pro.name,
      description: t("pricing.proDesc"),
      credits: PLANS.pro.credits,
      monthlyPrice: PLANS.pro.monthlyPrice,
      features: [
        PLANS.pro.credits + " " + t("pricing.creditsPerMonth"),
        t("pricing.allStyles"),
        t("pricing.hdDownloads"),
        t("pricing.prioritySupport"),
        t("pricing.creditRule"),
      ],
      cta: "Get Pro",
      popular: true,
    },
    {
      id: "business",
      name: PLANS.business.name,
      description: t("pricing.businessDesc"),
      credits: PLANS.business.credits,
      monthlyPrice: PLANS.business.monthlyPrice,
      features: [
        PLANS.business.credits + " " + t("pricing.creditsPerMonth"),
        t("pricing.allStyles"),
        t("pricing.hdDownloads"),
        t("pricing.prioritySupport"),
        t("pricing.bestValue"),
        t("pricing.creditRule"),
      ],
      cta: "Get Business",
      popular: false,
    },
  ];



  const pricingFaqs = [
    ...[5, 6, 7].map(number => ({ q: t(`pricing.faq.q${number}`), a: t(`pricing.faq.a${number}`) })),
    {
      q: t("pricing.faq.q1"),
      a: t("pricing.faq.a1"),
    },
    {
      q: t("pricing.faq.q2"),
      a: t("pricing.faq.a2"),
    },
    {
      q: t("pricing.faq.q3"),
      a: t("pricing.faq.a3"),
    },
    {
      q: t("pricing.faq.q4"),
      a: t("pricing.faq.a4"),
    },
  ];

  return (
    <div className="bg-slate-50 page-top-spacing pb-16 sm:pb-20 min-h-screen">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        
        {/* Notice if redirected from dashboard */}
        {hasNoPlanNotice && (
          <div className="max-w-2xl mx-auto p-4 rounded-2xl bg-orange-50 border border-orange-200 text-center flex items-center justify-center gap-2.5 text-accent font-semibold text-sm animate-fade-in shadow-sm">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" />
            <span>{t("pricing.noPlanNotice")}</span>
          </div>
        )}

        {/* Header */}
        <div className="text-center max-w-4xl mx-auto space-y-5">
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-primary tracking-tight text-balance">
            {t("pricing.title")}
          </h1>
          <p className="mx-auto max-w-3xl text-slate-600 text-base sm:text-lg leading-relaxed text-balance">
            {t("pricing.subtitle")}
          </p>
          <div className="mx-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-orange-100 bg-white px-4 py-3.5 text-left shadow-sm sm:items-center sm:px-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-accent">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-sm leading-6 text-slate-600">{t("pricing.creditExplanation")}</p>
          </div>
          {checkoutError && <p role="alert" className="text-sm text-red-700">{checkoutError}</p>}

          {/* See demo button */}
          <div className="pt-1 flex items-center justify-center">
            <Link
              href="/gallery"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-slate-200 text-slate-800 font-bold hover:border-accent hover:text-accent shadow-sm hover:shadow-md transition-all group cursor-pointer"
            >
              <Eye className="h-4 w-4 text-accent transition-transform group-hover:scale-110" />
              <span>{t("pricing.seeDemo")}</span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-accent transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-md lg:max-w-6xl mx-auto">
          {plans.map((plan) => {
            const price = plan.monthlyPrice;
            const ratePerCredit = (Math.round((price / plan.credits + Number.EPSILON) * 100) / 100).toFixed(2);
            return (
              <div key={plan.name} className={`relative flex min-w-0 flex-col h-full ${plan.popular ? "lg:-translate-y-2 z-10" : ""}`}>
                {plan.popular && (
                  <div className="absolute inset-0 rounded-[2rem] overflow-hidden">
                    <div className="absolute -inset-[50%] bg-[conic-gradient(from_0deg_at_50%_50%,#FF6500_0%,#fff0e5_50%,#FF6500_100%)] animate-[spin_6s_linear_infinite]" />
                  </div>
                )}
              <div
                className={`relative flex min-w-0 flex-col h-full flex-grow p-6 sm:p-8 xl:p-10 bg-white transition-all duration-300 ${
                  plan.popular
                    ? "rounded-[calc(2rem-2px)] m-[2px] shadow-[0_20px_50px_-12px_rgba(249,115,22,0.25)]"
                    : "rounded-[2rem] border border-slate-200 shadow-sm hover:shadow-xl hover:shadow-slate-200/50"
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-4 left-0 right-0 flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-orange-400 px-4 py-1.5 text-[11px] font-black text-white uppercase tracking-widest shadow-sm">
                      <Flame className="h-3.5 w-3.5 fill-current" />
                      {t("pricing.popular")}
                    </span>
                  </div>
                )}

                <div className="space-y-4">
                  <h3 className="text-2xl font-black text-primary tracking-tight">{plan.name}</h3>
                  <p className="text-sm text-slate-500 font-medium">
                    {plan.description}
                  </p>
                  <div className="pt-4 pb-2">
                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                      <span className="text-4xl font-semibold text-primary tracking-tight">A${price}</span>
                      <span className="text-sm text-slate-500 font-medium uppercase tracking-wider">{t("pricing.perMonth")}</span>
                    </div>
                    <p className="text-xs text-slate-400 font-medium mt-2">A${ratePerCredit} {t("pricing.perCredit")}</p>
                  </div>
                  
                  <div className={`rounded-2xl p-5 mt-6 border ${plan.popular ? 'bg-orange-50/50 border-orange-100' : 'bg-slate-50/80 border-slate-100'}`}>
                    <div className="flex flex-col items-center gap-1.5 text-center">
                       <span className={`text-4xl font-black leading-none tabular-nums ${plan.popular ? 'text-accent' : 'text-slate-800'}`}>{plan.credits}</span>
                       <span className={`text-sm font-bold leading-relaxed ${plan.popular ? 'text-orange-900/60' : 'text-slate-500'}`}>{t("pricing.photosMonth")}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 mt-8 pt-8 flex-grow">
                  <ul className="space-y-4 text-sm text-slate-600 font-medium">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <div className={`mt-0.5 shrink-0 rounded-full p-0.5 ${plan.popular ? 'bg-orange-100 text-accent' : 'bg-emerald-50 text-emerald-500'}`}>
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </div>
                        <span className="leading-tight">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={(e) => handlePlanClick(e, plan.id)}
                  disabled={loadingPlan === plan.id}
                  className={`mt-10 block w-full rounded-2xl py-4 text-center text-sm font-bold transition-all ${
                    plan.popular
                      ? "bg-gradient-to-b from-accent to-[#ef6000] hover:to-accent text-white shadow-xl shadow-orange-500/20"
                      : "bg-slate-900 hover:bg-slate-800 text-white shadow-lg shadow-slate-900/10"
                  } ${loadingPlan === plan.id ? 'opacity-70 cursor-wait' : ''}`}
                >
                  {loadingPlan === plan.id ? t("pricing.processing") : t("pricing.subscribe")}
                </button>
              </div>
              </div>
            );
          })}
        </div>

        <section className="max-w-6xl mx-auto space-y-6" aria-labelledby="render-usage-title">
          <h2 id="render-usage-title" className="font-display text-2xl sm:text-3xl font-bold text-primary">{t("pricing.usageTitle")}</h2>
          <p className="text-slate-600 max-w-3xl">{t("pricing.usageIntro")}</p>
          <div className="grid sm:grid-cols-2 gap-6">
            {["one", "reset", "failure", "download"].map(topic => (
              <article key={topic} className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-50 text-accent">
                    <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  <h3 className="min-w-0 font-bold text-lg leading-7 text-primary">{t(`pricing.usage.${topic}Title`)}</h3>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">{t(`pricing.usage.${topic}Body`)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="max-w-6xl mx-auto space-y-6" aria-labelledby="plan-guide-title">
          <h2 id="plan-guide-title" className="font-display text-2xl sm:text-3xl font-bold text-primary">{t("pricing.guideTitle")}</h2>
          <p className="text-slate-600 max-w-3xl">{t("pricing.guideIntro")}</p>
          <div className="grid md:grid-cols-3 gap-6">
            {plans.map(plan => (
              <article key={plan.id} className="rounded-2xl border border-orange-100 bg-orange-50/50 p-6 space-y-3">
                <h3 className="font-bold text-xl text-primary">{plan.name}</h3>
                <p className="text-accent font-semibold">{plan.credits} {t("pricing.creditsPerMonth")}</p>
                <p className="text-sm leading-relaxed text-slate-600">{t(`pricing.guide.${plan.id}`)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="max-w-6xl mx-auto space-y-6" aria-labelledby="render-cost-title">
          <h2 id="render-cost-title" className="font-display text-2xl sm:text-3xl font-bold text-primary">{t("pricing.costTitle")}</h2>
          <p className="text-slate-600 max-w-3xl">{t("pricing.costIntro")}</p>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">{t("pricing.costTitle")}</caption>
              <thead className="bg-slate-100 text-primary"><tr>
                {["plan", "monthly", "renders", "rate"].map(key => <th key={key} scope="col" className="px-5 py-4 font-semibold">{t(`pricing.table.${key}`)}</th>)}
              </tr></thead>
              <tbody>{plans.map(plan => <tr key={plan.id} className="border-t border-slate-100">
                <th scope="row" className="px-5 py-4 font-semibold text-primary">{plan.name}</th>
                <td className="px-5 py-4">A${plan.monthlyPrice}</td>
                <td className="px-5 py-4">{plan.credits}</td>
                <td className="px-5 py-4">A${(Math.round((plan.monthlyPrice / plan.credits + Number.EPSILON) * 100) / 100).toFixed(2)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">{t("pricing.costNote")}</p>
        </section>

        {/* Pricing FAQs Accordion */}
        <div className="max-w-3xl mx-auto pt-16 border-t border-slate-200 space-y-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-center text-primary tracking-tight">
            {t("pricing.faqTitle")}
          </h2>
          <div className="space-y-4">
            {pricingFaqs.map((faq, index) => {
              const isOpen = activeFaq === index;
              return (
                <div key={index} className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                  <button
                    onClick={() => setActiveFaq(isOpen ? null : index)}
                    aria-expanded={isOpen}
                    aria-controls={`pricing-answer-${index}`}
                    className="flex w-full items-center justify-between px-6 py-5 text-left font-semibold text-primary hover:bg-slate-50/50 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-5 w-5 text-slate-400 transition-transform duration-200 ${
                        isOpen ? "transform rotate-180 text-accent" : ""
                      }`}
                    />
                  </button>
                  <div
                    id={`pricing-answer-${index}`}
                    aria-hidden={!isOpen}
                    className={`transition-all duration-300 ease-in-out overflow-hidden ${
                      isOpen ? "max-h-[40rem] border-t border-slate-100" : "max-h-0"
                    }`}
                  >
                    <p className="px-6 py-5 text-sm text-slate-500 leading-relaxed bg-slate-50/20">
                      {faq.a}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <section className="max-w-6xl mx-auto rounded-[2rem] bg-slate-900 px-6 py-10 sm:p-12 text-center space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">{t("pricing.previewTitle")}</h2>
          <p className="max-w-2xl mx-auto text-slate-300 leading-relaxed">{t("pricing.previewBody")}</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/gallery" className="rounded-xl bg-accent px-6 py-3 font-semibold text-white hover:bg-accent-hover">{t("pricing.seeDemo")}</Link>
            <Link href="/contact" className="rounded-xl border border-slate-600 px-6 py-3 font-semibold text-white hover:bg-slate-800">{t("pricing.contact")}</Link>
          </div>
        </section>

      </div>
    </div>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <PricingContent />
    </Suspense>
  );
}
