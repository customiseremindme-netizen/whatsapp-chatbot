"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import {
  canManage,
  type SubscriptionSummary,
  type WhatsAppConnectionRecord,
} from "@portalflow/shared";
import { Alert, Button, Card, cn, PageHeader, Skeleton } from "@portalflow/ui";
import { UsageBar, useAction } from "../../components/parts";
import { TemplatePicker } from "../../components/template-picker";
import { useIdentity } from "../../components/workspace";
import { api, post } from "../../lib/api";
import { count, message, time } from "../../lib/format";
import { actionName } from "../../lib/labels";
interface Overview {
  members: number;
  pendingInvitations: number;
  /** Chats where the chatbot is silent and a customer waits for a person. */
  waiting: number;
  newLeads: number;
  events: { id: string; action: string; createdAt: string }[];
}
interface Step {
  done: boolean;
  title: string;
  text: string;
  href: string;
  action: string;
}
export default function Overview() {
  const me = useIdentity(),
    manager = canManage(me.role);
  const overview = useQuery({
    queryKey: ["overview", me.tenant.id],
    queryFn: () => api<Overview>("/tenants/overview"),
    refetchInterval: 30000,
  });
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
    queryFn: () =>
      api<{ id: string; name: string; publishedVersion: number | null }[]>(
        "/bots",
      ),
  });
  const { data } = overview,
    bot = bots.data?.find((b) => b.publishedVersion) ?? bots.data?.[0];
  const steps: Step[] = [
    {
      done: !!bot,
      title: bot ? `“${bot.name}” is ready` : "Pick your first chatbot",
      text: "Choose the one closest to your business. You can change every word.",
      href: "/dashboard/bots",
      action: "Pick a chatbot",
    },
    {
      done: !!bots.data?.some((b) => b.publishedVersion),
      title: "Make it sound like you, then publish",
      text: "Change the words, press Test, then press Publish.",
      href: bot ? `/dashboard/bots/${bot.id}` : "/dashboard/bots",
      action: "Open the chatbot",
    },
    ...(manager
      ? [
          {
            done: !!numbers.data?.some((n) => n.status === "ACTIVE"),
            title: "Connect your WhatsApp number",
            text: "The page shows each step. You need a Meta business account.",
            href: "/dashboard/whatsapp",
            action: "Connect my number",
          },
        ]
      : []),
  ];
  const ready = bots.data && (!manager || numbers.data),
    next = steps.find((step) => !step.done),
    finished = steps.filter((step) => step.done).length;
  return (
    <>
      <PageHeader title={`Welcome, ${me.user.name.split(" ")[0]}.`}>
        {!data
          ? `Here is how ${me.tenant.name} is doing on WhatsApp.`
          : data.waiting
            ? `${data.waiting === 1 ? "One customer waits" : `${count(data.waiting)} customers wait`} for a reply from your team.`
            : "No customer is waiting for a person right now."}
      </PageHeader>
      {(overview.error || bots.error || plan.error) && (
        <Alert className="mb-6">
          {message(overview.error ?? bots.error ?? plan.error)}
        </Alert>
      )}
      {ready && next && (
        <Card className="mb-6 overflow-hidden p-0 sm:p-0">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line p-5 sm:px-6">
            <h2 className="text-lg font-extrabold">
              {finished
                ? `${steps.length - finished} ${steps.length - finished === 1 ? "step" : "steps"} until customers get answers`
                : "Start here"}
            </h2>
            <div className="flex items-center gap-3 text-sm text-muted">
              {finished} of {steps.length} done
              <span
                aria-hidden
                className="h-2 w-28 overflow-hidden rounded-full bg-sunken"
              >
                <span
                  className="block h-full rounded-full bg-accent transition-[width] duration-500"
                  style={{ width: `${(finished / steps.length) * 100}%` }}
                />
              </span>
            </div>
          </div>
          <ol>
            {steps.map((step, index) => (
              <li
                key={step.href + index}
                className={cn(
                  "border-b border-line p-5 last:border-0 sm:px-6",
                  step === next && "bg-tint",
                )}
              >
                <div className="flex gap-4">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-content-center rounded-full font-display text-sm font-extrabold",
                      step.done
                        ? "bg-good-soft text-good"
                        : step === next
                          ? "bg-brand text-on-brand"
                          : "bg-sunken text-muted",
                    )}
                  >
                    {step.done ? (
                      <Check aria-label="Done" size={17} strokeWidth={3} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <div className="min-w-0 flex-1 pt-1">
                    <h3 className={cn("font-bold", step.done && "text-muted")}>
                      {step.title}
                    </h3>
                    {!step.done && (
                      <p className="mt-1 text-sm leading-relaxed text-muted">
                        {step.text}
                      </p>
                    )}
                    {step === next &&
                      (bot || me.role === "VIEWER" || me.role === "AGENT" ? (
                        <Button asChild className="mt-4">
                          <Link href={step.href}>{step.action}</Link>
                        </Button>
                      ) : (
                        <FirstChatbot />
                      ))}
                  </div>
                  {step.done && (
                    <Link
                      href={step.href}
                      aria-label={`Open: ${step.title}`}
                      className="flex min-h-9 items-center text-sm font-semibold text-link hover:underline"
                    >
                      Open
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Figure
          label="Waiting for your team"
          value={data?.waiting}
          href="/dashboard/inbox?show=waiting"
          link="Open inbox"
          strong={!!data?.waiting}
        />
        <Figure
          label="New leads"
          value={data?.newLeads}
          href="/dashboard/leads"
          link="See leads"
        />
        <Card className="col-span-2 flex flex-col justify-between gap-5">
          {plan.data ? (
            <UsageBar
              critical
              label="Messages this month"
              used={plan.data.messages.fromPlan}
              limit={plan.data.limits.messages}
              note={`${count(plan.data.messages.remaining)} left${plan.data.messages.credits ? `, with ${count(plan.data.messages.credits)} extra messages` : ""}`}
            />
          ) : (
            <Skeleton className="h-14" />
          )}
          <Link
            href="/dashboard/billing"
            className="flex min-h-6 w-fit items-center gap-1 text-sm font-semibold text-link hover:underline"
          >
            {plan.data ? `${plan.data.planName} plan` : "Your plan"}
            <ChevronRight aria-hidden size={16} />
          </Link>
        </Card>
      </div>
      <Card className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-extrabold">Recent changes</h2>
          {manager && data && data.members < 2 && (
            <Link
              href="/dashboard/team"
              className="text-sm font-semibold text-link hover:underline"
            >
              Invite a colleague
            </Link>
          )}
        </div>
        {!data ? (
          <Skeleton className="mt-4 h-24" />
        ) : data.events.length ? (
          <ul className="mt-3 divide-y divide-line text-sm">
            {data.events.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3"
              >
                <span className="font-medium">{actionName(event.action)}</span>
                <time className="text-muted" dateTime={event.createdAt}>
                  {time(event.createdAt, me.tenant.timezone)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">Nothing yet.</p>
        )}
      </Card>
    </>
  );
}
function Figure({
  label,
  value,
  href,
  link,
  strong = false,
}: {
  label: string;
  value: number | undefined;
  href: string;
  link: string;
  strong?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col rounded-2xl border p-5 transition-colors sm:p-6",
        strong
          ? "border-accent bg-accent text-on-accent"
          : "border-line bg-surface hover:border-link",
      )}
    >
      <span className={cn("text-sm", !strong && "text-muted")}>{label}</span>
      <span className="mt-1 font-display text-4xl font-extrabold">
        {value === undefined ? (
          <Skeleton className="h-10 w-12" />
        ) : (
          count(value)
        )}
      </span>
      <span
        className={cn(
          "mt-auto flex items-center gap-1 pt-3 text-sm font-semibold",
          !strong && "text-link",
        )}
      >
        {link}
        <ChevronRight
          aria-hidden
          size={16}
          className="transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}
/** One press creates the chatbot and opens it. */
function FirstChatbot() {
  const router = useRouter(),
    { busy, run, problem } = useAction("bots");
  return (
    <div className="mt-4 space-y-4">
      <TemplatePicker
        busy={busy}
        onPick={(template) =>
          void run(async () => {
            const bot = await post<{ id: string }>("/bots", {
              name: template.name,
              template: template.id,
            });
            router.push(`/dashboard/bots/${bot.id}`);
          })
        }
      />
      {problem}
    </div>
  );
}
