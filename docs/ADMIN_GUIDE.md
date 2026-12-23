# Super admin panel

Open `/admin`. Only super admins can use it, and the server checks this on every request. For setup and daily use read the [owner guide](OWNER_GUIDE.md) first. This page lists what each tab does.

| Tab | What it does |
|---|---|
| Overview | Income, problems that need you, and the setup checklist |
| Businesses | Every client. Add one, or open one to use the actions below |
| Payments | Every payment, with search. **Review** means the amount was not what was expected |
| Plans | Name, prices, limits, the free default, archive |
| Message packs | Extra messages that clients can buy |
| Payment setup | Razorpay keys, webhook details, your business details and GST |
| WhatsApp setup | Your own Meta app, if you use one |
| Users | Search names and emails. Passwords and messages are never shown |
| Configuration | Name, main colour and support email |
| Audit logs | Who changed what, and when |

## Actions on a client

- **Manage plan access:** give a plan until a date without payment, pause a client, or stop an automatic payment.
- **WhatsApp number:** connect, check or disconnect a number for them.
- **Record a payment:** cash or bank transfer. It gives the plan and creates a receipt.
- **Extra messages:** add free messages.
- **Suspend or reactivate:** signs everyone out and stops the chatbot. It does not delete data and does not cancel the automatic payment.

A business that has a super admin in it cannot be suspended.

## Good to know

- A changed price or limit applies to new purchases. Current clients keep what they bought.
- If two admins edit the same thing, the second gets a message instead of overwriting the first.
- Saved keys are never shown again. Leave the field empty to keep the saved one.

## Super admin accounts

The installer creates the first one. To set a new password run `sudo bash install.sh password` on the server. There is no button to make someone else a super admin, on purpose. The person signs up first, then run this on the server:

```bash
sudo docker compose -f docker-compose.prod.yml --env-file .env.production run --rm api pnpm exec tsx scripts/grant-admin.ts person@example.com
```
