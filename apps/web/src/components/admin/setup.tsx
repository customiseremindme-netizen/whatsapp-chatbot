"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BusinessSettings } from "@portalflow/shared";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Loading,
  Notice,
  Status,
  Textarea,
} from "@portalflow/ui";
import { api } from "../../lib/api";
import { time } from "../../lib/format";
import { CopyField, Out, Step, useAction } from "../parts";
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
/** A key that is never shown again after saving. Leaving it empty keeps the saved one. */
function Secret({
  label,
  name,
  saved,
  className,
}: {
  label: string;
  name: string;
  saved: boolean;
  className?: string;
}) {
  return (
    <Field
      label={label}
      className={className}
      hint={saved ? "Saved. Leave it empty to keep it." : undefined}
    >
      <Input
        name={name}
        type="password"
        autoComplete="off"
        required={!saved}
        placeholder={saved ? "••••••••" : undefined}
      />
    </Field>
  );
}
export function PaymentSetup() {
  const saved = useIntegrations(),
    { busy, run, problem } = useAction("admin", "billing", "pricing");
  if (!saved.data)
    return saved.error ? (
      <Alert>{saved.error.message}</Alert>
    ) : (
      <Loading label="Loading the payment setup" />
    );
  const { razorpay, business } = saved.data,
    live = razorpay.keyId.startsWith("rzp_live_");
  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Razorpay</h2>
          {razorpay.status ? (
            <Status tone={live ? "good" : "warning"}>
              {live ? "Connected, live" : "Connected, test mode"}
            </Status>
          ) : (
            <Status tone="plain">Not connected</Status>
          )}
        </div>
        <p className="mb-7 mt-1 text-sm leading-relaxed text-muted">
          Razorpay collects the money and sends it to your bank account. Clients
          pay by UPI, card or net banking, and plans renew by themselves.
        </p>
        <ol className="space-y-8">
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
              className="grid gap-4 pt-2 text-ink sm:grid-cols-2"
              onSubmit={async (event) => {
                event.preventDefault();
                const target = event.currentTarget,
                  form = new FormData(target);
                if (
                  await run(async () => {
                    await save("razorpay", {
                      keyId: text(form, "keyId"),
                      keySecret: text(form, "keySecret") || undefined,
                    });
                    return "Razorpay accepted the keys. Clients can now pay online.";
                  })
                )
                  target.reset();
              }}
            >
              <Field label="Key ID">
                <Input
                  key={razorpay.keyId}
                  name="keyId"
                  defaultValue={razorpay.keyId}
                  placeholder="rzp_test_…"
                  autoComplete="off"
                  required
                />
              </Field>
              <Secret
                label="Key Secret"
                name="keySecret"
                saved={!!razorpay.status}
              />
              <div className="space-y-4 sm:col-span-2">
                {problem}
                <Button loading={busy}>Check and save</Button>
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
                <div className="space-y-4 py-2 text-ink">
                  <CopyField label="Webhook URL" value={razorpay.webhookUrl} />
                  <CopyField label="Secret" value={razorpay.webhookSecret} />
                </div>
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
      <BusinessDetails key={JSON.stringify(business)} business={business} />
    </div>
  );
}
function BusinessDetails({ business }: { business: BusinessSettings }) {
  const { busy, run, problem } = useAction("admin", "billing", "pricing");
  return (
    <Card>
      <h2 className="text-xl font-extrabold">Your business details</h2>
      <p className="mb-6 mt-1 text-sm text-muted">Printed on every receipt.</p>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void run(async () => {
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
        <Field label="Business name">
          <Input
            name="legalName"
            defaultValue={business.legalName}
            maxLength={150}
            autoComplete="organization"
            required
          />
        </Field>
        <Field label="GSTIN" hint="Leave it empty if you are not registered.">
          <Input name="gstin" defaultValue={business.gstin} maxLength={15} />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <Textarea
            name="address"
            rows={3}
            defaultValue={business.address}
            maxLength={500}
            autoComplete="street-address"
            required
          />
        </Field>
        <Field
          label="GST added to every price (%)"
          hint="18 if you are GST registered, or 0 if you are not. Check with your accountant. It counts for new payments only."
          className="sm:col-span-2 sm:max-w-md"
        >
          <Input
            name="taxPercent"
            type="number"
            inputMode="decimal"
            min={0}
            max={50}
            step="0.01"
            defaultValue={business.taxPercent}
            required
          />
        </Field>
        <div className="space-y-4 sm:col-span-2">
          {problem}
          <Button loading={busy}>Save business details</Button>
        </div>
      </form>
    </Card>
  );
}
export function WhatsAppSetup() {
  const saved = useIntegrations(),
    { busy, run, problem } = useAction("admin");
  const [showDetails, setShowDetails] = useState(false);
  if (!saved.data)
    return saved.error ? (
      <Alert>{saved.error.message}</Alert>
    ) : (
      <Loading label="Loading the WhatsApp setup" />
    );
  const { meta } = saved.data;
  return (
    <div className="max-w-4xl space-y-6">
      <Notice>
        <b>Most clients should use their own Meta app.</b> It works without
        Meta’s approval, and Meta bills the client. This page is for using{" "}
        <b>your</b> Meta app instead: clients enter nothing, and Meta bills you.
        You can use it now for numbers in your own business’s WhatsApp account.
        For accounts that belong to a client’s business, Meta must first approve
        your app (App Review, Advanced access).
      </Notice>
      <Card>
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Your Meta app</h2>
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
        <ol className="space-y-8">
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
              className="grid gap-4 pt-2 text-ink sm:grid-cols-2"
              onSubmit={async (event) => {
                event.preventDefault();
                const target = event.currentTarget,
                  form = new FormData(target);
                if (
                  await run(async () => {
                    const result = await save("meta", {
                      appId: text(form, "appId"),
                      appSecret: text(form, "appSecret") || undefined,
                      systemToken: text(form, "systemToken") || undefined,
                    });
                    return result.meta.status === "ACTIVE"
                      ? "Your Meta app is connected. You can now add numbers for your clients."
                      : "Saved. Finish the last step.";
                  })
                )
                  target.reset();
              }}
            >
              <Field label="App ID">
                <Input
                  key={meta.appId}
                  name="appId"
                  inputMode="numeric"
                  defaultValue={meta.appId}
                  autoComplete="off"
                  required
                />
              </Field>
              <Secret
                label="App secret"
                name="appSecret"
                saved={!!meta.status}
              />
              <Secret
                label="Permanent access token"
                name="systemToken"
                saved={!!meta.status}
                className="sm:col-span-2"
              />
              <div className="space-y-4 sm:col-span-2">
                {problem}
                {meta.lastError && <Alert>{meta.lastError}</Alert>}
                <Button loading={busy}>Check and save</Button>
              </div>
            </form>
          </Step>
          {meta.verifyToken && (
            <Step number={4} title="Message delivery">
              {showDetails || meta.status === "WEBHOOK_PENDING" ? (
                <>
                  <p>
                    In your Meta app open <b>WhatsApp → Configuration</b>, paste
                    these under Webhook, press <b>Verify and save</b>, and
                    subscribe to <b>messages</b>.
                  </p>
                  <div className="space-y-4 pt-2 text-ink">
                    <CopyField label="Callback URL" value={meta.webhookUrl} />
                    <CopyField label="Verify token" value={meta.verifyToken} />
                  </div>
                </>
              ) : (
                <p>
                  Set up automatically.{" "}
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-link underline underline-offset-2"
                    onClick={() => setShowDetails(true)}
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
