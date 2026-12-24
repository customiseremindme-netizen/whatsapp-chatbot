# What works now

Updated 24 December 2026. "Works" means built and covered by tests. Meta and Razorpay were tested against local stand-ins, never with real accounts. Nothing is hosted publicly yet.

| Area | Works | Not built |
|---|---|---|
| Accounts | Sign-up, sign-in, two-step sign-in with recovery codes, email check, password change and reset, device list, several workspaces, team invitations and roles | Sign-in with Google, account deletion and data export |
| Client separation | Every request, live update and database link is checked per client | Database row-level security |
| Subscriptions | Free default plan, monthly and yearly plans, automatic renewal through Razorpay, upgrade, cancel, 3 days of grace, offline payments, GST percentage, receipts | Coupons, prorated upgrades, GST tax invoices, reading refunds back |
| Extra messages | Packs bought online, or given by the super admin. They do not expire | Buying a pack automatically when messages run out |
| Limits | Messages a month, numbers, contacts, chatbots, team members. A full plan offers the next one with its price | Switching single features on or off per plan |
| WhatsApp | Meta Cloud API with the client's own app or the platform's app, signed webhooks, delivery status, buttons and lists, retries, STOP, 24-hour window | One-click connection, message templates, sending or opening media |
| Super admin panel | Checklist, income, warnings, clients, people, payments, plans, packs, Razorpay and Meta keys, business details, name and colours with a preview, history | Signing in as a client, changing admins from the screen, Meta cost report |
| Client panel | Number, plan, receipts, chatbot builder, inbox, contacts, leads, team, security. Light and dark, on phone and computer | Import and export of contacts, saved replies |
| Chatbot | Text, questions, conditions, variables, tags, leads, handoff, delay, buttons, lists, ten templates, test before and after publishing | AI answers, pictures and documents, calls to other systems |
| Broadcasts | | Campaigns to many customers |
| Hosting | One installer, HTTPS, nightly backup, restore, update | Outside monitoring, more than one server |
| Website | Home with a sample chat to try, pricing with a plan finder, short sign-up | Privacy, terms, refund and contact pages, visitor statistics |
| Security | Limits on guessing, script policy, encrypted keys, locked-down programs, weekly package check, see [security](SECURITY.md) | Review by an outside firm |

The original target is in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md).
