"use client";
import Link from "next/link";
import { canManage } from "@portalflow/shared";
import { Notice, PageHeader } from "@portalflow/ui";
import { MetaCosts, Numbers } from "../../../components/numbers";
import { usePlan } from "../../../components/upgrade";
import { useIdentity } from "../../../components/workspace";
import { plural } from "../../../lib/format";
export default function WhatsApp() {
  const me = useIdentity(),
    manager = canManage(me.role),
    { plan } = usePlan();
  return (
    <>
      <PageHeader title="WhatsApp number">
        Connect your business number, and your chatbot answers real customers.
      </PageHeader>
      {manager ? (
        <div className="max-w-4xl space-y-6">
          <Numbers
            path="/whatsapp/connections"
            queryKey={["connections", me.tenant.id]}
            limit={plan?.limits.numbers}
          />
          <p className="text-sm leading-relaxed text-muted">
            Meta sometimes renames its buttons, so the words may differ a
            little. You can test your chatbot without a number, on the page{" "}
            <Link
              href="/dashboard/bots"
              className="font-semibold text-link hover:underline"
            >
              Chatbot Builder
            </Link>
            .
            {plan && (
              <>
                {" "}
                Your {plan.planName} plan has room for{" "}
                {plural(plan.limits.numbers, "number", "numbers")}.{" "}
                <Link
                  href="/dashboard/billing#plans"
                  className="font-semibold text-link hover:underline"
                >
                  See plans
                </Link>
              </>
            )}
          </p>
          <MetaCosts />
        </div>
      ) : (
        <Notice>
          Only the owner or an administrator of {me.tenant.name} can connect a
          number. Ask them to do it.
        </Notice>
      )}
    </>
  );
}
