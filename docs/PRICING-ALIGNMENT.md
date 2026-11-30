# Paid-plan alignment with Style Smarter

The owner selected v4.5 Fast. Matching these allowances with v4.6 Ultra would
make the Enterprise offer loss-making at full use.

| New plan | Monthly AUD | Renders |
| --- | ---: | ---: |
| Basic | 39 | 60 |
| Pro | 99 | 200 |
| Enterprise | 299 | 900 |

Source: https://stylesmarter.com.au/plans (checked 30 November 2026).
Basic was subsequently increased to A$39 to give Pro a lower per-render price.
Existing A$29 Basic subscriptions retain their purchased offer.
Original StageLumen descriptions; features list only implemented capabilities.
No recurring free allowance, yearly billing, text editing or twilight processing
is advertised before those capabilities are implemented.

MNML lists v4.6 Ultra at US$0.2475, v4.5 Ultra at US$0.297 and v4.5 Fast at
US$0.099 per image. Fast requires an API wallet top-up. Source:
https://developers.mnml.ai/docs/models

At the illustrative US$0.67 per AUD planning rate, 900 Ultra images cost about
A$332 in API charges alone, compared with A$133 for Fast. This excludes taxes,
card fees, storage, failures and support. A same-photo Fast smoke test is part of the rollout. None of these calculations establishes profitability.

The code keeps the November 30 launch prices (19/10,49/35,149/120) and older
legacy Stripe IDs entitled to their purchased allowances. New sales use a
separate pricing-version lookup key; no existing subscriptions are edited.
