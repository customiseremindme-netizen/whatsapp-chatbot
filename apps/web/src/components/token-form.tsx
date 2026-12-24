"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { Alert, Button, Notice } from "@portalflow/ui";
import { ApiError, post } from "../lib/api";
import { message } from "../lib/format";
import { AuthFrame, PasswordField } from "./auth-frame";
/** The pages that a link in an email opens. The link carries a one-time token. */
type Mode = "verify-email" | "reset-password" | "accept-invitation";
const words: Record<
  Mode,
  { title: string; text: string; action: string; done: string }
> = {
  "verify-email": {
    title: "Confirm your email",
    text: "One press, and your account can invite team members and receive important notices.",
    action: "Confirm my email",
    done: "Your email is confirmed",
  },
  "reset-password": {
    title: "Choose a new password",
    text: "You will be signed out on every device, so only you can sign in again.",
    action: "Save my new password",
    done: "Your new password is saved",
  },
  "accept-invitation": {
    title: "Join your team",
    text: "You need an account with the email address that received the invitation.",
    action: "Join the team",
    done: "You are in",
  },
};
export function TokenForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null),
    [password, setPassword] = useState(""),
    [error, setError] = useState<unknown>(null),
    [done, setDone] = useState(false),
    [busy, setBusy] = useState(false);
  const { title, text, action, done: finished } = words[mode];
  useEffect(() => {
    setToken(new URLSearchParams(location.hash.slice(1)).get("token") ?? "");
    // The token must not stay in the address bar or the browser history.
    history.replaceState(null, "", location.pathname);
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "accept-invitation") {
        const { tenantId } = await post<{ tenantId: string }>(
          "/tenants/invitations/accept",
          { token },
        );
        await post("/tenants/switch", { tenantId });
        return router.replace("/dashboard");
      }
      await post(
        `/auth/${mode}`,
        mode === "reset-password" ? { token, password } : { token },
      );
      setDone(true);
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  }
  if (done)
    return (
      <AuthFrame title={finished}>
        <CircleCheck aria-hidden size={40} className="mb-5 text-good" />
        <Button asChild size="large" className="w-full">
          <Link href={mode === "reset-password" ? "/login" : "/dashboard"}>
            {mode === "reset-password" ? "Sign in" : "Open my workspace"}
          </Link>
        </Button>
      </AuthFrame>
    );
  if (token === "")
    return (
      <AuthFrame title="This link is not complete">
        <p className="leading-relaxed text-muted">
          Open the link from the email again. If that does not help, ask for a
          new email.
        </p>
        <Button asChild className="mt-6">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </AuthFrame>
    );
  const signedOut = error instanceof ApiError && error.status === 401;
  return (
    <AuthFrame title={title} text={text}>
      <form onSubmit={submit} className="space-y-5">
        {mode === "reset-password" && (
          <PasswordField
            fresh
            required
            label="New password"
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {signedOut ? (
          <Notice>
            Sign in first, then come back to this page and press the button
            again.
            <span className="mt-2 flex flex-wrap gap-x-5">
              {[
                ["/login", "Sign in"],
                ["/register", "Create an account"],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center font-semibold text-link underline underline-offset-4"
                >
                  {label}
                </a>
              ))}
            </span>
          </Notice>
        ) : (
          !!error && <Alert>{message(error)}</Alert>
        )}
        <Button
          size="large"
          className="w-full"
          disabled={!token}
          loading={busy}
        >
          {action}
        </Button>
      </form>
    </AuthFrame>
  );
}
