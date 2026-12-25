# PortalFlow

A WhatsApp chatbot service you can sell as a subscription. Clients connect their own number through the official Meta Cloud API, build a chatbot without code, answer customers in a shared inbox, and pay by Razorpay. The platform owner runs everything from `/admin`.

**Business owner? Read the [owner guide](docs/OWNER_GUIDE.md).** Current scope and gaps are in the [capability matrix](docs/CAPABILITY_MATRIX.md).

> Meta and Razorpay are tested against local stand-ins, never yet with real accounts. Do a full trial with Razorpay test keys and one WhatsApp number before you invite clients.

## What works

- **Subscriptions:** free plan, monthly and yearly paid plans, automatic renewal, upgrades, cancellation, 3 days of grace after a failed payment, offline payments, extra message packs, GST and receipts. See [billing](docs/BILLING.md).
- **WhatsApp:** real numbers through the Cloud API, signed webhooks, delivery status, retries, STOP handling and the 24-hour window. See [WhatsApp setup](docs/WHATSAPP_SETUP.md).
- **Limits:** messages a month, numbers, contacts, chatbots and team members, enforced on the server. See [limits](docs/ENTITLEMENTS.md).
- **Website:** home page with a sample chat that visitors can try, pricing with a plan finder, and a short sign-up that keeps the chosen chatbot or plan.
- **Super admin panel:** setup checklist, income, clients, people, payments, plans, packs, keys, name and colours with a preview, history. See [admin guide](docs/ADMIN_GUIDE.md).
- **Client panel:** WhatsApp number, chatbot builder with ten templates and a test for drafts, inbox, contacts, leads, team, plan and receipts, security. Light and dark, on phone and computer.
- **Security:** two-step sign-in, device list, limits on guessing, encrypted keys, locked-down server programs and a weekly check of all packages. See [security](docs/SECURITY.md).
- **Hosting:** one installer with HTTPS, nightly backups, restore and update. See [deployment](docs/DEPLOYMENT.md).

## Try it without installing anything

[Open the free trial](https://codespaces.new/customiseremindme-netizen/whatsapp-chatbot/tree/claude/wizardly-franklin-hs1usc?quickstart=1) in a GitHub codespace. It starts the whole website with sample clients, pretend payments and a mailbox, and opens a start page with one-press sign-ins. The files are in `.devcontainer`. With Docker it also runs on your own computer, at http://localhost:8080:

```sh
bash .devcontainer/start.sh
```

## Put it online

On an Ubuntu server, from this folder:

```sh
sudo bash install.sh
```

## Run it on your own computer

Requires Node 24, pnpm 11.25.0 and Docker with Compose.

```sh
cp .env.example .env
pnpm install --frozen-lockfile
docker compose up -d --wait
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm build
pnpm dev
```

In a second terminal, start the worker. It sends messages and emails, and runs billing:

```sh
pnpm --filter @portalflow/worker start
```

Web http://localhost:3000 · API http://localhost:4000/api/v1 · API reference http://localhost:4000/api/docs · Emails http://localhost:8025

| Demo account | Email | Password |
|---|---|---|
| Super admin | admin@portalflow.example | LocalPortalFlow!2026 |
| Client | owner@lotus.example | LocalPortalFlow!2026 |
| Client | owner@cedar.example | LocalPortalFlow!2026 |

These exist only for local use. Seeding refuses to run in production.

Without Razorpay keys, a local copy shows a **pretend payment page**, so the whole purchase can be tried. It cannot appear in production. Without a WhatsApp number, use **Inbox → Test as a customer** or **Chatbot Builder → Test**.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:integration
pnpm test:worker
pnpm exec playwright install chromium
pnpm test:e2e
```

See [testing](docs/TESTING.md). Use a development database only.

## Documentation

[Owner guide](docs/OWNER_GUIDE.md) · [Admin guide](docs/ADMIN_GUIDE.md) · [Billing](docs/BILLING.md) · [Limits](docs/ENTITLEMENTS.md) · [WhatsApp setup](docs/WHATSAPP_SETUP.md) · [Meta review](docs/META_APP_REVIEW.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [API](docs/API.md) · [Chatbot engine](docs/CHATBOT_ENGINE.md) · [Handoff](docs/HANDOFF.md)
