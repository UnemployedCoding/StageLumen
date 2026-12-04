# StageLumen pricing — 4 December 2026

Reference: https://www.virtualstagingai.app/prices, including its monthly/yearly
switch and Enterprise volume slider. Conversion: approximately A$1.51 per USD;
rounded retail prices are fixed AUD amounts, not a live foreign-exchange quote.
Reference rate: https://exchangerates.me/usd/aud (4 December 2026).

| Plan | Renders/month | Monthly AUD | Annual equivalent AUD/month | Annual AUD charge |
| --- | ---: | ---: | ---: | ---: |
| Basic | 6 | 39 | 25 | 300 |
| Standard | 20 | 55 | 29 | 348 |
| Professional | 60 | 119 | 59 | 708 |
| Enterprise | 500 | 379 | 349 | 4188 |

The owner selected a fixed 500-render Enterprise plan (US$249 monthly on the
reference). There is no public volume slider or selectable Enterprise tier.
Previously provisioned volume prices remain recognised for any purchased
entitlements, but checkout only sells the four fixed published allowances.

Per the owner, keep one render per generated image, including variations; free
unlimited regenerations are not included. Downloads do not consume renders.
The owner requested MNML v4.6 Ultra, priced at US$0.2475 per image:
https://developers.mnml.ai/docs/models/v4-6-ultra.
At the conversion above that is approximately A$0.374 per image before other
costs. The yearly Enterprise plan earns approximately A$0.698 per render at full
use before GST, processing, support, hosting and other costs. This is not a
profit estimate. Existing subscribers retain their purchased allowances.

Stripe uses new versioned AUD prices with the exact allowance, billing period
and pricing version in server-validated metadata. Yearly customers pay the
explicit annual charge upfront. Monthly allowance boundaries are anchored to
the paid subscription's start date and clamped for short months. Accessing the
dashboard or submitting a render refreshes the current month through the
existing idempotent credit ledger; inactive months do not accumulate. The
paid matching annual invoice is verified before a monthly allowance is granted.
No database schema change or cron job is needed.

The page follows the reference's four-card structure, highlighted Professional
plan, billing toggle, fixed Enterprise allowance and FAQ topics. Copy is original and
features are limited to those StageLumen supports. No unsupported API access,
dedicated manager, ten-second guarantee, furniture-removal workflow, free
editing trial, lifetime storage or PayPal payment promise is advertised.

The seven-day first-payment refund offer applies to new subscriptions with
fewer than ten used renders; support handles eligibility and refunds. Existing
technical-failure and duplicate-charge refund provisions remain in place.
