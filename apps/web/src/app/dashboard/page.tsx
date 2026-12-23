"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CircleCheck, MessageSquare, Users } from "lucide-react";
import { Card, Button, Alert } from "@portalflow/ui";
import { api } from "../../lib/api";
import { useIdentity } from "../../components/workspace";
import { count } from "../../lib/format";
import {
  canManage,
  type SubscriptionSummary,
  type WhatsAppConnectionRecord,
} from "@portalflow/shared";
type Overview = {
  members: number;
  pendingInvitations: number;
  events: { id: string; action: string; createdAt: string }[];
};
export default function Overview() {
  const me = useIdentity();
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["overview", me.tenant.id],
    queryFn: () => api<Overview>("/tenants/overview"),
  });
  const manager = canManage(me.role);
  const plan = useQuery({
    queryKey: ["subscription", me.tenant.id],
    queryFn: () => api<SubscriptionSummary>("/billing/subscription"),
  });
  const numbers = useQuery({
    queryKey: ["connections", me.tenant.id],
    queryFn: () => api<WhatsAppConnectionRecord[]>("/whatsapp/connections"),
    enabled: manager,
  });
  const bots = useQuery({
    queryKey: ["bots", me.tenant.id],
    queryFn: () => api<{ publishedVersion: number | null }[]>("/bots"),
  });
  const steps = [
    {
      done: !!bots.data?.length,
      title: "Create your chatbot",
      text: "Start from a ready template and change the words.",
      href: "/dashboard/bots",
    },
    {
      done: !!bots.data?.some((b) => b.publishedVersion),
      title: "Test it and publish",
      text: "Open the chatbot, press Test, then Publish.",
      href: "/dashboard/bots",
    },
    ...(manager
      ? [
          {
            done: !!numbers.data?.some((n) => n.status === "ACTIVE"),
            title: "Connect your WhatsApp number",
            text: "Follow the steps on the page. You need a Meta business account.",
            href: "/dashboard/whatsapp",
          },
          {
            done: (data?.members ?? 0) > 1,
            title: "Invite your team",
            text: "Optional. Let colleagues answer from the shared inbox.",
            href: "/dashboard/team",
          },
        ]
      : []),
  ];
  return (
    <>
      <p className="mb-2 text-sm text-slate-500">Your workspace at a glance</p>
      <h1 className="text-3xl font-bold tracking-tight">
        Welcome, {me.user.name.split(" ")[0]}.
      </h1>
      <p className="mt-3 text-slate-500">
        Here is how {me.tenant.name} is doing on WhatsApp.
      </p>
      {error && (
        <div className="my-6">
          <Alert>{error.message}</Alert>
          <Button onClick={() => void refetch()}>Retry</Button>
        </div>
      )}
      <div className="my-8 grid gap-5 sm:grid-cols-3">
        <Card>
          <MessageSquare className="mb-4 text-blue-600" />
          <p className="text-sm text-slate-500">Messages left this month</p>
          <p className="mt-2 text-3xl font-semibold">
            {plan.data ? count(plan.data.messages.remaining) : "…"}
          </p>
        </Card>
        <Card>
          <CircleCheck className="mb-4 text-blue-600" />
          <p className="text-sm text-slate-500">Your plan</p>
          <p className="mt-2 text-3xl font-semibold">
            {plan.data?.planName ?? "…"}
          </p>
          <Link
            href="/dashboard/billing"
            className="mt-1 inline-block text-sm text-blue-600"
          >
            Plan details
          </Link>
        </Card>
        <Card>
          <Users className="mb-4 text-blue-600" />
          <p className="text-sm text-slate-500">Team members</p>
          <p className="mt-2 text-3xl font-semibold">
            {isPending ? "…" : (data?.members ?? "—")}
          </p>
          {!!data?.pendingInvitations && (
            <p className="mt-1 text-sm text-slate-500">
              {data.pendingInvitations} invited
            </p>
          )}
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="text-lg font-semibold">Getting started</h2>
          <p className="mt-2 text-sm text-slate-500">
            {steps.filter((s) => s.done).length} of {steps.length} done
          </p>
          {steps.map((step, index) => (
            <Link
              key={step.title}
              href={step.href}
              className="mt-5 flex items-center gap-4 border-t border-slate-100 pt-5 dark:border-slate-800"
            >
              {step.done ? (
                <CircleCheck
                  aria-label="Done"
                  className="shrink-0 text-green-600"
                />
              ) : (
                <span className="grid h-6 w-6 shrink-0 place-content-center rounded-full border border-slate-300 text-xs font-semibold text-slate-500">
                  {index + 1}
                </span>
              )}
              <div className="flex-1">
                <h3 className="text-sm font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{step.text}</p>
              </div>
              <ArrowUpRight size={18} className="shrink-0 text-slate-400" />
            </Link>
          ))}
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="text-lg font-semibold">Workspace activity</h2>
          <p className="mt-2 text-sm text-slate-500">
            Recent account and team changes.
          </p>
          <div className="mt-5 space-y-5">
            {data?.events.length === 0 && (
              <p className="text-sm text-slate-500">No activity yet.</p>
            )}
            {data?.events.map((event) => (
              <div key={event.id} className="border-l-2 border-blue-200 pl-4">
                <p className="text-sm capitalize">
                  {event.action.replaceAll(".", " ").replaceAll("_", " ")}
                </p>
                <time className="mt-1 block text-xs text-slate-500">
                  {new Date(event.createdAt).toLocaleString("en-IN", {
                    timeZone: me.tenant.timezone,
                  })}
                </time>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
