"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { CheckoutRecord } from "@portalflow/shared";
import { Alert, Button, Card } from "@portalflow/ui";
import { Notice, useAction } from "../../../../components/parts";
import { api, post } from "../../../../lib/api";
import { rupees } from "../../../../lib/format";
/** Stands in for the payment company until its keys are saved. The server refuses it in production. */
export default function TestPayment() {
  const router = useRouter();
  const [id, setId] = useState<string | null>(null);
  const { busy, run, feedback } = useAction("billing", "subscription");
  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get("checkout"));
  }, []);
  const checkout = useQuery({
    queryKey: ["checkout", id],
    queryFn: () => api<CheckoutRecord>(`/billing/checkout/${id}`),
    enabled: !!id,
  });
  const finish = (succeed: boolean) =>
    run(async () => {
      await post(`/billing/checkout/${id}/test-payment`, { succeed });
      router.push(`/dashboard/billing?checkout=${id}`);
    });
  return (
    <Card className="mx-auto max-w-lg space-y-5">
      <h1 className="text-2xl font-bold">Test payment</h1>
      <Notice tone="warning">
        This is a pretend payment page. No money moves. The real payment page
        appears here once Razorpay keys are saved in the admin panel.
      </Notice>
      {checkout.error && <Alert>{checkout.error.message}</Alert>}
      {checkout.data && (
        <>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt>{checkout.data.description}</dt>
              <dd>{rupees(checkout.data.basePaise)}</dd>
            </div>
            <div className="flex justify-between gap-4 text-slate-500">
              <dt>GST</dt>
              <dd>{rupees(checkout.data.taxPaise)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold dark:border-slate-700">
              <dt>Total</dt>
              <dd>{rupees(checkout.data.totalPaise)}</dd>
            </div>
          </dl>
          {feedback}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void finish(true)}>
              Pretend to pay
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void finish(false)}
            >
              Pretend it failed
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
