import { cn } from "@portalflow/ui";
/** One message in a chat. The customer writes on the right, as on their own phone. */
export function Bubble({
  from,
  className,
  children,
}: React.PropsWithChildren<{
  from: "customer" | "chatbot" | "team";
  className?: string;
}>) {
  return (
    <p
      className={cn(
        "enter w-fit max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm wrap-anywhere",
        from === "customer"
          ? "self-end rounded-br-md bg-accent text-on-accent"
          : from === "team"
            ? "rounded-bl-md bg-brand text-on-brand"
            : "rounded-bl-md bg-surface text-ink",
        className,
      )}
    >
      {children}
    </p>
  );
}
export function Typing() {
  return (
    <span
      role="img"
      aria-label="Chatbot is typing"
      className="enter flex w-fit gap-1 rounded-2xl rounded-bl-md bg-surface px-4 py-3.5 shadow-sm"
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-1.5 animate-bounce rounded-full bg-muted"
        />
      ))}
    </span>
  );
}
