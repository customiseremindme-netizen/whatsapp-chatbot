"use client";
import { use } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import type { BusinessSettings, PaymentRecord } from "@portalflow/shared";
import { Alert, Button, Card, Loading } from "@portalflow/ui";
import { Amounts } from "../../../../../components/amounts";
import { BrandName } from "../../../../../components/branding";
import { paymentState } from "../../../../../components/parts";
import { useIdentity } from "../../../../../components/workspace";
import { api } from "../../../../../lib/api";
import { day } from "../../../../../lib/format";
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
  const r = receipt.data;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard/billing"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-link hover:underline"
        >
          ← Plan and usage
        </Link>
        {r && (
          <Button variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden size={17} />
            Print or save as PDF
          </Button>
        )}
      </div>
      {receipt.error && <Alert>{receipt.error.message}</Alert>}
      {receipt.isPending && <Loading label="Loading the receipt" rows={4} />}
      {r && (
        <Card className="sm:p-8 print:border-0 print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <h1 className="text-2xl font-extrabold">Payment receipt</h1>
              <p className="mt-1 text-sm text-muted">
                Receipt no. {r.receiptNumber} ·{" "}
                {day(r.paidAt, me.tenant.timezone)}
              </p>
            </div>
            {paymentState(r.status)}
          </div>
          <div className="my-8 grid gap-6 text-sm leading-relaxed sm:grid-cols-2">
            <div>
              <h2 className="text-xs font-semibold text-muted">From</h2>
              <p className="mt-1 font-semibold">
                {r.seller.legalName || <BrandName />}
              </p>
              <p className="whitespace-pre-line">{r.seller.address}</p>
              {r.seller.gstin && <p>GSTIN {r.seller.gstin}</p>}
            </div>
            <div>
              <h2 className="text-xs font-semibold text-muted">To</h2>
              <p className="mt-1 font-semibold">{r.customer}</p>
            </div>
          </div>
          <div className="border-t border-line pt-5">
            <Amounts
              name={r.description}
              base={r.basePaise}
              tax={r.taxPaise}
              total={r.totalPaise}
            />
          </div>
          <p className="mt-8 text-xs leading-relaxed text-muted">
            {r.reference ? `Reference: ${r.reference}. ` : ""}
            {r.provider === "MOCK"
              ? "Test payment. No real money was received."
              : "This is a payment receipt, not a GST tax invoice."}
          </p>
        </Card>
      )}
    </div>
  );
}
