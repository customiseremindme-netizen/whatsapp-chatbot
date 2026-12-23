# Billing

Prices are in INR. Every amount is stored in paise as a whole number. Code: `packages/core/src/billing.ts`, `packages/core/src/payment-providers.ts`, `apps/api/src/billing.ts`, `apps/api/src/admin-commerce.ts`.

## How a purchase works

1. The client chooses a plan or message pack. The server creates a `BillingCheckout` with the price, tax and plan limits at that moment, then a Razorpay **subscription** (plans) or **payment link** (packs).
2. The client pays on Razorpay's page.
3. Access changes only after the server confirms the payment, in one of two ways:
   - a webhook with a valid signature at `POST /api/v1/webhooks/razorpay`
   - a check with Razorpay's API, made when the client returns and by the worker every minute
4. The payment is saved once per provider payment ID, and the plan or messages are added in the same database transaction.

Returning to the website is never treated as proof of payment. A payment with a different amount or currency than expected is saved as **REVIEW**, gives nothing, and is shown to the super admin.

## Rules

| Situation | Result |
|---|---|
| Renewal paid | Plan extended by the paid period |
| Renewal failed | Email to the owner, plan stays for 3 more days, then the free plan |
| Client cancels | No more payments. Plan stays until the end of the paid period |
| Upgrade or change | New plan starts at once. The old automatic payment is stopped |
| Paid twice by mistake | Newest plan kept, the other stopped, super admin gets an email to refund it |
| Paid by cash or transfer | Super admin records it. Refused while an automatic payment is running |
| Admin paused the client | Paying does not lift the pause |
| Plan smaller than current use | Purchase refused with the reason |
| Price edited | Current clients keep their price. New purchases use the new one |

Refunds and disputes are handled in Razorpay and are not read back.

## Payment modes

- **RAZORPAY:** keys are saved. `rzp_test_` keys show a test mode notice.
- **MOCK:** no keys, not production. A pretend payment page completes the same steps.
- **NONE:** no keys, production. Clients cannot pay online.

## Tax and receipts

The GST percentage in **Payment setup** is added to every new purchase and saved with the payment. Receipts are payment receipts, not GST tax invoices.

## Not included

Coupons, partial refunds, prorated upgrades, GST invoices, other currencies and an estimate of Meta's own charges.
