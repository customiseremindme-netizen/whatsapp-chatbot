import * as React from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "./cn";
export function Card({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      {...props}
      className={cn(
        "rounded-2xl border border-line bg-surface p-5 sm:p-6",
        className,
      )}
    >
      {children}
    </section>
  );
}
export function Alert({
  children,
  className,
}: React.PropsWithChildren<{ className?: string }>) {
  return (
    <div
      role="alert"
      className={cn(
        "enter flex gap-3 rounded-xl bg-bad-soft p-4 text-sm leading-relaxed text-bad",
        className,
      )}
    >
      <CircleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
const notices = {
  info: [Info, "bg-tint text-ink", "text-link"],
  good: [CircleCheck, "bg-good-soft text-good", ""],
  warning: [TriangleAlert, "bg-warn-soft text-warn", ""],
} as const;
export function Notice({
  tone = "info",
  className,
  children,
}: React.PropsWithChildren<{
  tone?: keyof typeof notices;
  className?: string;
}>) {
  const [Icon, colours, icon] = notices[tone];
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl p-4 text-sm leading-relaxed",
        colours,
        className,
      )}
    >
      <Icon aria-hidden size={18} className={cn("mt-0.5 shrink-0", icon)} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
/** Good and warning states always carry words as well as colour. */
export function Status({
  tone,
  children,
}: React.PropsWithChildren<{ tone: "good" | "warning" | "bad" | "plain" }>) {
  const colours = {
    good: "bg-good-soft text-good",
    warning: "bg-warn-soft text-warn",
    bad: "bg-bad-soft text-bad",
    plain: "bg-sunken text-muted",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
        colours[tone],
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
/** Holds the place of content that is loading, so nothing jumps when it arrives. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-lg bg-sunken", className)}
    />
  );
}
export function Loading({
  label,
  rows = 3,
  className,
}: {
  label: string;
  rows?: number;
  className?: string;
}) {
  return (
    <div aria-busy="true" className={cn("space-y-3", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-14" />
      ))}
    </div>
  );
}
export function Empty({
  icon,
  title,
  children,
  action,
}: React.PropsWithChildren<{
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
}>) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="grid size-14 place-content-center rounded-2xl bg-tint text-link">
        {icon}
      </span>
      <h2 className="mt-5 text-lg font-bold">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
        {children}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function PageHeader({
  title,
  children,
  action,
}: React.PropsWithChildren<{
  title: React.ReactNode;
  action?: React.ReactNode;
}>) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {children && (
          <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
            {children}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
