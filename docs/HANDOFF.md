# Engineering handoff

The owner is not a developer. Read [OWNER_GUIDE.md](OWNER_GUIDE.md) to see the product as they do. [CAPABILITY_MATRIX.md](CAPABILITY_MATRIX.md) says what works, [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) is the full target.

## Architecture map

- apps/web: Next.js App Router dashboard and public/auth UI. components/flow-builder.tsx contains the visual editor/simulator. app/dashboard/inbox/page.tsx is the real-time inbox. app/admin/page.tsx is the new platform management UI. components/branding.tsx reads only safe public configuration.
- apps/api: Nest app.ts registers controllers and global auth/security. accounts.ts and controllers.ts manage auth/workspaces/team; messaging.ts handles contacts/inbox/mock events; bots.ts handles flows/leads; admin.ts contains the platform guard/admin APIs/public branding read; admin-commerce.ts holds clients, payments, packs, keys and the setup checklist; whatsapp.ts connects numbers; billing.ts is the client side of billing; webhooks.ts receives Meta and Razorpay.
- apps/worker: BullMQ recurring SMTP, messaging-outbox and billing jobs. EMAIL_DELIVERY_ENABLED=false disables only email for tests.
- packages/core: shared persistent engine, mock provider, durable inbound/outbound drain and scheduled-execution reconciliation. Do not create a second simulator engine.
- packages/database: Prisma schema/client factory/migrations/seed. Nine migrations. create-admin.ts makes the first super admin on a server.
- packages/shared: Zod contracts, flow schemas/validation/templates and admin configuration contracts.
- packages/ui/config: reusable primitives and strict compiler defaults.

All tenant resources have tenant-aware relations. Global platform plans/settings/audits are not tenant-owned. AuthGuard resolves membership from an opaque server-side session; admin guard checks the current database user's platformAdmin flag. No RLS is claimed. Audit actors are historical UUIDs rather than cascading user relations.

## Commands (repository root)

```sh
cp .env.example .env                     # only on a new checkout
pnpm install --frozen-lockfile
docker compose up -d --wait
pnpm db:generate
pnpm db:migrate
pnpm db:seed                             # development only
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

Run API in a separate terminal: `pnpm --filter @portalflow/api start`.
Run web: `pnpm --filter @portalflow/web start` (or web dev for active development).
Run worker for ordinary usage: `pnpm --filter @portalflow/worker start`.

For tests see TESTING.md. Browser tests leave accounts and archived test plans behind, so use a disposable development database.

API localhost:4000; web localhost:3000; Swagger /api/docs on API; Mailpit localhost:8025. .env.example holds only safe local values. Development admin is admin@portalflow.example, with SEED_PASSWORD. No real Meta or Razorpay credentials were supplied.

## Existing engine invariants to preserve

- Draft revisions use compare-and-swap. Published versions are immutable and active executions pin a version.
- Tenant→contact→conversation row locks serialize engine entry paths. Inbound persistence/execution/output enqueue commit together. Outbox ordering uses Message.sequence.
- Questions and interactive prompts persist absolute answer deadlines; invalid input does not extend them.
- Delays persist wakeAt. Recurring BullMQ reconciliation recovers after downtime and rechecks status/window/takeover/suspension/suppression.
- Contextual menu replies require the current delivered prompt in the same tenant/conversation/execution/node-step. A stale reply cannot answer a later text question or start a new flow.
- Human takeover pauses sessions and holds pending bot replies. Explicit release restores state; waiting questions need new input, due delays resume on the worker. Terminal-failure outputs must not be delivered late.
- STOP/UNSUBSCRIBE records suppression. Free-form replies respect the service window. Conversations without a connected number use the mock provider and are marked Test.
- Plans are copied to the client when given. API and worker enforce the same limits under the tenant row lock. See ENTITLEMENTS.md.
- Payment state changes only from a signed webhook or a provider API check, never from the browser. One provider payment is recorded once. See BILLING.md.
- A message is claimed and charged to the quota before sending, sent outside the transaction, and refunded if it fails. An unknown result is never retried.
- Secrets are encrypted per record and never returned by the API.

## Deployment

See DEPLOYMENT.md. The production stack was built and run locally in Docker. No public hosting was performed.

## What to do next

1. Trial with real accounts: Razorpay test keys, then one real WhatsApp number.
2. Policy pages (privacy, terms, refund, contact), which Meta and Razorpay ask for.
3. Meta templates and opt-in broadcasts with cost estimates.
4. Media in the inbox.
5. App Review and one-click connection.
6. Two-step login, data export and deletion, outside monitoring.
