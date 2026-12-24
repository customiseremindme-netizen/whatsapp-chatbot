"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, TriangleAlert } from "lucide-react";
import { Alert, Button, Card, cn, Loading } from "@portalflow/ui";
import { api } from "../../lib/api";
import { count, rupees } from "../../lib/format";
import { sectionLink, sectionName, type Section } from "./sections";
interface Setup {
  website: { url: string; live: boolean };
  payments: { configured: boolean; testMode: boolean; pretend: boolean };
  whatsapp: {
    platformApp: string | null;
    numbers: number;
    brokenNumbers: number;
    sentThisMonth: number;
  };
  business: { complete: boolean };
  email: { enabled: boolean; failed: number };
  workerLate: boolean;
  revenue: {
    paidThisMonthPaise: number;
    paymentsThisMonth: number;
    subscribers: number;
    monthlyRecurringPaise: number;
    reviewPayments: number;
  };
}
type Step = {
  title: string;
  text: string;
  state: "done" | "todo" | "warning";
  section?: Section;
};
const plural = (amount: number, one: string, many: string) =>
  `${count(amount)} ${amount === 1 ? one : many}`;
function problemsOf({ workerLate, email, whatsapp, revenue }: Setup) {
  const problems: { text: string; section?: Section }[] = [];
  if (workerLate)
    problems.push({
      text: "Messages or emails are waiting too long. The background program may have stopped. Restart it on the server.",
    });
  if (email.failed)
    problems.push({
      text: `${plural(email.failed, "email", "emails")} could not be sent. Check the email settings on the server.`,
    });
  if (whatsapp.brokenNumbers)
    problems.push({
      text: `${plural(whatsapp.brokenNumbers, "WhatsApp number needs", "WhatsApp numbers need")} attention.`,
      section: "clients",
    });
  if (revenue.reviewPayments)
    problems.push({
      text: `${plural(revenue.reviewPayments, "payment has", "payments have")} a different amount than expected. Check it in Razorpay.`,
      section: "payments",
    });
  return problems;
}
function stepsOf({
  website,
  email,
  payments,
  business,
  whatsapp,
}: Setup): Step[] {
  return [
    {
      title: "Put the website online",
      text: website.live
        ? website.url
        : "It runs on a private test address now. WhatsApp and Razorpay need a public https address.",
      state: website.live ? "done" : "todo",
    },
    {
      title: "Send emails",
      text: email.enabled
        ? "On. Clients get sign-up, password and payment emails."
        : "Off. Clients cannot get sign-up or password emails. Add an email account on the server.",
      state: email.enabled ? "done" : "todo",
    },
    {
      title: "Connect Razorpay to collect payments",
      text: !payments.configured
        ? payments.pretend
          ? "Not connected. Clients see a pretend payment page, so you can try the whole flow."
          : "Not connected. Clients cannot pay online yet."
        : payments.testMode
          ? "Connected in test mode. No real money is taken until you save your live keys."
          : "Connected. Real payments are on.",
      state: !payments.configured
        ? "todo"
        : payments.testMode
          ? "warning"
          : "done",
      section: "razorpay",
    },
    {
      title: "Add your business details",
      text: "Your name, address and GST are printed on receipts.",
      state: business.complete ? "done" : "todo",
      section: "razorpay",
    },
    {
      title: "Connect the first WhatsApp number",
      text: whatsapp.numbers
        ? `${count(whatsapp.numbers)} connected`
        : "Clients can do it themselves. Or open Clients, press Manage, then WhatsApp number.",
      state: whatsapp.numbers ? "done" : "todo",
      section: "clients",
    },
    {
      title: "Connect your own Meta app (optional)",
      text: "Needed only for numbers in your own business’s WhatsApp account. Clients can use their own Meta app.",
      state:
        whatsapp.platformApp === "ACTIVE"
          ? "done"
          : whatsapp.platformApp
            ? "warning"
            : "todo",
      section: "whatsapp",
    },
  ];
}
const marks = {
  done: ["Done", "bg-good-soft text-good"],
  warning: ["Not finished", "bg-warn-soft text-warn"],
  todo: ["To do", "border-2 border-line"],
} as const;
/** What came in, what is broken, and what is still left to set up. */
export function AdminOverview() {
  const setup = useQuery({
    queryKey: ["admin", "setup"],
    queryFn: () => api<Setup>("/admin/setup"),
    refetchInterval: 30000,
  });
  const totals = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => api<Record<string, number>>("/admin/overview"),
    refetchInterval: 30000,
  });
  const error = setup.error ?? totals.error;
  if (error) return <Alert>{error.message}</Alert>;
  if (!setup.data || !totals.data)
    return <Loading label="Loading the overview" rows={5} />;
  const { revenue, whatsapp } = setup.data,
    steps = stepsOf(setup.data),
    done = steps.filter((step) => step.state === "done").length;
  return (
    <div className="space-y-6">
      {problemsOf(setup.data).map(({ text, section }) => (
        <Alert key={text}>
          {text}{" "}
          {section && (
            <Link
              href={sectionLink(section)}
              className="font-semibold underline underline-offset-2"
            >
              Open {sectionName(section)}
            </Link>
          )}
        </Alert>
      ))}
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            [
              "Received this month",
              rupees(revenue.paidThisMonthPaise),
              `${plural(revenue.paymentsThisMonth, "payment", "payments")}, GST included`,
            ],
            [
              "Expected every month",
              rupees(revenue.monthlyRecurringPaise),
              "From active paid plans, before GST",
            ],
            ["Paying clients", count(revenue.subscribers), "Active now"],
            [
              "Messages sent",
              count(whatsapp.sentThisMonth),
              "All clients, this month",
            ],
          ] as const
        ).map(([label, value, note]) => (
          <div
            key={label}
            className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
          >
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-display text-3xl font-extrabold">
              {value}
            </dd>
            <dd className="mt-1 text-xs text-muted">{note}</dd>
          </div>
        ))}
      </dl>
      <Card className="p-0 sm:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5 sm:px-6">
          <h2 className="text-lg font-extrabold">Setup checklist</h2>
          <p className="text-sm text-muted">
            {done} of {steps.length} done
          </p>
        </div>
        <ul className="divide-y divide-line">
          {steps.map((step) => {
            const [name, look] = marks[step.state];
            return (
              <li
                key={step.title}
                className="flex items-start gap-4 p-5 sm:items-center sm:px-6"
              >
                <span
                  role="img"
                  aria-label={name}
                  className={cn(
                    "grid size-8 shrink-0 place-content-center rounded-full",
                    look,
                  )}
                >
                  {step.state === "done" && <Check size={17} strokeWidth={3} />}
                  {step.state === "warning" && <TriangleAlert size={16} />}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold">{step.title}</h3>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted wrap-anywhere">
                    {step.text}
                  </p>
                </div>
                {step.section && (
                  <Button
                    asChild
                    variant={step.state === "done" ? "ghost" : "outline"}
                    size="small"
                  >
                    <Link
                      href={sectionLink(step.section)}
                      aria-label={`Open: ${step.title}`}
                    >
                      Open
                      <ChevronRight aria-hidden size={15} />
                    </Link>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <h2 className="text-lg font-extrabold">On your platform</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ["Clients", "tenants"],
              ["Suspended clients", "suspended"],
              ["People with a login", "users"],
              ["Published chatbots", "flows"],
              ["Contacts", "contacts"],
              ["Messages in all chats", "messages"],
              ["Messages waiting", "pendingInbound"],
              ["Messages not sent", "failedMessages"],
              ["Emails waiting", "pendingEmails"],
            ] as const
          ).map(([label, name]) => (
            <div key={name}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5 text-xl font-semibold">
                {count(totals.data[name] ?? 0)}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
