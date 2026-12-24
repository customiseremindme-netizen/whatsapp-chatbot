import { rupees } from "../lib/format";
/** The lines of an order: what it is, the tax and the total. */
export function Amounts({
  name,
  base,
  tax,
  total,
}: {
  name: string;
  base: number;
  tax: number;
  total: number;
}) {
  const line = "flex justify-between gap-4";
  return (
    <dl className="space-y-3 text-sm">
      <div className={line}>
        <dt>{name}</dt>
        <dd className="tabular-nums">{rupees(base)}</dd>
      </div>
      {tax > 0 && (
        <div className={`${line} text-muted`}>
          <dt>GST</dt>
          <dd className="tabular-nums">{rupees(tax)}</dd>
        </div>
      )}
      <div
        className={`${line} border-t border-line pt-3 text-base font-extrabold`}
      >
        <dt>Total</dt>
        <dd className="tabular-nums">{rupees(total)}</dd>
      </div>
    </dl>
  );
}
