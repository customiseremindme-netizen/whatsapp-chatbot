"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Plus } from "lucide-react";
import type { PlanRecord, SubscriptionSummary } from "@portalflow/shared";
import {
  Alert,
  Button,
  Cell,
  Dialog,
  Empty,
  Field,
  Input,
  Loading,
  Notice,
  Row,
  Select,
  Status,
  Table,
} from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { count, day, rupees } from "../../lib/format";
import { Avatar } from "../avatar";
import { Chips } from "../filters";
import { Listing, useList } from "../listing";
import { Numbers } from "../numbers";
import { useAction } from "../parts";
import { SubscriptionEditor } from "../subscription-editor";
interface Business {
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
function planOf({ subscription: sub }: Business) {
  if (!sub) return "Free";
  return new Date(sub.expiresAt) > new Date()
    ? `${sub.planName}, until ${day(sub.expiresAt)}`
    : `Free (${sub.planName} ended ${day(sub.expiresAt)})`;
}
function State({ business }: { business: Business }) {
  const { suspendedAt, subscription: sub } = business;
  if (suspendedAt) return <Status tone="bad">Suspended</Status>;
  if (sub && sub.status !== "ACTIVE")
    return (
      <Status tone="warning">
        {sub.status === "PAUSED" ? "Paused" : "Stopped"}
      </Status>
    );
  return <Status tone="good">Active</Status>;
}
export function Clients() {
  const list = useList<Business>(["admin", "businesses"], "/admin/tenants");
  const [adding, setAdding] = useState(false),
    [open, setOpen] = useState<Business | null>(null);
  // The window shows what was just saved, not what it was opened with.
  const current =
    open && (list.items.find((business) => business.id === open.id) ?? open);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Every business that signed up, and every client you added yourself.
        </p>
        <Button onClick={() => setAdding(true)}>
          <Plus aria-hidden size={18} />
          Add a client
        </Button>
      </div>
      <Listing
        list={list}
        label="Search clients"
        placeholder="Search by business name"
        nouns={["client", "clients"]}
        empty={
          <Empty icon={<Building2 size={26} />} title="No client found">
            Try a part of the name.
          </Empty>
        }
      >
        {!!list.items.length && (
          <Table
            label="Clients"
            head={["Client", "Plan", "WhatsApp number", "Status", ""]}
          >
            {list.items.map((business) => (
              <Row key={business.id}>
                <Cell>
                  <div className="flex items-center gap-3">
                    <Avatar name={business.name} />
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">
                        {business.name}
                      </p>
                      <p className="text-xs text-muted">
                        {count(business._count.contacts)}{" "}
                        {business._count.contacts === 1
                          ? "contact"
                          : "contacts"}
                      </p>
                    </div>
                  </div>
                </Cell>
                <Cell label="Plan">{planOf(business)}</Cell>
                <Cell label="WhatsApp number">
                  {business.connections.length ? (
                    business.connections.map((number) => (
                      <p key={number.displayPhone}>
                        {number.displayPhone}
                        {number.status !== "ACTIVE" && (
                          <span className="block text-xs text-warn">
                            Needs attention
                          </span>
                        )}
                      </p>
                    ))
                  ) : (
                    <span className="text-muted">Not connected</span>
                  )}
                </Cell>
                <Cell>
                  <State business={business} />
                </Cell>
                <Cell className="md:text-right">
                  <Button
                    variant="outline"
                    size="small"
                    aria-label={`Manage ${business.name}`}
                    onClick={() => setOpen(business)}
                  >
                    Manage
                  </Button>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Listing>
      {adding && <AddClient onClose={() => setAdding(false)} />}
      {current && (
        <ClientWindow business={current} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
function AddClient({ onClose }: { onClose: () => void }) {
  const { busy, run, problem } = useAction("admin");
  return (
    <Dialog title="Add a client" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget),
            email = String(form.get("ownerEmail"));
          if (
            await run(async () => {
              await post("/admin/tenants", {
                workspaceName: String(form.get("workspaceName")),
                ownerName: String(form.get("ownerName")),
                ownerEmail: email,
              });
              return `Client added. An email is on its way to ${email}.`;
            })
          )
            onClose();
        }}
      >
        <p className="text-sm leading-relaxed text-muted">
          They get an email with a link to choose their own password. The link
          works for 7 days. They start on the free plan.
        </p>
        <Field label="Client’s business name">
          <Input name="workspaceName" maxLength={100} required autoFocus />
        </Field>
        <Field label="Owner’s name">
          <Input name="ownerName" maxLength={100} required />
        </Field>
        <Field label="Owner’s email">
          <Input name="ownerEmail" type="email" maxLength={254} required />
        </Field>
        {problem}
        <Button className="w-full" loading={busy}>
          Add client
        </Button>
      </form>
    </Dialog>
  );
}
const panels = [
  ["plan", "Plan and usage"],
  ["payment", "Record a payment"],
  ["messages", "Extra messages"],
  ["number", "WhatsApp number"],
  ["status", "Suspend"],
] as const;
type Panel = (typeof panels)[number][0];
/** Everything the super admin can do for one client, in one window. */
function ClientWindow({
  business,
  onClose,
}: {
  business: Business;
  onClose: () => void;
}) {
  const [panel, setPanel] = useState<Panel>("plan"),
    { _count: size } = business;
  return (
    <Dialog
      title={business.name}
      onClose={onClose}
      // Keeps the buttons in one place while the content below them changes.
      className="max-w-3xl max-sm:min-h-[calc(100dvh-2rem)] sm:mt-[6dvh] sm:max-h-[calc(94dvh-1rem)]"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
        <State business={business} />
        <span>
          {count(size.memberships)}{" "}
          {size.memberships === 1 ? "person" : "people"}, {count(size.contacts)}{" "}
          {size.contacts === 1 ? "contact" : "contacts"},{" "}
          {count(size.conversations)}{" "}
          {size.conversations === 1 ? "chat" : "chats"},{" "}
          {count(business.messageCredits)} extra messages
        </span>
      </div>
      <Chips
        label="What to change"
        className="-mx-5 my-5 px-5 sm:-mx-6 sm:px-6"
        options={panels.map(([id, title]) =>
          id === "status" && business.suspendedAt
            ? ([id, "Reactivate"] as const)
            : ([id, title] as const),
        )}
        value={panel}
        onChange={setPanel}
      />
      {panel === "plan" && <SubscriptionEditor tenantId={business.id} />}
      {panel === "payment" && <OfflinePayment business={business} />}
      {panel === "messages" && <ExtraMessages business={business} />}
      {panel === "number" && (
        <Numbers
          path={`/admin/tenants/${business.id}/connections`}
          queryKey={["admin", "connections", business.id]}
          allowPlatform
        />
      )}
      {panel === "status" && <Suspend business={business} />}
    </Dialog>
  );
}
function OfflinePayment({ business }: { business: Business }) {
  const { busy, run, problem } = useAction("admin");
  const [planId, setPlanId] = useState(""),
    [interval, setInterval] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const plans = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => api<PlanRecord[]>("/admin/plans"),
  });
  if (!plans.data)
    return plans.error ? (
      <Alert>{plans.error.message}</Alert>
    ) : (
      <Loading label="Loading plans" />
    );
  const plan = plans.data.find((offer) => offer.id === planId);
  const price = plan
    ? interval === "MONTHLY"
      ? plan.monthlyPaise
      : plan.yearlyPaise
    : 0;
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const target = event.currentTarget,
          form = new FormData(target);
        if (
          await run(async () => {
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
          })
        )
          target.reset();
      }}
    >
      <p className="text-sm leading-relaxed text-muted sm:col-span-2">
        For money you received yourself by cash, UPI or bank transfer. It turns
        the plan on at once and creates a receipt. Paying again for the same
        plan adds the time to the end.
      </p>
      <Field label="Plan">
        <Select
          value={planId}
          onChange={(event) => setPlanId(event.target.value)}
          required
        >
          <option value="">Choose a plan</option>
          {plans.data
            .filter((offer) => !offer.archived && !offer.isDefault)
            .map((offer) => (
              <option key={offer.id} value={offer.id}>
                {offer.name}
              </option>
            ))}
        </Select>
      </Field>
      <Field label="Paid for">
        <Select
          value={interval}
          onChange={(event) =>
            setInterval(event.target.value as "MONTHLY" | "YEARLY")
          }
        >
          <option value="MONTHLY">1 month</option>
          <option value="YEARLY">1 year</option>
        </Select>
      </Field>
      <Field
        label="Amount before GST (₹)"
        hint={
          plan &&
          `${plan.name} normally costs ${rupees(price)}. Your GST is added on the receipt.`
        }
      >
        <Input
          key={`${planId}:${interval}`}
          name="amount"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          defaultValue={plan ? price / 100 : ""}
          required
        />
      </Field>
      <Field label="Payment reference">
        <Input
          name="reference"
          placeholder="UPI number, cheque number or cash"
          minLength={3}
          maxLength={200}
          required
        />
      </Field>
      <div className="space-y-4 sm:col-span-2">
        {problem}
        <Button loading={busy}>Save payment</Button>
      </div>
    </form>
  );
}
function ExtraMessages({ business }: { business: Business }) {
  const { busy, run, problem } = useAction("admin");
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const target = event.currentTarget,
          form = new FormData(target);
        if (
          await run(async () => {
            const summary = await post<SubscriptionSummary>(
              `/admin/tenants/${business.id}/credits`,
              {
                messages: Number(form.get("messages")),
                reason: String(form.get("reason")),
              },
            );
            return `Saved. ${business.name} now has ${count(summary.messages.credits)} extra messages.`;
          })
        )
          target.reset();
      }}
    >
      <p className="text-sm leading-relaxed text-muted sm:col-span-2">
        Give messages for free, or enter a minus number to take some back. They
        are used after the monthly messages finish, and do not expire.
      </p>
      <Field label="Number of messages">
        <Input name="messages" type="number" step={1} required />
      </Field>
      <Field label="Reason" hint="Kept in the history.">
        <Input name="reason" minLength={3} maxLength={500} required />
      </Field>
      <div className="space-y-4 sm:col-span-2">
        {problem}
        <Button loading={busy}>Save extra messages</Button>
      </div>
    </form>
  );
}
function Suspend({ business }: { business: Business }) {
  const { busy, run, problem } = useAction("admin"),
    suspended = !!business.suspendedAt;
  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const target = event.currentTarget,
          reason = String(new FormData(target).get("reason"));
        if (
          await run(async () => {
            await api(`/admin/tenants/${business.id}/status`, {
              method: "PATCH",
              body: JSON.stringify({ suspended: !suspended, reason }),
            });
            return suspended
              ? `${business.name} works again. Its people can sign in.`
              : `${business.name} is suspended and everyone is signed out.`;
          })
        )
          target.reset();
      }}
    >
      {suspended ? (
        <p className="text-sm leading-relaxed text-muted">
          The people of this business can sign in again, and the chatbot answers
          again.
        </p>
      ) : (
        <Notice tone="warning">
          Everyone in {business.name} is signed out and the chatbot stops. An
          automatic payment goes on. Stop it under Plan and usage.
        </Notice>
      )}
      <Field label="Reason" hint="Kept in the history." className="max-w-lg">
        <Input name="reason" required minLength={3} maxLength={500} />
      </Field>
      {problem}
      <Button loading={busy} variant={suspended ? "default" : "destructive"}>
        {suspended ? "Reactivate" : "Suspend"} {business.name}
      </Button>
    </form>
  );
}
