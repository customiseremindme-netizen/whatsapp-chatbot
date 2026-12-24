"use client";
import * as React from "react";
import { cn } from "./cn";
export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input {...props} className={cn("input", className)} />;
}
export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return <textarea {...props} className={cn("input min-h-24", className)} />;
}
export function Select({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return <select {...props} className={cn("input select", className)} />;
}
/** A label, its control, a hint and an error, connected for screen readers as well. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
  children: React.ReactElement<{
    id?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }>;
}) {
  const own = React.useId(),
    id = children.props.id ?? own,
    note = `${id}-note`;
  return (
    <div className={className}>
      <label htmlFor={id}>{label}</label>
      {React.cloneElement(children, {
        id,
        "aria-describedby": hint || error ? note : undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {(error || hint) && (
        <p
          id={note}
          className={cn("mt-1.5 text-xs", error ? "text-bad" : "text-muted")}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}
/** An on/off setting with its explanation next to it. */
export function Check({
  label,
  hint,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <label
      className={cn("mb-0 flex cursor-pointer items-start gap-3", className)}
    >
      <input
        type="checkbox"
        {...props}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand"
      />
      <span>
        {label}
        {hint && (
          <span className="mt-0.5 block text-xs font-normal text-muted">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
/** One of a few answers, each with a line that explains it. */
export function Choice({
  title,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "title"> & { title: React.ReactNode }) {
  return (
    <label
      className={cn(
        "mb-0 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-4 transition-colors hover:border-link has-checked:border-link has-checked:bg-tint",
        className,
      )}
    >
      <input
        type="radio"
        {...props}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand"
      />
      <span>
        {title}
        {children && (
          <span className="mt-1 block text-xs font-normal leading-relaxed text-muted">
            {children}
          </span>
        )}
      </span>
    </label>
  );
}
