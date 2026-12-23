"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { WhatsAppConnectionRecord } from "@portalflow/shared";
import { Alert, Button, Card, Input } from "@portalflow/ui";
import { api, post } from "../lib/api";
import { message, time } from "../lib/format";
import { CopyField, Notice, Out, Status, Step } from "./parts";
const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;
const states = {
  ACTIVE: ["good", "Connected"],
  WEBHOOK_PENDING: ["warning", "One step left"],
  ERROR: ["bad", "Needs attention"],
} as const;
/** The Meta screens a business owner has to visit, in order. */
export function MetaSteps() {
  return (
    <ol className="space-y-6">
      <Step number={1} title="Create your Meta app">
        <p>
          Open <Out href="https://developers.facebook.com/apps">Meta apps</Out>,
          choose <b>Create app</b>, pick the WhatsApp option, and select your
          business.
        </p>
      </Step>
      <Step number={2} title="Add your WhatsApp number">
        <p>
          In the app, open <b>WhatsApp → API Setup</b> and add your phone
          number. A number that is in use in the normal WhatsApp app must be
          removed from it first, so a new or spare number is easiest.
        </p>
        <p>
          The same page shows the <b>Phone number ID</b> and the{" "}
          <b>WhatsApp Business Account ID</b>. You need both in the form.
        </p>
      </Step>
      <Step number={3} title="Copy the App secret">
        <p>
          Open <b>App settings → Basic</b> and press <b>Show</b> next to App
          secret.
        </p>
      </Step>
      <Step number={4} title="Create a permanent access token">
        <p>
          In{" "}
          <Out href="https://business.facebook.com/settings/system-users">
            Business settings → System users
          </Out>
          , add an <b>Admin</b> system user. Assign it your app and your
          WhatsApp account with full control. Then press <b>Generate token</b>,
          set expiry to <b>Never</b>, and tick{" "}
          <code>whatsapp_business_messaging</code> and{" "}
          <code>whatsapp_business_management</code>.
        </p>
      </Step>
      <Step number={5} title="Publish the app">
        <p>
          Switch the app to <b>Live</b> (Publish). Meta does not deliver real
          customers’ messages until the app is published. It asks for a privacy
          policy link.
        </p>
      </Step>
    </ol>
  );
}
export function Numbers({
  path,
  queryKey,
  limit,
  allowPlatform = false,
}: {
  /** The client panel and the super admin panel use the same screen with different addresses. */
  path: string;
  queryKey: unknown[];
  limit?: number;
  allowPlatform?: boolean;
}) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [adding, setAdding] = useState(false),
    [platform, setPlatform] = useState(false);
  const numbers = useQuery({
    queryKey,
    queryFn: () => api<WhatsAppConnectionRecord[]>(path),
  });
  async function run(name: string, work: () => Promise<string>) {
    setBusy(name);
    setError("");
    setNotice("");
    try {
      setNotice(await work());
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy("");
      await client.invalidateQueries({ queryKey });
      await client.invalidateQueries({ queryKey: ["subscription"] });
      await client.invalidateQueries({ queryKey: ["billing"] });
    }
  }
  const result = (saved: WhatsAppConnectionRecord) =>
    saved.status === "ACTIVE"
      ? `${saved.displayPhone} is connected. Send it a WhatsApp message from another phone to test it.`
      : "The number is saved. Finish the last step shown below.";
  const list = numbers.data ?? [];
  const showForm = adding || (numbers.data && !list.length);
  return (
    <div className="space-y-5">
      {error && <Alert>{error}</Alert>}
      {notice && (
        <p role="status" className="text-sm font-medium text-green-700">
          {notice}
        </p>
      )}
      {numbers.error && <Alert>{numbers.error.message}</Alert>}
      {numbers.isPending && <p role="status">Loading numbers…</p>}
      {list.map((number) => {
        const [tone, label] = states[number.status as keyof typeof states] ?? [
          "plain",
          number.status,
        ];
        return (
          <Card key={number.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">{number.displayPhone}</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {[number.verifiedName, number.label]
                    .filter(Boolean)
                    .join(" · ")}
                  {number.mode === "PLATFORM" && " · Managed for you"}
                </p>
              </div>
              <Status tone={tone}>{label}</Status>
            </div>
            {number.lastError && (
              <div className="mt-4">
                <Alert>{number.lastError}</Alert>
              </div>
            )}
            {number.manualSetup && (
              <div className="mt-4 space-y-3">
                <p className="text-sm">
                  In your Meta app, open <b>WhatsApp → Configuration</b>, paste
                  these two values under Webhook, press <b>Verify and save</b>,
                  and subscribe to <b>messages</b>. Then press Check again.
                </p>
                <CopyField
                  label="Callback URL"
                  value={number.manualSetup.callbackUrl}
                />
                <CopyField
                  label="Verify token"
                  value={number.manualSetup.verifyToken}
                />
              </div>
            )}
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Last message activity</dt>
                <dd>{time(number.lastWebhookAt) || "Nothing received yet"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Quality at Meta</dt>
                <dd className="capitalize">
                  {number.quality?.toLowerCase() ?? "Not rated yet"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone number ID</dt>
                <dd>{number.phoneNumberId}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() =>
                  void run(number.id, async () => {
                    const checked = await post<WhatsAppConnectionRecord>(
                      `${path}/${number.id}/recheck`,
                    );
                    return checked.status === "ACTIVE"
                      ? "Everything is working."
                      : "This number still needs attention.";
                  })
                }
              >
                {busy === number.id ? "Checking…" : "Check again"}
              </Button>
              <Button
                variant="ghost"
                disabled={!!busy}
                onClick={() => {
                  if (
                    window.confirm(
                      `Disconnect ${number.displayPhone}? The chatbot stops answering on it. Conversations are kept.`,
                    )
                  )
                    void run("disconnect", async () => {
                      await api(`${path}/${number.id}`, { method: "DELETE" });
                      return "Number disconnected.";
                    });
                }}
              >
                Disconnect
              </Button>
            </div>
          </Card>
        );
      })}
      {!!list.length &&
        !adding &&
        (limit === undefined || list.length < limit) && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            Connect another number
          </Button>
        )}
      {showForm && (
        <Card>
          <h3 className="text-lg font-semibold">Connect a WhatsApp number</h3>
          {allowPlatform && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(
                [
                  [
                    false,
                    "Use the client’s Meta app",
                    "For a number in the client’s WhatsApp account. Meta bills them.",
                  ],
                  [
                    true,
                    "Use our Meta app",
                    "For a number in your own business’s WhatsApp account. Meta bills you.",
                  ],
                ] as const
              ).map(([value, title, text]) => (
                <label
                  key={title}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${platform === value ? "border-blue-600" : "border-slate-200 dark:border-slate-700"}`}
                >
                  <input
                    type="radio"
                    name={`mode-${path}`}
                    checked={platform === value}
                    onChange={() => setPlatform(value)}
                  />
                  <span>
                    {title}
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      {text}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <form
            className="mt-5 grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void run("connect", async () => {
                const saved = await post<WhatsAppConnectionRecord>(path, {
                  label: field(form, "label"),
                  phoneNumberId: field(form, "phoneNumberId"),
                  wabaId: field(form, "wabaId"),
                  pin: field(form, "pin"),
                  ...(allowPlatform ? { managedByPlatform: platform } : {}),
                  ...(platform
                    ? {}
                    : {
                        accessToken: field(form, "accessToken"),
                        appSecret: field(form, "appSecret"),
                      }),
                });
                setAdding(false);
                return result(saved);
              });
            }}
          >
            <label>
              Name for this number
              <Input
                name="label"
                defaultValue="Main number"
                maxLength={60}
                required
              />
            </label>
            <label>
              Phone number ID
              <Input
                name="phoneNumberId"
                inputMode="numeric"
                autoComplete="off"
                required
              />
            </label>
            <label>
              WhatsApp Business Account ID
              <Input
                name="wabaId"
                inputMode="numeric"
                autoComplete="off"
                required
              />
            </label>
            <label>
              6-digit PIN (new numbers only)
              <Input
                name="pin"
                inputMode="numeric"
                pattern="\d{6}"
                title="6 digits"
                autoComplete="off"
              />
            </label>
            {!platform && (
              <>
                <label>
                  App secret
                  <Input
                    name="appSecret"
                    type="password"
                    autoComplete="off"
                    required
                  />
                </label>
                <label>
                  Permanent access token
                  <Input
                    name="accessToken"
                    type="password"
                    autoComplete="off"
                    required
                  />
                </label>
              </>
            )}
            <p className="text-sm text-slate-500 sm:col-span-2">
              The PIN registers a new number with Meta. Choose any 6 digits and
              write them down.{" "}
              {!platform &&
                "The secret and token are stored encrypted and are never shown again."}
            </p>
            <div className="flex gap-2 sm:col-span-2">
              <Button disabled={!!busy}>
                {busy === "connect" ? "Checking with Meta…" : "Connect number"}
              </Button>
              {adding && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setAdding(false)}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
export function MetaCosts() {
  return (
    <Notice>
      <b>What WhatsApp itself charges.</b> Meta gives each number 1,000 free
      replies every month, then charges for each message. This is separate from
      your plan here. If you connected your own Meta app, Meta bills you
      directly and needs a payment method in your Meta account.
    </Notice>
  );
}
