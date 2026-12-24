"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { emailSchema, registerSchema } from "@portalflow/shared";
import { Alert, Button, Field, Input } from "@portalflow/ui";
import { ApiError, post } from "../lib/api";
import { correctedEmail } from "../lib/email";
import { message, rupees } from "../lib/format";
import { AuthFrame, PasswordField } from "./auth-frame";
import { Bubble } from "./chat";
import { businessKey } from "./demo";
const linkStyle =
  "font-semibold text-link underline-offset-4 transition-colors hover:underline";
export interface ChosenBot {
  id: string;
  name: string;
  lines: { from: "customer" | "chatbot"; text: string }[];
}
const newAccount = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  workspace: z.string().trim().min(2, "Enter your business name").max(100),
  email: registerSchema.shape.email,
  password: registerSchema.shape.password,
});
export function RegisterForm({
  chatbot,
  plan,
}: {
  chatbot: ChosenBot | null;
  plan: { id: string; name: string; monthlyPaise: number } | null;
}) {
  const router = useRouter();
  const [problem, setProblem] = useState<React.ReactNode>(""),
    [done, setDone] = useState(false);
  const {
    register,
    control,
    setValue,
    getValues,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    mode: "onTouched",
    resolver: zodResolver(newAccount),
    defaultValues: { name: "", workspace: "", email: "", password: "" },
  });
  const { email, password, workspace } = useWatch({ control });
  const better = correctedEmail(email ?? "");
  useEffect(() => {
    // The name typed into the demo on the home page.
    const typed = sessionStorage.getItem(businessKey);
    if (typed && !getValues("workspace")) setValue("workspace", typed);
  }, [getValues, setValue]);
  return (
    <AuthFrame
      title="Create your free account"
      text={
        plan
          ? `You chose ${plan.name}. First your account, then the payment.`
          : "No card needed. It takes about a minute."
      }
      aside={
        <Preview
          chatbot={chatbot}
          business={workspace?.trim() || "Your business"}
        />
      }
    >
      {chatbot && (
        <p className="mb-6 rounded-xl bg-tint p-4 text-sm leading-relaxed lg:hidden">
          Your <b>{chatbot.name}</b> will be ready to use.
        </p>
      )}
      <form
        noValidate
        className="space-y-5"
        onSubmit={handleSubmit(async (values) => {
          setProblem("");
          try {
            await post("/auth/register", { ...values, template: chatbot?.id });
            sessionStorage.removeItem(businessKey);
            setDone(true);
            router.push(
              plan ? `/dashboard/billing?plan=${plan.id}` : "/dashboard",
            );
          } catch (e) {
            setProblem(
              e instanceof ApiError && e.status === 409 ? (
                <>
                  We cannot open a new account with this email. If you already
                  have one,{" "}
                  <Link href="/login" className="font-semibold underline">
                    sign in
                  </Link>{" "}
                  or{" "}
                  <Link
                    href="/forgot-password"
                    className="font-semibold underline"
                  >
                    reset your password
                  </Link>
                  .
                </>
              ) : (
                message(e)
              ),
            );
          }
        })}
      >
        <Field label="Your name" error={errors.name?.message}>
          <Input autoComplete="name" maxLength={80} {...register("name")} />
        </Field>
        <Field label="Business name" error={errors.workspace?.message}>
          <Input
            autoComplete="organization"
            maxLength={100}
            {...register("workspace")}
          />
        </Field>
        <Field
          label="Email address"
          error={errors.email?.message}
          hint={
            better ? (
              <span className="enter block">
                Did you mean{" "}
                <button
                  type="button"
                  className="min-h-6 cursor-pointer font-semibold text-link underline underline-offset-2"
                  onClick={() =>
                    setValue("email", better, { shouldValidate: true })
                  }
                >
                  {better}
                </button>
                ?
              </span>
            ) : undefined
          }
        >
          <Input
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
            {...register("email")}
          />
        </Field>
        <PasswordField
          fresh
          value={password ?? ""}
          error={errors.password?.message}
          {...register("password")}
        />
        {problem && <Alert>{problem}</Alert>}
        <Button
          variant="accent"
          size="large"
          className="w-full"
          loading={isSubmitting || done}
        >
          Create my free account
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted">
          {plan
            ? `You pay nothing on this page. ${plan.name} costs ${rupees(plan.monthlyPaise)} a month, and you see the full price before you pay.`
            : "We send one email to confirm your address. You can start before you open it."}
        </p>
      </form>
      <p className="mt-7 border-t border-line pt-5 text-sm">
        Already have an account?{" "}
        <Link href="/login" className={linkStyle}>
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
/** What waits on the other side of the form, already under the name being typed. */
function Preview({
  chatbot,
  business,
}: {
  chatbot: ChosenBot | null;
  business: string;
}) {
  const lines: ChosenBot["lines"] = chatbot?.lines ?? [
    { from: "customer", text: "Hi, are you open today?" },
    { from: "chatbot", text: "Welcome! What do you need?" },
    { from: "customer", text: "A quotation, please" },
  ];
  return (
    <>
      <h2 className="text-4xl font-extrabold leading-tight">
        {chatbot
          ? `Your ${chatbot.name} is ready when you are.`
          : "Pick a ready chatbot on the next page."}
      </h2>
      <div className="mt-8 overflow-hidden rounded-2xl bg-page text-ink shadow-2xl shadow-black/25">
        <p className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3 font-semibold">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-content-center rounded-full bg-brand font-display text-sm font-extrabold text-on-brand"
          >
            {business.charAt(0).toUpperCase()}
          </span>
          <span className="truncate">{business}</span>
        </p>
        <div className="flex flex-col gap-2 p-4">
          {lines.map((line, index) => (
            <Bubble key={index} from={line.from}>
              {line.text}
            </Bubble>
          ))}
        </div>
      </div>
      <p className="mt-6 leading-relaxed opacity-85">
        Test it in your browser first. Connect your WhatsApp number when you
        like how it answers.
      </p>
    </>
  );
}
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [asksCode, setAsksCode] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await post("/auth/login", {
        email,
        password,
        ...(asksCode ? { code: code.trim() } : {}),
      });
      router.replace("/dashboard");
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.code === "TWO_STEP_REQUIRED" && !asksCode)
        setAsksCode(true);
      else setError(message(e));
    }
  }
  if (asksCode)
    return (
      <AuthFrame
        title="Enter your code"
        text="Open the authenticator app on your phone and type the 6 digits it shows for this site."
      >
        <form className="space-y-5" onSubmit={submit}>
          <Field
            label="6-digit code"
            hint="No phone with you? Type one of your recovery codes."
          >
            <Input
              autoFocus
              required
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              minLength={6}
              maxLength={20}
              className="text-center font-mono text-xl tracking-[0.3em] sm:text-xl"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button size="large" className="w-full" loading={busy}>
            Sign in
          </Button>
          <button
            type="button"
            className={`min-h-11 cursor-pointer text-sm ${linkStyle}`}
            onClick={() => {
              setAsksCode(false);
              setCode("");
              setError("");
            }}
          >
            Use another account
          </button>
        </form>
      </AuthFrame>
    );
  return (
    <AuthFrame title="Welcome back">
      <form className="space-y-5" onSubmit={submit}>
        <Field label="Email address">
          <Input
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <PasswordField
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <Alert>{error}</Alert>}
        <Button size="large" className="w-full" loading={busy}>
          Sign in
        </Button>
      </form>
      <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-line pt-4 text-sm">
        <Link
          href="/forgot-password"
          className={`flex min-h-11 items-center ${linkStyle}`}
        >
          Forgot your password?
        </Link>
        <Link
          href="/register"
          className={`flex min-h-11 items-center ${linkStyle}`}
        >
          Create a free account
        </Link>
      </div>
    </AuthFrame>
  );
}
export function ForgotForm() {
  const [email, setEmail] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (sent)
    return (
      <AuthFrame title="Check your email">
        <div className="leading-relaxed">
          <MailCheck aria-hidden size={40} className="mb-4 text-link" />
          <p>
            If <b className="wrap-anywhere">{email}</b> has an account, a link
            to choose a new password is on its way. It works for one hour.
          </p>
          <p className="mt-3 text-sm text-muted">
            Nothing after five minutes? Look in the spam folder.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/login">Back to sign in</Link>
            </Button>
            <Button variant="outline" onClick={() => setSent(false)}>
              Use another address
            </Button>
          </div>
        </div>
      </AuthFrame>
    );
  return (
    <AuthFrame
      title="Choose a new password"
      text="Type the email address of your account. We send you a link."
    >
      <form
        className="space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          const address = emailSchema.safeParse(email);
          if (!address.success)
            return setError(address.error.issues[0]!.message);
          setBusy(true);
          try {
            await post("/auth/forgot-password", { email: address.data });
            setSent(true);
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Email address">
          <Input
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button size="large" className="w-full" loading={busy}>
          Send me the link
        </Button>
      </form>
      <Link
        href="/login"
        className={`mt-4 flex min-h-11 items-center text-sm ${linkStyle}`}
      >
        Back to sign in
      </Link>
    </AuthFrame>
  );
}
