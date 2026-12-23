"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { canManage, type SubscriptionSummary } from "@portalflow/shared";
import { Alert, Card } from "@portalflow/ui";
import { MetaCosts, MetaSteps, Numbers } from "../../../components/numbers";
import { useIdentity } from "../../../components/workspace";
import { api } from "../../../lib/api";
export default function WhatsApp() {
  const me = useIdentity();
  const plan = useQuery({
    queryKey: ["subscription", me.tenant.id],
    queryFn: () => api<SubscriptionSummary>("/billing/subscription"),
  });
  if (!canManage(me.role))
    return (
      <Alert>
        Only the workspace owner or an administrator can manage WhatsApp
        numbers.
      </Alert>
    );
  const limit = plan.data?.limits.numbers;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">WhatsApp number</h1>
        <p className="mt-2 text-slate-500">
          Connect your business number so your chatbot and team can answer real
          customers.
        </p>
      </div>
      <Numbers
        path="/whatsapp/connections"
        queryKey={["connections", me.tenant.id]}
        limit={limit}
      />
      {limit !== undefined && (
        <p className="text-sm text-slate-500">
          Your {plan.data!.planName} plan includes {limit}{" "}
          {limit === 1 ? "number" : "numbers"}.{" "}
          <Link href="/dashboard/billing" className="text-blue-600">
            See plans
          </Link>
        </p>
      )}
      <Card>
        <h2 className="mb-6 text-lg font-semibold">
          Where to find these details
        </h2>
        <MetaSteps />
        <p className="mt-6 text-sm text-slate-500">
          Meta sometimes renames its buttons, so the words may differ slightly.
          You can test your chatbot in the inbox before connecting a number.
        </p>
      </Card>
      <MetaCosts />
    </div>
  );
}
