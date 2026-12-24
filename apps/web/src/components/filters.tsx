"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { cn, Input } from "@portalflow/ui";
import { count } from "../lib/format";
/** Waits until someone stops typing, so each letter is not its own search. */
export function useSettled(value: string, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
export function SearchBox({
  label,
  placeholder,
  value,
  onChange,
  className,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search
        aria-hidden
        size={17}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className="pl-10"
        maxLength={100}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
/** Buttons in a row, of which one is on. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly (readonly [id: T, title: string, amount?: number])[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("scrollbar-none flex gap-1.5 overflow-x-auto", className)}
    >
      {options.map(([id, title, amount]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          className={cn(
            "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors sm:min-h-9",
            value === id
              ? "bg-brand text-on-brand"
              : "bg-sunken text-muted hover:text-ink",
          )}
          onClick={() => onChange(id)}
        >
          {title}
          {amount !== undefined && (
            <span className="tabular-nums opacity-75">{count(amount)}</span>
          )}
        </button>
      ))}
    </div>
  );
}
