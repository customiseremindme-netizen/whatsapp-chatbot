"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { Check, Eye, EyeOff } from "lucide-react";
import { easyToGuess } from "@portalflow/shared";
import { cn, Input } from "@portalflow/ui";
import { BrandName, Mark } from "./branding";
/** The frame of every page around signing in. `aside` shows what the person is about to get. */
export function AuthFrame({
  title,
  text,
  aside,
  children,
}: React.PropsWithChildren<{
  title: string;
  text?: React.ReactNode;
  aside?: React.ReactNode;
}>) {
  const home = (
    <header>
      <Link
        href="/"
        className="on-brand flex min-h-11 w-fit items-center gap-2.5 font-display text-xl font-extrabold tracking-tight"
      >
        <Mark inverse />
        <BrandName />
      </Link>
    </header>
  );
  const content = (
    <>
      <h1 className="text-3xl font-extrabold leading-tight">{title}</h1>
      {text && <p className="mt-2 leading-relaxed text-muted">{text}</p>}
      <div className="mt-7">{children}</div>
    </>
  );
  if (!aside)
    return (
      <div className="flex min-h-dvh flex-col bg-brand p-4 text-on-brand sm:p-6">
        {home}
        <main className="m-auto w-full max-w-md rounded-3xl bg-surface p-6 text-ink shadow-2xl shadow-black/25 sm:p-9">
          {content}
        </main>
      </div>
    );
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex flex-col bg-brand px-5 py-3 text-on-brand lg:p-12">
        {home}
        <aside className="my-auto hidden max-w-md py-10 lg:block">
          {aside}
        </aside>
      </div>
      <main className="flex flex-1 items-center justify-center bg-surface px-5 py-9 sm:px-10">
        <div className="w-full max-w-md">{content}</div>
      </main>
    </div>
  );
}
/** A password box that can show what was typed and says at once when it is long enough. */
export function PasswordField({
  label = "Password",
  fresh = false,
  value,
  error,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  /** For choosing a password. Otherwise it is an existing one. */
  fresh?: boolean;
  value: string;
  error?: string;
}) {
  const [shown, setShown] = useState(false),
    id = useId(),
    note = `${id}-note`;
  const long = value.length >= 12,
    weak = long && easyToGuess(value);
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <Input
          {...input}
          id={id}
          value={value}
          type={shown ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={128}
          aria-invalid={error ? true : undefined}
          aria-describedby={fresh || error ? note : undefined}
          className="pr-12"
        />
        <button
          type="button"
          aria-label={shown ? "Hide the characters" : "Show the characters"}
          onClick={() => setShown(!shown)}
          className="absolute right-0 top-0 grid h-full w-11 cursor-pointer place-content-center rounded-xl text-muted transition-colors hover:text-link"
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {(fresh || error) && (
        <p
          id={note}
          className={cn(
            "mt-1.5 flex items-center gap-1.5 text-xs",
            weak || (error && !long)
              ? "text-bad"
              : long
                ? "font-semibold text-good"
                : "text-muted",
          )}
        >
          {!fresh ? (
            error
          ) : weak ? (
            "Easy to guess. Add a word that only you would choose."
          ) : long ? (
            <>
              <Check aria-hidden size={14} strokeWidth={3} />
              Long enough
            </>
          ) : (
            "12 or more characters. A short sentence works well."
          )}
        </p>
      )}
    </div>
  );
}
