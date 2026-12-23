"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, Circle } from "lucide-react";
import type { BusinessSettings } from "@portalflow/shared";
import { Alert, Button, Card, Input } from "@portalflow/ui";
import { api } from "../../lib/api";
import { count, rupees, time } from "../../lib/format";
import { CopyField, Notice, Out, Status, Step, useAction } from "../parts";
export type AdminTab =
  | "Overview"
  | "Businesses"
  | "Payments"
  | "Plans"
  | "Message packs"
  | "Payment setup"
  | "WhatsApp setup"
  | "Users"
  | "Configuration"
  | "Audit logs";
interface Setup {
  website: { url: string; live: boolean };
  payments: {
    configured: boolean;
    testMode: boolean;
    lastWebhookAt: string | null;
    pretend: boolean;
  };
  whatsapp: {
    platformApp: string | null;
    numbers: number;
    brokenNumbers: number;
    sentThisMonth: number;
  };
  business: { complete: boolean };
  email: { enabled: boolean; late: number; failed: number };
  workerLate: boolean;
  revenue: {
    paidThisMonthPaise: number;
    paymentsThisMonth: number;
    subscribers: number;
    monthlyRecurringPaise: number;
    reviewPayments: number;
  };
}
/** What the owner earned, what is broken, and what is still left to set up. */
export function SetupOverview({ open }: { open: (tab: AdminTab) => void }) {
  const setup = useQuery({
    queryKey: ["admin", "setup"],
    queryFn: () => api<Setup>("/admin/setup"),
    refetchInterval: 30000,
  });
  if (setup.error) return <Alert>{setup.error.message}</Alert>;
  if (!setup.data) return <p role="status">Loading…</p>;
  const { website, payments, whatsapp, business, email, workerLate, revenue } =
    setup.data;
  const problems: { text: string; tab?: AdminTab }[] = [];
  if (workerLate)
    problems.push({
      text: "Messages or emails are waiting too long. The background program may have stopped. Restart it on the server.",
    });
  if (email.failed)
    problems.push({
      text: `${count(email.failed)} ${email.failed === 1 ? "email" : "emails"} could not be sent. Check the email settings on the server.`,
    });
  if (whatsapp.brokenNumbers)
    problems.push({
      text: `${count(whatsapp.brokenNumbers)} WhatsApp ${whatsapp.brokenNumbers === 1 ? "number needs" : "numbers need"} attention.`,
      tab: "Businesses",
    });
  if (revenue.reviewPayments)
    problems.push({
      text: `${count(revenue.reviewPayments)} ${revenue.reviewPayments === 1 ? "payment has" : "payments have"} a different amount than expected. Check in Razorpay.`,
      tab: "Payments",
    });
  const steps: {
    title: string;
    text: string;
    state: "done" | "todo" | "warning";
    tab?: AdminTab;
  }[] = [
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
      tab: "Payment setup",
    },
    {
      title: "Add your business details",
      text: "Your name, address and GST are printed on receipts.",
      state: business.complete ? "done" : "todo",
      tab: "Payment setup",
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
      tab: "WhatsApp setup",
    },
    {
      title: "Connect the first WhatsApp number",
      text: whatsapp.numbers
        ? `${count(whatsapp.numbers)} connected`
        : "Open Businesses, choose a client, then WhatsApp number.",
      state: whatsapp.numbers ? "done" : "todo",
      tab: "Businesses",
    },
  ];
  return (
    <div className="space-y-6">
      {problems.map((problem) => (
        <Alert key={problem.text}>
          {problem.text}{" "}
          {problem.tab && (
            <button
              className="font-semibold underline"
              onClick={() => open(problem.tab!)}
            >
              Open {problem.tab}
            </button>
          )}
        </Alert>
      ))}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            [
              "Received this month",
              rupees(revenue.paidThisMonthPaise),
              `${count(revenue.paymentsThisMonth)} ${revenue.paymentsThisMonth === 1 ? "payment" : "payments"}, GST included`,
            ],
            [
              "Expected every month",
              rupees(revenue.monthlyRecurringPaise),
              "From active paid plans, before GST",
            ],
            ["Paying clients", count(revenue.subscribers), "Active now"],
            [
              "WhatsApp messages sent",
              count(whatsapp.sentThisMonth),
              "All clients, this month",
            ],
          ] as const
        ).map(([label, value, note]) => (
          <Card key={label}>
            <h2 className="text-sm text-slate-500">{label}</h2>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
            <p className="mt-1 text-xs text-slate-500">{note}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="text-lg font-semibold">Setup checklist</h2>
        <ul className="mt-2">
          {steps.map((step) => (
            <li
              key={step.title}
              className="flex items-center gap-4 border-t border-slate-100 py-4 first:border-0 dark:border-slate-800"
            >
              {step.state === "done" ? (
                <CircleCheck
                  aria-label="Done"
                  className="shrink-0 text-green-600"
                />
              ) : step.state === "warning" ? (
                <CircleAlert
                  aria-label="Not finished"
                  className="shrink-0 text-amber-500"
                />
              ) : (
                <Circle
                  aria-label="To do"
                  className="shrink-0 text-slate-300 dark:text-slate-600"
                />
              )}
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">{step.title}</h3>
                <p className="mt-0.5 break-words text-sm text-slate-500">
                  {step.text}
                </p>
              </div>
              {step.tab && (
                <Button
                  variant="outline"
                  aria-label={`Open ${step.tab}: ${step.title}`}
                  onClick={() => open(step.tab!)}
                >
                  Open
                </Button>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-slate-500">
          You can change prices and limits at any time.{" "}
          <button
            className="font-medium text-blue-600"
            onClick={() => open("Plans")}
          >
            Open Plans
          </button>
        </p>
      </Card>
    </div>
  );
}
interface Integrations {
  razorpay: {
    status: string | null;
    lastWebhookAt: string | null;
    keyId: string;
    webhookUrl: string;
    webhookSecret: string | null;
  };
  meta: {
    status: string | null;
    lastError: string | null;
    lastWebhookAt: string | null;
    appId: string;
    webhookUrl: string;
    verifyToken: string | null;
  };
  business: BusinessSettings;
}
const useIntegrations = () =>
  useQuery({
    queryKey: ["admin", "integrations"],
    queryFn: () => api<Integrations>("/admin/integrations"),
  });
const text = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();
const save = (name: string, values: unknown) =>
  api<Integrations>(`/admin/integrations/${name}`, {
    method: "PATCH",
    body: JSON.stringify(values),
  });
export function PaymentSetup() {
  const saved = useIntegrations();
  const keys = useAction("admin", "billing", "pricing"),
    details = useAction("admin", "billing", "pricing");
  if (saved.error) return <Alert>{saved.error.message}</Alert>;
  if (!saved.data) return <p role="status">Loading…</p>;
  const { razorpay, business } = saved.data,
    live = razorpay.keyId.startsWith("rzp_live_");
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Razorpay</h2>
          {razorpay.status ? (
            <Status tone={live ? "good" : "warning"}>
              {live ? "Connected, live" : "Connected, test mode"}
            </Status>
          ) : (
            <Status tone="plain">Not connected</Status>
          )}
        </div>
        <p className="mb-6 mt-2 text-sm text-slate-500">
          Razorpay collects the money and sends it to your bank account. Clients
          pay by UPI, card or net banking, and plans renew by themselves.
        </p>
        <ol className="space-y-7">
          <Step number={1} title="Get your keys">
            <p>
              Sign in to{" "}
              <Out href="https://dashboard.razorpay.com/app/website-app-settings/api-keys">
                Razorpay API keys
              </Out>{" "}
              and press <b>Generate key</b>. Start with test mode to try it. Use
              live mode when Razorpay has approved your business. Also ask
              Razorpay to switch on <b>Subscriptions</b> for your account.
            </p>
          </Step>
          <Step number={2} title="Paste them here">
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const target = e.currentTarget,
                  form = new FormData(target);
                void keys
                  .run(async () => {
                    await save("razorpay", {
                      keyId: text(form, "keyId"),
                      keySecret: text(form, "keySecret") || undefined,
                    });
                    return "Razorpay accepted the keys. Clients can now pay online.";
                  })
                  .then((ok) => ok && target.reset());
              }}
            >
              <label>
                Key ID
                <Input
                  key={razorpay.keyId}
                  name="keyId"
                  defaultValue={razorpay.keyId}
                  placeholder="rzp_test_…"
                  autoComplete="off"
                  required
                />
              </label>
              <label>
                Key Secret
                <Input
                  name="keySecret"
                  type="password"
                  autoComplete="off"
                  required={!razorpay.status}
                  placeholder={
                    razorpay.status ? "Saved. Leave empty to keep it" : ""
                  }
                />
              </label>
              <div className="space-y-3 sm:col-span-2">
                {keys.feedback}
                <Button disabled={keys.busy}>
                  {keys.busy ? "Checking with Razorpay…" : "Check and save"}
                </Button>
              </div>
            </form>
          </Step>
          <Step number={3} title="Turn on instant updates">
            {razorpay.webhookSecret ? (
              <>
                <p>
                  In Razorpay open{" "}
                  <Out href="https://dashboard.razorpay.com/app/website-app-settings/webhooks">
                    Webhooks
                  </Out>
                  , press <b>Add new webhook</b>, paste these two values, and
                  tick every event that starts with <code>subscription.</code>{" "}
                  and <code>payment_link.</code>
                </p>
                <CopyField label="Webhook URL" value={razorpay.webhookUrl} />
                <CopyField label="Secret" value={razorpay.webhookSecret} />
                <p>
                  {razorpay.lastWebhookAt
                    ? `Working. Last update received ${time(razorpay.lastWebhookAt)}.`
                    : "No update received yet. Payments still work without this, but can take a few minutes to show."}
                </p>
              </>
            ) : (
              <p>These values appear after you save your keys.</p>
            )}
          </Step>
        </ol>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Your business details</h2>
        <p className="mb-5 mt-2 text-sm text-slate-500">
          Printed on every receipt.
        </p>
        <form
          key={JSON.stringify(business)}
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void details.run(async () => {
              await save("business", {
                legalName: text(form, "legalName"),
                gstin: text(form, "gstin"),
                address: text(form, "address"),
                taxPercent: Number(form.get("taxPercent")),
              });
              return "Business details saved.";
            });
          }}
        >
          <label>
            Business name
            <Input
              name="legalName"
              defaultValue={business.legalName}
              maxLength={150}
              required
            />
          </label>
          <label>
            GSTIN (leave empty if not registered)
            <Input name="gstin" defaultValue={business.gstin} maxLength={15} />
          </label>
          <label className="sm:col-span-2">
            Address
            <textarea
              className="input"
              name="address"
              rows={3}
              defaultValue={business.address}
              maxLength={500}
              required
            />
          </label>
          <label>
            GST added to every price (%)
            <Input
              name="taxPercent"
              type="number"
              min={0}
              max={50}
              step="0.01"
              defaultValue={business.taxPercent}
              required
            />
          </label>
          <p className="self-center text-sm text-slate-500">
            Enter 18 if you are GST registered, or 0 if you are not. Check with
            your accountant. A change applies to new payments only.
          </p>
          <div className="space-y-3 sm:col-span-2">
            {details.feedback}
            <Button disabled={details.busy}>Save business details</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
export function WhatsAppSetup() {
  const saved = useIntegrations();
  const { busy, run, feedback } = useAction("admin");
  const [showManual, setShowManual] = useState(false);
  if (saved.error) return <Alert>{saved.error.message}</Alert>;
  if (!saved.data) return <p role="status">Loading…</p>;
  const { meta } = saved.data;
  const manual = showManual || meta.status === "WEBHOOK_PENDING";
  return (
    <div className="space-y-6">
      <Notice>
        <b>Most clients should use their own Meta app.</b> It works without
        Meta’s approval, and Meta bills the client. This page is for using{" "}
        <b>your</b> Meta app instead: clients enter nothing, and Meta bills you.
        You can use it now for numbers in your own business’s WhatsApp account.
        For accounts that belong to a client’s business, Meta must first approve
        your app (App Review, Advanced access).
      </Notice>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Your Meta app</h2>
          <Status
            tone={
              meta.status === "ACTIVE"
                ? "good"
                : meta.status
                  ? "warning"
                  : "plain"
            }
          >
            {meta.status === "ACTIVE"
              ? "Connected"
              : meta.status
                ? "One step left"
                : "Not connected"}
          </Status>
        </div>
        <ol className="mt-6 space-y-7">
          <Step number={1} title="Create the app">
            <p>
              Open{" "}
              <Out href="https://developers.facebook.com/apps">Meta apps</Out>,
              press <b>Create app</b>, choose the WhatsApp option and select
              your business. Then publish the app (Live mode).
            </p>
          </Step>
          <Step number={2} title="Create a permanent token">
            <p>
              In{" "}
              <Out href="https://business.facebook.com/settings/system-users">
                Business settings → System users
              </Out>
              , add an Admin system user, assign the app and your WhatsApp
              account to it, and generate a token that never expires with{" "}
              <code>whatsapp_business_messaging</code> and{" "}
              <code>whatsapp_business_management</code>.
            </p>
          </Step>
          <Step number={3} title="Paste the details here">
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const target = e.currentTarget,
                  form = new FormData(target);
                void run(async () => {
                  const result = await save("meta", {
                    appId: text(form, "appId"),
                    appSecret: text(form, "appSecret") || undefined,
                    systemToken: text(form, "systemToken") || undefined,
                  });
                  return result.meta.status === "ACTIVE"
                    ? "Your Meta app is connected. You can now add numbers under Businesses."
                    : "Saved. Finish the last step below.";
                }).then((ok) => ok && target.reset());
              }}
            >
              <label>
                App ID
                <Input
                  key={meta.appId}
                  name="appId"
                  inputMode="numeric"
                  defaultValue={meta.appId}
                  autoComplete="off"
                  required
                />
              </label>
              <label>
                App secret
                <Input
                  name="appSecret"
                  type="password"
                  autoComplete="off"
                  required={!meta.status}
                  placeholder={
                    meta.status ? "Saved. Leave empty to keep it" : ""
                  }
                />
              </label>
              <label className="sm:col-span-2">
                Permanent access token
                <Input
                  name="systemToken"
                  type="password"
                  autoComplete="off"
                  required={!meta.status}
                  placeholder={
                    meta.status ? "Saved. Leave empty to keep it" : ""
                  }
                />
              </label>
              <div className="space-y-3 sm:col-span-2">
                {feedback}
                {meta.lastError && <Alert>{meta.lastError}</Alert>}
                <Button disabled={busy}>
                  {busy ? "Checking with Meta…" : "Check and save"}
                </Button>
              </div>
            </form>
          </Step>
          {meta.verifyToken && (
            <Step number={4} title="Message delivery">
              {manual ? (
                <>
                  <p>
                    In your Meta app open <b>WhatsApp → Configuration</b>, paste
                    these under Webhook, press <b>Verify and save</b>, and
                    subscribe to <b>messages</b>.
                  </p>
                  <CopyField label="Callback URL" value={meta.webhookUrl} />
                  <CopyField label="Verify token" value={meta.verifyToken} />
                </>
              ) : (
                <p>
                  Set up automatically.{" "}
                  <button
                    className="font-medium text-blue-600"
                    onClick={() => setShowManual(true)}
                  >
                    Show the details
                  </button>
                </p>
              )}
            </Step>
          )}
        </ol>
      </Card>
    </div>
  );
}
