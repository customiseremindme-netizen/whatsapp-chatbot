"use client";
import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { Alert, Button, Input } from "@portalflow/ui";
import { count, message } from "../lib/format";
/** Good and warning states always carry words as well as colour. */
export function Status({
  tone,
  children,
}: React.PropsWithChildren<{ tone: "good" | "warning" | "bad" | "plain" }>) {
  const colours = {
    good: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
    warning:
      "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    bad: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
    plain: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${colours[tone]}`}
    >
      {children}
    </span>
  );
}
export function Notice({
  tone = "info",
  children,
}: React.PropsWithChildren<{ tone?: "info" | "warning" }>) {
  return (
    <div
      className={`rounded-xl border p-4 text-sm leading-relaxed ${
        tone === "warning"
          ? "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
          : "border-blue-200 bg-blue-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
      }`}
    >
      {children}
    </div>
  );
}
export function UsageBar({
  label,
  used,
  limit,
  note,
  critical = false,
}: {
  label: string;
  used: number;
  limit: number;
  note?: string;
  /** Red when full: running out stops the chatbot. Other limits only block adding more. */
  critical?: boolean;
}) {
  const percent = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const colour =
    critical && percent >= 100
      ? "bg-red-600"
      : percent >= 80
        ? "bg-amber-500"
        : "bg-blue-600";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-slate-500">
          {count(used)} of {count(limit)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
      >
        <div
          className={`h-full rounded-full ${colour}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {note && <p className="mt-1.5 text-xs text-slate-500">{note}</p>}
    </div>
  );
}
/** A value the person must paste into another website. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false),
    id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="flex gap-2">
        <Input
          id={id}
          readOnly
          value={value}
          className="font-mono text-xs"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          type="button"
          variant="outline"
          aria-label={`Copy ${label}`}
          onClick={() =>
            void navigator.clipboard.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}
export function Step({
  number,
  title,
  children,
}: React.PropsWithChildren<{ number: number; title: string }>) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className="grid h-8 w-8 shrink-0 place-content-center rounded-full bg-blue-600 text-sm font-semibold text-white"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className="font-semibold">{title}</h3>
        <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {children}
        </div>
      </div>
    </li>
  );
}
export function Out({
  href,
  children,
}: React.PropsWithChildren<{ href: string }>) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-blue-600 underline underline-offset-2"
    >
      {children}
    </a>
  );
}
/** Runs one change at a time and tells the person plainly how it went. */
export function useAction(...refresh: string[]) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function run(work: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice((await work()) ?? "");
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
      for (const key of refresh)
        await client.invalidateQueries({ queryKey: [key] });
    }
  }
  const feedback = (
    <>
      {error && <Alert>{error}</Alert>}
      {notice && (
        <p role="status" className="text-sm font-medium text-green-700">
          {notice}
        </p>
      )}
    </>
  );
  return { busy, run, feedback };
}
export function Pager({
  page,
  setPage,
  hasNext,
}: {
  page: number;
  setPage: (page: number) => void;
  hasNext: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <Button
        variant="outline"
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
      >
        Previous
      </Button>
      <span className="text-sm">Page {page}</span>
      <Button
        variant="outline"
        disabled={!hasNext}
        onClick={() => setPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
export function paymentState(status: string) {
  if (status === "PAID") return <Status tone="good">Paid</Status>;
  if (status === "REVIEW") return <Status tone="warning">Needs review</Status>;
  return <Status tone="plain">{status.toLowerCase()}</Status>;
}
