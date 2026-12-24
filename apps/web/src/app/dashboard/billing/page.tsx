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
import {
  Alert,
  Button,
  Card,
  Cell,
  Loading,
  Notice,
  PageHeader,
  Row,
  Status,
  Table,
  useConfirm,
} from "@portalflow/ui";
import { MetaCosts } from "../../../components/numbers";
import {
  Pager,
  paymentState,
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
    confirm = useConfirm(),
    manager = canManage(me.role),
    zone = me.tenant.timezone;
  const { busy, run, problem } = useAction("billing", "subscription");
  const [returned, setReturned] = useState<string | null>(null),
    [chosen, setChosen] = useState<string | null>(null);
  const overview = useQuery({
    queryKey: ["billing", me.tenant.id],
    queryFn: () => api<BillingOverview>("/billing/overview"),
  });
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setReturned(query.get("checkout"));
    // The plan that someone picked on the price page before they had an account.
    setChosen(query.get("plan"));
  }, []);
  // The answer comes from the payment company through the server, never from the browser.
  const checkout = useQuery({
    queryKey: ["checkout", returned],
    queryFn: () => api<CheckoutRecord>(`/billing/checkout/${returned}`),
    enabled: !!returned && manager,
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== "PENDING" ? false : 4000,
  });
  const outcome = checkout.data?.status,
    paid = outcome === "ACTIVE" || outcome === "PAID";
  useEffect(() => {
    if (!outcome || outcome === "PENDING") return;
    void client.invalidateQueries({ queryKey: ["billing"] });
    void client.invalidateQueries({ queryKey: ["subscription"] });
    void client.invalidateQueries({ queryKey: ["payments"] });
  }, [outcome, client]);
  if (!overview.data)
    return (
      <>
        <PageHeader title="Plan and usage" />
        {overview.error ? (
          <Alert>{overview.error.message}</Alert>
        ) : (
          <Loading label="Loading your plan" rows={4} />
        )}
      </>
    );
  const data = overview.data,
    plan = data.subscription,
    renewal = data.renewal,
    canBuy = manager && data.paymentMode !== "NONE",
    tax = data.taxPercent ? ` + ${data.taxPercent}% GST` : "";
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
        className="w-full"
        variant={offer.id === chosen ? "accent" : "default"}
        disabled={busy}
        onClick={async () => {
          if (
            replaces &&
            !(await confirm({
              title: `Change to ${offer.name} today?`,
              text: `${offer.name} starts today at its full price and replaces your current plan. Unused days on the current plan are not refunded.`,
              action: `Change to ${offer.name}`,
            }))
          )
            return;
          void pay({ kind: "SUBSCRIPTION", planId: offer.id, interval });
        }}
      >
        {same ? `Pay for ${offer.name}` : `Choose ${offer.name}`}
      </Button>
    );
  };
  const picked =
      canBuy && !returned
        ? data.plans.find(
            (offer) =>
              offer.id === chosen &&
              offer.id !== plan.planId &&
              !offer.isDefault,
          )
        : undefined,
    // Without a paid plan there is nothing to compare, so the payment is one press away.
    order = ["FREE", "TRIAL"].includes(plan.source) ? picked : undefined;
  return (
    <div className="space-y-6">
      <PageHeader title="Plan and usage" />
      {data.testMode && canBuy && (
        <Notice tone="warning">
          Payments are in test mode. No real money is taken.
        </Notice>
      )}
      <div aria-live="polite" className="empty:hidden">
        {returned && outcome && (
          <Notice tone={paid ? "good" : "warning"} className="enter">
            {paid
              ? `Payment received for ${checkout.data!.description}. It is ready to use.`
              : outcome === "PENDING"
                ? "Waiting for the payment to be confirmed. This page updates by itself. If you did not pay, you can leave it."
                : "The payment did not go through and your plan has not changed. You can try again below."}
          </Notice>
        )}
      </div>
      {!returned && data.pendingCheckout?.url && (
        <Notice>
          You have an unfinished payment for {data.pendingCheckout.description}{" "}
          ({rupees(data.pendingCheckout.totalPaise)}).{" "}
          <a
            href={data.pendingCheckout.url}
            className="font-semibold text-link underline underline-offset-2"
          >
            Finish payment
          </a>
        </Notice>
      )}
      {problem}
      {order && (
        <Card className="enter flex flex-wrap items-center justify-between gap-5 border-link bg-tint">
          <div className="max-w-lg">
            <h2 className="text-xl font-extrabold">
              Your plan, {order.name}, is one step away
            </h2>
            <p className="mt-2 text-sm leading-relaxed">
              {rupees(order.monthlyPaise)} a month{tax}. Pay by UPI, card or net
              banking on the next page. You can cancel any time.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="accent"
              size="large"
              loading={busy}
              onClick={() =>
                void pay({
                  kind: "SUBSCRIPTION",
                  planId: order.id,
                  interval: "MONTHLY",
                })
              }
            >
              Go to payment
            </Button>
            <Button
              variant="ghost"
              size="large"
              disabled={busy}
              onClick={() => {
                setChosen(null);
                window.history.replaceState(null, "", "/dashboard/billing");
              }}
            >
              Stay on the free plan
            </Button>
          </div>
        </Card>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold">{plan.planName}</h2>
              <p className="mt-1 text-sm text-muted">{sources[plan.source]}</p>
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
            <Alert className="mt-4">
              The chatbot and replies are off, but you can still read
              everything.{" "}
              {plan.status === "EXPIRED"
                ? "Choose a plan below to turn them back on."
                : "Contact support to turn them back on."}
            </Alert>
          )}
          {plan.previousPlanName && (
            <Notice tone="warning" className="mt-4">
              Your {plan.previousPlanName} plan ended, so you are on{" "}
              {plan.planName}. Nothing was deleted. Choose a plan below to
              continue.
            </Notice>
          )}
          {renewal?.status === "PAST_DUE" && (
            <Notice tone="warning" className="mt-4">
              The last automatic payment did not go through. It will be tried
              again. Check your card or UPI, or choose your plan again below to
              pay now. The plan stays on until {day(plan.expiresAt, zone)}.
            </Notice>
          )}
          <p className="mt-4 text-sm leading-relaxed text-muted">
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
              onClick={async () => {
                if (
                  await confirm({
                    title: "Stop paying automatically?",
                    text: `${plan.planName} stays on until ${day(renewal.nextPaymentAt, zone)}. Then you move to the free plan. Your chats and chatbots stay.`,
                    action: "Stop the payments",
                    danger: true,
                  })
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
          <h2 className="text-lg font-bold">Used this month</h2>
          <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <div className="sm:col-span-2">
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
            </div>
            <UsageBar
              label="Contacts"
              used={plan.usage.contacts}
              limit={plan.limits.contacts}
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
            <UsageBar
              label="Chatbots"
              used={plan.usage.bots}
              limit={plan.limits.bots}
            />
            <UsageBar
              label="WhatsApp numbers"
              used={plan.usage.numbers}
              limit={plan.limits.numbers}
            />
          </div>
          {plan.usage.blockedInbound > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="text-sm leading-relaxed">
                {count(plan.usage.blockedInbound)} customer{" "}
                {plan.usage.blockedInbound === 1
                  ? "message is"
                  : "messages are"}{" "}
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
      </div>
      <section aria-labelledby="plans" className="scroll-mt-20 pt-4">
        <h2 id="plans" className="text-2xl font-extrabold">
          Plans
        </h2>
        <p className="mb-5 mt-1 text-sm text-muted">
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
          highlight={
            picked ? { planId: picked.id, text: "Your choice" } : undefined
          }
          action={buy}
        />
      </section>
      {!!data.packs.length && (
        <Card>
          <h2 className="text-lg font-bold">Extra messages</h2>
          <p className="mt-1 text-sm text-muted">
            Used only after your monthly messages finish. They do not expire.
          </p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {data.packs.map((pack) => (
              <li
                key={pack.id}
                className="flex flex-col rounded-xl border border-line p-4"
              >
                <h3 className="text-sm font-semibold">{pack.name}</h3>
                <p className="mt-2 font-display text-2xl font-extrabold">
                  {rupees(pack.pricePaise)}
                  <span className="font-sans text-xs font-normal text-muted">
                    {tax}
                  </span>
                </p>
                {canBuy && (
                  <Button
                    variant="outline"
                    className="mt-4 w-full"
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
    placeholderData: (previous) => previous,
  });
  const { data } = payments;
  return (
    <Card>
      <h2 className="mb-5 text-lg font-bold">Payments and receipts</h2>
      {payments.error && <Alert>{payments.error.message}</Alert>}
      {payments.isPending && <Loading label="Loading payments" rows={2} />}
      {data?.total === 0 && (
        <p className="text-sm text-muted">No payments yet.</p>
      )}
      {!!data?.items.length && (
        <Table
          label="Payments"
          head={["Date", "For", "Amount", "Status", "Receipt"]}
        >
          {data.items.map((payment) => (
            <Row key={payment.id}>
              <Cell label="Date" className="whitespace-nowrap">
                {day(payment.paidAt, zone)}
              </Cell>
              <Cell label="For">{payment.description}</Cell>
              <Cell label="Amount" className="font-semibold">
                {rupees(payment.totalPaise)}
              </Cell>
              <Cell>{paymentState(payment.status)}</Cell>
              <Cell>
                <Link
                  href={`/dashboard/billing/receipts/${payment.id}`}
                  className="inline-flex min-h-9 items-center font-semibold text-link hover:underline"
                >
                  Receipt
                </Link>
              </Cell>
            </Row>
          ))}
        </Table>
      )}
      {data && data.total > data.limit && (
        <div className="mt-6">
          <Pager
            page={page}
            setPage={setPage}
            hasNext={page * data.limit < data.total}
          />
        </div>
      )}
    </Card>
  );
}
