"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { CircleCheck, X } from "lucide-react";
import { useTopWindow } from "./dialog";
/** One short message at a time says that something worked. Problems stay next to the form. */
let current: { id: number; text: string } | null = null,
  timer: ReturnType<typeof setTimeout> | undefined,
  next = 0;
const listeners = new Set<() => void>();
function show(value: typeof current) {
  clearTimeout(timer);
  current = value;
  listeners.forEach((listener) => listener());
}
export function toast(text: string) {
  show({ id: ++next, text });
  // Long messages stay long enough to read.
  timer = setTimeout(() => show(null), 4000 + text.length * 40);
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export function Toaster() {
  const item = React.useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  const top = useTopWindow();
  const message = (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center lg:bottom-6 print:hidden"
    >
      {item && (
        <div
          key={item.id}
          className="enter pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-ink py-2 pl-4 pr-2 text-sm font-medium text-page shadow-xl"
        >
          <CircleCheck
            aria-hidden
            size={18}
            className="shrink-0 text-accent-on-ink"
          />
          {item.text}
          <button
            type="button"
            aria-label="Dismiss message"
            className="grid size-9 shrink-0 cursor-pointer place-content-center rounded-lg opacity-70 transition-opacity hover:opacity-100"
            onClick={() => show(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
  return top ? createPortal(message, top) : message;
}
