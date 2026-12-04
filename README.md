# StageLumen

StageLumen turns empty-room photos into furnished images for real estate agents
and property photographers. It uses Next.js 16, React 19, Tailwind 4, Supabase
Auth/database/Storage, Stripe and MNML v4.6 Ultra.

## Local setup

Use Node.js 22.18+ or Node 24. Install dependencies with `npm ci`, copy
`.env.example` to `.env.local`, and restore real values privately from your
password manager or deployment settings. Never commit secrets.

Follow [the MNML rollout guide](docs/MNML-MIGRATION.md) to apply the database
migration and create the private image bucket before using staging or the new
billing webhook. A funded MNML API wallet is required.

Run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Staging and pricing

Staging uses `POST https://api.mnml.ai/v2/renders` with `engine=v4.6-ultra`,
then polls `GET /v2/jobs/{id}`. The server accepts `MNML_API_KEY` or a
comma-separated `MNML_API_KEYS` list. Retries reuse the same request and provider
account. Confirmed failures refund one reserved customer credit. New originals
and results are retained in private Supabase Storage and served to their owner.
Generation time varies with the provider queue.

New monthly subscriptions offer Basic A$39 / 6 renders, Standard A$55 / 20,
Professional A$119 / 60 and Enterprise A$379 / 500 (adjustable 150–10,000).
Yearly billing charges twelve discounted months upfront with monthly allowance
refreshes. See [current pricing](docs/PRICING-REFERENCE-AUD.md).
New Stripe prices are versioned and found/created at
checkout; old `STRIPE_PRICE_*_MONTHLY` settings are not used for new sales.
Existing subscriptions are not automatically moved to the new offer.

See [Australian competitors and cost assumptions](docs/PRICING.md),
[rollout and rollback instructions](docs/MNML-MIGRATION.md), and
[hosting, recovery and backups](RECOVERY.md).

## Verification

```sh
npm test
npx tsc --noEmit
npm run build
```

Read-only account and schema checks:
`node --use-system-ca scripts/check-migration-readiness.mjs`.

These local checks do not replace a test-mode Stripe checkout/webhook exercise
or a funded render and image-privacy check before production launch.
