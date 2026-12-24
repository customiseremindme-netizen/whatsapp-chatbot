# Limits

Code: `packages/core/src/entitlements.ts`. The API and the worker use the same rules.

## Which plan applies

1. A paid or manually given plan that is active and not past its end date.
2. Otherwise the plan marked as the free default.
3. If there is no free default, a 14-day trial from sign-up: 1,000 contacts, 25 chatbots, 3 members, 1 number, 1,000 messages.

A plan set to **Paused** or **Stopped** by a super admin, or a suspended business, blocks use and does not fall back to the free plan.

Each client has a copy of the plan's limits and price from the day it was given. Editing a plan does not change current clients.

## What is limited

| Limit | Counted |
|---|---|
| Messages a month | Messages sent through a real WhatsApp number, per calendar month in the client's time zone. Simulated messages are free |
| WhatsApp numbers | Connected numbers |
| Contacts | Not archived |
| Chatbots | Not archived |
| Team members | Members including the owner, plus open invitations |

Plan messages are used first, then extra messages. Extra messages do not expire. A message that fails before it is sent is given back.

Every check locks the client's row first, so two requests cannot both take the last place. A plan smaller than current use is refused. Nothing is deleted.

## When a limit is reached

- **Messages:** owners get an email at 80% and at 100%. Replies pause. Incoming messages and STOP requests are still saved.
- **Contacts:** a message from a new customer is kept as `QUOTA_BLOCKED`. The client can process up to 25 at a time from **Plan and usage** after making room. The original time is kept, so the 24-hour window is not extended.
- **Chatbots, contacts and team members:** the page shows the next plan with more room, what it adds and its price, before anything is filled in (`apps/web/src/components/upgrade.tsx`).
- API requests over a limit return 403 with code `ENTITLEMENT_LIMIT`.
