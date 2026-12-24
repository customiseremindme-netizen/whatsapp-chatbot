import { cn } from "@portalflow/ui";
/** The first letters of a name. A number has none, so it gets a hash. */
export function Avatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const letters = name
    .split(/\s+/)
    .map((word) => /\p{L}/u.exec(word)?.[0] ?? "")
    .join("");
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-content-center rounded-full bg-tint text-sm font-bold uppercase text-link",
        className,
      )}
    >
      {letters.length > 1 ? letters[0]! + letters.at(-1) : letters || "#"}
    </span>
  );
}
