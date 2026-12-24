"use client";
import * as React from "react";
import { X } from "lucide-react";
import { Button } from "./button";
import { cn } from "./cn";
/** The windows that are open now, the top one last. */
let windows: HTMLDialogElement[] = [];
const watchers = new Set<() => void>();
function setWindows(next: HTMLDialogElement[]) {
  windows = next;
  watchers.forEach((watcher) => watcher());
}
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
};
/** Everything outside the top window is switched off by the browser, so messages go inside it. */
export const useTopWindow = () =>
  React.useSyncExternalStore(
    watch,
    () => windows.at(-1),
    () => undefined,
  );
/**
 * A window above the page. Built on the browser's own <dialog>, which keeps the keyboard
 * inside, closes with Escape and returns to the button that opened it.
 * Show it by rendering it; hide it by no longer rendering it.
 */
export function Dialog({
  title,
  onClose,
  wide = false,
  className,
  children,
}: React.PropsWithChildren<{
  title: string;
  onClose: () => void;
  wide?: boolean;
  className?: string;
}>) {
  const ref = React.useRef<HTMLDialogElement>(null),
    heading = React.useId();
  React.useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    setWindows([...windows, dialog]);
    return () => {
      setWindows(windows.filter((open) => open !== dialog));
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        // React opens windows twice while developing; only a real close counts.
        if (!ref.current?.open) onClose();
      }}
      // The window fills the element, so a press on the element itself is outside it.
      onMouseDown={(event) => event.target === ref.current && onClose()}
      className={cn("dialog", wide ? "max-w-2xl" : "max-w-md", className)}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={heading} className="text-lg font-bold">
            {title}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close"
            className="-mr-2 -mt-2"
            onClick={onClose}
          >
            <X size={18} />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export interface Question {
  title: string;
  text: React.ReactNode;
  /** What the confirming button does, for example "Remove Priya". */
  action: string;
  /** For something that cannot be undone or stops the chatbot. */
  danger?: boolean;
}
const Ask = React.createContext<(question: Question) => Promise<boolean>>(() =>
  Promise.resolve(false),
);
/** Asks before an important change: `if (await confirm({...})) …` */
export const useConfirm = () => React.useContext(Ask);
export function ConfirmProvider({ children }: React.PropsWithChildren) {
  const [open, setOpen] = React.useState<{
    question: Question;
    answer: (value: boolean) => void;
  } | null>(null);
  const ask = React.useCallback(
    (question: Question) =>
      new Promise<boolean>((answer) => setOpen({ question, answer })),
    [],
  );
  const finish = (value: boolean) => {
    open?.answer(value);
    setOpen(null);
  };
  return (
    <Ask.Provider value={ask}>
      {children}
      {open && (
        <Dialog title={open.question.title} onClose={() => finish(false)}>
          <div className="text-sm leading-relaxed text-muted">
            {open.question.text}
          </div>
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => finish(false)}
            >
              Go back
            </Button>
            <Button
              type="button"
              variant={open.question.danger ? "destructive" : "default"}
              onClick={() => finish(true)}
            >
              {open.question.action}
            </Button>
          </div>
        </Dialog>
      )}
    </Ask.Provider>
  );
}
