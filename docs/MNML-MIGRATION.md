> Current update (4 December 2026): the owner selected `v4.6-ultra` and the
> four-plan monthly/yearly AUD offer in [PRICING-REFERENCE-AUD.md](PRICING-REFERENCE-AUD.md).
> The v4.5 Fast rollout details below are historical.

# MNML v2 rollout

Current engine: `v4.5-fast` (US$0.099/render), selected after the Ultra launch.
New paid plans are Basic A$29/60, Pro A$99/200 and Enterprise A$299/900.
Both earlier pricing versions retain their purchased entitlements.


## Verification on 30 November 2026

- All five locally configured MNML keys authenticated on v2 and each had enough
  balance for at least one Ultra render. This is a point-in-time access check,
  not a promise of future balance.
- One real v4.6 Ultra render of the repository's public living-room demo
  completed and its image was downloaded successfully (listed API cost US$0.2475).
  This verifies the request/status/output protocol, not a broad quality benchmark.
- Eleven automated tests passed, including real PostgreSQL-compatible execution
  of the migration in PGlite, duplicate reservations, refunds and invoice replays.
  TypeScript and the production build passed. English/French pricing, a 390px
  mobile layout, and the signed-out Base selection were checked in the browser.
  Signed-out staging/image requests returned 401 and an unsigned Stripe webhook
  returned 400. Full-project lint still reports existing errors; comparison with
  the original versions found no added lint findings in modified files.
- Both SQL migrations were applied to the live Supabase project through the
  owner's authenticated SQL Editor. Job/grant tables, server-only RPCs and the
  private image bucket were verified. Schema metadata was saved privately;
  customer-record export was blocked by automatic approval review, so this is
  not a full database backup. Existing customer balances were not rewritten.
- Isolated QA accounts verified all three real Stripe **test-mode** checkout
  amounts and price metadata; a paid test invoice granted 35 Pro credits. The
  application generated an Ultra image, deducted exactly one credit, saved one
  history row and durable private image files, and delivered downloads. Retrying
  the job and replaying the paid invoice preserved the spent balance. A rejected
  input returned its credit. Cross-account image/job/history access was denied,
  unpaid accounts could not generate, and the test-mode billing portal opened.
- Authenticated users can no longer directly edit their credit balances or
  billing customer IDs, insert staging history, or invoke the old credit RPC.
  Checkout requires an authenticated session; a caller-supplied user UUID is no
  longer accepted as authentication. OAuth checkout writes use the server role.

## Implementation

The new server uses `POST https://api.mnml.ai/v2/renders` with
`engine=v4.5-fast`, `mode=interior` (or `landscape` for Outdoor), the source photo,
an architecture-preservation prompt, `aspect_ratio=auto` and `count=1`.
The v4.5 Fast interior API does not accept the old top-level `render_style=photoreal`
or `geometry=precise` controls. `settings.renderStyle=raw` sends the preservation
brief as written. [Engine controls](https://developers.mnml.ai/docs/models/v4-5-fast).

The app starts a persistent job and polls `GET /api/stage?job_id=…`; the server
uses `GET /v2/jobs/{id}`. A browser retry reuses its UUID and MNML idempotency key
on the same provider account. Failed jobs refund one reserved credit atomically.
Success writes history once. Transient provider or storage failures stay pending
and can resume, without creating another paid render. Keep configured MNML keys
available while their jobs are pending. Key hashes, never keys, are stored in DB.

Completed bytes and original uploads are retained in a **private** Supabase
`staging-images` bucket. Saved URLs point to an authenticated owner-only image
route, not expiring MNML links. After authenticating the owner, that route issues
a 60-second private Storage download link, so large results bypass the function
response-body limit. Customer images use unoptimised Next Image delivery so
cookies reach the authenticated image route. Existing remote history
is left intact; expired legacy images cannot be restored by this code.

Uploads are limited to 4 MB (JPEG, PNG or WebP), leaving space for multipart
fields below [Vercel's default 4.5 MB request limit](https://vercel.com/docs/functions/limitations).
Larger uploads need direct-to-Storage uploads or a separately validated hosting
configuration; the new optional 20 MiB Vercel beta is not assumed to be enabled.

## Before deployment

1. Back up the database and confirm the current schema has `profiles`,
   `subscriptions`, `stagings`, and a unique `stripe_subscription_id` as expected
   by the existing application. Do not run the old ad-hoc `test_script.ts` against
   production: it modifies a particular customer record.
2. Apply `supabase/migrations/202611300001_mnml_v2.sql` followed by
   `supabase/migrations/202611300002_protect_billing_balances.sql` using the Supabase SQL
   editor or your authenticated migration process. It adds jobs, idempotent
   billing-period grants, RPCs and the private storage bucket. It seeds the
   currently active legacy billing periods without changing existing balances.
   The second migration prevents clients changing billing fields and balances.
   The app fails closed before spending on MNML if this schema is unavailable.
3. In the [MNML developer console](https://developers.mnml.ai/console), check that
   the configured `MNML_API_KEY` or comma-separated `MNML_API_KEYS` work on v2 and
   have a funded API wallet. Studio credits are separate. Do not paste keys into
   source or chat.
4. Run `node --use-system-ca scripts/check-migration-readiness.mjs` to check the
   schema, bucket and account access without generating a paid image. Node 22.18+
   is needed for `npm test` because the native test runner loads TypeScript.
5. Run `npm test`, `npx tsc --noEmit` and `npm run build`. Exercise a test-mode
   Stripe checkout and signed webhook in a staging database. Confirm a duplicate
   checkout/invoice event does not reset an already-spent balance. Confirm legacy
   renewal allowances still resolve to 25 / 75 / 300.
6. New checkouts find/create versioned AUD monthly Stripe prices from
   `src/lib/plans.ts`; old `STRIPE_PRICE_*_MONTHLY` variables are not used to sell
   the new offer. The Stripe key needs Prices read/write and Products create
   permissions. Prices are inclusive of any applicable tax. Review the Stripe
   account's tax and customer-portal settings before launch. Portal plan changes
   must not expose legacy prices to new subscribers.
7. Deploy the app only after migration and readiness checks pass. Test one
   intentional paid render, reload while it is processing, and confirm the image
   survives after the provider URL expires. Verify history, authenticated download,
   one-credit consumption and a failed-generation refund. Check original uploads
   and outputs from a second account cannot be fetched.

The current client resumes accepted jobs in the same browser tab/session. After
an interrupted upload, retry with the same photo. No background worker is added:
an abandoned job is finalised when the customer returns and polls. MNML keeps
outputs for seven days, so an unpolled job can expire and its customer credit is
returned when checked. A production queue/worker is a useful later improvement.

## Rollback

Keep the previous release available, but do not drop new tables or delete private
storage when rolling back. Preserve queued jobs and billing-period records. Old
webhook code is not safe to use for the new prices because it grants credits by
plan name only. Roll back the generation/UI code independently while retaining
the new billing entitlement logic, or disable new checkout until corrected.
