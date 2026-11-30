# StageLumen pricing review — 30 November 2026

## New offers

| Plan | AUD per month | Credits | AUD per generation at full use |
| --- | ---: | ---: | ---: |
| Base | 19 | 10 | 1.90 |
| Pro | 49 | 35 | 1.40 |
| Business | 149 | 120 | 1.24 |

One credit is one completed generation. A new variation or style consumes another
credit. Downloads are free. A credit is reserved before processing, then refunded
on a confirmed failure. There are no unlimited free rerolls. New monthly plans
reset their allowance without rollover. Displayed prices include any applicable
GST. This does not assert that StageLumen is currently GST registered.

Keep the A$19 entry price while avoiding selling premium generations near cost.
The implementation retains the existing monthly subscription structure. A small
one-off pack is a worthwhile later experiment for occasional users, but is not
advertised or sold before one-off credit accounting and access are implemented.
Continue the founder-led one-photo sample offer rather than automatically giving
every signup free API spend. No automatic trial has been added.

## Australian market comparison

Public prices observed on 30 November 2026. These are advertised offers, not a
quality benchmark or proof of checkout pricing. Resolution, models, revisions
and human involvement differ.

| Provider | Advertised offer | Basis |
| --- | --- | --- |
| [Style Smarter](https://stylesmarter.com.au/plans) | A$29 / 60 renders; A$99 / 200; A$299 / 900 monthly | Sydney AI competitor. Effective A$0.483 / A$0.495 / A$0.332 at full use. Basic outputs are 1K; Pro/Enterprise are 2K. |
| [Stagebuddy](https://stagebuddy.com.au/) | $29 / 100; $129 / 500; $199 / 1,000 monthly | Australian site advertises $0.20–$0.29 per credit. Currency is not explicitly identified on the reviewed page; do not silently treat it as AUD. |
| [Baker Studio](https://www.bakerproduction.com/virtual-staging-perth.html) | From A$1.50 per self-serve image, GST included | Perth provider separately lists premium human-built 3D staging at A$25 per image. |
| [BoxBrownie Australia](https://www.boxbrownie.com/au/virtual-staging) | A$30 per image, no subscription | Human-edited service, advertised 48-hour turnaround and changes for two months. Not directly comparable with a self-serve AI credit. |

[StageHQ](https://stagehq.ai/pricing) is an additional international price-pressure
reference: $19 / 20, $39 / 100 and $69 / 250 one-time credits. Its reviewed page
does not establish Australian operations or explicitly label AUD, so it is not
presented as an Australian AUD competitor.

StageLumen will be more expensive than some local AI tools. Do not claim to be
the cheapest or to offer better quality without a same-photo comparison. Test
preservation of architecture, furniture realism, shadows and first-result
acceptance across 15–20 rooms. This pricing only works if customers value the
results and service enough to choose us over those cheaper tools.

## Cost and contribution assumptions

[MNML's current list](https://developers.mnml.ai/docs/models) charges US$0.2475
per v4.6 Ultra render versus US$0.099 for legacy v4.4 Fast: 2.5 times as much.
At an illustrative US$0.67 per A$1 planning rate this is about A$0.37 versus
A$0.15, before tax and conversion fees. This is a planning assumption, not a
guaranteed settlement rate. [Rate reference](https://wise.com/au/currency-converter/aud-to-usd-rate/history/27-11-2026).

Budget **A$0.55 per consumed customer credit** for sensitivity testing. For
example, US$0.2475 at a stressed A$1.80 per US$1, plus an illustrative 10% supplier
tax and A$0.06 for conversion, storage and operational retry allowance, is about
A$0.55. This is conservative budgeting, not observed cost or a tax conclusion.
Customer-requested rerolls still consume credits and should not be counted as
free infrastructure retries. Fixed hosting, salaries, support, acquisition,
refunds and chargebacks remain outside this per-credit budget.

[Stripe AU](https://stripe.com/au/pricing) currently advertises domestic card
processing at 1.65% + A$0.30 and pay-as-you-go Billing at 0.7% of Billing volume.
The following deliberately assumes GST registration and reserves 1/11 of gross
sales as GST, subtracts 2.35% + A$0.30 fees, and assumes every credit is consumed:

| Plan | Sales ex GST | Fees | Credits at A$0.55 | Contribution before fixed costs | % of ex-GST sales |
| --- | ---: | ---: | ---: | ---: | ---: |
| Base | 17.27 | 0.75 | 5.50 | 11.03 | 63.8% |
| Pro | 44.55 | 1.45 | 19.25 | 23.84 | 53.5% |
| Business | 135.45 | 3.80 | 66.00 | 65.65 | 48.5% |

These are contribution estimates, not profit or complete gross-margin accounts.
International cards and the actual Stripe contract may cost more. Revisit after
100–200 paid renders using actual MNML charges, funding tax/FX, failure rate,
storage/egress, support time and average generations per accepted listing photo.
Do not base viability on customers failing to use their credits.

## Existing subscribers

Existing known Stripe prices retain their 25 / 75 / 300 monthly credit grants.
New prices have versioned lookup keys and metadata and grant 10 / 35 / 120.
The webhook reads the purchased Stripe price, not only the display plan name.
No existing subscriptions, Stripe prices or customer balances are rewritten.
Legacy allowances are less profitable with the upgraded model. Measure that
cost and agree a migration with those customers before changing their offer.

The old site advertised rollover but the pre-existing renewal webhook simply
reset balances. This change does not reconstruct old rollover entitlements.
Audit and resolve any legacy rollover owed before migrating paid customers.
