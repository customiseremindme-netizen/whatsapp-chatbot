"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import type { WhatsAppConnectionRecord } from "@portalflow/shared";
import {
  Alert,
  Button,
  Card,
  Choice,
  Field,
  Input,
  Loading,
  Notice,
  Status,
  useConfirm,
} from "@portalflow/ui";
import { api, post } from "../lib/api";
import { time } from "../lib/format";
import { CopyField, Out, Step, useAction } from "./parts";
const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;
const states = {
  ACTIVE: ["good", "Connected"],
  WEBHOOK_PENDING: ["warning", "One step left"],
  ERROR: ["bad", "Needs attention"],
} as const;
export function Numbers({
  path,
  queryKey,
  limit,
  allowPlatform = false,
}: {
  /** The client panel and the super admin panel use the same screen with different addresses. */
  path: string;
  queryKey: string[];
  limit?: number;
  allowPlatform?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const numbers = useQuery({
    queryKey,
    queryFn: () => api<WhatsAppConnectionRecord[]>(path),
  });
  const list = numbers.data;
  if (!list)
    return numbers.error ? (
      <Alert>{numbers.error.message}</Alert>
    ) : (
      <Loading label="Loading your numbers" rows={2} />
    );
  return (
    <div className="space-y-5">
      {list.map((number) => (
        <NumberCard
          key={number.id}
          number={number}
          path={path}
          refresh={queryKey[0]!}
        />
      ))}
      {!!list.length &&
        !adding &&
        (limit === undefined || list.length < limit) && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            Connect another number
          </Button>
        )}
      {(adding || !list.length) && (
        <ConnectForm
          path={path}
          refresh={queryKey[0]!}
          allowPlatform={allowPlatform}
          onClose={list.length ? () => setAdding(false) : undefined}
        />
      )}
    </div>
  );
}
function NumberCard({
  number,
  path,
  refresh,
}: {
  number: WhatsAppConnectionRecord;
  path: string;
  refresh: string;
}) {
  const confirm = useConfirm(),
    { busy, run, problem } = useAction(refresh, "subscription", "billing");
  const [tone, label] = states[number.status as keyof typeof states] ?? [
    "plain",
    number.status,
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold">{number.displayPhone}</h2>
          <p className="mt-1 text-sm text-muted">
            {[number.verifiedName, number.label].filter(Boolean).join(" · ")}
            {number.mode === "PLATFORM" && " · Managed for you"}
          </p>
        </div>
        <Status tone={tone}>{label}</Status>
      </div>
      {number.lastError && <Alert className="mt-4">{number.lastError}</Alert>}
      {number.manualSetup && (
        <div className="mt-5 space-y-4 rounded-xl bg-page p-4 sm:p-5">
          <p className="text-sm leading-relaxed">
            In your Meta app, open <b>WhatsApp → Configuration</b>, paste these
            two values under Webhook, press <b>Verify and save</b>, and
            subscribe to <b>messages</b>. Then press Check again.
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
      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted">Last message</dt>
          <dd className="mt-0.5 font-medium">
            {time(number.lastWebhookAt) || "Nothing received yet"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Quality at Meta</dt>
          <dd className="mt-0.5 font-medium capitalize">
            {number.quality?.toLowerCase() ?? "Not rated yet"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Phone number ID</dt>
          <dd className="mt-0.5 font-medium">{number.phoneNumberId}</dd>
        </div>
      </dl>
      {problem && <div className="mt-5">{problem}</div>}
      <div className="mt-6 flex flex-wrap gap-2.5">
        {number.status === "ACTIVE" && (
          <Button asChild>
            <a
              href={`https://wa.me/${number.displayPhone.replace(/\D/g, "")}?text=Hi`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink aria-hidden size={16} />
              Write to it on WhatsApp
            </a>
          </Button>
        )}
        <Button
          variant="outline"
          loading={busy}
          onClick={() =>
            void run(async () => {
              const checked = await post<WhatsAppConnectionRecord>(
                `${path}/${number.id}/recheck`,
              );
              return checked.status === "ACTIVE"
                ? "Everything is working."
                : "This number still needs attention.";
            })
          }
        >
          Check again
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={async () => {
            if (
              await confirm({
                title: `Disconnect ${number.displayPhone}?`,
                text: "The chatbot and your team stop answering on this number. Your chats are kept.",
                action: "Disconnect",
                danger: true,
              })
            )
              await run(async () => {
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
}
/** Every value is asked for right where Meta shows it, one step after the other. */
function ConnectForm({
  path,
  refresh,
  allowPlatform,
  onClose,
}: {
  path: string;
  refresh: string;
  allowPlatform: boolean;
  onClose?: () => void;
}) {
  const { busy, run, problem } = useAction(refresh, "subscription", "billing"),
    [platform, setPlatform] = useState(false);
  const ids = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Phone number ID">
        <Input
          name="phoneNumberId"
          inputMode="numeric"
          autoComplete="off"
          required
        />
      </Field>
      <Field label="WhatsApp Business Account ID">
        <Input name="wabaId" inputMode="numeric" autoComplete="off" required />
      </Field>
    </div>
  );
  const last = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Name for this number" hint="Only you and your team see it.">
        <Input
          name="label"
          defaultValue="Main number"
          maxLength={60}
          required
        />
      </Field>
      <Field
        label="6-digit PIN"
        hint="Only for a number that is new at Meta. Choose any 6 digits and write them down."
      >
        <Input
          name="pin"
          inputMode="numeric"
          pattern="\d{6}"
          title="6 digits"
          autoComplete="off"
        />
      </Field>
    </div>
  );
  return (
    <Card>
      <h2 className="text-xl font-extrabold">Connect a WhatsApp number</h2>
      {allowPlatform ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Choice
            name="mode"
            title="Use the client’s Meta app"
            checked={!platform}
            onChange={() => setPlatform(false)}
          >
            For a number in the client’s WhatsApp account. Meta bills them.
          </Choice>
          <Choice
            name="mode"
            title="Use our Meta app"
            checked={platform}
            onChange={() => setPlatform(true)}
          >
            For a number in your own business’s WhatsApp account. Meta bills
            you.
          </Choice>
        </div>
      ) : (
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Take your time with these steps. You do most of them on Meta’s
          website, and copy what it shows into this page.
        </p>
      )}
      <form
        className="mt-7"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (
            await run(async () => {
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
              return saved.status === "ACTIVE"
                ? `${saved.displayPhone} is connected. Send it a message to test it.`
                : "The number is saved. Finish the last step.";
            })
          )
            onClose?.();
        }}
      >
        {platform ? (
          <div className="space-y-5">
            {ids}
            {last}
          </div>
        ) : (
          <ol className="space-y-8">
            <Step number={1} title="Create your Meta app">
              <p>
                Open{" "}
                <Out href="https://developers.facebook.com/apps">Meta apps</Out>
                , choose <b>Create app</b>, pick the WhatsApp option, and select
                your business.
              </p>
            </Step>
            <Step number={2} title="Add your WhatsApp number">
              <p>
                In the app, open <b>WhatsApp → API Setup</b> and add your phone
                number. A number that is in use in the normal WhatsApp app must
                be removed from it first, so a new or spare number is easiest.
                The same page shows these two IDs:
              </p>
              <div className="pt-2 text-ink">{ids}</div>
            </Step>
            <Step number={3} title="Copy the App secret">
              <p>
                Open <b>App settings → Basic</b> and press <b>Show</b> next to
                App secret.
              </p>
              <Field label="App secret" className="max-w-md pt-2 text-ink">
                <Input
                  name="appSecret"
                  type="password"
                  autoComplete="off"
                  required
                />
              </Field>
            </Step>
            <Step number={4} title="Create a permanent access token">
              <p>
                In{" "}
                <Out href="https://business.facebook.com/settings/system-users">
                  Business settings → System users
                </Out>
                , add an <b>Admin</b> system user. Assign it your app and your
                WhatsApp account with full control. Then press{" "}
                <b>Generate token</b>, set expiry to <b>Never</b>, and tick{" "}
                <code>whatsapp_business_messaging</code> and{" "}
                <code>whatsapp_business_management</code>.
              </p>
              <Field
                label="Permanent access token"
                className="max-w-md pt-2 text-ink"
                hint="The secret and the token are stored encrypted and never shown again."
              >
                <Input
                  name="accessToken"
                  type="password"
                  autoComplete="off"
                  required
                />
              </Field>
            </Step>
            <Step number={5} title="Publish the app and connect">
              <p>
                Switch the app to <b>Live</b> (Publish). Meta does not deliver
                real customers’ messages before that. It asks for a privacy
                policy link.
              </p>
              <div className="pt-2 text-ink">{last}</div>
            </Step>
          </ol>
        )}
        {problem && <div className="mt-6">{problem}</div>}
        <div className="mt-7 flex flex-wrap gap-3">
          <Button size="large" loading={busy}>
            Connect number
          </Button>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="large"
              onClick={onClose}
            >
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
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
