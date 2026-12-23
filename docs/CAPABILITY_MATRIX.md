# What works now

Updated 23 December 2026. "Works" means built and covered by tests. Meta and Razorpay were tested against local stand-ins, never with real accounts. Nothing is hosted publicly yet.

| Area | Works | Not built |
|---|---|---|
| Accounts | Sign-up, sign-in, email check, password reset, sessions, several workspaces, team invitations and roles | Two-step login, account deletion and data export |
| Client separation | Every request, live update and database link is checked per client | Database row-level security |
| Subscriptions | Free default plan, monthly and yearly plans, automatic renewal through Razorpay, upgrade, cancel, 3 days of grace, offline payments, GST percentage, receipts | Coupons, prorated upgrades, GST tax invoices, reading refunds back |
| Extra messages | Packs bought online, or given by the super admin. They do not expire | Buying a pack automatically when messages run out |
| Limits | Messages a month, numbers, contacts, chatbots, team members | Switching single features on or off per plan |
| WhatsApp | Meta Cloud API with the client's own app or the platform's app, signed webhooks, delivery status, buttons and lists, retries, STOP, 24-hour window | One-click connection, message templates, sending or opening media |
| Super admin panel | Checklist, income, warnings, clients, payments, plans, packs, Razorpay and Meta keys, business details, branding, users, audit log | Signing in as a client, changing admins from the screen, Meta cost report |
| Client panel | Number, plan, receipts, chatbot builder, inbox, contacts, leads, team | Import and export of contacts, saved replies |
| Chatbot | Text, questions, conditions, variables, tags, leads, handoff, delay, buttons, lists, ten templates, test mode | AI answers, pictures and documents, calls to other systems |
| Broadcasts | | Campaigns to many customers |
| Hosting | One installer, HTTPS, nightly backup, restore, update | Outside monitoring, more than one server |
| Website | Home, pricing, sign-up | Privacy, terms, refund and contact pages |

The original target is in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md).
