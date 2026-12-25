# Owner guide

For the person who runs the business. No coding needed. Follow the parts in order the first time. To look around before you pay for a server, start with the free trial below.

**What you have:** a website where your clients sign up, connect their WhatsApp number, build a chatbot, answer customers, and pay you every month. You control everything from the **Super admin** panel.

| Who               | Where        | Can do                                                              |
| ----------------- | ------------ | ------------------------------------------------------------------- |
| You (super admin) | `/admin`     | Clients, prices, limits, payments, numbers, name and colours        |
| Your client       | `/dashboard` | Their own number, chatbot, inbox, contacts, team, plan and receipts |

A client never sees another client or your admin panel.

## Try it first, for free

You can use the whole website before you pay for anything. GitHub lends you a computer for it, so your other websites do not get slower. A normal GitHub account includes about 60 hours a month. If you have no payment card saved at GitHub, it stops when they are used up and costs nothing.

1. On a computer, open **[the free trial](https://codespaces.new/customiseremindme-netizen/whatsapp-chatbot/tree/claude/wizardly-franklin-hs1usc?quickstart=1)** and sign in to GitHub.
2. Press the green button to create the codespace. A page with code opens first. You do not need it, but keep it open.
3. A second tab opens with your website and shows the progress. If your browser blocks it, allow the pop-up. The first start takes 5 to 10 minutes.
4. Use the buttons on that page: the website, your super admin panel, a client's panel, and the emails it sends.

Payments, WhatsApp messages and emails are pretend there, so nothing reaches a real person and no money moves. Only you can open the address. Please do not enter real customers.

- **It goes to sleep** after about 30 minutes without use. Open the same link and press **Resume this codespace**. Your changes are still there.
- **Newer versions** are fetched each time you open it.
- **When you are done**, open [github.com/codespaces](https://github.com/codespaces) and delete it. GitHub does that by itself after 30 days without use.
- **If the link does not work**, open your repository on GitHub, choose the branch `claude/wizardly-franklin-hs1usc`, press **Code → Codespaces** and create one there.

The trial cannot receive real WhatsApp messages. For that the website has to be online (Part 1).

## Part 1. Put the website online

You need:

- A **VPS** (a small Linux server) with Ubuntu, 2 processors and 4 GB memory. Normal shared web hosting cannot run this. A VPS is a computer of its own, so websites on your other hosting do not get slower.
- A web address for it, such as `app.yourbusiness.com`. In your domain's DNS settings, add an **A record** for `app` that points to the server's IP address.
- An email account for sending emails, such as a Hostinger mailbox.

Open the server's terminal (Hostinger has a **Browser terminal** button) and run these one at a time:

```bash
sudo git clone https://github.com/customiseremindme-netizen/whatsapp-chatbot.git /opt/whatsapp-chatbot
```

```bash
cd /opt/whatsapp-chatbot && sudo bash install.sh
```

If `install.sh` is not found, the new version is still on its own branch. Run `sudo git -C /opt/whatsapp-chatbot checkout claude/wizardly-franklin-hs1usc` and try again.

The installer asks for your web address, the email account, and a password for your own login. It then sets up the database, the security certificate and nightly backups.

**If your code on GitHub is private** (recommended), the server needs its own key to read it. Do this before the first command above. It is needed once.

1. Make the key. The command prints one line that starts with `ssh-ed25519`. Copy it.

```bash
sudo ssh-keygen -q -t ed25519 -N "" -f /root/.ssh/id_ed25519 && sudo cat /root/.ssh/id_ed25519.pub
```

2. On GitHub open your repository, then **Settings → Deploy keys → Add deploy key**. Paste the line and leave **Allow write access** off.
3. Download the code with this command instead of the first one above. If it asks whether you want to continue, type `yes`.

```bash
sudo git clone git@github.com:customiseremindme-netizen/whatsapp-chatbot.git /opt/whatsapp-chatbot
```

When it finishes, open your address, sign in and press **Super admin** in the menu. The **Setup checklist** there always shows what is done and what is left.

Do two more things now:

- **Protect your login.** Open **Security** in the menu and turn on **two-step sign-in**. You need a free authenticator app on your phone, such as Google Authenticator. Keep the recovery codes in a safe place, not on the same phone.
- **Make it yours.** Open **Super admin → Name and colours** and enter your product name, colours and support email. You see a preview before you save, and the whole website changes within seconds.

## Part 2. Get paid automatically (Razorpay)

1. Create a Razorpay account and finish their business verification (KYC). Ask them to switch on **Subscriptions**.
2. In the Super admin panel open **Payment setup** and follow the three steps on the page. Start with **test mode** keys, buy a plan as a test client, then save your **live** keys.
3. On the same page fill in **Your business details**. They are printed on receipts. Enter 18 for GST if you are registered, or 0 if not. Check this with your accountant.

After that nothing is manual:

- A client picks a plan and pays by UPI, card or net banking. The plan starts by itself.
- It renews by itself. If a payment fails, the client gets an email and 3 more days.
- If they still do not pay, they move to the free plan. Nothing is deleted.
- If a client pays you by cash or bank transfer, open **Clients → Manage → Record a payment**.

Refunds are made in Razorpay. The receipts are payment receipts, not GST tax invoices.

## Part 3. Connect WhatsApp

This uses the official WhatsApp API from Meta, so numbers are not banned for using unofficial tools. There are two ways:

|                        | Your Meta app                                                                                               | The client's Meta app                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Whose WhatsApp account | Your business's                                                                                             | The client's                                                                              |
| Meta approval needed   | No, for numbers in your own business's WhatsApp account. **Yes, for accounts owned by a client's business** | No                                                                                        |
| Who pays Meta          | You                                                                                                         | The client                                                                                |
| Where                  | **WhatsApp setup** once, then **Clients → Manage → WhatsApp number**                                        | The client's **WhatsApp number** page. You can also fill it in for them under **Clients** |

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

- **They sign up themselves.** Send them your address. On the home page they can chat with a sample chatbot and then get that same chatbot in their new account. They start on the free plan. Your prices are at `/pricing`.
- **You add them.** Open **Clients → Add a client** and enter their name and email. They get an email to choose a password.

Then connect their number (Part 3), and send it a WhatsApp message from another phone to test it.

### Build a chatbot

You or the client can do this before a number is connected.

1. Open **Chatbot Builder**, press **New chatbot** and pick a ready one, for example for appointments or price requests.
2. Press a step to change its words. Everything is saved by itself, and **Undo** takes a change back.
3. To add a step, press a **+** in the drawing and pick the step. You can also drag it in from the list. To remove a line, press its **+** and then **Remove this connection**.
4. Press **Test** and chat with it like a customer. This works before it is published, and nothing is sent to anyone.
5. Press **Publish**. From then on it answers customers. Later changes stay a draft until you publish again, and every older version can be brought back.

## Every day

| I want to                                             | Go to                                                            |
| ----------------------------------------------------- | ---------------------------------------------------------------- |
| See income and problems                               | **Overview**                                                     |
| Change prices or limits                               | **Plans**. Current clients keep their price until they buy again |
| Change the extra message packs                        | **Message packs**                                                |
| Give free messages                                    | **Clients → Manage → Extra messages**                            |
| Give a plan without payment, or stop a renewal        | **Clients → Manage → Plan and usage**                            |
| Block a client                                        | **Clients → Manage → Suspend**                                   |
| Check every payment                                   | **Payments**                                                     |
| Change the name, colours or support email             | **Name and colours**                                             |
| Help a client who lost the phone for two-step sign-in | **People → Lost their phone?**                                   |
| See who changed what                                  | **History**                                                      |

### When a client's plan is full

If a client wants another chatbot, contact or team member and the plan has no room, the page shows the next bigger plan, what it adds, its price and a button to it. You do not have to do anything.

### When a client uses all their messages

The client gets an email at 80% and again at 100%. At 100% the chatbot and team replies pause. Customers' messages are still received and saved. The client can buy extra messages or a bigger plan, and it works again at once. Extra messages do not expire.

## Looking after the server

Run these from `/opt/whatsapp-chatbot`.

Get the newest version with its security updates (a backup is made first). Do this **every month**:

```bash
sudo bash infrastructure/server/update.sh
```

Add or change the email account:

```bash
sudo bash install.sh email
```

Set a new super admin password. This also turns off your two-step sign-in, so it helps when your phone is lost:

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

As soon as this version is the main one on GitHub (the branch `main`), GitHub checks every week if a building block of the website has a known security problem. Look at **Actions → Weekly security check** on GitHub. A red cross means that a developer has to update something first. Then run the command above.

## If something is wrong

| What you see                                  | What to do                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------- |
| The website does not open                     | Check that the DNS record points to the server. Then run `sudo bash install.sh` again |
| "Messages or emails are waiting too long"     | Run `sudo bash install.sh` again                                                      |
| A number "Needs attention"                    | Open it and press **Check again**. The message says what to fix at Meta               |
| A client paid but the plan did not change     | Wait 5 minutes. Then check **Payments**, and check the webhook in **Payment setup**   |
| Emails do not arrive                          | Run `sudo bash install.sh email` and enter the account again                          |
| You cannot sign in because your phone is gone | Use one of your recovery codes. If you have none, run `sudo bash install.sh password` |

## Not included yet

- Bulk messages to many customers at once (broadcasts), and Meta message templates
- Pictures, voice notes and files in the inbox. The client sees that one arrived, but cannot open it
- AI answers. The chatbot follows the steps you build
- One-click "Connect with Facebook". It needs Meta to approve your app first
- GST tax invoices
