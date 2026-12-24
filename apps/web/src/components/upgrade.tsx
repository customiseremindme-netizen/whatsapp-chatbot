"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import {
  canManage,
  type BillingOverview,
  type SubscriptionSummary,
} from "@portalflow/shared";
import { Alert, Button, Loading } from "@portalflow/ui";
import { api } from "../lib/api";
import { plural, rupees } from "../lib/format";
import { useIdentity } from "./workspace";
/** What a plan counts: its name in the usage, in the plan, and in words. */
const rooms = [
  ["bots", "maxBots", "chatbot", "chatbots"],
  ["messages", "monthlyMessages", "message a month", "messages a month"],
  ["contacts", "maxContacts", "contact", "contacts"],
  ["members", "maxMembers", "person in your team", "people in your team"],
  ["numbers", "maxNumbers", "WhatsApp number", "WhatsApp numbers"],
] as const;
type Limit = "bots" | "contacts" | "members";
/** The plan of the open workspace, and whether it has no room left. */
export function usePlan() {
  const me = useIdentity();
  const { data: plan, isPending: loading } = useQuery({
    queryKey: ["subscription", me.tenant.id],
    queryFn: () => api<SubscriptionSummary>("/billing/subscription"),
  });
  const full = (limit: Limit) =>
    !!plan &&
    plan.usage[limit] + (limit === "members" ? plan.usage.invitations : 0) >=
      plan.limits[limit];
  return { plan, full, loading };
}
/** For a full plan: the next one with more room, what it adds, its price and the way there. */
export function Upgrade({ limit }: { limit: Limit }) {
  const me = useIdentity();
  const { data, error } = useQuery({
    queryKey: ["billing", me.tenant.id],
    queryFn: () => api<BillingOverview>("/billing/overview"),
  });
  if (!data)
    return error ? (
      <Alert>{error.message}</Alert>
    ) : (
      <Loading label="Loading the plans" />
    );
  const { subscription: now, plans, taxPercent, paymentMode } = data,
    [, field, one, many] = rooms.find(([name]) => name === limit)!,
    size = now.limits[limit];
  const next = plans.find(
    (plan) =>
      plan[field] > size &&
      rooms.every(([name, most]) => plan[most] >= now.limits[name]),
  );
  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <p>
        The {now.planName} plan has room for <b>{plural(size, one, many)}</b>
        {next
          ? `. ${next.name} gives you more.`
          : ". Contact support if you need more."}
      </p>
      {next && (
        <div className="rounded-xl bg-tint p-5">
          <p className="font-display text-2xl font-extrabold">
            {rupees(next.monthlyPaise)}{" "}
            <span className="font-sans text-sm font-normal text-muted">
              a month{taxPercent > 0 && ` + ${taxPercent}% GST`}. Cancel any
              time.
            </span>
          </p>
          <ul className="mt-4 space-y-2">
            {rooms
              .filter(([name, most]) => next[most] > now.limits[name])
              .map(([name, most, one, many]) => (
                <li key={name} className="flex gap-2.5">
                  <Check
                    aria-hidden
                    size={16}
                    strokeWidth={3}
                    className="mt-1 shrink-0 text-good"
                  />
                  <span>
                    <b className="font-semibold">
                      {plural(next[most], one, many)}
                    </b>{" "}
                    <span className="text-muted">
                      instead of {now.limits[name].toLocaleString("en-IN")}
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}
      {next && !canManage(me.role) ? (
        <p className="text-muted">
          Ask the owner or an administrator of {me.tenant.name} to choose it.
        </p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {next && paymentMode !== "NONE" && (
            <Button asChild variant="accent">
              <Link
                // Someone on the free plan finds the choice on top of that page.
                href={`/dashboard/billing?plan=${next.id}${now.source === "FREE" ? "" : `#plan-${next.id}`}`}
              >
                Go to {next.name}
              </Link>
            </Button>
          )}
          <Button asChild variant={next ? "ghost" : "outline"}>
            <Link href="/dashboard/billing#plans">Compare all plans</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
