# Security

What protects the platform, how to keep it up to date, and what is still missing. This is the project's own review, not a certificate from an outside security firm.

## Signing in

- Passwords are stored as Argon2id hashes (64 MB memory, 3 passes). Sessions are random 256-bit tokens, and the database keeps only their hashes.
- `pf_access` lasts 15 minutes and `pf_refresh` 30 days. Scripts cannot read either one. In production all cookies travel over HTTPS only.
- A refresh token is replaced each time it is used. Two open tabs may renew within 10 seconds of each other. Any later reuse of an old token ends the session.
- **Two-step sign-in** uses an authenticator app (TOTP, RFC 6238). The secret is stored encrypted, a code works once, and 8 recovery codes are stored as hashes. Turning it off needs the password and a code.
- Changing the password or turning on two-step sign-in signs out every other device. Owners get an email for these changes and for a sign-in from a new device.
- Links in emails work once: 24 hours to confirm an address, 1 hour to reset a password, 7 days for an invitation or a new client's first password. Resetting a password signs out every device.
- Confirming an address or resetting the password proves who owns it. If somebody signed up with an address that is not theirs, the real owner's reset also removes the two-step sign-in that the stranger set.
- A super admin can remove two-step sign-in for a client who lost a phone, with a reason, but not for another super admin. That is only possible on the server, with `sudo bash install.sh password`.

## Every request

- Each change needs the exact `Origin` of the website and an `X-CSRF-Token`. Webhooks are the only exception, and they need a signature.
- Bodies are checked with strict schemas. Unknown fields are refused.
- Answers carry `Cache-Control: no-store`, and errors never contain internal details.
- Limits:

| What                                             | Limit            |
| ------------------------------------------------ | ---------------- |
| Sign-in tries for one account from one address   | 10 in 15 minutes |
| Sign-in tries for one account                    | 100 an hour      |
| Two-step codes for one person                    | 15 an hour       |
| Emails of one kind to one address                | 5 an hour        |
| Sign-in and account requests from one IP address | 30 a minute      |
| Other requests from one IP address               | 1,200 a minute   |
| Webhooks from one IP address                     | 3,000 a minute   |
| Live connections from one IP address             | 30 a minute      |
| Workspaces that one person can open              | 5                |

`TRUST_PROXY` must be the exact number of proxies in front of the API, or visitors could fake their address. If Redis does not answer, requests are refused.

## Clients are kept apart

- The session decides which client's data a request can reach. Membership and role are read from the database each time.
- Contacts, chats, messages, notes, chatbots and leads are tied to their client by foreign keys that include the tenant ID, so a record cannot point to another client.
- Each live update checks the receiver again. It holds only IDs, never the text of a message.
- The super admin flag is read from the database for every request. No form or API can set it. Each super admin action is written to the history.
- A client's own Meta app can deliver messages only to that client's number.

## Saved keys, webhooks and payments

- WhatsApp tokens, app secrets and Razorpay secrets are encrypted with AES-256-GCM using `ENCRYPTION_KEY`. Each value is bound to its own record, so it cannot be copied to another client. The API never returns them. Super admins do see the Razorpay webhook secret and the Meta verify token, because those have to be pasted elsewhere.
- Webhooks are accepted only with a valid HMAC signature over the exact bytes received.
- A browser that returns from a payment page never proves a payment. Amount and currency are compared with the saved checkout, and each provider payment is recorded once.
- Pretend payments and the API reference at `/api/docs` are off in production.
- Production refuses to start with the sample key from `.env.example`, without `COOKIE_SECURE=true`, or with an address that is not https.

Create a new `ENCRYPTION_KEY` (`openssl rand -hex 32`) only for a new installation. After a change the saved keys cannot be read and must be entered again.

## The website in the browser

- Each page allows only scripts that carry a fresh random value from the server (`apps/web/src/proxy.ts`). This includes pages that the browser loads in advance. Inline styles are allowed, because the chatbot editor needs them.
- The site cannot be shown inside another site, sends no full addresses to other sites, and may not use the camera, microphone or location.
- Fonts come from the website itself. Nothing is loaded from other companies.
- Text from customers is shown as text and never as HTML.

## The server

`docker-compose.prod.yml` limits what an attacker could do after breaking into one program:

- Only Caddy can be reached from outside. PostgreSQL and Redis are in a network without internet access.
- The website program has no passwords and no keys, and it cannot reach the database.
- The website, the API and the worker run as an ordinary user with read-only files. No program can gain more rights than it started with.
- `.env.production` and the backups can be read only by the administrator.

## Keeping it up to date

- **Every week** GitHub checks all packages for known security problems (`.github/workflows/security.yml`). The result is under **Actions → Weekly security check**, and a red cross means that a package needs an update. GitHub runs it only from the main branch. It emails the person who last changed that file, and it pauses the check in a public repository after 60 days without activity.
- **A developer** then runs `pnpm audit`, updates the named package with `pnpm update --recursive NAME@VERSION`, runs all checks in [TESTING.md](TESTING.md) and pushes. Versions younger than three days are not installed (`minimumReleaseAge` in `pnpm-workspace.yaml`), so a hijacked release has time to be found first.
- **On the server** `sudo bash infrastructure/server/update.sh` makes a backup, gets the newest version, and updates Caddy, PostgreSQL, Redis and the Linux system inside the programs. Run it every month and after each such fix. Ubuntu itself is updated with `sudo apt update` and `sudo apt upgrade`.

## Customer data

Messages, contacts and chatbot answers are stored in PostgreSQL. Logs do not contain them. A deleted contact is hidden and gets no more messages, but the record stays. STOP and UNSUBSCRIBE are respected.

Indian data-protection law asks for a notice, a purpose, a retention period and a way to handle requests and complaints. Meta adds rules about consent and opt-out. This software does not make a business compliant by itself. Get advice before handling real customer data.

## Not built yet

- Deleting an account and all its data, exporting data, and removing old data automatically
- Row-level security inside the database. Clients are kept apart by the API and by foreign keys
- Alerts from outside when the server is down
- A review by an outside security firm

Never expose Mailpit or the development database to the internet, and never seed a production database.
