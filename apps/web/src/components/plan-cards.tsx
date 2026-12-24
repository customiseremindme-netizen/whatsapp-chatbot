"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import type { BillingInterval, PlanOffer } from "@portalflow/shared";
import { cn, Status } from "@portalflow/ui";
import { count, rupees } from "../lib/format";
const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;
export function PlanCards({
  plans,
  taxPercent,
  currentPlanId,
  currentInterval,
  highlight,
  action,
}: {
  plans: PlanOffer[];
  taxPercent: number;
  currentPlanId?: string | null;
  currentInterval?: BillingInterval | null;
  /** The plan to point out, and why. */
  highlight?: { planId?: string; text: string };
  action: (plan: PlanOffer, interval: BillingInterval) => React.ReactNode;
}) {
  const [interval, setInterval] = useState<BillingInterval>("MONTHLY");
  const yearly = interval === "YEARLY";
  return (
    <div>
      <div
        role="group"
        aria-label="Billing period"
        className="mb-6 inline-flex rounded-xl bg-sunken p-1"
      >
        {(["MONTHLY", "YEARLY"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={interval === value}
            className={cn(
              "min-h-11 cursor-pointer rounded-lg px-5 text-sm font-semibold transition-colors",
              interval === value
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:text-ink",
            )}
            onClick={() => setInterval(value)}
          >
            {value === "MONTHLY" ? "Monthly" : "Yearly"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const price = yearly ? plan.yearlyPaise : plan.monthlyPaise;
          const current =
            plan.id === currentPlanId &&
            (plan.isDefault ||
              !currentInterval ||
              currentInterval === interval);
          const saving = plan.monthlyPaise * 12 - plan.yearlyPaise;
          const pointed = highlight?.planId === plan.id;
          return (
            <section
              key={plan.id}
              id={`plan-${plan.id}`}
              className={cn(
                "relative flex scroll-mt-28 flex-col rounded-2xl border bg-surface p-5 transition-[border-color,box-shadow] duration-200 sm:p-6",
                pointed
                  ? "border-link shadow-[0_0_0_1px_var(--link),0_18px_40px_-18px_var(--link)]"
                  : "border-line",
              )}
            >
              <div className="flex min-h-7 items-start justify-between gap-2">
                <h3 className="text-lg font-extrabold">{plan.name}</h3>
                {current ? (
                  <Status tone="good">Your plan</Status>
                ) : (
                  pointed && (
                    <span className="enter rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-on-accent">
                      {highlight.text}
                    </span>
                  )
                )}
              </div>
              <p className="mt-3 font-display text-4xl font-extrabold tracking-tight">
                {price || plan.isDefault ? rupees(price) : "Not offered"}
              </p>
              <p className="mt-1 text-xs text-muted">
                {plan.isDefault
                  ? "Free, no card needed"
                  : price
                    ? `per ${yearly ? "year" : "month"}${taxPercent ? ` + ${taxPercent}% GST` : ""}`
                    : "Choose monthly"}
                {yearly && !plan.isDefault && saving > 0 && price > 0
                  ? `. Save ${rupees(saving)}`
                  : ""}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                {plan.description}
              </p>
              <ul className="my-5 flex-1 space-y-2.5 text-sm">
                {[
                  `${count(plan.monthlyMessages)} messages a month`,
                  plural(
                    plan.maxNumbers,
                    "WhatsApp number",
                    "WhatsApp numbers",
                  ),
                  plural(plan.maxBots, "chatbot", "chatbots"),
                  plural(plan.maxContacts, "contact", "contacts"),
                  plural(plan.maxMembers, "team member", "team members"),
                ].map((line, index) => (
                  <li
                    key={line}
                    className={cn("flex gap-2.5", !index && "font-semibold")}
                  >
                    <Check
                      size={16}
                      strokeWidth={3}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-good"
                    />
                    {line}
                  </li>
                ))}
              </ul>
              {(price > 0 || plan.isDefault) && action(plan, interval)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
