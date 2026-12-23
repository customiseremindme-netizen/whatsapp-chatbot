"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PlanRecord, SubscriptionSummary } from "@portalflow/shared";
import { Alert, Button, Card, Input } from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { count, day, rupees } from "../../lib/format";
import { Numbers } from "../numbers";
import { Status, useAction } from "../parts";
import { SubscriptionEditor } from "../subscription-editor";
export interface Business {
  id: string;
  name: string;
  suspendedAt: string | null;
  messageCredits: number;
  _count: { memberships: number; contacts: number; conversations: number };
  subscription: {
    planName: string;
    status: string;
    source: string;
    expiresAt: string;
  } | null;
  connections: { displayPhone: string; status: string }[];
}
export function AddClient() {
  const { busy, run, feedback } = useAction("admin");
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <div className="space-y-3">
        <Button onClick={() => setOpen(true)}>Add a client</Button>
        {feedback}
      </div>
    );
  return (
    <Card>
      <h2 className="text-lg font-semibold">Add a client</h2>
      <p className="mb-5 mt-1 text-sm text-slate-500">
        They get an email with a link to set their own password. The link works
        for 7 days. They start on the free plan.
      </p>
      <form
        className="grid gap-4 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(async () => {
            const email = String(form.get("ownerEmail"));
            await post("/admin/tenants", {
              workspaceName: String(form.get("workspaceName")),
              ownerName: String(form.get("ownerName")),
              ownerEmail: email,
            });
            setOpen(false);
            return `Client added. An email is on its way to ${email}.`;
          });
        }}
      >
        <label>
          Client’s business name
          <Input name="workspaceName" maxLength={100} required />
        </label>
        <label>
          Owner’s name
          <Input name="ownerName" maxLength={100} required />
        </label>
        <label>
          Owner’s email
          <Input name="ownerEmail" type="email" maxLength={254} required />
        </label>
        <div className="space-y-3 sm:col-span-3">
          {feedback}
          <div className="flex gap-2">
            <Button disabled={busy}>Add client</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
