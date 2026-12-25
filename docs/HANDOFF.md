# Engineering handoff

The owner is not a developer. Read [OWNER_GUIDE.md](OWNER_GUIDE.md) to see the product as they do. [CAPABILITY_MATRIX.md](CAPABILITY_MATRIX.md) says what works, [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) is the full target.

## Architecture map

- apps/web: Next.js App Router dashboard and public/auth UI. components/site.tsx, demo.tsx, plan-finder.tsx and pricing.tsx make the public pages. components/flow-builder.tsx with components/builder is the visual editor and its test, and lib/flow-canvas.ts holds the rules of the drawing. components/inbox is the real-time inbox. components/admin has one file per part of the super admin panel, listed in sections.ts. components/upgrade.tsx offers the next plan when a plan is full. app/globals.css holds all colours, and lib/colour.ts derives readable shades from the two that the super admin picks. proxy.ts sets the script policy.
- apps/api: Nest app.ts registers controllers and global auth/security. accounts.ts and controllers.ts manage auth/workspaces/team; messaging.ts handles contacts/inbox/mock events; bots.ts handles flows/leads; limits.ts counts requests and wrong sign-ins; admin.ts contains the platform guard/admin APIs/public branding read; admin-commerce.ts holds clients, payments, packs, keys and the setup checklist; whatsapp.ts connects numbers; billing.ts is the client side of billing; webhooks.ts receives Meta and Razorpay.
- apps/worker: BullMQ recurring SMTP, messaging-outbox and billing jobs. EMAIL_DELIVERY_ENABLED=false disables only email for tests.
- packages/core: shared persistent engine, mock provider, durable inbound/outbound drain, scheduled-execution reconciliation and two-step codes.
- packages/database: Prisma schema/client factory/migrations/seed. Ten migrations. create-admin.ts makes the first super admin on a server.
- packages/shared: Zod contracts, flow schemas/validation/templates, admin configuration contracts, and rehearsal.ts, which plays a draft in the browser. A change to the engine needs the same change there. tests/integration/rehearsal.test.ts fails if the two differ.
- packages/ui: buttons, forms, windows, tables, messages. packages/config: strict compiler defaults.
- .devcontainer: the free trial in a GitHub codespace. start.sh builds and starts compose.yml. Caddyfile joins everything at one address and repairs the Origin header that GitHub changes. samples.mjs adds sample clients through the API. The start page signs in with the public sample password, so this never belongs on a public address. Its links in OWNER_GUIDE.md and README.md name the branch.
- The work is on a branch, and `main` still holds only the first ZIP file. The weekly security check runs from `main` only. After a merge, remove the branch name from the links and commands in OWNER_GUIDE.md, README.md and infrastructure/server/first-start.sh.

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

See DEPLOYMENT.md. The production stack was built and run in Docker, here and on GitHub's clean Ubuntu. No public hosting was performed. When the owner has a server, follow "A new server that prepares itself" there and ask the owner for the web address.

## What to do next

1. Trial with real accounts: Razorpay test keys, then one real WhatsApp number.
2. Policy pages (privacy, terms, refund, contact), which Meta and Razorpay ask for.
3. Meta templates and opt-in broadcasts with cost estimates.
4. Media in the inbox.
5. App Review and one-click connection.
6. Data export and deletion, outside monitoring, visitor statistics.
