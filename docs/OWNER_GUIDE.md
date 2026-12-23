# Owner guide

For the person who runs the business. No coding needed. Follow the parts in order the first time.

**What you have:** a website where your clients sign up, connect their WhatsApp number, build a chatbot, answer customers, and pay you every month. You control everything from **Platform admin**.

| Who | Where | Can do |
|---|---|---|
| You (super admin) | `/admin` | Clients, prices, limits, payments, numbers, branding |
| Your client | `/dashboard` | Their own number, chatbot, inbox, contacts, team, plan and receipts |

A client never sees another client or your admin panel.

## Part 1. Put the website online

You need:

- A **VPS** (a small Linux server) with Ubuntu, 2 processors and 4 GB memory. Normal shared web hosting cannot run this.
- A web address for it, such as `app.yourbusiness.com`. In your domain's DNS settings, add an **A record** for `app` that points to the server's IP address.
- An email account for sending emails, such as a Hostinger mailbox.

Open the server's terminal (Hostinger has a **Browser terminal** button) and run these one at a time:

```bash
git clone https://github.com/customiseremindme-netizen/whatsapp-chatbot.git /opt/whatsapp-chatbot
```

```bash
cd /opt/whatsapp-chatbot && sudo bash install.sh
```

If `install.sh` is not found, the new version is still on its own branch. Run `git -C /opt/whatsapp-chatbot checkout claude/wizardly-franklin-hs1usc` and try again.

The installer asks for your web address, the email account, and a password for your own login. It then sets up the database, the security certificate and nightly backups.

When it finishes, open your address, sign in and choose **Platform admin**. The **Setup checklist** there always shows what is done and what is left.

## Part 2. Get paid automatically (Razorpay)

1. Create a Razorpay account and finish their business verification (KYC). Ask them to switch on **Subscriptions**.
2. In Platform admin open **Payment setup** and follow the three steps on the page. Start with **test mode** keys, buy a plan as a test client, then save your **live** keys.
3. On the same page fill in **Your business details**. They are printed on receipts. Enter 18 for GST if you are registered, or 0 if not. Check this with your accountant.

After that nothing is manual:

- A client picks a plan and pays by UPI, card or net banking. The plan starts by itself.
- It renews by itself. If a payment fails, the client gets an email and 3 more days.
- If they still do not pay, they move to the free plan. Nothing is deleted.
- If a client pays you by cash or bank transfer, open **Businesses → the client → Record a payment**.

Refunds are made in Razorpay. The receipts are payment receipts, not GST tax invoices.

## Part 3. Connect WhatsApp

This uses the official WhatsApp API from Meta, so numbers are not banned for using unofficial tools. There are two ways:

| | Your Meta app | The client's Meta app |
|---|---|---|
| Whose WhatsApp account | Your business's | The client's |
| Meta approval needed | No, for numbers in your own business's WhatsApp account. **Yes, for accounts owned by a client's business** | No |
| Who pays Meta | You | The client |
| Where | **WhatsApp setup** once, then **Businesses → the client → WhatsApp number** | The client's **WhatsApp number** page. You can also fill it in for them under **Businesses** |

**Start with the client's own Meta app.** You can sit with the client and do it together. To run clients' own accounts from your app later, Meta must approve your app first ("App Review" with "Advanced access").

Good to know:

- A number that is used in the normal WhatsApp app must be removed from it first. A new number is easiest.
- Meta asks for a privacy policy link before an app can go live. Razorpay also asks for policy pages. Use the ones on your business website.
- Meta decides how many people a new number may message. Its limits grow after business verification.

### What is free at WhatsApp

Meta gives every number **1,000 free replies each month**. After that Meta charges for each message. This started on 1 October 2026. See [Meta's pricing page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) for current prices.

Your **FREE** plan is set to the same 1,000 messages, so a new client costs you nothing at Meta. If a number is on **your** Meta app, every message over 1,000 is charged to you, so keep your plan prices above that cost.

## Part 4. Add a client

Either way works:

- **They sign up themselves.** Send them your address. They start on the free plan. Your prices are at `/pricing`.
- **You add them.** Open **Businesses → Add a client** and enter their name and email. They get an email to choose a password.

Then connect their number (Part 3), and send it a WhatsApp message from another phone to test it.

## Every day

| I want to | Go to |
|---|---|
| See income and problems | **Overview** |
| Change prices or limits | **Plans**. Current clients keep their price until they buy again |
| Change the extra message packs | **Message packs** |
| Give free messages | **Businesses → the client → Extra messages** |
| Give a plan without payment, or stop a renewal | **Businesses → the client → Manage plan access** |
| Block a client | **Businesses → the client → Suspend or reactivate** |
| Check every payment | **Payments** |
| Change the name, colour or support email | **Configuration** |

### When a client uses all their messages

The client gets an email at 80% and again at 100%. At 100% the chatbot and team replies pause. Customers' messages are still received and saved. The client can buy extra messages or a bigger plan, and it works again at once. Extra messages do not expire.

## Looking after the server

Run these from `/opt/whatsapp-chatbot`.

Get the newest version (a backup is made first):

```bash
sudo bash infrastructure/server/update.sh
```

Add or change the email account:

```bash
sudo bash install.sh email
```

Set a new super admin password:

```bash
sudo bash install.sh password
```

Make a backup now:

```bash
sudo bash infrastructure/server/backup.sh
```

Put a backup back (this replaces current data):

```bash
sudo bash infrastructure/server/restore.sh backups/FILE_NAME.dump
```

Backups are saved every night in the `backups` folder and the newest 14 are kept. They are on the same server, so **download a copy every week**. Each backup has a `.settings` file with your private keys. Keep both files, and keep them private.

## If something is wrong

| What you see | What to do |
|---|---|
| The website does not open | Check that the DNS record points to the server. Then run `sudo bash install.sh` again |
| "Messages or emails are waiting too long" | Run `sudo bash install.sh` again |
| A number "Needs attention" | Open it and press **Check again**. The message says what to fix at Meta |
| A client paid but the plan did not change | Wait 5 minutes. Then check **Payments**, and check the webhook in **Payment setup** |
| Emails do not arrive | Run `sudo bash install.sh email` and enter the account again |

## Not included yet

- Bulk messages to many customers at once (broadcasts), and Meta message templates
- Pictures, voice notes and files in the inbox. The client sees that one arrived, but cannot open it
- AI answers. The chatbot follows the steps you build
- One-click "Connect with Facebook". It needs Meta to approve your app first
- GST tax invoices
