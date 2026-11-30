"use client";

import { Clock, Coins, Sparkles, Percent, Smile } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function HomeStats() {
  const { t } = useLanguage();
  const stats = [
    { icon: Clock, value: t("stats.turnaroundVal"), label: t("stats.turnaround") },
    { icon: Coins, value: t("stats.costVal"), label: t("stats.cost") },
    { icon: Sparkles, value: "6+", label: t("stats.styles") },
    { icon: Percent, value: "100%", label: t("stats.realistic") },
    { icon: Smile, value: "100+", label: t("stats.users") },
  ];

  return (
    <section aria-labelledby="home-stats-title" className="relative z-10 w-full bg-white py-12 sm:py-16 lg:py-20">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-0 lg:px-8">
        <div className="lg:col-span-4 lg:pr-8">
          <p className="mb-4 text-xs font-bold tracking-[0.22em] text-accent sm:text-sm">STAGELUMEN</p>
          <h2 id="home-stats-title" className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-primary sm:text-5xl lg:text-[2.75rem]">
            <span className="block">{t("stats.titleLine1")}</span>
            <span className="block">{t("stats.titleLine2")}</span>
          </h2>
          <div aria-hidden="true" className="mt-6 h-1.5 w-20 bg-accent" />
        </div>

        <dl className="grid min-w-0 sm:grid-cols-6 lg:col-span-8">
          {stats.map(({ icon: Icon, value, label }, index) => (
            <div key={label} className={`flex min-w-0 items-start gap-4 py-6 sm:px-5 lg:px-6 ${
              index < 3 ? "sm:col-span-2" : "sm:col-span-3"
            } ${index > 0 ? "border-t border-slate-200" : ""} ${
              index === 1 || index === 2 ? "sm:border-t-0 sm:border-l" : ""
            } ${index === 0 ? "lg:border-l lg:border-slate-200" : ""} ${
              index === 4 ? "sm:border-l" : ""
            }`}>
              <Icon aria-hidden="true" className="mt-1 h-7 w-7 shrink-0 text-accent lg:h-8 lg:w-8" strokeWidth={2.2} />
              <div className="flex min-w-0 flex-col">
                <dt className="order-1 mt-1 text-base font-medium leading-relaxed text-slate-500 [overflow-wrap:anywhere]">{label}</dt>
                <dd className="-order-1 font-display text-3xl font-extrabold leading-tight tracking-tight text-primary [overflow-wrap:anywhere]">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
