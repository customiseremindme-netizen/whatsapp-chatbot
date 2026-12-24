"use client";
import Link from "next/link";
import type { PricingCatalogue } from "@portalflow/shared";
import { Button, Card } from "@portalflow/ui";
import { count, rupees } from "../lib/format";
import { PlanCards } from "./plan-cards";
import { useFit } from "./plan-finder";
/** Prices with a slider that points at the plan that is large enough. */
export function PlansWithSlider({
  pricing,
  perEnquiry,
}: {
  pricing: PricingCatalogue;
  perEnquiry: number;
}) {
  const { plan, enough, slider } = useFit(pricing.plans, perEnquiry);
  return (
    <>
      <Card className="mb-8 grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:gap-12">
        {slider}
        {plan && (
          <div className="rounded-xl bg-tint p-5" aria-live="polite">
            <p className="text-sm text-muted">A good fit</p>
            <p className="mt-1 font-display text-2xl font-extrabold">
              {plan.name}
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              {count(plan.monthlyMessages)} messages a month.
              {!enough && " Add a message pack for the rest."}
            </p>
          </div>
        )}
      </Card>
      <h2 className="sr-only">Plans</h2>
      <PlanCards
        plans={pricing.plans}
        taxPercent={pricing.taxPercent}
        highlight={{ planId: plan?.id, text: "Fits you" }}
        action={(offer) => (
          <Button
            asChild
            variant={offer.id === plan?.id ? "accent" : "outline"}
            className="w-full"
          >
            <Link
              href={
                offer.isDefault ? "/register" : `/register?plan=${offer.id}`
              }
            >
              {offer.isDefault ? "Start free" : `Start with ${offer.name}`}
            </Link>
          </Button>
        )}
      />
    </>
  );
}
/** The short version for the home page: one slider, one answer. */
export function PlanFinder({
  pricing,
  perEnquiry,
}: {
  pricing: PricingCatalogue;
  perEnquiry: number;
}) {
  const { plan, enough, slider } = useFit(pricing.plans, perEnquiry);
  if (!plan) return null;
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-line bg-surface lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="p-6 sm:p-10">{slider}</div>
      <div
        className="flex flex-col justify-center bg-tint p-6 sm:p-10"
        aria-live="polite"
      >
        <p className="font-display text-2xl font-extrabold">{plan.name}</p>
        <p className="mt-2 font-display text-5xl font-extrabold tracking-tight">
          {rupees(plan.monthlyPaise)}
        </p>
        <p className="mt-1.5 text-sm text-muted">
          {plan.isDefault
            ? "Free every month, no card needed"
            : `per month${pricing.taxPercent ? ` + ${pricing.taxPercent}% GST` : ""}. Cancel any time.`}
        </p>
        <p className="mt-4 text-sm leading-relaxed">
          {count(plan.monthlyMessages)} messages, {count(plan.maxContacts)}{" "}
          contacts and {count(plan.maxMembers)} team{" "}
          {plan.maxMembers === 1 ? "member" : "members"}.
          {!enough && " Add a message pack for the rest."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="accent" size="large">
            <Link
              href={plan.isDefault ? "/register" : `/register?plan=${plan.id}`}
            >
              Start with {plan.name}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="large">
            <Link href="/pricing">Compare all plans</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
