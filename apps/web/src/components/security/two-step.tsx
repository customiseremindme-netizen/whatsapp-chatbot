"use client";
import { useMemo, useState } from "react";
import { encode } from "uqr";
import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import {
  Button,
  Card,
  Dialog,
  Field,
  Input,
  Notice,
  Status,
  toast,
} from "@portalflow/ui";
import { post } from "../../lib/api";
import { day } from "../../lib/format";
import { PasswordField } from "../auth-frame";
import { useAction } from "../parts";
import { useIdentity } from "../workspace";
export function TwoStep() {
  const me = useIdentity(),
    since = me.user.twoStepEnabledAt,
    // Remembered, because "since" changes while the recovery codes are still on the screen.
    [open, setOpen] = useState<"on" | "off" | null>(null);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-bold">Two-step sign-in</h2>
        {since ? (
          <Status tone="good">On since {day(since, me.tenant.timezone)}</Status>
        ) : (
          <Status tone="plain">Off</Status>
        )}
      </div>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
        {since
          ? "Signing in takes your password and a code from your phone. Someone who learns your password still cannot get in."
          : "Signing in then takes your password and a code from your phone. Someone who learns your password still cannot get in."}
      </p>
      <Button
        className="mt-5"
        variant={since ? "outline" : "default"}
        onClick={() => setOpen(since ? "off" : "on")}
      >
        {since ? "Turn off" : "Turn on two-step sign-in"}
      </Button>
      {open === "on" && <TurnOn onClose={() => setOpen(null)} />}
      {open === "off" && <TurnOff onClose={() => setOpen(null)} />}
    </Card>
  );
}
/** Password first, then the code on the phone, then the recovery codes. */
function TurnOn({ onClose }: { onClose: () => void }) {
  const { busy, run, problem } = useAction("identity", "sessions");
  const [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null),
    [recovery, setRecovery] = useState<string[] | null>(null);
  if (recovery)
    return (
      <Dialog title="Keep these recovery codes" onClose={onClose}>
        <Recovery codes={recovery} onDone={onClose} />
      </Dialog>
    );
  if (setup)
    return (
      <Dialog title="Connect your phone" onClose={onClose}>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const { recoveryCodes } = await post<{ recoveryCodes: string[] }>(
                "/auth/two-step/confirm",
                { code: code.replaceAll(" ", "") },
              );
              setRecovery(recoveryCodes);
            });
          }}
        >
          <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
            <li>
              Open an authenticator app on your phone, for example Google
              Authenticator or Microsoft Authenticator.
            </li>
            <li>Add an account and scan this picture.</li>
          </ol>
          <QrCode text={setup.uri} />
          <details className="text-sm">
            <summary className="min-h-9 cursor-pointer font-semibold text-link">
              Reading this on your phone?
            </summary>
            <div className="mt-2 space-y-3 leading-relaxed">
              <p>
                <a
                  href={setup.uri}
                  className="font-semibold text-link underline underline-offset-2"
                >
                  Open my authenticator app
                </a>
                , or type this key into it:
              </p>
              <p className="rounded-lg bg-sunken p-3 text-center font-mono tracking-wider wrap-anywhere">
                {setup.secret.match(/.{1,4}/g)?.join(" ")}
              </p>
            </div>
          </details>
          <Field label="6-digit code from the app">
            <Input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{3} ?\d{3}"
              title="6 digits"
              className="text-center font-mono text-xl tracking-[0.3em] sm:text-xl"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </Field>
          {problem}
          <Button className="w-full" loading={busy}>
            Check the code and turn on
          </Button>
        </form>
      </Dialog>
    );
  return (
    <Dialog title="First, your password" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            setSetup(await post("/auth/two-step/start", { password }));
          });
        }}
      >
        <PasswordField
          autoFocus
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {problem}
        <Button className="w-full" loading={busy}>
          Continue
        </Button>
      </form>
    </Dialog>
  );
}
/** Always dark on white, because some phones cannot read the opposite. */
function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { size, data } = encode(text, { border: 2 });
    return {
      size,
      path: data
        .flatMap((row, y) =>
          row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
        )
        .join(""),
    };
  }, [text]);
  return (
    <svg
      role="img"
      aria-label="QR code for your authenticator app"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto w-52 rounded-xl border border-line bg-white"
    >
      <path d={path} fill="#14151c" />
    </svg>
  );
}
function Recovery({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false),
    text = codes.join("\n");
  return (
    <div className="space-y-5">
      <Notice tone="good">Two-step sign-in is on.</Notice>
      <p className="text-sm leading-relaxed">
        Lost your phone? Each code signs you in once. Write them down or save
        them away from this computer. They are not shown again.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl bg-sunken p-4 text-center font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          onClick={() =>
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
              toast("Recovery codes copied.");
            })
          }
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          Copy
        </Button>
        <Button asChild variant="outline">
          <a
            download="recovery-codes.txt"
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          >
            <Download size={16} />
            Download
          </a>
        </Button>
      </div>
      <Button className="w-full" onClick={onDone}>
        <ShieldCheck size={17} />I have saved them
      </Button>
    </div>
  );
}
function TurnOff({ onClose }: { onClose: () => void }) {
  const { busy, run, problem } = useAction("identity", "sessions"),
    [password, setPassword] = useState(""),
    [code, setCode] = useState("");
  return (
    <Dialog title="Turn off two-step sign-in" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            await run(async () => {
              await post("/auth/two-step/stop", {
                password,
                code: code.trim(),
              });
              return "Two-step sign-in is off.";
            })
          )
            onClose();
        }}
      >
        <p className="text-sm leading-relaxed text-muted">
          After this, your password alone opens your account.
        </p>
        <PasswordField
          autoFocus
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Field
          label="6-digit code"
          hint="From your authenticator app, or one of your recovery codes."
        >
          <Input
            required
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={20}
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        {problem}
        <Button variant="destructive" className="w-full" loading={busy}>
          Turn off
        </Button>
      </form>
    </Dialog>
  );
}
