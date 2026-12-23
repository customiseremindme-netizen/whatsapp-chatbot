"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { PricingCatalogue } from "@portalflow/shared";
import { Alert, Button, Card } from "@portalflow/ui";
import { PlanCards } from "../../components/plan-cards";
import { SiteFooter, SiteHeader } from "../../components/site";
import { api } from "../../lib/api";
import { rupees } from "../../lib/format";
export default function Pricing() {
  const pricing = useQuery({
    queryKey: ["pricing"],
    queryFn: () => api<PricingCatalogue>("/pricing"),
  });
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="text-4xl font-bold tracking-tight">
          Start free. Upgrade when you grow.
        </h1>
        <p className="mb-10 mt-4 max-w-2xl text-slate-500">
          Every plan includes the chatbot builder, shared team inbox, contacts
          and leads. Cancel any time.
        </p>
        {pricing.isPending && <p role="status">Loading plans…</p>}
        {pricing.error && <Alert>{pricing.error.message}</Alert>}
        {pricing.data && (
          <>
            <PlanCards
              plans={pricing.data.plans}
              taxPercent={pricing.data.taxPercent}
              action={(plan) => (
                <Button
                  asChild
                  variant={plan.isDefault ? "outline" : "default"}
                >
                  <Link href="/register">
                    {plan.isDefault ? "Start free" : `Start with ${plan.name}`}
                  </Link>
                </Button>
              )}
            />
            {!!pricing.data.packs.length && (
              <Card className="mt-8">
                <h2 className="text-lg font-semibold">Need more messages?</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Add a message pack at any time. Unused messages do not expire.
                </p>
                <ul className="mt-4 grid gap-3 sm:grid-cols-3">
                  {pricing.data.packs.map((pack) => (
                    <li
                      key={pack.id}
                      className="flex justify-between gap-3 rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800"
                    >
                      <span>{pack.name}</span>
                      <b>{rupees(pack.pricePaise)}</b>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <p className="mt-8 text-sm text-slate-500">
              Meta gives each number 1,000 free replies every month, then
              charges its own fee for each message. Meta’s fees are separate
              from these plans.
            </p>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
