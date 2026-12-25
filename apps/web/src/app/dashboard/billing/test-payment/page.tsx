"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { CheckoutRecord } from "@portalflow/shared";
import { Alert, Button, Card, Loading, Notice } from "@portalflow/ui";
import { Amounts } from "../../../../components/amounts";
import { useAction } from "../../../../components/parts";
import { api, post } from "../../../../lib/api";
/** Stands in for the payment company until its keys are saved. The server refuses it in production. */
export default function TestPayment() {
  const router = useRouter(),
    client = useQueryClient();
  const [id, setId] = useState<string | null>(null);
  const { busy, run, problem } = useAction("billing", "subscription");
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
      const done = await post<CheckoutRecord>(
        `/billing/checkout/${id}/test-payment`,
        { succeed },
      );
      // Without this the next page would first show the old answer: still waiting.
      client.setQueryData(["checkout", id], done);
      router.push(`/dashboard/billing?checkout=${id}`);
    });
  const order = checkout.data;
  return (
    <Card className="mx-auto max-w-lg space-y-5 sm:p-8">
      <h1 className="text-2xl font-extrabold">Test payment</h1>
      <Notice tone="warning">
        This is a pretend payment page. No money moves. The real payment page
        appears here once Razorpay keys are saved in the admin panel.
      </Notice>
      {checkout.error && <Alert>{checkout.error.message}</Alert>}
      {checkout.isLoading && <Loading label="Loading your order" rows={2} />}
      {order && (
        <>
          <Amounts
            name={order.description}
            base={order.basePaise}
            tax={order.taxPaise}
            total={order.totalPaise}
          />
          {problem}
          <div className="flex flex-wrap gap-3">
            <Button
              variant="accent"
              disabled={busy}
              onClick={() => void finish(true)}
            >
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
