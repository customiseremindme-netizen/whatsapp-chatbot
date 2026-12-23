"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import type { BillingInterval, PlanOffer } from "@portalflow/shared";
import { Button, Card } from "@portalflow/ui";
import { count, rupees } from "../lib/format";
import { Status } from "./parts";
const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;
export function PlanCards({
  plans,
  taxPercent,
  currentPlanId,
  currentInterval,
  action,
}: {
  plans: PlanOffer[];
  taxPercent: number;
  currentPlanId?: string | null;
  currentInterval?: BillingInterval | null;
  action: (plan: PlanOffer, interval: BillingInterval) => React.ReactNode;
}) {
  const [interval, setInterval] = useState<BillingInterval>("MONTHLY");
  const yearly = interval === "YEARLY";
  return (
    <div>
      <div
        role="group"
        aria-label="Billing period"
        className="mb-5 inline-flex rounded-lg border border-slate-200 p-1 dark:border-slate-700"
      >
        {(["MONTHLY", "YEARLY"] as const).map((value) => (
          <Button
            key={value}
            type="button"
            variant={interval === value ? "default" : "ghost"}
            aria-pressed={interval === value}
            className="px-4 py-1.5"
            onClick={() => setInterval(value)}
          >
            {value === "MONTHLY" ? "Monthly" : "Yearly"}
          </Button>
        ))}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const price = yearly ? plan.yearlyPaise : plan.monthlyPaise;
          const current =
            plan.id === currentPlanId &&
            (plan.isDefault ||
              !currentInterval ||
              currentInterval === interval);
          const saving = plan.monthlyPaise * 12 - plan.yearlyPaise;
          return (
            <Card
              key={plan.id}
              className={`flex flex-col ${current ? "border-blue-600 dark:border-blue-600" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{plan.name}</h3>
                {current && <Status tone="good">Your plan</Status>}
              </div>
              <p className="mt-3 text-3xl font-bold">
                {price || plan.isDefault ? rupees(price) : "Not offered"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {plan.isDefault
                  ? "Free, no card needed"
                  : price
                    ? `per ${yearly ? "year" : "month"}${taxPercent ? ` + ${taxPercent}% GST` : ""}`
                    : "Choose monthly"}
                {yearly && !plan.isDefault && saving > 0 && price > 0
                  ? `. Save ${rupees(saving)}`
                  : ""}
              </p>
              <p className="mt-3 text-sm text-slate-500">{plan.description}</p>
              <ul className="my-5 flex-1 space-y-2 text-sm">
                {[
                  `${count(plan.monthlyMessages)} WhatsApp messages a month`,
                  plural(
                    plan.maxNumbers,
                    "WhatsApp number",
                    "WhatsApp numbers",
                  ),
                  plural(plan.maxBots, "chatbot", "chatbots"),
                  plural(plan.maxContacts, "contact", "contacts"),
                  plural(plan.maxMembers, "team member", "team members"),
                ].map((line) => (
                  <li key={line} className="flex gap-2">
                    <Check
                      size={16}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-green-600"
                    />
                    {line}
                  </li>
                ))}
              </ul>
              {(price > 0 || plan.isDefault) && action(plan, interval)}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
