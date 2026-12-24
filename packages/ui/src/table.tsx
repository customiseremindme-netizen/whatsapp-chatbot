import * as React from "react";
import { cn } from "./cn";
/**
 * A table on a wide screen. On a phone every row becomes a block, with the
 * name of the column in front of each value, so nothing has to scroll sideways.
 */
export function Table({
  label,
  head,
  children,
}: React.PropsWithChildren<{ label: string; head: React.ReactNode[] }>) {
  return (
    <table aria-label={label} className="w-full text-left text-sm max-md:block">
      <thead className="max-md:sr-only">
        <tr className="text-xs text-muted">
          {head.map((name, index) => (
            <th key={index} scope="col" className="pb-3 pr-5 font-semibold">
              {name || <span className="sr-only">Actions</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:block">{children}</tbody>
    </table>
  );
}
export function Row({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      {...props}
      className={cn(
        "border-t border-line max-md:block max-md:space-y-3 max-md:py-5 max-md:first:border-0 max-md:first:pt-0",
        className,
      )}
    />
  );
}
export function Cell({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"td"> & {
  /** The name of the column, for phones. Leave it out where the value explains itself. */
  label?: string;
}) {
  return (
    <td
      {...props}
      className={cn(
        "align-middle max-md:block md:py-4 md:pr-5 md:last:pr-0",
        className,
      )}
    >
      {label && (
        <span aria-hidden className="mb-1 block text-xs text-muted md:hidden">
          {label}
        </span>
      )}
      {children}
    </td>
  );
}
