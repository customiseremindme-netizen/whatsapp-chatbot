"use client";
import { use } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { BusinessSettings, PaymentRecord } from "@portalflow/shared";
import { Alert, Button, Card } from "@portalflow/ui";
import { BrandName } from "../../../../../components/branding";
import { paymentState } from "../../../../../components/parts";
import { useIdentity } from "../../../../../components/workspace";
import { api } from "../../../../../lib/api";
import { day, rupees } from "../../../../../lib/format";
type Receipt = PaymentRecord & { customer: string; seller: BusinessSettings };
export default function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params),
    me = useIdentity();
  const receipt = useQuery({
    queryKey: ["receipt", id],
    queryFn: () => api<Receipt>(`/billing/payments/${id}`),
  });
  if (receipt.error) return <Alert>{receipt.error.message}</Alert>;
  if (!receipt.data) return <p role="status">Loading receipt…</p>;
  const r = receipt.data;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex justify-between print:hidden">
        <Link href="/dashboard/billing" className="text-sm text-blue-600">
          ← Plan and usage
        </Link>
        <Button variant="outline" onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </div>
      <Card className="print:border-0 print:shadow-none">
        <div className="flex flex-wrap justify-between gap-6">
          <div>
            <h1 className="text-2xl font-bold">Payment receipt</h1>
            <p className="mt-1 text-sm text-slate-500">
              Receipt no. {r.receiptNumber} ·{" "}
              {day(r.paidAt, me.tenant.timezone)}
            </p>
          </div>
          <div>{paymentState(r.status)}</div>
        </div>
        <div className="my-8 grid gap-6 text-sm sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase text-slate-500">
              From
            </h2>
            <p className="mt-1 font-semibold">
              {r.seller.legalName || <BrandName />}
            </p>
            <p className="whitespace-pre-line">{r.seller.address}</p>
            {r.seller.gstin && <p>GSTIN {r.seller.gstin}</p>}
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase text-slate-500">
              To
            </h2>
            <p className="mt-1 font-semibold">{r.customer}</p>
          </div>
        </div>
        <dl className="space-y-3 border-t border-slate-200 pt-5 text-sm dark:border-slate-700">
          <div className="flex justify-between gap-4">
            <dt>{r.description}</dt>
            <dd>{rupees(r.basePaise)}</dd>
          </div>
          {r.taxPaise > 0 && (
            <div className="flex justify-between gap-4">
              <dt>GST</dt>
              <dd>{rupees(r.taxPaise)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t border-slate-200 pt-3 text-base font-semibold dark:border-slate-700">
            <dt>Total</dt>
            <dd>{rupees(r.totalPaise)}</dd>
          </div>
        </dl>
        <p className="mt-8 text-xs text-slate-500">
          {r.reference ? `Reference: ${r.reference}. ` : ""}
          {r.provider === "MOCK"
            ? "Test payment. No real money was received."
            : "This is a payment receipt, not a GST tax invoice."}
        </p>
      </Card>
    </div>
  );
}
