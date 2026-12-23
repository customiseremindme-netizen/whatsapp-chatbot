"use client";
import type {
  MessagePackRecord,
  MessagePackValues,
  PageResult,
  PaymentRecord,
  PlanRecord,
  PlanValues,
} from "@portalflow/shared";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Input } from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { day, rupees } from "../../lib/format";
import { paymentState, useAction } from "../parts";
export type AdminPayment = PaymentRecord & {
  providerPaymentId: string | null;
  tenant: { name: string };
};
const providers: Record<string, string> = {
  RAZORPAY: "Razorpay",
  OFFLINE: "Recorded by you",
  MOCK: "Test, no real money",
};
export function PaymentList({ data }: { data: PageResult<AdminPayment> }) {
  if (!data.items.length) return null;
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              {["Date", "Client", "For", "Amount", "How", "Status"].map((h) => (
                <th key={h} className="py-2 pr-4">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.items.map((p) => (
              <tr
                key={p.id}
                className="border-t border-slate-100 align-top dark:border-slate-800"
              >
                <td className="whitespace-nowrap py-3 pr-4">{day(p.paidAt)}</td>
                <td className="py-3 pr-4 font-medium">{p.tenant.name}</td>
                <td className="py-3 pr-4">{p.description}</td>
                <td className="whitespace-nowrap py-3 pr-4">
                  {rupees(p.totalPaise)}
                  {p.taxPaise > 0 && (
                    <span className="block text-xs text-slate-500">
                      GST {rupees(p.taxPaise)}
                    </span>
                  )}
                </td>
                <td className="py-3 pr-4">
                  {providers[p.provider] ?? p.provider}
                  <span className="block break-all text-xs text-slate-500">
                    {p.reference ?? p.providerPaymentId}
                  </span>
                </td>
                <td className="py-3">{paymentState(p.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
export function MessagePacks() {
  const { busy, run, feedback } = useAction("admin", "billing", "pricing");
  const packs = useQuery({
    queryKey: ["admin", "packs"],
    queryFn: () => api<MessagePackRecord[]>("/admin/packs"),
  });
  return (
    <>
      <p className="text-sm text-slate-500">
        Clients buy a pack when their monthly messages finish. Bought messages
        do not expire.
      </p>
      {feedback}
      {packs.error && <Alert>{packs.error.message}</Alert>}
      {packs.isPending && <p role="status">Loading message packs…</p>}
      {packs.data?.map((pack) => (
        <PackForm
          key={`${pack.id}:${pack.revision}`}
          pack={pack}
          busy={busy}
          save={(values) =>
            run(async () => {
              await api(`/admin/packs/${pack.id}`, {
                method: "PATCH",
                body: JSON.stringify({ ...values, revision: pack.revision }),
              });
              return "Message pack saved.";
            })
          }
        />
      ))}
      <PackForm
        key={`new:${packs.data?.length ?? 0}`}
        busy={busy}
        save={(values) =>
          run(async () => {
            await post("/admin/packs", values);
            return "Message pack created.";
          })
        }
      />
    </>
  );
}
function PackForm({
  pack,
  busy,
  save,
}: {
  pack?: MessagePackRecord;
  busy: boolean;
  save: (values: MessagePackValues) => Promise<unknown>;
}) {
  return (
    <Card>
      <h2 className="mb-4 font-semibold">
        {pack ? pack.name : "Add a message pack"}
      </h2>
      <form
        className="grid items-end gap-4 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void save({
            name: String(form.get("name")),
            messages: Number(form.get("messages")),
            pricePaise: Math.round(Number(form.get("price")) * 100),
            archived: form.get("archived") === "on",
          });
        }}
      >
        <label>
          Pack name
          <Input
            name="name"
            defaultValue={pack?.name}
            maxLength={60}
            required
          />
        </label>
        <label>
          Messages
          <Input
            name="messages"
            type="number"
            min={1}
            step={1}
            defaultValue={pack?.messages}
            required
          />
        </label>
        <label>
          Price before GST (₹)
          <Input
            name="price"
            type="number"
            min={1}
            step="0.01"
            defaultValue={pack ? pack.pricePaise / 100 : undefined}
            required
          />
        </label>
        <div className="space-y-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="archived"
              defaultChecked={pack?.archived}
            />
            Hidden
          </label>
          <Button disabled={busy}>{pack ? "Save pack" : "Create pack"}</Button>
        </div>
      </form>
    </Card>
  );
}
const emptyPlan: PlanValues = {
  name: "New plan",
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
export function PlanForm({
  plan,
  busy,
  save,
}: {
  plan?: PlanRecord;
  busy: boolean;
  save: (values: PlanValues) => Promise<unknown>;
}) {
  const initial = plan ?? emptyPlan;
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">
        {plan ? plan.name : "Add a plan"}
      </h2>
      <form
        className="grid gap-4 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget),
            number = (name: string) => Number(form.get(name));
          void save({
            name: String(form.get("name")),
            description: String(form.get("description")),
            monthlyPaise: Math.round(number("monthly") * 100),
            yearlyPaise: Math.round(number("yearly") * 100),
            maxNumbers: number("maxNumbers"),
            maxMembers: number("maxMembers"),
            maxContacts: number("maxContacts"),
            maxBots: number("maxBots"),
            monthlyMessages: number("monthlyMessages"),
            isDefault: form.get("isDefault") === "on",
            archived: form.get("archived") === "on",
          });
        }}
      >
        <label>
          Plan name
          <Input
            name="name"
            defaultValue={initial.name}
            required
            maxLength={60}
          />
        </label>
        <label className="sm:col-span-2">
          Short description
          <Input
            name="description"
            defaultValue={initial.description}
            maxLength={200}
          />
        </label>
        <label>
          Monthly price (INR)
          <Input
            name="monthly"
            type="number"
            min={0}
            step="0.01"
            defaultValue={initial.monthlyPaise / 100}
            required
          />
        </label>
        <label>
          Yearly price (INR)
          <Input
            name="yearly"
            type="number"
            min={0}
            step="0.01"
            defaultValue={initial.yearlyPaise / 100}
            required
          />
        </label>
        {(
          [
            ["monthlyMessages", "Messages every month", 0],
            ["maxNumbers", "WhatsApp numbers", 1],
            ["maxMembers", "Team members", 1],
            ["maxContacts", "Contacts", 1],
            ["maxBots", "Chatbots", 1],
          ] as const
        ).map(([key, label, min]) => (
          <label key={key}>
            {label}
            <Input
              name={key}
              type="number"
              min={min}
              step={1}
              defaultValue={initial[key]}
              required
            />
          </label>
        ))}
        <label className="flex items-center gap-2 self-end pb-2">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={initial.isDefault}
          />
          Free plan for every new client
        </label>
        <label className="flex items-center gap-2 self-end pb-2">
          <input
            type="checkbox"
            name="archived"
            defaultChecked={initial.archived}
          />
          Archived
        </label>
        <div className="sm:col-span-3">
          <Button disabled={busy}>{plan ? "Save plan" : "Create plan"}</Button>
        </div>
      </form>
    </Card>
  );
}
