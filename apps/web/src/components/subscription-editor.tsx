"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PlanRecord, SubscriptionSummary } from "@portalflow/shared";
import { Button, Input, Alert } from "@portalflow/ui";
import { api, post } from "../lib/api";
import { count, day, message } from "../lib/format";
import { Notice } from "./parts";
export function SubscriptionEditor({ tenantId }: { tenantId: string }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["admin", "subscription", tenantId],
    queryFn: () =>
      api<SubscriptionSummary>(`/admin/tenants/${tenantId}/subscription`),
  });
  const plans = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => api<PlanRecord[]>("/admin/plans"),
  });
  const automatic =
    !!query.data &&
    ["RAZORPAY", "MOCK"].includes(query.data.source) &&
    !query.data.cancelAtPeriodEnd;
  return (
    <div className="space-y-3">
      {(query.isPending || plans.isPending) && (
        <p role="status">Loading plan access…</p>
      )}
      {(query.error || plans.error || error) && (
        <Alert>{query.error?.message ?? plans.error?.message ?? error}</Alert>
      )}
      {notice && <p role="status">{notice}</p>}
      {automatic && (
        <Notice>
          This client pays automatically. Choosing a different plan here stops
          that payment.{" "}
          <button
            type="button"
            className="font-semibold text-blue-600"
            disabled={busy}
            onClick={async () => {
              if (
                !window.confirm(
                  `Cancel this client’s automatic payment? The plan stays on until the paid period ends.`,
                )
              )
                return;
              setBusy(true);
              setError("");
              setNotice("");
              try {
                const saved = await post<SubscriptionSummary>(
                  `/admin/tenants/${tenantId}/cancel-renewal`,
                );
                await client.invalidateQueries({ queryKey: ["admin"] });
                setNotice(
                  `Automatic payment cancelled. The plan is on until ${day(saved.expiresAt)}.`,
                );
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Cancel automatic payment
          </button>
        </Notice>
      )}
      {query.data && plans.data && (
        <form
          key={query.data.revision}
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            setBusy(true);
            setError("");
            setNotice("");
            try {
              await api(`/admin/tenants/${tenantId}/subscription`, {
                method: "PATCH",
                body: JSON.stringify({
                  planId: String(values.get("planId")),
                  status: String(values.get("status")),
                  expiresAt: new Date(
                    `${values.get("expiresAt")}:00Z`,
                  ).toISOString(),
                  revision: query.data!.revision,
                  reason: String(values.get("reason")),
                }),
              });
              await client.invalidateQueries({ queryKey: ["admin"] });
              await client.invalidateQueries({
                queryKey: ["subscription"],
              });
              setNotice("Manual access grant saved. No payment collected.");
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="sm:col-span-2 text-sm">
            Now on {query.data.planName}. Using{" "}
            {count(query.data.messages.sent)} messages this month,{" "}
            {count(query.data.usage.contacts)} contacts, {query.data.usage.bots}{" "}
            chatbots and {query.data.usage.members} team members.
          </p>
          <label>
            Access plan
            <select
              className="input"
              name="planId"
              aria-label="Access plan"
              required
              defaultValue={query.data.planId ?? ""}
            >
              <option value="">Choose a plan</option>
              {plans.data
                .filter((p) => !p.archived || p.id === query.data?.planId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.archived ? " (archived)" : ""}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Access status
            <select
              className="input"
              name="status"
              aria-label="Access status"
              defaultValue={
                ["ACTIVE", "PAUSED", "CANCELLED"].includes(query.data.status)
                  ? query.data.status
                  : "ACTIVE"
              }
            >
              <option value="ACTIVE">On</option>
              <option value="PAUSED">Paused (chatbot off)</option>
              <option value="CANCELLED">Stopped</option>
            </select>
          </label>
          <label>
            Access until (UTC)
            <Input
              name="expiresAt"
              type="datetime-local"
              required
              defaultValue={(query.data.source !== "TRIAL" &&
              query.data.expiresAt
                ? query.data.expiresAt
                : new Date(Date.now() + 30 * 86400000).toISOString()
              ).slice(0, 16)}
            />
          </label>
          <label>
            Assignment reason
            <Input name="reason" minLength={3} maxLength={500} required />
          </label>
          <p className="text-sm text-slate-500 sm:col-span-2">
            This gives access without taking money. To save money you received,
            use Record a payment. A plan that is smaller than the client’s
            current usage is refused.
          </p>
          <Button disabled={busy}>Save access grant</Button>
        </form>
      )}
    </div>
  );
}
