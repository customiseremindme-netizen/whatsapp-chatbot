"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { Alert, Button, Input, Status, toast } from "@portalflow/ui";
import { ApiError } from "../lib/api";
import { count, message } from "../lib/format";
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
  /** Running out stops the chatbot, so it is marked early. Other limits only block adding more. */
  critical?: boolean;
}) {
  const percent = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const colour =
    !critical || percent < 80
      ? "bg-link"
      : percent < 100
        ? "bg-warn-mark"
        : "bg-bad";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-muted">
          {count(used)} of {count(limit)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2 overflow-hidden rounded-full bg-sunken"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${colour}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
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
        className="grid size-8 shrink-0 place-content-center rounded-full bg-tint font-display text-sm font-extrabold text-link"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className="font-bold">{title}</h3>
        <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-muted">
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
      className="font-semibold text-link underline underline-offset-2"
    >
      {children}
    </a>
  );
}
/** Runs one change at a time. Success shows as a short message, a problem stays on the page. */
export function useAction(...refresh: string[]) {
  const client = useQueryClient(),
    own = usePathname().startsWith("/dashboard");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  async function run(work: () => Promise<string | void>) {
    setBusy(true);
    setError(null);
    try {
      const done = await work();
      if (done) toast(done);
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(false);
      for (const key of refresh)
        await client.invalidateQueries({ queryKey: [key] });
    }
  }
  const problem = !!error && (
    <Alert>
      {message(error)}
      {own &&
        error instanceof ApiError &&
        error.code === "ENTITLEMENT_LIMIT" && (
          <>
            {" "}
            <Link
              href="/dashboard/billing#plans"
              className="font-bold underline underline-offset-4"
            >
              See the plans
            </Link>
          </>
        )}
    </Alert>
  );
  return { busy, run, problem };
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
