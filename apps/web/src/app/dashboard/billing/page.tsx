"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  canManage,
  type BillingInterval,
  type BillingOverview,
  type CheckoutRecord,
  type CheckoutValues,
  type PageResult,
  type PaymentRecord,
  type PlanOffer,
} from "@portalflow/shared";
import { Alert, Button, Card } from "@portalflow/ui";
import { MetaCosts } from "../../../components/numbers";
import {
  Notice,
  Pager,
  paymentState,
  Status,
  UsageBar,
  useAction,
} from "../../../components/parts";
import { PlanCards } from "../../../components/plan-cards";
import { useIdentity } from "../../../components/workspace";
import { api, post } from "../../../lib/api";
import { count, day, rupees } from "../../../lib/format";
const sources = {
  FREE: "Free plan",
  TRIAL: "Free trial",
  MANUAL: "Given by your provider",
  OFFLINE: "Paid outside the website",
  RAZORPAY: "Paid automatically",
  MOCK: "Test payment, no real money",
};
export default function Billing() {
  const me = useIdentity(),
    client = useQueryClient(),
    manager = canManage(me.role),
    zone = me.tenant.timezone;
  const { busy, run, feedback } = useAction("billing", "subscription");
  const [returned, setReturned] = useState<string | null>(null);
  const overview = useQuery({
    queryKey: ["billing", me.tenant.id],
    queryFn: () => api<BillingOverview>("/billing/overview"),
  });
  useEffect(() => {
    setReturned(new URLSearchParams(window.location.search).get("checkout"));
  }, []);
  // The answer comes from the payment company through the server, never from the browser.
  const checkout = useQuery({
    queryKey: ["checkout", returned],
    queryFn: () => api<CheckoutRecord>(`/billing/checkout/${returned}`),
    enabled: !!returned && manager,
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== "PENDING" ? false : 4000,
  });
  const outcome = checkout.data?.status;
  useEffect(() => {
    if (!outcome || outcome === "PENDING") return;
    void client.invalidateQueries({ queryKey: ["billing"] });
    void client.invalidateQueries({ queryKey: ["subscription"] });
    void client.invalidateQueries({ queryKey: ["payments"] });
  }, [outcome, client]);
  if (overview.isPending) return <p role="status">Loading your plan…</p>;
  if (!overview.data)
    return (
      <Alert>{overview.error?.message ?? "Unable to load your plan"}</Alert>
    );
  const data = overview.data,
    plan = data.subscription,
    renewal = data.renewal,
    canBuy = manager && data.paymentMode !== "NONE";
  const pay = (values: CheckoutValues) =>
    run(async () => {
      const started = await post<CheckoutRecord>("/billing/checkout", values);
      if (!started.url) throw new Error("The payment page did not open.");
      // Not every payment page sends people back. With this address, the browser's Back
      // button returns here and the result is checked at once.
      window.history.replaceState(
        null,
        "",
        `/dashboard/billing?checkout=${started.id}`,
      );
      setReturned(started.id);
      window.location.assign(started.url);
    });
  const tax = data.taxPercent ? ` + ${data.taxPercent}% GST` : "";
  const buy = (offer: PlanOffer, interval: BillingInterval) => {
    if (offer.isDefault || !canBuy) return null;
    const same = offer.id === plan.planId;
    const healthy = renewal?.status === "ACTIVE" && !renewal.cancelled;
    if (same && healthy && renewal.interval === interval) return null;
    const replaces =
      plan.active &&
      !["FREE", "TRIAL"].includes(plan.source) &&
      !(same && renewal?.status === "PAST_DUE");
    return (
      <Button
        disabled={busy}
        onClick={() => {
          if (
            replaces &&
            !window.confirm(
              `${offer.name} starts today at its full price and replaces your current plan. Unused days on the current plan are not refunded. Continue?`,
            )
          )
            return;
          void pay({ kind: "SUBSCRIPTION", planId: offer.id, interval });
        }}
      >
        {same ? `Pay for ${offer.name}` : `Choose ${offer.name}`}
      </Button>
    );
  };
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Plan and usage</h1>
      {data.testMode && canBuy && (
        <Notice tone="warning">
          Payments are in test mode. No real money is taken.
        </Notice>
      )}
      {returned && outcome && (
        <div
          role="status"
          className={`rounded-xl border p-4 text-sm ${
            ["ACTIVE", "PAID"].includes(outcome)
              ? "border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
              : "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
          }`}
        >
          {["ACTIVE", "PAID"].includes(outcome)
            ? `Payment received for ${checkout.data!.description}. It is ready to use.`
            : outcome === "PENDING"
              ? "Waiting for the payment to be confirmed. This page updates by itself. If you did not pay, you can leave it."
              : "The payment did not go through and your plan has not changed. You can try again below."}
        </div>
      )}
      {!returned && data.pendingCheckout?.url && (
        <Notice>
          You have an unfinished payment for {data.pendingCheckout.description}{" "}
          ({rupees(data.pendingCheckout.totalPaise)}).{" "}
          <a
            href={data.pendingCheckout.url}
            className="font-semibold text-blue-600"
          >
            Finish payment
          </a>
        </Notice>
      )}
      {feedback}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">{plan.planName}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {sources[plan.source]}
            </p>
          </div>
          <Status tone={plan.active ? "good" : "bad"}>
            {plan.active
              ? "Active"
              : plan.status === "PAUSED"
                ? "Paused"
                : "Stopped"}
          </Status>
        </div>
        {!plan.active && (
          <div className="mt-4">
            <Alert>
              The chatbot and replies are off, but you can still read
              everything.{" "}
              {plan.status === "EXPIRED"
                ? "Choose a plan below to turn them back on."
                : "Contact support to turn them back on."}
            </Alert>
          </div>
        )}
        {plan.previousPlanName && (
          <div className="mt-4">
            <Notice tone="warning">
              Your {plan.previousPlanName} plan ended, so you are on{" "}
              {plan.planName}. Nothing was deleted. Choose a plan below to
              continue.
            </Notice>
          </div>
        )}
        {renewal?.status === "PAST_DUE" && (
          <div className="mt-4">
            <Notice tone="warning">
              The last automatic payment did not go through. It will be tried
              again. Check your card or UPI, or choose your plan again below to
              pay now. The plan stays on until {day(plan.expiresAt, zone)}.
            </Notice>
          </div>
        )}
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
          {renewal && !renewal.cancelled ? (
            <>
              Next payment: {rupees(renewal.totalPaise)}
              {renewal.nextPaymentAt &&
                ` on ${day(renewal.nextPaymentAt, zone)}`}
              , taken automatically every{" "}
              {renewal.interval === "YEARLY" ? "year" : "month"}.
            </>
          ) : plan.expiresAt ? (
            <>
              {plan.cancelAtPeriodEnd
                ? "Automatic payment is cancelled. The plan stays on until "
                : "The plan is on until "}
              {day(plan.expiresAt, zone)}.
            </>
          ) : (
            "No payment is needed for this plan."
          )}
        </p>
        {manager && renewal && !renewal.cancelled && (
          <Button
            variant="outline"
            className="mt-4"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  `Cancel automatic payment? ${plan.planName} stays on until ${day(renewal.nextPaymentAt, zone)}, then the workspace moves to the free plan.`,
                )
              )
                void run(async () => {
                  await post("/billing/cancel-renewal");
                  return "Automatic payment cancelled. You will not be charged again.";
                });
            }}
          >
            Cancel automatic payment
          </Button>
        )}
      </Card>
      <Card>
        <h2 className="mb-5 text-lg font-semibold">This month’s usage</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <UsageBar
            label="WhatsApp messages sent"
            used={plan.messages.fromPlan}
            limit={plan.limits.messages}
            critical
            note={
              plan.messages.credits > 0
                ? `Plus ${count(plan.messages.credits)} extra messages that do not expire.`
                : "Starts again on the 1st of every month."
            }
          />
          <UsageBar
            label="WhatsApp numbers"
            used={plan.usage.numbers}
            limit={plan.limits.numbers}
          />
          <UsageBar
            label="Contacts"
            used={plan.usage.contacts}
            limit={plan.limits.contacts}
          />
          <UsageBar
            label="Chatbots"
            used={plan.usage.bots}
            limit={plan.limits.bots}
          />
          <UsageBar
            label="Team members"
            used={plan.usage.members + plan.usage.invitations}
            limit={plan.limits.members}
            note={
              plan.usage.invitations
                ? `Includes ${plan.usage.invitations} open invitation${plan.usage.invitations === 1 ? "" : "s"}.`
                : undefined
            }
          />
        </div>
        {plan.usage.blockedInbound > 0 && (
          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
            <p className="text-sm">
              {count(plan.usage.blockedInbound)} customer{" "}
              {plan.usage.blockedInbound === 1 ? "message is" : "messages are"}{" "}
              waiting because the contact limit was full. Remove some contacts
              or choose a bigger plan, then bring them in.
            </p>
            {manager && (
              <Button
                variant="outline"
                className="mt-3"
                disabled={busy || !plan.active}
                onClick={() =>
                  void run(async () => {
                    const { queued } = await post<{ queued: number }>(
                      "/billing/retry-blocked",
                    );
                    return `Bringing in ${queued} waiting messages.`;
                  })
                }
              >
                Bring in waiting messages
              </Button>
            )}
          </div>
        )}
      </Card>
      <section aria-labelledby="plans">
        <h2 id="plans" className="mb-1 text-xl font-semibold">
          Plans
        </h2>
        <p className="mb-5 text-sm text-slate-500">
          {!manager
            ? "Ask your workspace owner to change the plan."
            : canBuy
              ? "Pay by UPI, card or net banking. The plan renews by itself, and you can cancel any time."
              : "Online payment is not set up yet. Contact support to change your plan."}
        </p>
        <PlanCards
          plans={data.plans}
          taxPercent={data.taxPercent}
          currentPlanId={plan.planId}
          currentInterval={plan.interval}
          action={buy}
        />
      </section>
      {!!data.packs.length && (
        <Card>
          <h2 className="text-lg font-semibold">Extra messages</h2>
          <p className="mt-1 text-sm text-slate-500">
            Used only after your monthly messages finish. They do not expire.
          </p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {data.packs.map((pack) => (
              <li
                key={pack.id}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
              >
                <h3 className="text-sm font-semibold">{pack.name}</h3>
                <p className="mb-4 mt-2 text-2xl font-bold">
                  {rupees(pack.pricePaise)}
                  <span className="text-xs font-normal text-slate-500">
                    {tax}
                  </span>
                </p>
                {canBuy && (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={busy}
                    aria-label={`Buy ${pack.name}`}
                    onClick={() => void pay({ kind: "TOPUP", packId: pack.id })}
                  >
                    Buy
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {manager && <Payments zone={zone} tenantId={me.tenant.id} />}
      <MetaCosts />
    </div>
  );
}
function Payments({ zone, tenantId }: { zone: string; tenantId: string }) {
  const [page, setPage] = useState(1);
  const payments = useQuery({
    queryKey: ["payments", tenantId, page],
    queryFn: () =>
      api<PageResult<PaymentRecord>>(`/billing/payments?page=${page}&limit=10`),
  });
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">Payments and receipts</h2>
      {payments.error && <Alert>{payments.error.message}</Alert>}
      {payments.data?.total === 0 && (
        <p className="text-sm text-slate-500">No payments yet.</p>
      )}
      {!!payments.data?.items.length && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">For</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">
                  <span className="sr-only">Receipt</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {payments.data.items.map((p) => (
                <tr
                  key={p.id}
                  className="border-t border-slate-100 dark:border-slate-800"
                >
                  <td className="whitespace-nowrap py-3 pr-4">
                    {day(p.paidAt, zone)}
                  </td>
                  <td className="py-3 pr-4">{p.description}</td>
                  <td className="py-3 pr-4">{rupees(p.totalPaise)}</td>
                  <td className="py-3 pr-4">{paymentState(p.status)}</td>
                  <td className="py-3">
                    <Link
                      href={`/dashboard/billing/receipts/${p.id}`}
                      className="text-blue-600"
                    >
                      Receipt
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(payments.data?.total ?? 0) > 10 && (
        <div className="mt-4">
          <Pager
            page={page}
            setPage={setPage}
            hasNext={page * 10 < payments.data!.total}
          />
        </div>
      )}
    </Card>
  );
}
