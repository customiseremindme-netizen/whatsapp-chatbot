"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { IndianRupee, Plus } from "lucide-react";
import type {
  MessagePackRecord,
  PaymentRecord,
  PlanRecord,
  PlanValues,
} from "@portalflow/shared";
import {
  Alert,
  Button,
  Card,
  Cell,
  Check,
  Dialog,
  Empty,
  Field,
  Input,
  Loading,
  Row,
  Status,
  Table,
} from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { count, day, rupees } from "../../lib/format";
import { Listing, useList } from "../listing";
import { paymentState, useAction } from "../parts";
type AdminPayment = PaymentRecord & {
  providerPaymentId: string | null;
  tenant: { name: string };
};
const providers: Record<string, string> = {
  RAZORPAY: "Razorpay",
  OFFLINE: "Recorded by you",
  MOCK: "Test, no real money",
};
export function Payments() {
  const list = useList<AdminPayment>(["admin", "payments"], "/admin/payments");
  return (
    <Listing
      list={list}
      label="Search payments"
      placeholder="Search by client or reference"
      nouns={["payment", "payments"]}
      empty={
        <Empty
          icon={<IndianRupee size={26} />}
          title={list.search ? "No payment found" : "No payments yet"}
        >
          {list.search
            ? "Try the name of the client, or the payment reference."
            : "Payments through Razorpay appear here by themselves, and so do the ones you record for a client."}
        </Empty>
      }
    >
      {!!list.items.length && (
        <Table
          label="Payments"
          head={["Date", "Client", "For", "Amount", "How", "Status"]}
        >
          {list.items.map((payment) => (
            <Row key={payment.id}>
              <Cell label="Date" className="whitespace-nowrap">
                {day(payment.paidAt)}
              </Cell>
              <Cell className="font-semibold">{payment.tenant.name}</Cell>
              <Cell label="For">{payment.description}</Cell>
              <Cell label="Amount" className="whitespace-nowrap">
                <span className="font-semibold">
                  {rupees(payment.totalPaise)}
                </span>
                {payment.taxPaise > 0 && (
                  <span className="block text-xs text-muted">
                    GST {rupees(payment.taxPaise)}
                  </span>
                )}
              </Cell>
              <Cell label="How">
                {providers[payment.provider] ?? payment.provider}
                <span className="block text-xs text-muted wrap-anywhere">
                  {payment.reference ?? payment.providerPaymentId}
                </span>
              </Cell>
              <Cell>{paymentState(payment.status)}</Cell>
            </Row>
          ))}
        </Table>
      )}
    </Listing>
  );
}
const emptyPlan: PlanValues = {
  name: "",
  description: "",
  monthlyPaise: 99900,
  yearlyPaise: 999000,
  maxNumbers: 1,
  maxMembers: 1,
  maxContacts: 1000,
  maxBots: 5,
  monthlyMessages: 2000,
  isDefault: false,
  archived: false,
};
const limits = [
  ["monthlyMessages", "Messages every month", 0],
  ["maxContacts", "Contacts", 1],
  ["maxBots", "Chatbots", 1],
  ["maxMembers", "Team members", 1],
  ["maxNumbers", "WhatsApp numbers", 1],
] as const;
export function Plans() {
  const plans = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => api<PlanRecord[]>("/admin/plans"),
  });
  const [open, setOpen] = useState<PlanRecord | "new" | null>(null);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          These plans are on your price page. A new price or limit counts for
          new purchases. Clients who already pay keep what they bought.
        </p>
        <Button onClick={() => setOpen("new")}>
          <Plus aria-hidden size={18} />
          Add a plan
        </Button>
      </div>
      {plans.error && <Alert>{plans.error.message}</Alert>}
      {plans.isPending && <Loading label="Loading plans" />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.data
          // What is on sale comes first.
          ?.toSorted((a, b) => Number(a.archived) - Number(b.archived))
          .map((plan) => (
            <Card key={plan.id} className="flex flex-col">
              <div className="flex min-h-7 flex-wrap items-start justify-between gap-2">
                <h2 className="text-lg font-extrabold wrap-anywhere">
                  {plan.name}
                </h2>
                {plan.archived ? (
                  <Status tone="plain">Not sold</Status>
                ) : plan.isDefault ? (
                  <Status tone="good">New clients</Status>
                ) : (
                  !plan.monthlyPaise && <Status tone="warning">Hidden</Status>
                )}
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold">
                {rupees(plan.monthlyPaise)}
              </p>
              <p className="text-xs text-muted">
                a month, or {rupees(plan.yearlyPaise)} a year
              </p>
              <dl className="my-5 flex-1 space-y-1.5 text-sm">
                {limits.map(([name, label]) => (
                  <div key={name} className="flex justify-between gap-3">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-semibold tabular-nums">
                      {count(plan[name])}
                    </dd>
                  </div>
                ))}
              </dl>
              <Button
                variant="outline"
                aria-label={`Change ${plan.name}`}
                onClick={() => setOpen(plan)}
              >
                Change
              </Button>
            </Card>
          ))}
      </div>
      {open && (
        <PlanForm
          plan={open === "new" ? undefined : open}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
function PlanForm({
  plan,
  onClose,
}: {
  plan?: PlanRecord;
  onClose: () => void;
}) {
  const { busy, run, problem } = useAction("admin", "billing", "pricing"),
    initial = plan ?? emptyPlan;
  const price = (name: string, label: string, paise: number) => (
    <Field label={label}>
      <Input
        name={name}
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        defaultValue={paise / 100}
        required
      />
    </Field>
  );
  return (
    <Dialog
      wide
      title={plan ? `Change ${plan.name}` : "Add a plan"}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget),
            number = (name: string) => Number(form.get(name));
          const values: PlanValues = {
            name: String(form.get("name")).trim(),
            description: String(form.get("description")).trim(),
            monthlyPaise: Math.round(number("monthly") * 100),
            yearlyPaise: Math.round(number("yearly") * 100),
            maxNumbers: number("maxNumbers"),
            maxMembers: number("maxMembers"),
            maxContacts: number("maxContacts"),
            maxBots: number("maxBots"),
            monthlyMessages: number("monthlyMessages"),
            isDefault: form.get("isDefault") === "on",
            archived: form.get("archived") === "on",
          };
          if (
            await run(async () => {
              if (plan)
                await api(`/admin/plans/${plan.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ ...values, revision: plan.revision }),
                });
              else await post("/admin/plans", values);
              return plan ? "Plan saved." : "Plan created.";
            })
          )
            onClose();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plan name" className="sm:col-span-2">
            <Input
              name="name"
              defaultValue={initial.name}
              required
              maxLength={60}
              autoFocus={!plan}
            />
          </Field>
          <Field
            label="Who is it for?"
            hint="One line on the price page."
            className="sm:col-span-2"
          >
            <Input
              name="description"
              defaultValue={initial.description}
              maxLength={200}
            />
          </Field>
          {price(
            "monthly",
            "Price for a month, before GST (₹)",
            initial.monthlyPaise,
          )}
          {price(
            "yearly",
            "Price for a year, before GST (₹)",
            initial.yearlyPaise,
          )}
        </div>
        <fieldset className="mt-6">
          <legend className="font-bold">What the client gets</legend>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {limits.map(([name, label, min]) => (
              <Field key={name} label={label}>
                <Input
                  name={name}
                  type="number"
                  inputMode="numeric"
                  min={min}
                  step={1}
                  defaultValue={initial[name]}
                  required
                />
              </Field>
            ))}
          </div>
        </fieldset>
        <div className="mt-6 space-y-4 rounded-xl bg-page p-4 sm:p-5">
          <Check
            name="isDefault"
            defaultChecked={initial.isDefault}
            label="Every new client starts on this plan"
            hint="Make this your free plan. Only one plan can have it."
          />
          <Check
            name="archived"
            defaultChecked={initial.archived}
            label="Stop selling this plan"
            hint="It leaves the price page. Clients who have it keep it."
          />
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted">
          A plan that costs ₹0 is hidden from clients, unless every new client
          starts on it.
        </p>
        {problem && <div className="mt-5">{problem}</div>}
        <div className="mt-6 flex gap-3">
          <Button loading={busy}>{plan ? "Save plan" : "Create plan"}</Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
export function MessagePacks() {
  const packs = useQuery({
    queryKey: ["admin", "packs"],
    queryFn: () => api<MessagePackRecord[]>("/admin/packs"),
  });
  const [open, setOpen] = useState<MessagePackRecord | "new" | null>(null);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Clients buy a pack when their monthly messages finish. Bought messages
          do not expire.
        </p>
        <Button onClick={() => setOpen("new")}>
          <Plus aria-hidden size={18} />
          Add a pack
        </Button>
      </div>
      <Card>
        {packs.error && <Alert>{packs.error.message}</Alert>}
        {packs.isPending && <Loading label="Loading message packs" rows={2} />}
        {packs.data?.length === 0 && (
          <p className="text-sm text-muted">No packs yet.</p>
        )}
        {!!packs.data?.length && (
          <Table
            label="Message packs"
            head={["Pack", "Messages", "Price before GST", "Status", ""]}
          >
            {packs.data.map((pack) => (
              <Row key={pack.id}>
                <Cell className="font-semibold">{pack.name}</Cell>
                <Cell label="Messages">{count(pack.messages)}</Cell>
                <Cell label="Price before GST">{rupees(pack.pricePaise)}</Cell>
                <Cell>
                  {pack.archived ? (
                    <Status tone="plain">Not sold</Status>
                  ) : (
                    <Status tone="good">On sale</Status>
                  )}
                </Cell>
                <Cell className="md:text-right">
                  <Button
                    variant="outline"
                    size="small"
                    aria-label={`Change ${pack.name}`}
                    onClick={() => setOpen(pack)}
                  >
                    Change
                  </Button>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {open && (
        <PackForm
          pack={open === "new" ? undefined : open}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
function PackForm({
  pack,
  onClose,
}: {
  pack?: MessagePackRecord;
  onClose: () => void;
}) {
  const { busy, run, problem } = useAction("admin", "billing", "pricing");
  return (
    <Dialog
      title={pack ? `Change ${pack.name}` : "Add a message pack"}
      onClose={onClose}
    >
      <form
        className="space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const values = {
            name: String(form.get("name")).trim(),
            messages: Number(form.get("messages")),
            pricePaise: Math.round(Number(form.get("price")) * 100),
            archived: form.get("archived") === "on",
          };
          if (
            await run(async () => {
              if (pack)
                await api(`/admin/packs/${pack.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ ...values, revision: pack.revision }),
                });
              else await post("/admin/packs", values);
              return pack ? "Message pack saved." : "Message pack created.";
            })
          )
            onClose();
        }}
      >
        <Field label="Pack name">
          <Input
            name="name"
            defaultValue={pack?.name}
            placeholder="1,000 extra messages"
            maxLength={60}
            required
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Messages">
            <Input
              name="messages"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              defaultValue={pack?.messages}
              required
            />
          </Field>
          <Field label="Price before GST (₹)">
            <Input
              name="price"
              type="number"
              inputMode="decimal"
              min={1}
              step="0.01"
              defaultValue={pack ? pack.pricePaise / 100 : undefined}
              required
            />
          </Field>
        </div>
        <Check
          name="archived"
          defaultChecked={pack?.archived}
          label="Stop selling this pack"
        />
        {problem}
        <Button className="w-full" loading={busy}>
          {pack ? "Save pack" : "Create pack"}
        </Button>
      </form>
    </Dialog>
  );
}