const panels = [
  ["plan", "Manage plan access"],
  ["number", "WhatsApp number"],
  ["payment", "Record a payment"],
  ["messages", "Extra messages"],
  ["status", "Suspend or reactivate"],
] as const;
export function ClientCard({ business }: { business: Business }) {
  const [panel, setPanel] = useState<(typeof panels)[number][0] | null>(null);
  const sub = business.subscription,
    current = sub && new Date(sub.expiresAt) > new Date();
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{business.name}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {count(business._count.memberships)}{" "}
            {business._count.memberships === 1 ? "member" : "members"} ·{" "}
            {count(business._count.contacts)}{" "}
            {business._count.contacts === 1 ? "contact" : "contacts"} ·{" "}
            {count(business._count.conversations)}{" "}
            {business._count.conversations === 1
              ? "conversation"
              : "conversations"}
          </p>
        </div>
        <Status
          tone={
            business.suspendedAt
              ? "bad"
              : sub && sub.status !== "ACTIVE"
                ? "warning"
                : "good"
          }
        >
          {business.suspendedAt
            ? "Suspended"
            : sub && sub.status !== "ACTIVE"
              ? sub.status === "PAUSED"
                ? "Paused"
                : "Stopped"
              : "Active"}
        </Status>
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-slate-500">Plan</dt>
          <dd>
            {current
              ? `${sub.planName}, until ${day(sub.expiresAt)}`
              : sub
                ? `Free (${sub.planName} ended ${day(sub.expiresAt)})`
                : "Free"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">WhatsApp number</dt>
          <dd>
            {business.connections.length
              ? business.connections
                  .map(
                    (c) =>
                      `${c.displayPhone}${c.status === "ACTIVE" ? "" : " (needs attention)"}`,
                  )
                  .join(", ")
              : "Not connected"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Extra messages</dt>
          <dd>{count(business.messageCredits)}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        {panels.map(([id, label]) => (
          <Button
            key={id}
            variant={panel === id ? "default" : "outline"}
            aria-expanded={panel === id}
            onClick={() => setPanel(panel === id ? null : id)}
          >
            {label}
          </Button>
        ))}
      </div>
      {panel && (
        <div className="mt-5">
          {panel === "plan" && <SubscriptionEditor tenantId={business.id} />}
          {panel === "number" && (
            <Numbers
              path={`/admin/tenants/${business.id}/connections`}
              queryKey={["admin", "connections", business.id]}
              allowPlatform
            />
          )}
          {panel === "payment" && <OfflinePayment business={business} />}
          {panel === "messages" && <ExtraMessages business={business} />}
          {panel === "status" && <Suspend business={business} />}
        </div>
      )}
    </Card>
  );
}
function OfflinePayment({ business }: { business: Business }) {
  const { busy, run, feedback } = useAction("admin");
  const [planId, setPlanId] = useState(""),
    [interval, setInterval] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const plans = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => api<PlanRecord[]>("/admin/plans"),
  });
  if (plans.error) return <Alert>{plans.error.message}</Alert>;
  if (!plans.data) return <p role="status">Loading plans…</p>;
  const plan = plans.data.find((p) => p.id === planId);
  const price = plan
    ? interval === "MONTHLY"
      ? plan.monthlyPaise
      : plan.yearlyPaise
    : 0;
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const target = e.currentTarget,
          form = new FormData(target);
        void run(async () => {
          const summary = await post<SubscriptionSummary>(
            `/admin/tenants/${business.id}/payments`,
            {
              planId,
              interval,
              basePaise: Math.round(Number(form.get("amount")) * 100),
              reference: String(form.get("reference")),
            },
          );
          return `Payment saved. ${summary.planName} is on until ${day(summary.expiresAt)}.`;
        }).then((ok) => ok && target.reset());
      }}
    >
      <p className="text-sm text-slate-500 sm:col-span-2">
        For money you received yourself by cash, UPI or bank transfer. It turns
        the plan on at once and creates a receipt. Paying again for the same
        plan adds the time to the end.
      </p>
      <label>
        Plan
        <select
          className="input"
          aria-label="Plan"
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
          required
        >
          <option value="">Choose a plan</option>
          {plans.data
            .filter((p) => !p.archived && !p.isDefault)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Paid for
        <select
          className="input"
          aria-label="Paid for"
          value={interval}
          onChange={(e) => setInterval(e.target.value as "MONTHLY" | "YEARLY")}
        >
          <option value="MONTHLY">1 month</option>
          <option value="YEARLY">1 year</option>
        </select>
      </label>
      <label>
        Amount before GST (₹)
        <Input
          key={`${planId}:${interval}`}
          name="amount"
          type="number"
          min={0}
          step="0.01"
          defaultValue={plan ? price / 100 : ""}
          required
        />
      </label>
      <label>
        Payment reference
        <Input
          name="reference"
          placeholder="UPI number, cheque number or cash"
          minLength={3}
          maxLength={200}
          required
        />
      </label>
      <div className="space-y-3 sm:col-span-2">
        {plan && (
          <p className="text-sm text-slate-500">
            {plan.name} normally costs {rupees(price)}. Your GST percentage is
            added on the receipt.
          </p>
        )}
        {feedback}
        <Button disabled={busy}>Save payment</Button>
      </div>
    </form>
  );
}
function ExtraMessages({ business }: { business: Business }) {
  const { busy, run, feedback } = useAction("admin");
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const target = e.currentTarget,
          form = new FormData(target);
        void run(async () => {
          const summary = await post<SubscriptionSummary>(
            `/admin/tenants/${business.id}/credits`,
            {
              messages: Number(form.get("messages")),
              reason: String(form.get("reason")),
            },
          );
          return `Saved. ${business.name} now has ${count(summary.messages.credits)} extra messages.`;
        }).then((ok) => ok && target.reset());
      }}
    >
      <p className="text-sm text-slate-500 sm:col-span-2">
        Give messages for free, or enter a minus number to take some back. They
        are used after the monthly messages finish, and do not expire.
      </p>
      <label>
        Number of messages
        <Input name="messages" type="number" step={1} required />
      </label>
      <label>
        Reason
        <Input name="reason" minLength={3} maxLength={500} required />
      </label>
      <div className="space-y-3 sm:col-span-2">
        {feedback}
        <Button disabled={busy}>Save extra messages</Button>
      </div>
    </form>
  );
}
function Suspend({ business }: { business: Business }) {
  const { busy, run, feedback } = useAction("admin");
  const suspended = !!business.suspendedAt;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const target = e.currentTarget,
          reason = String(new FormData(target).get("reason"));
        if (
          !suspended &&
          !window.confirm(
            `Suspend ${business.name}? Everyone in it is signed out and the chatbot stops. Automatic payment is not cancelled. Do that under Manage plan access.`,
          )
        )
          return;
        void run(async () => {
          await api(`/admin/tenants/${business.id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ suspended: !suspended, reason }),
          });
          return suspended
            ? "Business reactivated. Members can sign in again."
            : "Business suspended and everyone signed out.";
        }).then((ok) => ok && target.reset());
      }}
    >
      <label className="max-w-lg">
        Reason
        <Input
          name="reason"
          aria-label={`Reason for ${business.name}`}
          required
          minLength={3}
          maxLength={500}
        />
      </label>
      {feedback}
      <Button disabled={busy} variant={suspended ? "outline" : "destructive"}>
        {suspended ? "Reactivate" : "Suspend"}
      </Button>
    </form>
  );
}
