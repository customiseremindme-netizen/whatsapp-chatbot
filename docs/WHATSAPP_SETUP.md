# WhatsApp setup

Only the official Meta Cloud API is used (Graph API v27.0). Nothing here automates WhatsApp Web. The screens list each step. This page explains what happens behind them.

## Two ways to connect a number

| | Client's own Meta app | Your platform Meta app |
|---|---|---|
| Entered by | The client, in **WhatsApp number** | The super admin, once in **WhatsApp setup**, then per client in **Businesses** |
| Needs | Phone number ID, WhatsApp Business Account ID, App secret, permanent token | Phone number ID and WhatsApp Business Account ID |
| Webhook | `/api/v1/webhooks/whatsapp/:connectionId` | `/api/v1/webhooks/whatsapp` |
| Meta bills | The client | The platform owner |
| Meta approval | Not needed | Not needed for accounts owned by the platform's own business. Advanced access through App Review is needed for accounts owned by other businesses |

## What the server does on "Connect number"

1. Checks that the token works, belongs to that app, and can use that number and account.
2. Registers the number if a PIN was given.
3. Subscribes the WhatsApp account to the app.
4. Sets the webhook address in Meta by itself. If Meta refuses, the screen shows two values to paste by hand.

Meta must be able to reach the website, so this needs a public https address. Tokens and secrets are encrypted before saving and are never sent back to the browser.

## Receiving

Each webhook needs a valid `X-Hub-Signature-256` for the exact bytes received. Events are stored first and processed by the worker, repeated events are ignored, and a message is accepted only for the number it was sent to. Status updates never move backwards. Pictures, voice notes and files are saved as a note such as `[image received]`.

## Sending

A message is claimed before it is sent, so a crash cannot send it twice. If the result is unknown, the message is marked failed instead of being repeated. Temporary errors are retried with a growing delay. A rejected token marks the number **Needs attention**.

Free replies are allowed only within 24 hours of the customer's last message. STOP and UNSUBSCRIBE are respected. Messages outside the 24 hours need Meta templates, which are not built yet.

## Meta's own prices

Since 1 October 2026 each number has 1,000 free service messages a month, then Meta charges for each. Check [Meta's pricing page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing). The FREE plan's 1,000 messages is this application's own limit, set to match.

One-click onboarding (Embedded Signup) needs Meta App Review and is not built. See [Meta review](META_APP_REVIEW.md).
