"use client";
import { useQuery } from "@tanstack/react-query";
import type { PlanRecord, SubscriptionSummary } from "@portalflow/shared";
import {
  Alert,
  Button,
  Field,
  Input,
  Loading,
  Notice,
  Select,
  useConfirm,
} from "@portalflow/ui";
import { api, post } from "../lib/api";
import { day } from "../lib/format";
import { UsageBar, useAction } from "./parts";
/** The date in the form of a date box, in the time zone of this computer. */
const dateBox = (value: Date) => value.toLocaleDateString("en-CA");
export function SubscriptionEditor({ tenantId }: { tenantId: string }) {
  const confirm = useConfirm(),
    { busy, run, problem } = useAction("admin", "subscription", "billing");
  const query = useQuery({
    queryKey: ["admin", "subscription", tenantId],
    queryFn: () =>
      api<SubscriptionSummary>(`/admin/tenants/${tenantId}/subscription`),
  });
  const plans = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => api<PlanRecord[]>("/admin/plans"),
  });
  const now = query.data;
  if (!now || !plans.data)
    return query.error || plans.error ? (
      <Alert>{(query.error ?? plans.error)?.message}</Alert>
    ) : (
      <Loading label="Loading the plan" />
    );
  const automatic =
    ["RAZORPAY", "MOCK"].includes(now.source) && !now.cancelAtPeriodEnd;
  return (
    <div className="space-y-6">
      <div className="grid gap-x-8 gap-y-5 rounded-xl bg-page p-5 sm:grid-cols-2">
        <p className="text-sm sm:col-span-2">
          Now on <b>{now.planName}</b>
          {now.expiresAt && `, until ${day(now.expiresAt)}`}.
        </p>
        <UsageBar
          label="Messages this month"
          used={now.messages.fromPlan}
          limit={now.limits.messages}
          critical
        />
        <UsageBar
          label="Contacts"
          used={now.usage.contacts}
          limit={now.limits.contacts}
        />
        <UsageBar
          label="Chatbots"
          used={now.usage.bots}
          limit={now.limits.bots}
        />
        <UsageBar
          label="Team members"
          used={now.usage.members}
          limit={now.limits.members}
        />
      </div>
      {automatic && (
        <Notice>
          This client pays automatically. Choosing a different plan here stops
          that payment.{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-link underline underline-offset-2"
            disabled={busy}
            onClick={async () => {
              if (
                await confirm({
                  title: "Stop this client’s automatic payment?",
                  text: "The plan stays on until the paid period ends. Then the client moves to the free plan.",
                  action: "Stop the payment",
                  danger: true,
                })
              )
                await run(async () => {
                  const saved = await post<SubscriptionSummary>(
                    `/admin/tenants/${tenantId}/cancel-renewal`,
                  );
                  return `Automatic payment cancelled. The plan is on until ${day(saved.expiresAt)}.`;
                });
            }}
          >
            Cancel automatic payment
          </button>
        </Notice>
      )}
      <form
        key={now.revision}
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          void run(async () => {
            const saved = await api<SubscriptionSummary>(
              `/admin/tenants/${tenantId}/subscription`,
              {
                method: "PATCH",
                body: JSON.stringify({
                  planId: String(values.get("planId")),
                  status: String(values.get("status")),
                  // The whole last day is included.
                  expiresAt: new Date(
                    `${String(values.get("until"))}T23:59:00`,
                  ).toISOString(),
                  revision: now.revision,
                  reason: String(values.get("reason")),
                }),
              },
            );
            return `Saved. ${saved.planName} is on until ${day(saved.expiresAt)}, without a payment.`;
          });
        }}
      >
        <div className="sm:col-span-2">
          <h3 className="font-bold">Give a plan without payment</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            For a trial or a favour. If the client paid you, use Record a
            payment instead. A plan that is smaller than what the client already
            uses is refused.
          </p>
        </div>
        <Field label="Access plan">
          <Select name="planId" required defaultValue={now.planId ?? ""}>
            <option value="">Choose a plan</option>
            {plans.data
              .filter((plan) => !plan.archived || plan.id === now.planId)
              .map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                  {plan.archived ? " (not sold any more)" : ""}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Until the end of">
          <Input
            name="until"
            type="date"
            required
            min={dateBox(new Date())}
            defaultValue={dateBox(
              now.source !== "TRIAL" &&
                now.expiresAt &&
                new Date(now.expiresAt) > new Date()
                ? new Date(now.expiresAt)
                : new Date(Date.now() + 30 * 86400000),
            )}
          />
        </Field>
        <Field label="The chatbot">
          <Select
            name="status"
            defaultValue={
              ["ACTIVE", "PAUSED", "CANCELLED"].includes(now.status)
                ? now.status
                : "ACTIVE"
            }
          >
            <option value="ACTIVE">Works</option>
            <option value="PAUSED">Is paused for now</option>
            <option value="CANCELLED">Is stopped</option>
          </Select>
        </Field>
        <Field label="Reason" hint="Kept in the history.">
          <Input name="reason" minLength={3} maxLength={500} required />
        </Field>
        <div className="space-y-4 sm:col-span-2">
          {problem}
          <Button loading={busy}>Save plan access</Button>
        </div>
      </form>
    </div>
  );
}
