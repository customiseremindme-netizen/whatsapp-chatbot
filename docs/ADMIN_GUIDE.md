# Super admin panel

Open `/admin`, or press **Super admin** in the menu. Only super admins can use it, and the server checks this on every request. For setup and daily use read the [owner guide](OWNER_GUIDE.md) first. This page lists what each part does.

| Part             | What it does                                                                      |
| ---------------- | --------------------------------------------------------------------------------- |
| Overview         | Income, problems that need you, and the setup checklist                           |
| Clients          | Every client. Add one, or press **Manage** to use the actions below               |
| People           | Everyone who can sign in. Passwords and messages are never shown                  |
| Payments         | Every payment, with search. **Review** means the amount was not what was expected |
| Plans            | Name, prices, limits, the free plan for new clients, and stopping a sale          |
| Message packs    | Extra messages that clients can buy                                               |
| Payment setup    | Razorpay keys, webhook details, your business details and GST                     |
| WhatsApp setup   | Your own Meta app, if you use one                                                 |
| Name and colours | Product name, main colour, accent colour and support email, with a preview        |
| History          | Who changed what, and when. Filter it by topic or search it                       |

## Actions on a client

- **Plan and usage:** give a plan until a date without payment, pause a client, or stop an automatic payment.
- **Record a payment:** cash or bank transfer. It gives the plan and creates a receipt.
- **Extra messages:** add free messages.
- **WhatsApp number:** connect, check or disconnect a number for them.
- **Suspend:** signs everyone out and stops the chatbot. It does not delete data and does not cancel the automatic payment.

A business that has a super admin in it cannot be suspended.

## Good to know

- A changed price or limit applies to new purchases. Current clients keep what they bought.
- If two admins edit the same thing, the second gets a message instead of overwriting the first.
- Saved keys are never shown again. Leave the field empty to keep the saved one.
- A colour that is hard to read is made darker or lighter for text by itself. The buttons keep your colour.

## A client lost their phone

If the client uses two-step sign-in and has no recovery code left, open **People** and press **Lost their phone?** next to the name. First make sure that you are really talking to the client, for example by calling the number you know. The client can then sign in with the password alone, and gets an email about it.

## Super admin accounts

The installer creates the first one. Turn on two-step sign-in for it under **Security** in the menu of your own workspace.

To set a new password, run `sudo bash install.sh password` on the server. This also turns two-step sign-in off, in case you lost your phone.

There is no button to make someone else a super admin, on purpose. The person signs up first, then run this on the server:

```bash
sudo docker compose -f docker-compose.prod.yml --env-file .env.production run --rm api pnpm exec tsx scripts/grant-admin.ts person@example.com
```
